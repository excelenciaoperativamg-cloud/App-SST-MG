import React, { useState, useEffect, useMemo } from 'react';
import { formatSedeShort } from '../../config/constants';
import {
  Camera,
  Flame,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Building2,
  Calendar,
  AlertTriangle,
  UserCheck,
  UserPlus,
  Plus,
  X,
  Save,
  Upload,
} from 'lucide-react';
import {
  EmergencySheetData,
  EmergencySheetRow,
  EmergencyResponsableSST,
} from '../../types/emergency';
import { useAuth } from '../../context/AuthContext';
import { useSST } from '../../context/SSTContext';
import { storageService } from '../../services/storageService';
import { googleDriveService } from '../../services/googleDriveService';
import { offlineSyncService } from '../../services/offlineSyncService';
import { CATALOGO_AREAS, getAnioFecha, getMesEspanol } from '../../types/epp';
import { SignaturePad } from '../common/SignaturePad';
import {
  normalizeEmergencyHeader,
  isEmergencyIdHeader,
  isYearOrMonthHeader,
  isExtintoresSheetName,
  isPuntoEncuentroSheetName,
  isSalidaEmergenciaSheetName,
  isBotiquinAlturasSheetName,
  getBotiquinAlturasRequiredUnits,
  isBotiquinCasinoPorteriaSheetName,
  isBotiquinMipeMirfeSheetName,
  isAlarmasEmergenciaSheetName,
  isYesNoCambioHeader,
  isMandatoryPhotoHeader,
  isPrimaryInspectionDateHeader,
  isFechaRecargaHeader,
  isFechaProximaRecargaHeader,
  isEmergencyDateHeader,
  isEvaluationHeader,
  isWorkerCedulaHeader,
  isCompliancePercentageHeader,
  calculateComplianceStats,
  resolveLinkedEvaluationHeaderForImage,
  normalizeCumpleValue,
  isNoCumpleValue,
  addOneYearISO,
  getExtintorRechargeAlert,
} from '../../utils/emergencyHelpers';

interface EmergencySheetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheet: EmergencySheetData | null;
  rowToEdit?: EmergencySheetRow | null;
  onSaved?: (message: string, statusType?: 'success' | 'error') => void;
}

const compressImageDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        const maxSide = 1200;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
};

const generateRowId = (sheetName: string): string => {
  const prefix =
    normalizeEmergencyHeader(sheetName)
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'EMG';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tail = Date.now().toString().slice(-4);
  return `${prefix}-${tail}${rand}`;
};

type EmergencyFieldKind =
  | 'signature'
  | 'image'
  | 'textarea'
  | 'sede'
  | 'date'
  | 'cedula'
  | 'supervisor'
  | 'area'
  | 'id'
  | 'evaluation'
  | 'yesno'
  | 'compliance'
  | 'text';

const resolveFieldKind = (
  header: string,
  idx: number,
  suggestions?: string[]
): EmergencyFieldKind => {
  const n = normalizeEmergencyHeader(header);
  if (n.includes('firma')) return 'signature';
  if (n.includes('foto') || n.includes('imagen') || n.includes('evidencia')) return 'image';
  if (isYesNoCambioHeader(header)) return 'yesno';
  if (
    n.includes('observacion') ||
    n.includes('hallazgo') ||
    n.includes('accion') ||
    n.includes('comentario') ||
    n.includes('recomendacion') ||
    n.includes('novedad') ||
    n.includes('supera el rango') ||
    n.includes('tiene mas unidades') ||
    n.includes('ausencia de elementos')
  ) {
    return 'textarea';
  }
  if (isCompliancePercentageHeader(header)) {
    return 'compliance';
  }
  if (n.includes('sede')) return 'sede';
  if (isEmergencyDateHeader(header)) {
    return 'date';
  }
  if (isWorkerCedulaHeader(header)) {
    return 'cedula';
  }
  if (n.includes('supervisor')) return 'supervisor';
  if (n === 'area' || n.includes('area')) return 'area';
  if (idx === 0 && (n.startsWith('id') || n.includes('codigo') || n.includes('consecutivo'))) {
    return 'id';
  }
  if (isEvaluationHeader(header, suggestions)) {
    return 'evaluation';
  }
  return 'text';
};

export const EmergencySheetFormModal: React.FC<EmergencySheetFormModalProps> = ({
  isOpen,
  onClose,
  sheet,
  rowToEdit,
  onSaved,
}) => {
  const { user, activeSiteId } = useAuth();
  const { workers } = useSST();
  const sedes = useMemo(() => storageService.getSedes(), []);

  const [values, setValues] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const loadFallbackResponsables = (): EmergencyResponsableSST[] => {
    const fromDrive = storageService.getEmergencyResponsables();
    if (fromDrive.length > 0) return fromDrive;
    return storageService.getSSTResponsables().map((item) => ({
      nombre: item.nombre,
      sedeId: item.sedeId,
      cargo: 'Responsable SST',
    }));
  };

  const [allResponsablesSST, setAllResponsablesSST] = useState<EmergencyResponsableSST[]>(() =>
    loadFallbackResponsables()
  );
  const [isManagingResponsables, setIsManagingResponsables] = useState(false);
  const [newResponsableName, setNewResponsableName] = useState('');
  const [responsableManagerError, setResponsableManagerError] = useState<string | null>(null);

  useEffect(() => {
    const refreshResp = () => {
      setAllResponsablesSST(loadFallbackResponsables());
    };
    refreshResp();
    window.addEventListener('mg-sst-data-change', refreshResp);
    return () => window.removeEventListener('mg-sst-data-change', refreshResp);
  }, [isOpen]);

  const isAdmin = user?.role === 'admin';
  const userSiteId = user?.siteId || '';
  const scopedSiteId =
    !isAdmin && userSiteId && userSiteId !== 'TODAS'
      ? userSiteId.trim()
      : activeSiteId && activeSiteId !== 'TODAS'
      ? activeSiteId.trim()
      : '';

  const availableSedes = useMemo(() => {
    if (!scopedSiteId) return sedes;
    const filtered = sedes.filter(
      (s) => s.id.toUpperCase() === scopedSiteId.toUpperCase()
    );
    return filtered.length > 0 ? filtered : sedes;
  }, [sedes, scopedSiteId]);

  const resolveSedeCode = (rawVal: string): string => {
    const raw = String(rawVal || '').trim();
    if (!raw) return '';
    const upper = raw.toUpperCase();
    const matched = sedes.find(
      (s) =>
        s.id.toUpperCase() === upper ||
        s.codigo.toUpperCase() === upper ||
        upper.startsWith(s.codigo.toUpperCase() + ' ') ||
        upper.startsWith(s.codigo.toUpperCase() + '—') ||
        upper.startsWith(s.codigo.toUpperCase() + '-') ||
        s.nombre.toUpperCase() === upper
    );
    return matched ? matched.id : raw;
  };

  const defaultSede = useMemo(() => {
    if (scopedSiteId) return scopedSiteId;
    return sedes[0]?.id || 'MG-MG';
  }, [scopedSiteId, sedes]);

  const sedeHeaderName = useMemo(() => {
    if (!sheet) return '';
    return sheet.headers.find((h) => normalizeEmergencyHeader(h).includes('sede')) || '';
  }, [sheet]);

  const isExtintorSheet = useMemo(
    () => (sheet ? isExtintoresSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isPuntoEncuentroSheet = useMemo(
    () => (sheet ? isPuntoEncuentroSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isSalidaEmergenciaSheet = useMemo(
    () => (sheet ? isSalidaEmergenciaSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isBotiquinAlturasSheet = useMemo(
    () => (sheet ? isBotiquinAlturasSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isBotiquinCasinoPorteriaSheet = useMemo(
    () => (sheet ? isBotiquinCasinoPorteriaSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isBotiquinMipeMirfeSheet = useMemo(
    () => (sheet ? isBotiquinMipeMirfeSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const isAlarmasEmergenciaSheet = useMemo(
    () => (sheet ? isAlarmasEmergenciaSheetName(sheet.sheetName) : false),
    [sheet]
  );

  const formatFieldLabel = (rawHeader: string): string => {
    const trimmed = String(rawHeader || '').trim();
    if (!trimmed) return '';
    // Convert ALL-CAPS sheet headers (e.g. Punto de Encuentro, Salida Emergencias) to sentence case like Extintores
    const lettersOnly = trimmed.replace(/[^a-zA-ZÁÉÍÓÚÜÑáéíóúüñ]/g, '');
    const isAllUpper =
      lettersOnly.length > 0 && lettersOnly === lettersOnly.toUpperCase();
    if (!isAllUpper) return trimmed;

    const spaced = trimmed.replace(/(\d+\.)([A-Za-zÁÉÍÓÚÜÑ])/, '$1 $2').toLowerCase();
    const firstLetterIdx = spaced.search(/[a-záéíóúüñ]/);
    if (firstLetterIdx === -1) return spaced;
    return (
      spaced.slice(0, firstLetterIdx) +
      spaced.charAt(firstLetterIdx).toUpperCase() +
      spaced.slice(firstLetterIdx + 1)
    );
  };

  const isAlwaysVisiblePhotoHeader = (header: string): boolean => {
    const n = normalizeEmergencyHeader(header);
    if (isMandatoryPhotoHeader(header)) return true;
    if (isSalidaEmergenciaSheet) return false;
    if (/^\d+\s*\.?\s*(foto|fotografia|imagen)/.test(n)) return true;
    if (
      (isPuntoEncuentroSheet ||
        isBotiquinAlturasSheet ||
        isBotiquinCasinoPorteriaSheet ||
        isBotiquinMipeMirfeSheet ||
        isAlarmasEmergenciaSheet) &&
      !n.includes('no cumple')
    ) {
      return true;
    }
    return false;
  };

  const isResponsableInspeccionHeader = (header: string): boolean => {
    const n = normalizeEmergencyHeader(header);
    return !n.includes('firma') && (n.includes('responsable') || n.includes('inspector'));
  };

  const getResponsablesForSede = (targetSede: string): EmergencyResponsableSST[] => {
    const resolvedTarget = storageService.resolveEmergencySedeCode(targetSede).toUpperCase();
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return allResponsablesSST;
    }
    return allResponsablesSST.filter((item) => {
      const itemSede = storageService
        .resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '')
        .toUpperCase();
      return itemSede === resolvedTarget || itemSede === 'TODAS' || !itemSede;
    });
  };

  const fechaRecargaHeader = useMemo(() => {
    if (!sheet) return '';
    return sheet.headers.find((h) => isFechaRecargaHeader(h)) || '';
  }, [sheet]);

  const fechaProximaRecargaHeader = useMemo(() => {
    if (!sheet) return '';
    return sheet.headers.find((h) => isFechaProximaRecargaHeader(h)) || '';
  }, [sheet]);

  const evaluationHeaders = useMemo(() => {
    if (!sheet) return [];
    return sheet.headers.filter(
      (h, idx) =>
        !isEmergencyIdHeader(h) &&
        !isYearOrMonthHeader(h) &&
        resolveFieldKind(h, idx, sheet.suggestions?.[h]) === 'evaluation'
    );
  }, [sheet]);

  const imageHeaders = useMemo(() => {
    if (!sheet) return [];
    return sheet.headers.filter(
      (h, idx) => resolveFieldKind(h, idx, sheet.suggestions?.[h]) === 'image'
    );
  }, [sheet]);

  const imageToEvaluationMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    if (!sheet) return map;
    sheet.headers.forEach((h, idx) => {
      if (resolveFieldKind(h, idx, sheet.suggestions?.[h]) === 'image') {
        map[h] = resolveLinkedEvaluationHeaderForImage(
          h,
          idx,
          sheet.headers,
          evaluationHeaders
        );
      }
    });
    return map;
  }, [sheet, evaluationHeaders]);

  const complianceHeaders = useMemo(() => {
    if (!sheet) return [];
    return sheet.headers.filter((h) => isCompliancePercentageHeader(h));
  }, [sheet]);

  const complianceStats = useMemo(
    () => calculateComplianceStats(evaluationHeaders.map((h) => values[h])),
    [evaluationHeaders, values]
  );

  const hasNoCumple = useMemo(
    () => evaluationHeaders.some((h) => isNoCumpleValue(values[h])),
    [evaluationHeaders, values]
  );

  const currentFormSede = (sedeHeaderName ? values[sedeHeaderName] : '') || defaultSede;
  const effectiveLoggedSede =
    !isAdmin && userSiteId && userSiteId !== 'TODAS'
      ? userSiteId.trim()
      : currentFormSede || (activeSiteId && activeSiteId !== 'TODAS' ? activeSiteId.trim() : '');

  const scopedResponsables = useMemo(() => {
    const resolvedTarget = storageService.resolveEmergencySedeCode(effectiveLoggedSede).toUpperCase();
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return allResponsablesSST;
    }
    return allResponsablesSST.filter((item) => {
      const itemSede = storageService
        .resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '')
        .toUpperCase();
      return itemSede === resolvedTarget || itemSede === 'TODAS' || !itemSede;
    });
  }, [effectiveLoggedSede, allResponsablesSST]);

  // Supervisors from Maestro scoped to currentFormSede (excluding JERSSON SUAREZ)
  const supervisorOptions = useMemo(() => {
    const cleanSede = currentFormSede.trim().toUpperCase();
    const list = workers
      .filter((w) => {
        if (w.estado !== 'ACTIVO') return false;
        const cargo = String(w.puesto || '').toUpperCase();
        if (!cargo.includes('SUPERVISOR')) return false;
        if (String(w.nombre || '').trim().toUpperCase() === 'JERSSON SUAREZ') return false;
        if (cleanSede && cleanSede !== 'TODAS') {
          return String(w.sedeId || '').trim().toUpperCase() === cleanSede;
        }
        return true;
      })
      .map((w) => w.nombre);
    return Array.from(new Set(list)).sort();
  }, [workers, currentFormSede]);

  // Workers scoped to currentFormSede for Cedula / Inspector lookup
  const scopedWorkers = useMemo(() => {
    const cleanSede = currentFormSede.trim().toUpperCase();
    return workers.filter((w) => {
      if (w.estado !== 'ACTIVO') return false;
      if (cleanSede && cleanSede !== 'TODAS') {
        return String(w.sedeId || '').trim().toUpperCase() === cleanSede;
      }
      return true;
    });
  }, [workers, currentFormSede]);

  useEffect(() => {
    if (!isOpen || !sheet) return;
    setErrorMsg(null);

    const todayISO = new Date().toISOString().split('T')[0];
    const initial: Record<string, string> = {};

    sheet.headers.forEach((header, idx) => {
      const n = normalizeEmergencyHeader(header);
      const existing = rowToEdit?.values?.[header];
      const kind = resolveFieldKind(header, idx, sheet.suggestions?.[header]);

      if (rowToEdit) {
        if (n.includes('sede')) {
          if (!isAdmin && userSiteId && userSiteId !== 'TODAS') {
            initial[header] = userSiteId.trim();
          } else {
            initial[header] = resolveSedeCode(existing !== undefined ? String(existing) : '');
          }
        } else if (kind === 'evaluation') {
          const raw = existing !== undefined ? String(existing) : '';
          initial[header] = normalizeCumpleValue(raw) || raw;
        } else {
          initial[header] = existing !== undefined ? String(existing) : '';
        }
        return;
      }

      // Smart defaults for new inspection row (Año/Mes kept silently synced for Drive columns)
      if (idx === 0 && (n.startsWith('id') || n.includes('codigo') || n.includes('consecutivo'))) {
        initial[header] = generateRowId(sheet.sheetName);
      } else if (isPrimaryInspectionDateHeader(header)) {
        initial[header] = todayISO;
      } else if (n === 'ano' || n === 'año') {
        initial[header] = String(getAnioFecha(todayISO));
      } else if (n === 'mes') {
        initial[header] = String(getMesEspanol(todayISO));
      } else if (n.includes('sede')) {
        initial[header] = defaultSede;
      } else if (isResponsableInspeccionHeader(header)) {
        const sedeRespList = getResponsablesForSede(
          !isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId.trim() : defaultSede
        );
        if (sedeRespList.length > 0) {
          const matchedUserResp = sedeRespList.find(
            (r) =>
              r.nombre.trim().toUpperCase() ===
              String(user?.displayName || '').trim().toUpperCase()
          );
          if (matchedUserResp) {
            initial[header] = matchedUserResp.nombre;
          } else if (sedeRespList.length === 1) {
            initial[header] = sedeRespList[0].nombre;
          } else {
            initial[header] = '';
          }
        } else {
          initial[header] = user?.displayName || '';
        }
      } else {
        initial[header] = '';
      }
    });

    // Enforce Extintores Fecha próxima Recarga = Fecha de Recarga + 1 year
    if (fechaRecargaHeader && fechaProximaRecargaHeader && initial[fechaRecargaHeader]) {
      const autoNext = addOneYearISO(initial[fechaRecargaHeader]);
      if (autoNext) {
        initial[fechaProximaRecargaHeader] = autoNext;
      }
    }

    if (rowToEdit?.values?.['Evidencia_No_Cumple']) {
      initial['Evidencia_No_Cumple'] = rowToEdit.values['Evidencia_No_Cumple'];
    }

    // Sync % Cumplimiento on load using Cumple=1, No Cumple=0 / evaluated items
    if (complianceHeaders.length > 0 && evaluationHeaders.length > 0) {
      const initStats = calculateComplianceStats(
        evaluationHeaders.map((eh) => initial[eh])
      );
      if (initStats.evaluatedCount > 0) {
        complianceHeaders.forEach((ch) => {
          initial[ch] = initStats.formatted;
        });
      } else if (!rowToEdit) {
        complianceHeaders.forEach((ch) => {
          initial[ch] = '';
        });
      }
    }

    setValues(initial);
    setIsManagingResponsables(false);
    setNewResponsableName('');
    setResponsableManagerError(null);
  }, [
    isOpen,
    sheet,
    rowToEdit,
    defaultSede,
    user,
    isAdmin,
    userSiteId,
    fechaRecargaHeader,
    fechaProximaRecargaHeader,
    complianceHeaders,
    evaluationHeaders,
  ]);

  if (!isOpen || !sheet) return null;

  const handleFieldChange = (header: string, newVal: string) => {
    const n = normalizeEmergencyHeader(header);
    setValues((prev) => {
      const next: Record<string, string> = { ...prev, [header]: newVal };

      // Silently sync Año / Mes when primary Fecha changes
      if (isPrimaryInspectionDateHeader(header)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(newVal)) {
          sheet.headers.forEach((h) => {
            const nh = normalizeEmergencyHeader(h);
            if (nh === 'ano' || nh === 'año') next[h] = String(getAnioFecha(newVal));
            if (nh === 'mes') next[h] = String(getMesEspanol(newVal));
          });
        }
      }

      // Update Responsable Inspección when Sede changes
      if (n.includes('sede')) {
        const nextSede = !isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId.trim() : newVal;
        const nextRespList = getResponsablesForSede(nextSede);
        if (nextRespList.length > 0) {
          sheet.headers.forEach((h) => {
            if (!isResponsableInspeccionHeader(h)) return;
            const currentVal = String(next[h] || '').trim().toUpperCase();
            const stillValid = nextRespList.some(
              (r) => r.nombre.trim().toUpperCase() === currentVal
            );
            if (!stillValid) {
              next[h] = nextRespList.length === 1 ? nextRespList[0].nombre : '';
            }
          });
        }
      }

      // Extintores: auto-calculate Fecha próxima Recarga = Fecha de Recarga + 1 year
      if (isFechaRecargaHeader(header) && fechaProximaRecargaHeader) {
        next[fechaProximaRecargaHeader] = addOneYearISO(newVal);
      }

      // If evaluation changed, recalculate % Cumplimiento and toggle No Cumple evidence cleanup
      if (evaluationHeaders.includes(header)) {
        if (complianceHeaders.length > 0) {
          const nextStats = calculateComplianceStats(
            evaluationHeaders.map((eh) => next[eh])
          );
          complianceHeaders.forEach((ch) => {
            next[ch] = nextStats.formatted;
          });
        }
        if (!isNoCumpleValue(newVal)) {
          imageHeaders.forEach((ih) => {
            if (
              !isAlwaysVisiblePhotoHeader(ih) &&
              imageToEvaluationMap[ih] === header &&
              String(next[ih] || '').startsWith('data:image')
            ) {
              next[ih] = '';
            }
          });
        }
        const stillHasNoCumple = evaluationHeaders.some((eh) => isNoCumpleValue(next[eh]));
        if (!stillHasNoCumple) {
          imageHeaders.forEach((ih) => {
            if (!isAlwaysVisiblePhotoHeader(ih) && String(next[ih] || '').startsWith('data:image')) {
              next[ih] = '';
            }
          });
          if (String(next['Evidencia_No_Cumple'] || '').startsWith('data:image')) {
            next['Evidencia_No_Cumple'] = '';
          }
        }
      }

      // Auto-fill worker fields when Cedula matches Maestro
      if (isWorkerCedulaHeader(header)) {
        const cleanDoc = newVal.split(' - ')[0].trim();
        next[header] = cleanDoc;
        const matchedWorker = scopedWorkers.find(
          (w) => String(w.cedula).trim() === cleanDoc
        );
        if (matchedWorker) {
          sheet.headers.forEach((h) => {
            const nh = normalizeEmergencyHeader(h);
            if (nh === 'nombre' || nh.includes('nombre trabajador') || nh === 'trabajador') {
              next[h] = matchedWorker.nombre;
            } else if (nh === 'cargo' || nh === 'labor' || nh === 'puesto') {
              next[h] = matchedWorker.puesto;
            } else if (nh === 'area' && matchedWorker.area) {
              next[h] = matchedWorker.area;
            } else if (
              nh.includes('supervisor') &&
              matchedWorker.supervisor &&
              matchedWorker.supervisor.toUpperCase() !== 'JERSSON SUAREZ'
            ) {
              next[h] = matchedWorker.supervisor;
            }
          });
        }
      }

      return next;
    });
  };

  const handleImageUpload = async (header: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageDataUrl(file);
      handleFieldChange(header, dataUrl);
    } catch {
      setErrorMsg('No se pudo procesar la imagen seleccionada.');
    }
  };

  const getSmartSuggestions = (header: string): string[] => {
    const n = normalizeEmergencyHeader(header);
    const fromSheet = sheet.suggestions?.[header] || [];
    const merged = new Set<string>(fromSheet);

    if (n === 'area' || n.includes('area')) {
      CATALOGO_AREAS.forEach((a) => merged.add(a));
    } else if (n.includes('supervisor')) {
      supervisorOptions.forEach((s) => merged.add(s));
    }

    return Array.from(merged);
  };

  const isFieldRequired = (header: string, idx: number, kind: EmergencyFieldKind): boolean => {
    if (isEmergencyIdHeader(header) || isYearOrMonthHeader(header)) return false;
    const n = normalizeEmergencyHeader(header);
    if (kind === 'image' && isMandatoryPhotoHeader(header)) return true;
    if (kind === 'textarea' || kind === 'image' || kind === 'signature' || kind === 'compliance') return false;
    if (n.includes('observa') || n.includes('comentario') || n.includes('nota')) return false;
    if (idx === 0 || kind === 'sede' || isPrimaryInspectionDateHeader(header)) return true;
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    for (let i = 0; i < sheet.headers.length; i++) {
      const h = sheet.headers[i];
      if (isEmergencyIdHeader(h) || isYearOrMonthHeader(h)) continue;
      const kind = resolveFieldKind(h, i, sheet.suggestions?.[h]);
      if (isFieldRequired(h, i, kind) && !String(values[h] || '').trim()) {
        setErrorMsg(`El campo "${h}" es obligatorio.`);
        return;
      }
    }

    setIsSaving(true);
    try {
      const firstHeader = sheet.headers[0];
      const rowId = String(values[firstHeader] || rowToEdit?.rowId || generateRowId(sheet.sheetName)).trim();
      const enforcedValues: Record<string, string> = { ...values };

      if (!isAdmin && userSiteId && userSiteId !== 'TODAS' && sedeHeaderName) {
        enforcedValues[sedeHeaderName] = userSiteId.trim();
      }

      // Ensure Extintores Fecha próxima Recarga is strictly +1 year on submit
      if (fechaRecargaHeader && fechaProximaRecargaHeader && enforcedValues[fechaRecargaHeader]) {
        const autoNext = addOneYearISO(enforcedValues[fechaRecargaHeader]);
        if (autoNext) {
          enforcedValues[fechaProximaRecargaHeader] = autoNext;
        }
      }

      // Enforce % Cumplimiento = (Cumple=1, No Cumple=0) / total items evaluated in this form
      if (complianceHeaders.length > 0 && evaluationHeaders.length > 0) {
        const finalStats = calculateComplianceStats(
          evaluationHeaders.map((eh) => enforcedValues[eh])
        );
        if (finalStats.evaluatedCount > 0) {
          complianceHeaders.forEach((ch) => {
            enforcedValues[ch] = finalStats.formatted;
          });
        }
      }

      // Clear No-Cumple-only photo attachments when the linked item (or whole form) is not No Cumple
      imageHeaders.forEach((ih) => {
        if (isAlwaysVisiblePhotoHeader(ih)) return;
        const linkedEval = imageToEvaluationMap[ih];
        const shouldKeep = linkedEval
          ? isNoCumpleValue(enforcedValues[linkedEval])
          : hasNoCumple;
        if (!shouldKeep) {
          enforcedValues[ih] = '';
        }
      });
      if (!hasNoCumple) {
        delete enforcedValues['Evidencia_No_Cumple'];
      }

      const rowPayload: EmergencySheetRow = {
        rowNumber: rowToEdit?.rowNumber,
        rowId,
        values: {
          ...enforcedValues,
          ...(firstHeader ? { [firstHeader]: rowId } : {}),
        },
      };

      const auditUser = {
        email: user?.email || 'sst@mgconsultores.com',
        name: user?.displayName || 'Responsable SST',
      };

      // Save locally first so the table updates and modal closes immediately
      storageService.upsertEmergencySheetRow(sheet.sheetName, rowPayload, auditUser);
      const isDriveConfigured = googleDriveService.isEmergencyDriveConfigured();

      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (onSaved) {
        onSaved(
          isDriveConfigured
            ? isOffline
              ? `Registro guardado en caché local en "${sheet.sheetName}" (sin internet). Se enviará a Drive al volver la red.`
              : `Registro guardado en "${sheet.sheetName}". Enviando a Google Drive...`
            : `Registro guardado localmente en "${sheet.sheetName}".`,
          'success'
        );
      }
      onClose();

      if (isDriveConfigured) {
        const targetSheetName = sheet.sheetName;
        if (isOffline) {
          offlineSyncService.enqueueEmergencyRow(targetSheetName, rowPayload);
          return;
        }
        googleDriveService
          .saveEmergencyRowToDrive(targetSheetName, rowPayload)
          .then((remoteRes) => {
            if (remoteRes.success) {
              if (remoteRes.row && remoteRes.row !== rowPayload.rowNumber) {
                storageService.upsertEmergencySheetRow(targetSheetName, {
                  ...rowPayload,
                  rowNumber: remoteRes.row,
                  rowId: remoteRes.rowId || rowPayload.rowId,
                });
              }
              onSaved?.(remoteRes.message, 'success');
            } else {
              offlineSyncService.enqueueEmergencyRow(targetSheetName, rowPayload);
              onSaved?.(
                `Guardado en caché local. Se reintentará enviar a Drive automáticamente.`,
                'success'
              );
            }
          })
          .catch(() => {
            offlineSyncService.enqueueEmergencyRow(targetSheetName, rowPayload);
            onSaved?.(
              `Guardado en caché local (sin conexión). Se enviará a Drive al restablecer la red.`,
              'success'
            );
          });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al guardar el registro.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0A2958] via-[#123970] to-[#0A2958] text-white p-5 flex items-start justify-between border-b-2 border-[#EA580C]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Flame className="w-5 h-5 text-orange-300" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-white bg-[#EA580C] px-2.5 py-0.5 rounded-full">
                Hoja Drive: {sheet.sheetName}
              </span>
              <h2 className="text-lg font-bold text-white mt-1">
                {rowToEdit
                  ? `Editar Inspección — ${sheet.sheetName}`
                  : `Nuevo Registro — ${sheet.sheetName}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {evaluationHeaders.length > 6 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-[11px] font-semibold text-slate-600">
                {evaluationHeaders.length} criterios por evaluar ({complianceStats.cumpleCount}/{evaluationHeaders.length} marcados Cumple)
              </span>
              <button
                type="button"
                onClick={() => {
                  setValues((prev) => {
                    const next = { ...prev };
                    evaluationHeaders.forEach((eh) => {
                      next[eh] = 'Cumple';
                    });
                    if (complianceHeaders.length > 0) {
                      const stats = calculateComplianceStats(
                        evaluationHeaders.map((eh) => next[eh])
                      );
                      complianceHeaders.forEach((ch) => {
                        next[ch] = stats.formatted;
                      });
                    }
                    imageHeaders.forEach((ih) => {
                      if (!isAlwaysVisiblePhotoHeader(ih) && String(next[ih] || '').startsWith('data:image')) {
                        next[ih] = '';
                      }
                    });
                    if (String(next['Evidencia_No_Cumple'] || '').startsWith('data:image')) {
                      next['Evidencia_No_Cumple'] = '';
                    }
                    return next;
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Marcar todos Cumple</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sheet.headers.map((header, idx) => {
              if (isEmergencyIdHeader(header) || isYearOrMonthHeader(header)) return null;

              const kind = resolveFieldKind(header, idx, sheet.suggestions?.[header]);
              const val = values[header] ?? '';
              const required = isFieldRequired(header, idx, kind);
              const datalistId = `em-dl-${idx}-${header.replace(/[^a-zA-Z0-9]/g, '')}`;
              const suggestions = getSmartSuggestions(header);

              if (kind === 'image') {
                const linkedEvalHeader = imageToEvaluationMap[header] ?? null;
                const alwaysVisible = isAlwaysVisiblePhotoHeader(header);
                const mandatoryPhoto = isMandatoryPhotoHeader(header);
                if (isSalidaEmergenciaSheet && !mandatoryPhoto) return null;
                const shouldShowPhoto = alwaysVisible
                  ? true
                  : linkedEvalHeader
                  ? isNoCumpleValue(values[linkedEvalHeader])
                  : hasNoCumple;
                if (!shouldShowPhoto) return null;

                const isNoCumpleMode = !alwaysVisible;
                const isBase64 = val.startsWith('data:image');
                const isDriveRef = Boolean(val && !isBase64);
                return (
                  <div
                    key={header}
                    className={`md:col-span-2 space-y-2 rounded-xl border p-3.5 ${
                      isNoCumpleMode
                        ? 'border-red-200 bg-red-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <label
                      className={`flex items-center gap-1.5 font-bold ${
                        isNoCumpleMode ? 'text-red-800' : 'text-[#0A2958]'
                      }`}
                    >
                      {isNoCumpleMode ? (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      ) : (
                        <Camera className="w-4 h-4 text-[#0A2958] shrink-0" />
                      )}
                      <span>
                        {linkedEvalHeader
                          ? `${formatFieldLabel(header)} — Evidencia de "${formatFieldLabel(linkedEvalHeader)}" (No Cumple)`
                          : isNoCumpleMode
                          ? `${formatFieldLabel(header)} (Evidencia por hallazgo No Cumple)`
                          : formatFieldLabel(header)}
                        {mandatoryPhoto && <span className="text-[#E60000] ml-1">*</span>}
                      </span>
                    </label>
                    <div
                      className={`flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-dashed bg-white ${
                        isNoCumpleMode ? 'border-red-300' : 'border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-white font-bold cursor-pointer transition-colors w-fit ${
                            isNoCumpleMode
                              ? 'bg-[#E60000] hover:bg-red-700'
                              : 'bg-[#0A2958] hover:bg-[#123e80]'
                          }`}
                        >
                          <Camera className="w-4 h-4" />
                          <span>{val ? 'Reemplazar Foto' : 'Tomar Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => handleImageUpload(header, e)}
                            className="hidden"
                          />
                        </label>

                        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer transition-colors w-fit">
                          <Upload className="w-4 h-4 text-[#0A2958]" />
                          <span>Adjuntar Foto</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageUpload(header, e)}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {isBase64 && (
                        <div className="flex items-center gap-3">
                          <img
                            src={val}
                            alt={header}
                            className="h-16 w-16 object-cover rounded-lg border border-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => handleFieldChange(header, '')}
                            className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      )}

                      {isDriveRef && (
                        <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="truncate max-w-xs">{val}</span>
                          <button
                            type="button"
                            onClick={() => handleFieldChange(header, '')}
                            className="text-red-600 hover:underline cursor-pointer ml-1"
                          >
                            Quitar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              if (kind === 'evaluation') {
                const normalizedEval = normalizeCumpleValue(val);
                const requiredUnits = isBotiquinAlturasSheet
                  ? getBotiquinAlturasRequiredUnits(header)
                  : null;
                return (
                  <div
                    key={header}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-1.5">
                      <label className="block font-bold text-[#0A2958] leading-snug">
                        {formatFieldLabel(header)}
                      </label>
                      {requiredUnits !== null && (
                        <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-800 whitespace-nowrap shrink-0">
                          Debe tener: {requiredUnits}{' '}
                          {requiredUnits === 1 ? 'unidad' : 'unidades'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleFieldChange(header, 'Cumple')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          normalizedEval === 'Cumple'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Cumple</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFieldChange(header, 'No Cumple')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          normalizedEval === 'No Cumple'
                            ? 'bg-[#E60000] text-white border-[#E60000] shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-red-50 hover:border-red-300'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>No Cumple</span>
                      </button>
                    </div>
                  </div>
                );
              }

              if (kind === 'yesno') {
                const upperYn = String(val || '').trim().toUpperCase();
                const normalizedYn =
                  upperYn === 'SI' || upperYn === 'SÍ'
                    ? 'Sí'
                    : upperYn === 'NO'
                    ? 'No'
                    : '';
                return (
                  <div
                    key={header}
                    className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 flex flex-col gap-2.5"
                  >
                    <label className="block font-bold text-[#0A2958] leading-snug">
                      {formatFieldLabel(header)}
                    </label>
                    <div className="grid grid-cols-2 gap-2 max-w-xs">
                      <button
                        type="button"
                        onClick={() => handleFieldChange(header, 'Sí')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          normalizedYn === 'Sí'
                            ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-orange-50'
                        }`}
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFieldChange(header, 'No')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          normalizedYn === 'No'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                        }`}
                      >
                        No
                      </button>
                    </div>
                    {normalizedYn === 'Sí' && (
                      <p className="text-[11px] font-semibold text-amber-800">
                        Justifica por qué requiere el cambio en el campo de observaciones.
                      </p>
                    )}
                  </div>
                );
              }

              if (kind === 'compliance') {
                const displayPct = complianceStats.formatted || val || '0%';
                const pctColor =
                  complianceStats.percentage === null
                    ? 'text-slate-700 bg-slate-100 border-slate-300'
                    : complianceStats.percentage >= 90
                    ? 'text-emerald-800 bg-emerald-50 border-emerald-300'
                    : complianceStats.percentage >= 70
                    ? 'text-amber-800 bg-amber-50 border-amber-300'
                    : 'text-red-800 bg-red-50 border-red-300';

                return (
                  <div
                    key={header}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-1.5 ${pctColor}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="block font-bold text-[#0A2958]">{formatFieldLabel(header)}</label>
                      <span className="text-[10px] font-bold bg-white/80 text-[#0A2958] border border-slate-200 px-2 py-0.5 rounded-md">
                        Automático
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-black">{displayPct}</span>
                      <span className="text-[10px] font-semibold">
                        {complianceStats.evaluatedCount > 0
                          ? `${complianceStats.cumpleCount} / ${complianceStats.evaluatedCount} ítems cumplen (Cumple=1, No Cumple=0)`
                          : 'Evalúa los ítems para calcular'}
                      </span>
                    </div>
                  </div>
                );
              }

              if (kind === 'textarea') {
                return (
                  <div key={header} className="md:col-span-2 space-y-1.5">
                    <label className="block font-bold text-[#0A2958]">{formatFieldLabel(header)}</label>
                    <textarea
                      rows={3}
                      value={val}
                      onChange={(e) => handleFieldChange(header, e.target.value)}
                      placeholder={`Ingresa ${formatFieldLabel(header).toLowerCase()}...`}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                  </div>
                );
              }

              if (kind === 'signature') {
                const isDriveRef = val && !val.startsWith('data:image');
                return (
                  <div key={header} className="md:col-span-2 space-y-2">
                    {isDriveRef && (
                      <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-emerald-800">
                        <span className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Firma registrada en Drive ({val})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleFieldChange(header, '')}
                          className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                        >
                          Cambiar firma
                        </button>
                      </div>
                    )}
                    {!isDriveRef && (
                      <SignaturePad
                        label={formatFieldLabel(header)}
                        value={val}
                        onChange={(dataUrl) => handleFieldChange(header, dataUrl)}
                      />
                    )}
                  </div>
                );
              }

              if (kind === 'sede') {
                const locked = !isAdmin && Boolean(userSiteId && userSiteId !== 'TODAS');
                const knownIds = new Set(availableSedes.map((s) => s.id));
                return (
                  <div key={header} className="space-y-1.5">
                    <label className="block font-bold text-[#0A2958]">
                      {formatFieldLabel(header)} {required && <span className="text-[#E60000]">*</span>}
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <select
                        value={val}
                        onChange={(e) => handleFieldChange(header, e.target.value)}
                        disabled={locked}
                        required={required}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958] disabled:bg-slate-100"
                      >
                        {!scopedSiteId && <option value="">Seleccionar Sede...</option>}
                        {val && !knownIds.has(val) && !scopedSiteId && (
                          <option value={val}>{formatSedeShort(val)}</option>
                        )}
                        {availableSedes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {formatSedeShort(s.codigo)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              }

              if (kind === 'date') {
                const isIso = !val || /^\d{4}-\d{2}-\d{2}$/.test(val);
                const isRechargeDate = isFechaRecargaHeader(header);
                const isAutoNextRecharge =
                  isFechaProximaRecargaHeader(header) && Boolean(fechaRecargaHeader);
                const rechargeAlert = isAutoNextRecharge
                  ? getExtintorRechargeAlert(val, values[fechaRecargaHeader])
                  : null;

                return (
                  <div key={header} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block font-bold text-[#0A2958]">
                        {formatFieldLabel(header)} {required && <span className="text-[#E60000]">*</span>}
                      </label>
                      {isAutoNextRecharge && (
                        <span className="text-[10px] font-bold text-[#0A2958] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                          Calculada (+1 año)
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={isIso ? 'date' : 'text'}
                        value={val}
                        onChange={(e) => handleFieldChange(header, e.target.value)}
                        readOnly={isAutoNextRecharge}
                        required={required}
                        className={`w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958] ${
                          isAutoNextRecharge ? 'bg-slate-100 font-bold text-[#0A2958] cursor-not-allowed' : 'bg-white'
                        }`}
                      />
                    </div>
                    {isRechargeDate && fechaProximaRecargaHeader && (
                      <p className="text-[10px] text-slate-500">
                        Al indicar esta fecha se calcula automáticamente la próxima recarga a 1 año.
                      </p>
                    )}
                    {isAutoNextRecharge &&
                      rechargeAlert &&
                      (rechargeAlert.status === 'expired' || rechargeAlert.status === 'upcoming') && (
                        <p
                          className={`text-[10px] font-bold flex items-center gap-1 ${
                            rechargeAlert.status === 'expired' ? 'text-red-600' : 'text-amber-700'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{rechargeAlert.label}</span>
                        </p>
                      )}
                  </div>
                );
              }

              if (kind === 'cedula') {
                return (
                  <div key={header} className="space-y-1.5">
                    <label className="block font-bold text-[#0A2958]">
                      {formatFieldLabel(header)} {required && <span className="text-[#E60000]">*</span>}
                    </label>
                    <input
                      type="text"
                      list={datalistId}
                      value={val}
                      onChange={(e) => handleFieldChange(header, e.target.value)}
                      required={required}
                      placeholder="Buscar cédula o nombre del trabajador..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                    />
                    <datalist id={datalistId}>
                      {scopedWorkers.slice(0, 300).map((w) => (
                        <option key={w.id} value={`${w.cedula} - ${w.nombre}`} />
                      ))}
                    </datalist>
                  </div>
                );
              }

              if (isResponsableInspeccionHeader(header)) {
                const knownNames = new Set(
                  scopedResponsables.map((r) => r.nombre.trim().toUpperCase())
                );
                const hasLegacyValue = Boolean(
                  val.trim() && !knownNames.has(val.trim().toUpperCase())
                );
                const sedeLabel =
                  effectiveLoggedSede && effectiveLoggedSede !== 'TODAS'
                    ? effectiveLoggedSede
                    : 'Todas las sedes';

                const handleAddResp = () => {
                  const res = storageService.addInspectionResponsable(
                    effectiveLoggedSede,
                    newResponsableName,
                    'Responsable SST',
                    {
                      email: user?.email || 'sst@mgconsultores.com',
                      name: user?.displayName || 'Responsable SST',
                    }
                  );
                  if (!res.added || !res.item) {
                    setResponsableManagerError(
                      res.error || 'No se pudo agregar el responsable.'
                    );
                    return;
                  }
                  setAllResponsablesSST(loadFallbackResponsables());
                  handleFieldChange(header, res.item.nombre);
                  setNewResponsableName('');
                  setResponsableManagerError(null);
                };

                const handleDeleteResp = (resp: EmergencyResponsableSST) => {
                  const targetSede = resp.sedeId || effectiveLoggedSede;
                  const removed = storageService.deleteInspectionResponsable(
                    targetSede,
                    resp.nombre,
                    {
                      email: user?.email || 'sst@mgconsultores.com',
                      name: user?.displayName || 'Responsable SST',
                    }
                  );
                  if (!removed) return;
                  setAllResponsablesSST(loadFallbackResponsables());
                  if (val.trim().toUpperCase() === resp.nombre.trim().toUpperCase()) {
                    handleFieldChange(header, '');
                  }
                  setResponsableManagerError(null);
                };

                return (
                  <div key={header} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block font-bold text-[#0A2958]">
                        {formatFieldLabel(header)} {required && <span className="text-[#E60000]">*</span>}
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          Responsables_SST ({sedeLabel})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsManagingResponsables((prev) => !prev);
                            setResponsableManagerError(null);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                            isManagingResponsables
                              ? 'bg-[#0A2958] text-white border-[#0A2958]'
                              : 'bg-white text-[#0A2958] border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{isManagingResponsables ? 'Cerrar' : 'Agregar / Eliminar'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <select
                        value={val}
                        onChange={(e) => handleFieldChange(header, e.target.value)}
                        required={required}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                      >
                        <option value="">
                          {scopedResponsables.length > 0
                            ? 'Seleccionar responsable de inspección...'
                            : `Sin responsables en ${sedeLabel} — usa "Agregar / Eliminar"`}
                        </option>
                        {hasLegacyValue && <option value={val}>{val}</option>}
                        {scopedResponsables.map((resp) => (
                          <option key={`${resp.sedeId}-${resp.nombre}`} value={resp.nombre}>
                            {resp.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isManagingResponsables && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2 shadow-xs">
                        <div className="flex gap-1.5">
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
                                handleAddResp();
                              }
                            }}
                            placeholder={`Nuevo responsable para ${sedeLabel}...`}
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958]"
                          />
                          <button
                            type="button"
                            onClick={handleAddResp}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0A2958] hover:bg-[#123e80] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer shrink-0"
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

                        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white max-h-40 overflow-y-auto">
                          {scopedResponsables.length === 0 ? (
                            <div className="px-2.5 py-2 text-center text-[11px] text-slate-500">
                              Sin responsables registrados en {sedeLabel}. Agrega uno arriba.
                            </div>
                          ) : (
                            scopedResponsables.map((resp) => {
                              const isSelected =
                                val.trim().toUpperCase() === resp.nombre.trim().toUpperCase();
                              return (
                                <div
                                  key={`${resp.sedeId}-${resp.nombre}`}
                                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
                                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleFieldChange(header, resp.nombre)}
                                    className="text-left flex-1 truncate font-semibold text-slate-700 cursor-pointer"
                                  >
                                    {resp.nombre}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteResp(resp)}
                                    title={`Eliminar ${resp.nombre}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-red-600 hover:bg-red-50 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={header} className="space-y-1.5">
                  <label className="block font-bold text-[#0A2958]">
                    {formatFieldLabel(header)} {required && <span className="text-[#E60000]">*</span>}
                  </label>
                  <input
                    type="text"
                    list={suggestions.length > 0 ? datalistId : undefined}
                    value={val}
                    onChange={(e) => handleFieldChange(header, e.target.value)}
                    required={required}
                    placeholder={
                      suggestions.length > 0
                        ? `Seleccionar o escribir ${formatFieldLabel(header).toLowerCase()}...`
                        : `Ingresa ${formatFieldLabel(header).toLowerCase()}...`
                    }
                    className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0A2958] ${
                      kind === 'id' ? 'font-mono font-bold text-[#0A2958] bg-slate-50' : ''
                    }`}
                  />
                  {suggestions.length > 0 && (
                    <datalist id={datalistId}>
                      {suggestions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  )}
                </div>
              );
            })}

            {/* Fallback photo upload section if sheet has no dedicated image column but No Cumple is selected */}
            {hasNoCumple && imageHeaders.length === 0 && (
              <div className="md:col-span-2 space-y-2 rounded-xl border border-red-200 bg-red-50/40 p-3.5">
                <label className="flex items-center gap-1.5 font-bold text-red-800">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Evidencia Fotográfica (Hallazgo No Cumple)</span>
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-dashed border-red-300 bg-white">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white font-bold cursor-pointer transition-colors w-fit">
                    <Camera className="w-4 h-4" />
                    <span>
                      {values['Evidencia_No_Cumple']
                        ? 'Reemplazar Foto / Evidencia'
                        : 'Tomar o Adjuntar Foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleImageUpload('Evidencia_No_Cumple', e)}
                      className="hidden"
                    />
                  </label>

                  {String(values['Evidencia_No_Cumple'] || '').startsWith('data:image') && (
                    <div className="flex items-center gap-3">
                      <img
                        src={values['Evidencia_No_Cumple']}
                        alt="Evidencia No Cumple"
                        className="h-16 w-16 object-cover rounded-lg border border-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => handleFieldChange('Evidencia_No_Cumple', '')}
                        className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Live % Cumplimiento summary when sheet has evaluation items without explicit % Cumplimiento column */}
            {evaluationHeaders.length > 0 && complianceHeaders.length === 0 && (
              <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-[#0A2958] block">% Cumplimiento del Formulario</span>
                  <span className="text-[10px] text-slate-600">
                    Cumple = 1, No Cumple = 0 · dividido entre {complianceStats.evaluatedCount} de {evaluationHeaders.length} ítems evaluados
                  </span>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-black border ${
                    complianceStats.percentage === null
                      ? 'bg-white text-slate-600 border-slate-300'
                      : complianceStats.percentage >= 90
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : complianceStats.percentage >= 70
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-red-100 text-red-800 border-red-300'
                  }`}
                >
                  {complianceStats.evaluatedCount > 0
                    ? `${complianceStats.formatted} (${complianceStats.cumpleCount}/${complianceStats.evaluatedCount})`
                    : 'Pendiente'}
                </span>
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-orange-700 text-white text-xs font-bold shadow-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando en Drive...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{rowToEdit ? 'Actualizar en Drive' : `Guardar en ${sheet.sheetName}`}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
