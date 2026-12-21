import React, { useState, useEffect, useRef, useMemo } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  X,
  Shield,
  User,
  Calendar,
  Building2,
  AlertCircle,
  FileCheck,
  CheckCircle2,
  DollarSign,
  Camera,
  Trash2,
  Upload,
  Search,
  ChevronDown,
  UserCheck,
  UserPlus,
  Plus,
} from 'lucide-react';
import {
  EntregaEPPMGRecord,
  CATALOGO_EPPS,
  CATALOGO_LABORES,
  CATALOGO_AREAS,
  CATALOGO_TIPO_ENTREGA,
  CATALOGO_SUPERVISORES,
  getMesNumero,
  getAnioFecha,
  formatCOP,
  SSTResponsableItem,
} from '../../types/epp';
import { PersonnelWorker } from '../../types';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { SignaturePad } from '../common/SignaturePad';

interface EPPDeliveryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    records: EntregaEPPMGRecord | EntregaEPPMGRecord[],
    driveSyncResult?: { success: boolean; message: string; needsConfig?: boolean }
  ) => void;
  editingDelivery?: EntregaEPPMGRecord | null;
}

interface EPPItemDraft {
  uid: string;
  codigoEpp: string;
  eppSearch: string;
  epp: string;
  tipoEntrega: string;
  costo: number;
  cantidad: number;
}

const compressImageFile = (file: File, maxSide = 960, quality = 0.72): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!file.type.startsWith('image/')) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

export const EPPDeliveryFormModal: React.FC<EPPDeliveryFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingDelivery,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers, supervisores, sedes } = useSST();
  const eppCatalog = storageService.getEPPCatalog();
  const laboresCatalog = storageService.getLabores();
  const areasCatalog = storageService.getAreas();
  const tiposEntregaCatalog = storageService.getTiposEntrega();

  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supervisorContainerRef = useRef<HTMLDivElement>(null);
  const eppContainerRef = useRef<HTMLDivElement>(null);

  const showValidationError = (message: string) => {
    setError(message);
    formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const normalizeSearch = (val: string) =>
    String(val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();

  const isAdmin = user?.role === 'admin';
  const userSiteId = user?.siteId || '';
  const scopedSiteId =
    !isAdmin && userSiteId && userSiteId !== 'TODAS'
      ? userSiteId.trim()
      : activeSiteId && activeSiteId !== 'TODAS'
      ? activeSiteId.trim()
      : '';

  // Limitar los trabajadores visibles según la sede logueada (el administrador en TODAS ve todos)
  const availableWorkers = useMemo(() => {
    if (!scopedSiteId) {
      return workers;
    }
    return workers.filter(
      (w) => String(w.sedeId || '').trim().toUpperCase() === scopedSiteId.toUpperCase()
    );
  }, [workers, scopedSiteId]);

  const availableSedes = useMemo(() => {
    if (!scopedSiteId) {
      return sedes;
    }
    const filtered = sedes.filter(
      (s) => s.id.toUpperCase() === scopedSiteId.toUpperCase()
    );
    return filtered.length > 0 ? filtered : sedes;
  }, [sedes, scopedSiteId]);

  // Extraer del Maestro los trabajadores de la sede logueada que en la columna Cargo registran como Supervisor
  const supervisoresMaestro = useMemo(() => {
    const fromWorkers = availableWorkers
      .filter((w) => {
        if (w.estado === 'INACTIVO') return false;
        const cargoCol = (w.cargo || w.puesto || '').toUpperCase();
        return cargoCol.includes('SUPERVISOR');
      })
      .map((w) => w.nombre.trim())
      .filter(Boolean);

    const uniqueFromWorkers = Array.from(new Set(fromWorkers)).sort((a, b) =>
      a.localeCompare(b)
    );

    if (uniqueFromWorkers.length > 0) {
      return uniqueFromWorkers;
    }

    const fromSupervisores = supervisores
      .filter(
        (s) =>
          !scopedSiteId ||
          String(s.sedeId || '').trim().toUpperCase() === scopedSiteId.toUpperCase()
      )
      .map((s) => s.supervisor.trim())
      .filter(Boolean);

    if (fromSupervisores.length > 0) {
      return Array.from(new Set(fromSupervisores)).sort((a, b) => a.localeCompare(b));
    }

    return scopedSiteId ? [] : [...CATALOGO_SUPERVISORES].sort((a, b) => a.localeCompare(b));
  }, [availableWorkers, supervisores, scopedSiteId]);

  // Selected sede default
  const defaultSede =
    user?.role === 'admin'
      ? editingDelivery?.Sede || scopedSiteId || 'MG-HA'
      : user?.siteId || 'MG-HA';

  // The 19 Official Form Fields:
  // 1. Id_Epp (Generado automáticamente, no se muestra en el formulario)
  const [idEpp, setIdEpp] = useState('');
  // 2. Fecha
  const [fecha, setFecha] = useState(new Date().toISOString().split('T')[0]);
  // 3. Año (Calculado automáticamente, no se muestra en formulario)
  const [anio, setAnio] = useState(new Date().getFullYear());
  // 4. Mes (Calculado automáticamente 1..12, no se muestra en formulario)
  const [mes, setMes] = useState<number | string>(getMesNumero(new Date().toISOString().split('T')[0]));
  // 5. Sede (Traída del maestro según la cédula)
  const [sede, setSede] = useState(defaultSede);
  // 6. Cédula
  const [cedula, setCedula] = useState('');
  // 7. Nombre
  const [nombre, setNombre] = useState('');
  // 8. Labor (Opciones de la hoja Labores o nueva ingresada)
  const [labor, setLabor] = useState(laboresCatalog[0] || CATALOGO_LABORES[0] || 'MIPE');
  const [isCustomLabor, setIsCustomLabor] = useState(false);
  // 9. Area (Opciones de la hoja Area)
  const [area, setArea] = useState(areasCatalog[0] || CATALOGO_AREAS[0] || 'MIPE');
  // 10. Supervisor (Lista de supervisores del maestro, sin valor preseleccionado al abrir)
  const [supervisor, setSupervisor] = useState('');
  const [isSupervisorOpen, setIsSupervisorOpen] = useState(false);
  // 11-14. Lista de Elementos EPP (soporta 1 o múltiples EPPs en una sola entrega)
  const createEmptyEppDraft = (defaultTipo?: string): EPPItemDraft => ({
    uid: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    codigoEpp: '',
    eppSearch: '',
    epp: '',
    tipoEntrega: defaultTipo || tiposEntregaCatalog[0] || CATALOGO_TIPO_ENTREGA[0] || 'REPOSICIÓN',
    costo: 0,
    cantidad: 1,
  });

  const [eppItems, setEppItems] = useState<EPPItemDraft[]>([createEmptyEppDraft()]);
  const [openEppUid, setOpenEppUid] = useState<string | null>(null);
  // 15. Estado
  const [estado, setEstado] = useState<'Entregado y Firmado' | 'Pendiente de Firma' | 'Borrador'>('Entregado y Firmado');
  // 16. Foto_Entrega
  const [fotoEntrega, setFotoEntrega] = useState<string>('');
  // 17. Firma_Trabajador
  const [firmaTrabajador, setFirmaTrabajador] = useState<string>('');
  // 18. Responsable SST
  const [responsableSST, setResponsableSST] = useState('');
  const [allSSTResponsables, setAllSSTResponsables] = useState<SSTResponsableItem[]>(() =>
    storageService.getSSTResponsables()
  );
  const [isManagingResponsables, setIsManagingResponsables] = useState(false);
  const [newResponsableName, setNewResponsableName] = useState('');
  const [responsableManagerError, setResponsableManagerError] = useState<string | null>(null);
  // 19. Firma SST
  const [firmaSST, setFirmaSST] = useState<string>('');

  // Auxiliary state
  const [observaciones, setObservaciones] = useState('');
  const [matchedWorker, setMatchedWorker] = useState<PersonnelWorker | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const syncResponsables = () => {
      setAllSSTResponsables(storageService.getSSTResponsables());
    };
    syncResponsables();
    window.addEventListener('mg-sst-data-change', syncResponsables);
    return () => window.removeEventListener('mg-sst-data-change', syncResponsables);
  }, [isOpen]);

  const effectiveFormSede = useMemo(() => {
    const raw = !isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId.trim() : sede;
    return storageService.resolveEmergencySedeCode(raw || 'MG-HA').toUpperCase();
  }, [isAdmin, userSiteId, sede]);

  const responsablesForSede = useMemo(() => {
    if (!effectiveFormSede || effectiveFormSede === 'TODAS') {
      return allSSTResponsables;
    }
    return allSSTResponsables.filter(
      (item) =>
        storageService.resolveEmergencySedeCode(item.sedeId).toUpperCase() === effectiveFormSede
    );
  }, [allSSTResponsables, effectiveFormSede]);

  // Keep Responsable SST valid when sede changes (for new deliveries)
  useEffect(() => {
    if (!isOpen || editingDelivery) return;
    if (!responsableSST) return;
    const existsInSede = responsablesForSede.some(
      (r) => normalizeSearch(r.nombre) === normalizeSearch(responsableSST)
    );
    if (!existsInSede) {
      const userMatched = responsablesForSede.find(
        (r) => normalizeSearch(r.nombre) === normalizeSearch(user?.displayName || '')
      );
      setResponsableSST(userMatched ? userMatched.nombre : '');
    }
  }, [effectiveFormSede, responsablesForSede, isOpen, editingDelivery, responsableSST, user?.displayName]);

  // Cerrar desplegables al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        supervisorContainerRef.current &&
        !supervisorContainerRef.current.contains(event.target as Node)
      ) {
        setIsSupervisorOpen(false);
      }
      const targetEl = event.target as HTMLElement | null;
      if (
        eppContainerRef.current &&
        !eppContainerRef.current.contains(targetEl) &&
        !targetEl?.closest('[data-epp-picker]')
      ) {
        setOpenEppUid(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredSupervisores = useMemo(() => {
    const q = normalizeSearch(supervisor);
    if (!q) return supervisoresMaestro;
    return supervisoresMaestro.filter((sup) => normalizeSearch(sup).includes(q));
  }, [supervisoresMaestro, supervisor]);

  const getFilteredEppsForQuery = (query: string) => {
    const q = normalizeSearch(query);
    if (!q) return eppCatalog;
    return eppCatalog.filter(
      (item) =>
        normalizeSearch(item.codigoEpp).includes(q) ||
        normalizeSearch(item.epp).includes(q)
    );
  };

  const totalUnitsCount = useMemo(
    () => eppItems.reduce((sum, item) => sum + (Math.max(1, Number(item.cantidad) || 1)), 0),
    [eppItems]
  );

  const totalDeliveryCost = useMemo(
    () =>
      eppItems.reduce(
        (sum, item) => sum + (Number(item.costo) || 0) * Math.max(1, Number(item.cantidad) || 1),
        0
      ),
    [eppItems]
  );

  // Update Año and Mes internally whenever Fecha changes
  const handleFechaChange = (newFecha: string) => {
    setFecha(newFecha);
    setAnio(getAnioFecha(newFecha));
    setMes(getMesNumero(newFecha));
  };

  // Lookup worker in Maestro by Cédula -> Trae Nombre, Sede y sugerencia de Labor/Area (limitado por sede para no administradores)
  const handleCedulaLookup = (inputCedula: string) => {
    setCedula(inputCedula);
    const cleanCedula = inputCedula.trim();
    if (!cleanCedula) {
      setMatchedWorker(null);
      return;
    }

    const found = availableWorkers.find(
      (w) => String(w.cedula).trim() === cleanCedula
    );
    if (found) {
      setMatchedWorker(found);
      setNombre(found.nombre);
      // Traer la Sede del maestro de acuerdo a la cédula ingresada
      if (found.sedeId) {
        setSede(found.sedeId);
      }
      // Labor: verificar si está en la lista o es personalizada
      if (found.puesto) {
        const foundLaborUpper = found.puesto.trim().toUpperCase();
        const matched = laboresCatalog.find(
          (l) => l.toUpperCase() === foundLaborUpper || foundLaborUpper.includes(l.toUpperCase())
        );
        if (matched) {
          setLabor(matched);
          setIsCustomLabor(false);
        } else {
          setLabor(found.puesto.trim());
          setIsCustomLabor(true);
        }
      }
      // Area
      if (found.area) {
        const matchedArea = areasCatalog.find(
          (a) => a.toLowerCase() === found.area?.toLowerCase()
        );
        if (matchedArea) {
          setArea(matchedArea);
        }
      }
      // Supervisor
      if (found.supervisor && supervisoresMaestro.includes(found.supervisor)) {
        setSupervisor(found.supervisor);
      }
      setError(null);
    } else {
      setMatchedWorker(null);
      if (!isAdmin && userSiteId && userSiteId !== 'TODAS') {
        const otherSiteWorker = workers.find(
          (w) => String(w.cedula).trim() === cleanCedula
        );
        if (otherSiteWorker) {
          setNombre('');
          setError(
            `El trabajador con cédula ${cleanCedula} pertenece a la sede ${otherSiteWorker.sedeId}. Solo puedes consultar e ingresar personal de la sede ${userSiteId}.`
          );
        }
      }
    }
  };

  // When Código Epp is changed for a specific row: automatically update Epp name and Costo from sheet Epp´s!
  const handleEppCodeChange = (uid: string, selectedCodigo: string) => {
    const cleanCode = selectedCodigo.split(' - ')[0].trim();
    const item =
      eppCatalog.find((c) => c.codigoEpp.toUpperCase() === cleanCode.toUpperCase()) ||
      CATALOGO_EPPS.find((c) => c.codigoEpp.toUpperCase() === cleanCode.toUpperCase());

    setEppItems((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        if (item) {
          return {
            ...row,
            codigoEpp: item.codigoEpp,
            eppSearch: item.codigoEpp,
            epp: item.epp,
            costo: item.costo,
          };
        }
        return {
          ...row,
          codigoEpp: cleanCode,
          eppSearch: cleanCode,
          epp: '',
          costo: 0,
        };
      })
    );
  };

  const handleAddEppItem = () => {
    const lastTipo = eppItems[eppItems.length - 1]?.tipoEntrega;
    const nextItem = createEmptyEppDraft(lastTipo);
    setEppItems((prev) => [...prev, nextItem]);
    setOpenEppUid(nextItem.uid);
    setError(null);
  };

  const handleRemoveEppItem = (uid: string) => {
    setEppItems((prev) => (prev.length > 1 ? prev.filter((item) => item.uid !== uid) : prev));
    if (openEppUid === uid) setOpenEppUid(null);
  };

  // Initialize or reset form
  useEffect(() => {
    if (editingDelivery) {
      setIdEpp(editingDelivery.Id_Epp || editingDelivery.id);
      setFecha(editingDelivery.Fecha);
      setAnio(editingDelivery.Año || getAnioFecha(editingDelivery.Fecha));
      setMes(editingDelivery.Mes || getMesNumero(editingDelivery.Fecha));
      setSede(!isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId.trim() : editingDelivery.Sede);
      setCedula(editingDelivery.Cédula);
      setNombre(editingDelivery.Nombre);
      setLabor(editingDelivery.Labor || CATALOGO_LABORES[0]);
      setArea(editingDelivery.Area || CATALOGO_AREAS[0]);
      setSupervisor(editingDelivery.Supervisor || '');
      const existingCode = (editingDelivery.Código_Epp || '').split(' - ')[0].trim();
      setEppItems([
        {
          uid: `edit-${editingDelivery.id || editingDelivery.Id_Epp}`,
          codigoEpp: existingCode,
          eppSearch: existingCode,
          epp: editingDelivery.Epp || '',
          tipoEntrega: editingDelivery.Tipo_Entrega || CATALOGO_TIPO_ENTREGA[0],
          costo: Number(editingDelivery.Costo) || 0,
          cantidad: 1,
        },
      ]);
      setEstado(
        (editingDelivery.Estado === 'Pendiente de Firma' || editingDelivery.Estado === 'Borrador')
          ? editingDelivery.Estado
          : 'Entregado y Firmado'
      );
      setFotoEntrega(editingDelivery.Foto_Entrega || '');
      setFirmaTrabajador(editingDelivery.Firma_Trabajador || '');
      setResponsableSST(editingDelivery.Responsable_SST || user?.displayName || 'Responsable SST');
      setFirmaSST(editingDelivery.Firma_SST || '');
      setObservaciones(editingDelivery.observaciones || '');

      const found = availableWorkers.find(
        (w) => String(w.cedula).trim() === String(editingDelivery.Cédula).trim()
      );
      setMatchedWorker(found || null);
    } else {
      // New delivery auto generation: format matching Drive sheet (e.g. 15gh86)
      const randomPrefix = Math.floor(10 + Math.random() * 90);
      const randomChars = 'gh';
      const randomSuffix = Math.floor(100 + Math.random() * 900);
      const generatedId = `${randomPrefix}${randomChars}${randomSuffix}`;

      const todayStr = new Date().toISOString().split('T')[0];
      setIdEpp(generatedId);
      setFecha(todayStr);
      setAnio(getAnioFecha(todayStr));
      setMes(getMesNumero(todayStr));
      setSede(scopedSiteId || 'MG-HA');
      setCedula('');
      setNombre('');
      setLabor(CATALOGO_LABORES[0] || 'MIPE');
      setArea(CATALOGO_AREAS[0] || 'MIPE');
      setSupervisor('');
      setEppItems([createEmptyEppDraft()]);

      setEstado('Entregado y Firmado');
      setFotoEntrega('');
      setFirmaTrabajador('');
      const initSedeCode = storageService
        .resolveEmergencySedeCode(scopedSiteId || 'MG-HA')
        .toUpperCase();
      const initList = storageService.getSSTResponsablesBySede(initSedeCode);
      const userMatched = initList.find(
        (r) => normalizeSearch(r.nombre) === normalizeSearch(user?.displayName || '')
      );
      setResponsableSST(userMatched ? userMatched.nombre : '');
      setFirmaSST('');
      setObservaciones('');
      setMatchedWorker(null);
    }
    setIsSupervisorOpen(false);
    setOpenEppUid(null);
    setIsManagingResponsables(false);
    setNewResponsableName('');
    setResponsableManagerError(null);
    setError(null);
  }, [editingDelivery, isOpen]);

  const handleAddResponsableSST = () => {
    const res = storageService.addSSTResponsable(effectiveFormSede, newResponsableName, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Responsable SST',
    });
    if (!res.added || !res.item) {
      setResponsableManagerError(res.error || 'No se pudo agregar el responsable SST.');
      return;
    }
    setAllSSTResponsables(storageService.getSSTResponsables());
    setResponsableSST(res.item.nombre);
    setNewResponsableName('');
    setResponsableManagerError(null);
  };

  const handleDeleteResponsableSST = (item: SSTResponsableItem) => {
    storageService.deleteSSTResponsable(item.id, {
      email: user?.email || 'sst@mgconsultores.com',
      name: user?.displayName || 'Responsable SST',
    });
    setAllSSTResponsables(storageService.getSSTResponsables());
    if (normalizeSearch(responsableSST) === normalizeSearch(item.nombre)) {
      setResponsableSST('');
    }
    setResponsableManagerError(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('La foto de entrega no debe superar los 10 MB.');
      return;
    }

    try {
      const compressed = await compressImageFile(file, 960, 0.72);
      setFotoEntrega(compressed);
      setError(null);
    } catch {
      setError('No se pudo procesar la foto seleccionada.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const effectiveSede = !isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId : sede;

    if (!fecha.trim()) {
      showValidationError('Por favor seleccione la fecha de entrega (2. Fecha).');
      return;
    }

    if (!effectiveSede.trim()) {
      showValidationError('Por favor seleccione la sede (5. Sede).');
      return;
    }

    if (!cedula.trim()) {
      showValidationError('Por favor ingrese la cédula del trabajador (6. Cédula).');
      return;
    }

    if (!nombre.trim()) {
      showValidationError('Por favor ingrese el nombre del trabajador (7. Nombre del Trabajador).');
      return;
    }

    if (!isAdmin && userSiteId && userSiteId !== 'TODAS') {
      const otherSiteWorker = workers.find(
        (w) =>
          String(w.cedula).trim() === cedula.trim() &&
          String(w.sedeId || '').trim().toUpperCase() !== userSiteId.trim().toUpperCase()
      );
      if (otherSiteWorker) {
        showValidationError(
          `El trabajador con cédula ${cedula.trim()} pertenece a la sede ${otherSiteWorker.sedeId}. Solo puedes registrar personal de la sede ${userSiteId}.`
        );
        return;
      }
    }

    if (!labor.trim()) {
      showValidationError('Por favor seleccione o ingrese la labor (8. Labor).');
      return;
    }

    if (!area.trim()) {
      showValidationError('Por favor seleccione el área (9. Area).');
      return;
    }

    if (!supervisor.trim()) {
      showValidationError('Por favor busque y seleccione el supervisor a cargo (10. Supervisor a Cargo).');
      return;
    }

    if (eppItems.length === 0) {
      showValidationError('Por favor agregue al menos un elemento EPP para entregar.');
      return;
    }

    for (let idx = 0; idx < eppItems.length; idx++) {
      const item = eppItems[idx];
      if (!item.codigoEpp.trim() || !item.epp.trim()) {
        showValidationError(
          `En el EPP #${idx + 1}, busque y seleccione un código EPP válido de la hoja Epp´s (11. Código Epp).`
        );
        return;
      }
      if (item.costo === null || item.costo === undefined || isNaN(Number(item.costo))) {
        showValidationError(`El costo del EPP #${idx + 1} es obligatorio (14. Costo).`);
        return;
      }
      if (!item.tipoEntrega.trim()) {
        showValidationError(
          `Por favor seleccione el tipo de entrega para el EPP #${idx + 1} (13. Tipo_Entrega).`
        );
        return;
      }
    }

    if (!fotoEntrega.trim()) {
      showValidationError('Por favor adjunte o tome la fotografía de entrega (16. Foto_Entrega).');
      return;
    }

    if (!responsableSST.trim()) {
      showValidationError('Por favor seleccione el responsable SST (18. Responsable SST).');
      return;
    }

    if (!firmaTrabajador.trim()) {
      showValidationError('Por favor capture la firma digital del trabajador (17. Firma_Trabajador).');
      return;
    }

    if (!firmaSST.trim()) {
      showValidationError('Por favor capture la firma digital del responsable SST (19. Firma SST).');
      return;
    }

    const nowIso = new Date().toISOString();
    const baseTimestamp = Date.now();
    const baseIdEpp = idEpp.trim() || `EPP-${baseTimestamp}`;

    if (editingDelivery) {
      const item = eppItems[0];
      const record: EntregaEPPMGRecord = {
        id: editingDelivery.id || `epp-${baseTimestamp}`,
        Id_Epp: baseIdEpp,
        Fecha: fecha,
        Año: anio,
        Mes: mes,
        Sede: effectiveSede,
        Cédula: cedula.trim(),
        Nombre: nombre.trim(),
        Labor: labor.trim(),
        Area: area.trim(),
        Supervisor: supervisor.trim(),
        Código_Epp: item.codigoEpp.split(' - ')[0].trim(),
        Epp: item.epp.trim(),
        Tipo_Entrega: item.tipoEntrega.trim(),
        Costo: Number(item.costo) || 0,
        Estado: estado,
        Foto_Entrega: fotoEntrega,
        Firma_Trabajador: firmaTrabajador,
        Responsable_SST: responsableSST.trim(),
        Firma_SST: firmaSST,
        observaciones: observaciones.trim(),
        createdAt: editingDelivery.createdAt || nowIso,
        updatedAt: nowIso,
        createdBy: editingDelivery.createdBy || user?.email || 'sst@mgconsultores.com',
      };
      onSave(record);
      return;
    }

    // Expand multiple EPP items (and quantities > 1) into official 19-column records
    const expandedRecords: EntregaEPPMGRecord[] = [];
    let unitSeq = 0;

    eppItems.forEach((item) => {
      const qty = Math.max(1, Math.min(20, Number(item.cantidad) || 1));
      const cleanCodigoEpp = item.codigoEpp.split(' - ')[0].trim();
      const cleanEpp = item.epp.trim();

      for (let q = 0; q < qty; q++) {
        unitSeq += 1;
        const suffix = totalUnitsCount > 1 ? `-${unitSeq}` : '';
        expandedRecords.push({
          id: `epp-${baseTimestamp}-${unitSeq}`,
          Id_Epp: `${baseIdEpp}${suffix}`,
          Fecha: fecha,
          Año: anio,
          Mes: mes,
          Sede: effectiveSede,
          Cédula: cedula.trim(),
          Nombre: nombre.trim(),
          Labor: labor.trim(),
          Area: area.trim(),
          Supervisor: supervisor.trim(),
          Código_Epp: cleanCodigoEpp,
          Epp: cleanEpp,
          Tipo_Entrega: item.tipoEntrega.trim(),
          Costo: Number(item.costo) || 0,
          Estado: estado,
          Foto_Entrega: fotoEntrega,
          Firma_Trabajador: firmaTrabajador,
          Responsable_SST: responsableSST.trim(),
          Firma_SST: firmaSST,
          observaciones: observaciones.trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: user?.email || 'sst@mgconsultores.com',
        });
      }
    });

    onSave(expandedRecords.length === 1 ? expandedRecords[0] : expandedRecords);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-[#0A2958] via-[#0d346e] to-[#0A2958] text-white p-5 flex items-start justify-between border-b-2 border-[#E60000]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Shield className="w-6 h-6 text-[#E60000]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#E60000] bg-white px-2.5 py-0.5 rounded-full shadow-xs">
                  Hoja: Entrega Epp´s MG
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white mt-1">
                {editingDelivery ? 'Editar Registro: Entrega Epp´s MG' : 'Formulario Oficial: Entrega Epp´s MG'}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-6 max-h-[calc(88vh-140px)] overflow-y-auto text-xs">
          
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2.5 text-xs text-red-700 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span className="font-semibold">{error}</span>
            </div>
          )}

          {/* Bloque 1: Fecha y Sede -> Id_Epp no se muestra en el formulario por requerimiento */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0A2958] uppercase tracking-wide flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#E60000]" />
                1. Datos de Fecha y Sede
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 2. Fecha */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  2. Fecha *
                </label>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => handleFechaChange(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  required
                />
              </div>

              {/* 5. Sede (Traída del Maestro de acuerdo a la cédula ingresada) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  <span>5. Sede *</span>
                </label>
                <select
                  value={sede}
                  onChange={(e) => setSede(e.target.value)}
                  disabled={!isAdmin && Boolean(userSiteId && userSiteId !== 'TODAS')}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958] disabled:bg-slate-100 disabled:text-slate-600"
                  required
                >
                  {availableSedes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSedeShort(s.id)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Bloque 2: Trabajador Receptor (Cédula, Nombre, Labor, Area, Supervisor) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0A2958] uppercase tracking-wide flex items-center gap-2">
                <User className="w-4 h-4 text-[#E60000]" />
                2. Datos del Trabajador
              </h3>
              <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                Campos 6 al 10
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-1">
              {/* 6. Cédula con búsqueda automática en hoja Maestro */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  <span>6. Cédula *</span>
                </label>
                <input
                  type="text"
                  list="cedulas-maestro-list"
                  value={cedula}
                  onChange={(e) => handleCedulaLookup(e.target.value)}
                  onBlur={(e) => handleCedulaLookup(e.target.value)}
                  placeholder="Ingrese cédula..."
                  className="w-full px-2.5 py-2 font-mono font-bold bg-white border border-slate-300 rounded-lg text-[#0A2958] focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  required
                />
                <datalist id="cedulas-maestro-list">
                  {availableWorkers.map((w) => (
                    <option key={w.cedula} value={w.cedula}>
                      {w.nombre} ({w.sedeId} - {w.puesto})
                    </option>
                  ))}
                </datalist>

                {matchedWorker && (
                  <div className="text-[10px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>Datos y Sede ({matchedWorker.sedeId}) vinculados</span>
                  </div>
                )}
              </div>

              {/* 7. Nombre (Traído automáticamente de Maestro) */}
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  <span>7. Nombre del Trabajador *</span>
                </label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Nombre completo del trabajador..."
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  required
                />
              </div>

              {/* 8. Labor (Opciones de la hoja Labores o nueva ingresada en caso de no estar en la lista) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">8. Labor *</label>
                  {isCustomLabor ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomLabor(false);
                        setLabor(laboresCatalog[0] || CATALOGO_LABORES[0]);
                      }}
                      className="text-[9px] text-blue-700 hover:underline font-bold"
                    >
                      ← Ver lista
                    </button>
                  ) : (
                    <span className="text-[9px] text-slate-500 font-semibold">Hoja Labores</span>
                  )}
                </div>

                {isCustomLabor ? (
                  <div>
                    <input
                      type="text"
                      list="labores-maestro-list"
                      value={labor}
                      onChange={(e) => setLabor(e.target.value.toUpperCase())}
                      placeholder="Escriba nueva labor..."
                      className="w-full px-2.5 py-2 bg-white border border-blue-400 rounded-lg text-slate-800 font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      required
                    />
                    <datalist id="labores-maestro-list">
                      {laboresCatalog.map((lab) => (
                        <option key={lab} value={lab} />
                      ))}
                    </datalist>
                  </div>
                ) : (
                  <select
                    value={laboresCatalog.includes(labor) ? labor : '__OTRA__'}
                    onChange={(e) => {
                      if (e.target.value === '__OTRA__') {
                        setIsCustomLabor(true);
                        setLabor('');
                      } else {
                        setLabor(e.target.value);
                      }
                    }}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    required
                  >
                    {laboresCatalog.map((lab) => (
                      <option key={lab} value={lab}>
                        {lab}
                      </option>
                    ))}
                    <option value="__OTRA__" className="text-blue-700 font-bold">
                      ➕ Ingresar nueva labor...
                    </option>
                  </select>
                )}
              </div>

              {/* 9. Area (Opciones de la hoja Area del archivo Entrega Epp´s MG) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  <span>9. Area *</span>
                </label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  required
                >
                  {areasCatalog.map((ar) => (
                    <option key={ar} value={ar}>
                      {ar}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 10. Supervisor (Listado del Maestro con Cargo = Supervisor + cuadro de búsqueda) */}
            <div className="pt-1 relative" ref={supervisorContainerRef}>
              <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span>10. Supervisor a Cargo *</span>
                <span className="text-[9px] text-emerald-700 font-bold">
                  {scopedSiteId
                    ? `Supervisores ${scopedSiteId} (${supervisoresMaestro.length})`
                    : `Maestro Cargo: Supervisor (${supervisoresMaestro.length})`}
                </span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={supervisor}
                  onFocus={() => setIsSupervisorOpen(true)}
                  onChange={(e) => {
                    setSupervisor(e.target.value);
                    setIsSupervisorOpen(true);
                  }}
                  placeholder="Buscar supervisor en el Maestro..."
                  className="w-full pl-9 pr-14 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  autoComplete="off"
                  required
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {supervisor && (
                    <button
                      type="button"
                      onClick={() => {
                        setSupervisor('');
                        setIsSupervisorOpen(true);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded"
                      title="Limpiar supervisor"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsSupervisorOpen((prev) => !prev)}
                    className="p-1 text-slate-400 hover:text-[#0A2958] rounded"
                    title="Mostrar lista de supervisores"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isSupervisorOpen && (
                <div className="absolute left-0 right-0 z-30 mt-1 bg-white border border-slate-300 rounded-xl shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredSupervisores.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500">
                      No se encontraron supervisores que coincidan con "{supervisor}".
                    </div>
                  ) : (
                    filteredSupervisores.map((sup) => (
                      <button
                        key={sup}
                        type="button"
                        onClick={() => {
                          setSupervisor(sup);
                          setIsSupervisorOpen(false);
                          setError(null);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center justify-between hover:bg-blue-50 transition-colors ${
                          supervisor.toUpperCase() === sup.toUpperCase()
                            ? 'bg-blue-50/80 text-[#0A2958] font-bold'
                            : 'text-slate-700'
                        }`}
                      >
                        <span>{sup}</span>
                        <span className="text-[10px] text-emerald-700 font-medium">SUPERVISOR</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bloque 3: Elementos EPP, Costo y Tipo de Entrega (Soporta 1 o más EPPs) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3" ref={eppContainerRef}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0A2958] uppercase tracking-wide flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#E60000]" />
                3. Elementos EPP a Entregar, Costo y Tipo de Entrega
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                  Tarifas Oficiales Hoja Epp´s
                </span>
                {!editingDelivery && (
                  <button
                    type="button"
                    onClick={handleAddEppItem}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A2958] hover:bg-[#123970] px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-colors cursor-pointer"
                  >
                    <span>+ Agregar otro EPP</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {eppItems.map((item, idx) => {
                const filteredEpps = getFilteredEppsForQuery(item.eppSearch);
                const isThisOpen = openEppUid === item.uid;
                const rowSubtotal = (Number(item.costo) || 0) * Math.max(1, Number(item.cantidad) || 1);

                return (
                  <div
                    key={item.uid}
                    data-epp-picker
                    className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-[11px] font-black text-[#0A2958]">
                        EPP #{idx + 1}
                        {item.epp ? ` — ${item.epp}` : ''}
                      </span>
                      {!editingDelivery && eppItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEppItem(item.uid)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                          title="Quitar este EPP"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Quitar</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3">
                      {/* 11. Código Epp */}
                      <div className="md:col-span-4 relative">
                        <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                          <span>11. Código Epp *</span>
                          <span className="text-[9px] text-blue-700 font-bold">Buscar Código o EPP</span>
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={item.eppSearch}
                            onFocus={() => setOpenEppUid(item.uid)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setOpenEppUid(item.uid);
                              const exactMatch =
                                eppCatalog.find(
                                  (c) => c.codigoEpp.toUpperCase() === val.trim().toUpperCase()
                                ) ||
                                CATALOGO_EPPS.find(
                                  (c) => c.codigoEpp.toUpperCase() === val.trim().toUpperCase()
                                );
                              setEppItems((prev) =>
                                prev.map((row) => {
                                  if (row.uid !== item.uid) return row;
                                  if (exactMatch) {
                                    return {
                                      ...row,
                                      eppSearch: val,
                                      codigoEpp: exactMatch.codigoEpp,
                                      epp: exactMatch.epp,
                                      costo: exactMatch.costo,
                                    };
                                  }
                                  return {
                                    ...row,
                                    eppSearch: val,
                                    codigoEpp: '',
                                    epp: '',
                                    costo: 0,
                                  };
                                })
                              );
                            }}
                            placeholder="Buscar código o nombre de EPP..."
                            className="w-full pl-9 pr-14 py-2 bg-white border border-slate-300 rounded-lg text-[#0A2958] font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                            autoComplete="off"
                            required
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {item.eppSearch && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEppItems((prev) =>
                                    prev.map((row) =>
                                      row.uid === item.uid
                                        ? { ...row, eppSearch: '', codigoEpp: '', epp: '', costo: 0 }
                                        : row
                                    )
                                  );
                                  setOpenEppUid(item.uid);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded"
                                title="Limpiar código EPP"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setOpenEppUid((prev) => (prev === item.uid ? null : item.uid))
                              }
                              className="p-1 text-slate-400 hover:text-[#0A2958] rounded"
                              title="Mostrar catálogo de EPP"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isThisOpen && (
                          <div className="absolute left-0 right-0 md:w-[440px] z-30 mt-1 bg-white border border-slate-300 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                            {filteredEpps.length === 0 ? (
                              <div className="px-3 py-2.5 text-xs text-slate-500">
                                No hay EPP que coincidan con "{item.eppSearch}".
                              </div>
                            ) : (
                              filteredEpps.map((cat) => (
                                <button
                                  key={cat.codigoEpp}
                                  type="button"
                                  onClick={() => {
                                    handleEppCodeChange(item.uid, cat.codigoEpp);
                                    setOpenEppUid(null);
                                    setError(null);
                                  }}
                                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-blue-50 transition-colors ${
                                    item.codigoEpp === cat.codigoEpp ? 'bg-blue-50/80' : ''
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="inline-block font-mono font-bold text-[#0A2958] bg-slate-100 px-1.5 py-0.5 rounded mr-2">
                                      {cat.codigoEpp}
                                    </span>
                                    <span className="font-semibold text-slate-700 break-words">
                                      {cat.epp}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-emerald-700 shrink-0">
                                    {formatCOP(cat.costo)}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {/* 12. Epp */}
                      <div className="md:col-span-5">
                        <label className="block font-bold text-slate-700 mb-1">
                          <span>12. Descripción Epp *</span>
                        </label>
                        <input
                          type="text"
                          value={item.epp}
                          readOnly
                          required
                          className="w-full px-2.5 py-2 bg-slate-100 border border-slate-300 rounded-lg text-slate-800 font-semibold cursor-not-allowed"
                        />
                      </div>

                      {/* 14. Costo Unitario */}
                      <div className="md:col-span-3">
                        <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                          <span>14. Costo Unit. *</span>
                          <span className="text-[9px] text-emerald-700 font-bold">Hoja Epp´s</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                            <DollarSign className="w-4 h-4 text-emerald-600" />
                          </div>
                          <input
                            type="number"
                            value={item.costo}
                            readOnly
                            className="w-full pl-8 pr-3 py-2 font-mono font-bold text-[#0A2958] bg-emerald-50/60 border border-emerald-300 rounded-lg cursor-not-allowed"
                            required
                          />
                        </div>
                      </div>

                      {/* 13. Tipo_Entrega */}
                      <div className={editingDelivery ? 'md:col-span-12' : 'md:col-span-8'}>
                        <label className="block font-bold text-slate-700 mb-1">
                          <span>13. Tipo_Entrega *</span>
                        </label>
                        <select
                          value={item.tipoEntrega}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEppItems((prev) =>
                              prev.map((row) =>
                                row.uid === item.uid ? { ...row, tipoEntrega: val } : row
                              )
                            );
                          }}
                          className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                          required
                        >
                          {tiposEntregaCatalog.map((tipo) => (
                            <option key={tipo} value={tipo}>
                              {tipo}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Cantidad (solo al crear entrega nueva) */}
                      {!editingDelivery && (
                        <div className="md:col-span-4">
                          <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                            <span>Cantidad</span>
                            <span className="text-[10px] text-emerald-700 font-bold">
                              Subtotal: {formatCOP(rowSubtotal)}
                            </span>
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={item.cantidad}
                            onChange={(e) => {
                              const val = Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1));
                              setEppItems((prev) =>
                                prev.map((row) =>
                                  row.uid === item.uid ? { ...row, cantidad: val } : row
                                )
                              );
                            }}
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-[#0A2958] font-bold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {!editingDelivery && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAddEppItem}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#0A2958] bg-white hover:bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#0A2958] transition-colors cursor-pointer"
                >
                  <span>+ Agregar otro EPP a esta entrega</span>
                </button>
                <div className="flex items-center gap-3 text-xs bg-white px-3.5 py-2 rounded-xl border border-slate-200">
                  <span className="text-slate-600">
                    Unidades totales: <strong className="text-[#0A2958]">{totalUnitsCount}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-slate-600">
                    Costo total:{' '}
                    <strong className="font-mono text-emerald-700">
                      {formatCOP(totalDeliveryCost)}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Bloque 4: Foto de Entrega (Campo 16) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0A2958] uppercase tracking-wide flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#E60000]" />
                4. Evidencia Fotográfica (16. Foto_Entrega) <span className="text-[#E60000]">*</span>
              </h3>
              <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                Campo 16 (Obligatorio)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div>
                <p className="text-slate-600 mb-2 leading-relaxed">
                  Adjunte la fotografía del trabajador con el elemento de protección personal puesto o entregado a satisfacción.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>Seleccionar Foto / Tomar Captura</span>
                  </button>
                  {fotoEntrega && (
                    <button
                      type="button"
                      onClick={() => setFotoEntrega('')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Eliminar foto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar</span>
                    </button>
                  )}
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>

              {/* Photo Preview Thumbnail */}
              <div className="flex justify-center md:justify-end">
                {fotoEntrega ? (
                  <div className="relative group rounded-xl overflow-hidden border-2 border-slate-300 max-h-36 shadow-md">
                    <img
                      src={fotoEntrega}
                      alt="Foto Entrega"
                      className="w-full h-36 object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="text-[10px] text-white font-bold bg-black/60 px-2 py-1 rounded">
                        Foto_Entrega Cargada
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-xs h-28 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center text-slate-400 bg-white">
                    <Camera className="w-6 h-6 mb-1 opacity-60" />
                    <span className="text-[10px]">Sin evidencia fotográfica</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bloque 5: Firmas y Responsables (Campos 17, 18, 19) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0A2958] uppercase tracking-wide flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#E60000]" />
                5. Aprobaciones y Firmas Digitales (Campos 17, 18, 19)
              </h3>
              <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                Campos 17 al 19
              </span>
            </div>

            {/* 18. Responsable SST (según sede, con agregar/eliminar) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block font-bold text-slate-700">
                  18. Responsable SST (Quien Realiza la Entrega) *
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-[#0A2958] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                    Sede: {effectiveFormSede} ({responsablesForSede.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManagingResponsables((prev) => !prev);
                      setResponsableManagerError(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      isManagingResponsables
                        ? 'bg-[#0A2958] text-white border-[#0A2958]'
                        : 'bg-white text-[#0A2958] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isManagingResponsables ? 'Cerrar gestión' : 'Agregar / Eliminar'}</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <select
                  value={responsableSST}
                  onChange={(e) => setResponsableSST(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                  required
                >
                  <option value="">
                    {responsablesForSede.length > 0
                      ? `Seleccionar responsable SST (${effectiveFormSede})...`
                      : `Sin responsables registrados en ${effectiveFormSede} — usa "Agregar / Eliminar"`}
                  </option>
                  {responsableSST.trim() &&
                    !responsablesForSede.some(
                      (r) => normalizeSearch(r.nombre) === normalizeSearch(responsableSST)
                    ) && (
                      <option value={responsableSST}>
                        {responsableSST} (Registro guardado)
                      </option>
                    )}
                  {responsablesForSede.map((resp) => (
                    <option key={resp.id} value={resp.nombre}>
                      {resp.nombre}
                    </option>
                  ))}
                </select>
              </div>

              {isManagingResponsables && (
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#0A2958] uppercase tracking-wide">
                      Gestionar Responsables SST — {effectiveFormSede}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Se muestran únicamente los de esta sede
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newResponsableName}
                      onChange={(e) => {
                        setNewResponsableName(e.target.value);
                        if (responsableManagerError) setResponsableManagerError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddResponsableSST();
                        }
                      }}
                      placeholder={`Nuevo responsable SST para ${effectiveFormSede}...`}
                      className="flex-1 px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0A2958] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddResponsableSST}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#0A2958] hover:bg-[#123e80] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>

                  {responsableManagerError && (
                    <p className="text-[11px] font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{responsableManagerError}</span>
                    </p>
                  )}

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                    {responsablesForSede.length === 0 ? (
                      <div className="px-3 py-3 text-center text-[11px] text-slate-500">
                        No hay responsables SST registrados para la sede {effectiveFormSede}.
                      </div>
                    ) : (
                      responsablesForSede.map((item) => {
                        const isSelected =
                          normalizeSearch(responsableSST) === normalizeSearch(item.nombre);
                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setResponsableSST(item.nombre)}
                              className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer"
                            >
                              <span
                                className={`truncate font-semibold ${
                                  isSelected ? 'text-[#0A2958]' : 'text-slate-700'
                                }`}
                              >
                                {item.nombre}
                              </span>
                              {isSelected && (
                                <span className="text-[10px] font-bold text-[#0A2958] bg-white border border-blue-200 px-1.5 py-0.5 rounded shrink-0">
                                  Seleccionado
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteResponsableSST(item)}
                              title={`Eliminar a ${item.nombre}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 rounded-md text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Eliminar</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Dual Signature Pads */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* 17. Firma_Trabajador */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                <SignaturePad
                  key={`firma-trab-${editingDelivery?.id || 'new'}-${isOpen}`}
                  label="17. Firma_Trabajador (Receptor Conforme)"
                  sublabel={`Firma digital de: ${nombre || 'Trabajador seleccionado'}`}
                  value={firmaTrabajador}
                  onChange={setFirmaTrabajador}
                  required
                />
              </div>

              {/* 19. Firma SST */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                <SignaturePad
                  key={`firma-sst-${editingDelivery?.id || 'new'}-${isOpen}`}
                  label="19. Firma SST (Certificación Oficial)"
                  sublabel={`Firma digital de: ${responsableSST || 'Líder SST'}`}
                  value={firmaSST}
                  onChange={setFirmaSST}
                  required
                />
              </div>
            </div>

            {/* Observaciones complementarias */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Observaciones Complementarias
              </label>
              <textarea
                rows={2}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Detalles sobre inspección previa, talla especial, entrega en campo o recomendación de uso..."
                className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
              />
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-[#E60000] to-[#b30000] hover:from-[#c40000] hover:to-[#990000] text-white rounded-xl font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-white" />
              <span>
                {!editingDelivery && totalUnitsCount > 1
                  ? `Guardar ${totalUnitsCount} registros`
                  : 'Guardar registro'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
