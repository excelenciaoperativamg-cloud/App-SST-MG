import React, { useState, useEffect, useMemo } from 'react';
import { formatSedeShort } from '../../../config/constants';
import {
  Users,
  ClipboardSignature,
  FileUser,
  Stethoscope,
  Plus,
  Search,
  FileText,
  Edit3,
  Trash2,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  AlertTriangle,
  Eye,
  PackageCheck,
} from 'lucide-react';
import {
  BrigadaSubTab,
  BrigadaInscripcion,
  BrigadaHojaVida,
  BrigadaConceptoAptitud,
  BrigadaConceptoEstado,
  BrigadaBotiquinIncentivo,
} from '../../../types/brigada';
import { useAuth } from '../../../context/AuthContext';
import { useSST } from '../../../context/SSTContext';
import { storageService } from '../../../services/storageService';
import { brigadaPdfService, GeneratedPdfResult } from '../../../services/brigadaPdfService';
import { BrigadaInscripcionModal } from './BrigadaInscripcionModal';
import { BrigadaHojaVidaModal } from './BrigadaHojaVidaModal';
import { BrigadaConceptoModal } from './BrigadaConceptoModal';
import { BrigadaBotiquinIncentivoModal } from './BrigadaBotiquinIncentivoModal';
import { BrigadaPdfPreviewModal } from './BrigadaPdfPreviewModal';

const SUB_TABS: Array<{
  id: BrigadaSubTab;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'listado',
    label: 'Listado de brigadistas',
    shortDesc: 'Consolidado por sede',
    icon: Users,
  },
  {
    id: 'inscripcion',
    label: 'Acta de inscripción',
    shortDesc: 'Formato oficial + PDF',
    icon: ClipboardSignature,
  },
  {
    id: 'hoja_vida',
    label: 'Hoja de Vida Brigada',
    shortDesc: 'Perfil y capacitaciones',
    icon: FileUser,
  },
  {
    id: 'botiquin_incentivo',
    label: 'Botiquín e Incentivo',
    shortDesc: 'Entrega dotación brigada',
    icon: PackageCheck,
  },
  {
    id: 'concepto',
    label: 'Concepto Aptitud',
    shortDesc: 'Valoración médica',
    icon: Stethoscope,
  },
];

export const BrigadaWorkspaceView: React.FC = () => {
  const { user, canEdit, canAdmin, activeSiteId } = useAuth();
  const { sedes } = useSST();

  const isAdmin = user?.role === 'admin';
  const userSiteId = user?.siteId || '';
  const lockedSede = !isAdmin && userSiteId && userSiteId !== 'TODAS' ? userSiteId : '';

  const [activeTab, setActiveTab] = useState<BrigadaSubTab>('listado');
  const [search, setSearch] = useState('');
  const [sedeFilter, setSedeFilter] = useState<string>(lockedSede || activeSiteId || 'TODAS');
  const [aptitudFilter, setAptitudFilter] = useState<'TODOS' | BrigadaConceptoEstado>('TODOS');

  const [inscripciones, setInscripciones] = useState<BrigadaInscripcion[]>(() =>
    storageService.getBrigadaInscripciones()
  );
  const [hojasVida, setHojasVida] = useState<BrigadaHojaVida[]>(() =>
    storageService.getBrigadaHojasVida()
  );
  const [conceptos, setConceptos] = useState<BrigadaConceptoAptitud[]>(() =>
    storageService.getBrigadaConceptos()
  );
  const [botiquinIncentivos, setBotiquinIncentivos] = useState<BrigadaBotiquinIncentivo[]>(() =>
    storageService.getBrigadaBotiquinIncentivos()
  );

  // Modals
  const [isInscripcionOpen, setIsInscripcionOpen] = useState(false);
  const [inscripcionToEdit, setInscripcionToEdit] = useState<BrigadaInscripcion | null>(null);

  const [isHojaVidaOpen, setIsHojaVidaOpen] = useState(false);
  const [hojaVidaToEdit, setHojaVidaToEdit] = useState<BrigadaHojaVida | null>(null);
  const [hojaVidaPrefillCedula, setHojaVidaPrefillCedula] = useState<string | undefined>(undefined);

  const [isBotiquinModalOpen, setIsBotiquinModalOpen] = useState(false);
  const [botiquinToEdit, setBotiquinToEdit] = useState<BrigadaBotiquinIncentivo | null>(null);

  const [isConceptoOpen, setIsConceptoOpen] = useState(false);
  const [conceptoToEdit, setConceptoToEdit] = useState<BrigadaConceptoAptitud | null>(null);
  const [conceptoPrefillCedula, setConceptoPrefillCedula] = useState<string | undefined>(undefined);

  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfResult | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'inscripcion' | 'hoja_vida' | 'botiquin_incentivo' | 'concepto';
    id: string;
    label: string;
  } | null>(null);

  // Sincronizar con cambios en activeSiteId de Header para admin
  useEffect(() => {
    if (lockedSede) {
      setSedeFilter(lockedSede);
    } else if (activeSiteId) {
      setSedeFilter(activeSiteId);
    }
  }, [activeSiteId, lockedSede]);

  useEffect(() => {
    const refresh = () => {
      setInscripciones(storageService.getBrigadaInscripciones());
      setHojasVida(storageService.getBrigadaHojasVida());
      setConceptos(storageService.getBrigadaConceptos());
      setBotiquinIncentivos(storageService.getBrigadaBotiquinIncentivos());
    };
    window.addEventListener('mg-sst-data-change', refresh);
    return () => window.removeEventListener('mg-sst-data-change', refresh);
  }, []);

  const effectiveSede = lockedSede || sedeFilter;

  const consolidado = useMemo(() => {
    const all = storageService.getBrigadaConsolidado(
      effectiveSede !== 'TODAS' ? effectiveSede : undefined
    );
    return all.filter((item) => {
      if (aptitudFilter !== 'TODOS' && item.estadoAptitud !== aptitudFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const match =
          item.nombre.toLowerCase().includes(q) ||
          item.cedula.toLowerCase().includes(q) ||
          item.area.toLowerCase().includes(q) ||
          item.cargo.toLowerCase().includes(q) ||
          item.rolBrigada.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [inscripciones, hojasVida, conceptos, effectiveSede, aptitudFilter, search]);

  const filteredInscripciones = useMemo(() => {
    return inscripciones.filter((item) => {
      if (
        effectiveSede !== 'TODAS' &&
        String(item.sedeId).toUpperCase() !== effectiveSede.toUpperCase()
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.nombreApellidos.toLowerCase().includes(q) ||
          item.cedula.toLowerCase().includes(q) ||
          item.numeroActa.toLowerCase().includes(q) ||
          (item.rolBrigada || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [inscripciones, effectiveSede, search]);

  const filteredHojasVida = useMemo(() => {
    return hojasVida.filter((item) => {
      if (
        effectiveSede !== 'TODAS' &&
        String(item.sedeId).toUpperCase() !== effectiveSede.toUpperCase()
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.apellidosNombres.toLowerCase().includes(q) ||
          item.cedula.toLowerCase().includes(q) ||
          item.areaTrabajo.toLowerCase().includes(q) ||
          item.cargoDesempenado.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [hojasVida, effectiveSede, search]);

  const filteredConceptos = useMemo(() => {
    return conceptos.filter((item) => {
      if (
        effectiveSede !== 'TODAS' &&
        String(item.sedeId).toUpperCase() !== effectiveSede.toUpperCase()
      ) {
        return false;
      }
      if (aptitudFilter !== 'TODOS' && item.estadoAptitud !== aptitudFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.nombreBrigadista.toLowerCase().includes(q) ||
          item.cedula.toLowerCase().includes(q) ||
          item.justificacionConcepto.toLowerCase().includes(q) ||
          item.nombreMedico.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [conceptos, effectiveSede, aptitudFilter, search]);

  const filteredBotiquinIncentivos = useMemo(() => {
    return botiquinIncentivos.filter((item) => {
      if (
        effectiveSede !== 'TODAS' &&
        String(item.sedeId).toUpperCase() !== effectiveSede.toUpperCase()
      ) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.nombresApellidos.toLowerCase().includes(q) ||
          item.area.toLowerCase().includes(q) ||
          item.estadoBotiquin.toLowerCase().includes(q) ||
          String(item.numeroItem).includes(q)
        );
      }
      return true;
    });
  }, [botiquinIncentivos, effectiveSede, search]);

  const stats = useMemo(() => {
    const base = storageService.getBrigadaConsolidado(
      effectiveSede !== 'TODAS' ? effectiveSede : undefined
    );
    return {
      total: base.length,
      conInscripcion: base.filter((b) => Boolean(b.inscripcion)).length,
      conHojaVida: base.filter((b) => Boolean(b.hojaVida)).length,
      aptos: base.filter((b) => b.estadoAptitud === 'APTO').length,
      pendientes: base.filter((b) => b.estadoAptitud === 'PENDIENTE').length,
    };
  }, [inscripciones, hojasVida, conceptos, effectiveSede]);

  const handleOpenInscripcionPdf = async (ins: BrigadaInscripcion) => {
    const pdf = await brigadaPdfService.generateInscripcionPdf(ins);
    setPdfPreview(pdf);
  };

  const handleOpenHojaVidaPdf = async (hv: BrigadaHojaVida) => {
    const pdf = await brigadaPdfService.generateHojaVidaPdf(hv);
    setPdfPreview(pdf);
  };

  const handleOpenConceptoPdf = async (con: BrigadaConceptoAptitud) => {
    const pdf = await brigadaPdfService.generateConceptoAptitudPdf(con);
    setPdfPreview(pdf);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const auditUser = {
      email: user?.email || 'admin@mgconsultores.com',
      name: user?.displayName || 'Administrador',
    };
    if (deleteTarget.kind === 'inscripcion') {
      storageService.deleteBrigadaInscripcion(deleteTarget.id, auditUser);
    } else if (deleteTarget.kind === 'hoja_vida') {
      storageService.deleteBrigadaHojaVida(deleteTarget.id, auditUser);
    } else if (deleteTarget.kind === 'botiquin_incentivo') {
      storageService.deleteBrigadaBotiquinIncentivo(deleteTarget.id, auditUser);
    } else {
      storageService.deleteBrigadaConcepto(deleteTarget.id, auditUser);
    }
    setBanner({
      type: 'success',
      message: `Registro "${deleteTarget.label}" eliminado correctamente.`,
    });
    setDeleteTarget(null);
  };

  const renderAptitudBadge = (estado: BrigadaConceptoEstado) => {
    if (estado === 'APTO') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
          <CheckCircle2 className="w-3 h-3" />
          Apto
        </span>
      );
    }
    if (estado === 'NO_APTO') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
          <XCircle className="w-3 h-3" />
          No Apto
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
        <Clock className="w-3 h-3" />
        Pendiente
      </span>
    );
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Banner notificaciones */}
      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-semibold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Sub-navegación de Brigada: 4 secciones oficiales */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-[#0A2958]">
                Brigada de Emergencias
              </h2>
              <p className="text-[11px] text-slate-500">
                Conformación, actas de inscripción, hojas de vida y conceptos de aptitud médica
              </p>
            </div>
          </div>

          {canEdit() && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInscripcionToEdit(null);
                  setIsInscripcionOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E60000] hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva Inscripción</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHojaVidaToEdit(null);
                  setHojaVidaPrefillCedula(undefined);
                  setIsHojaVidaOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2958] hover:bg-[#123970] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva Hoja de Vida</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBotiquinToEdit(null);
                  setIsBotiquinModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0070C0] hover:bg-[#0A2958] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Botiquín e Incentivo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setConceptoToEdit(null);
                  setConceptoPrefillCedula(undefined);
                  setIsConceptoOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors cursor-pointer"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Concepto Aptitud</span>
              </button>
            </div>
          )}
        </div>

        {/* 5 Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const count =
              tab.id === 'listado'
                ? stats.total
                : tab.id === 'inscripcion'
                ? filteredInscripciones.length
                : tab.id === 'hoja_vida'
                ? filteredHojasVida.length
                : tab.id === 'botiquin_incentivo'
                ? filteredBotiquinIncentivos.length
                : filteredConceptos.length;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0A2958] text-white border-[#0A2958] shadow-sm'
                    : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-orange-300' : 'text-[#0A2958]'}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{tab.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {tab.shortDesc}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black shrink-0 ${
                    active ? 'bg-white/20 text-white' : 'bg-white border border-slate-200 text-[#0A2958]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI rápidos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Brigadistas Registrados</div>
          <div className="text-xl font-black text-[#0A2958] mt-0.5">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Actas de Inscripción</div>
          <div className="text-xl font-black text-[#EA580C] mt-0.5">{stats.conInscripcion}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Hojas de Vida</div>
          <div className="text-xl font-black text-blue-700 mt-0.5">{stats.conHojaVida}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Aptos Médicamente</div>
          <div className="text-xl font-black text-emerald-700 mt-0.5">
            {stats.aptos}
            {stats.pendientes > 0 && (
              <span className="text-[11px] font-semibold text-amber-700 ml-2">
                ({stats.pendientes} pend.)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar brigadista por nombre, cédula, cargo o área..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-[#0A2958] outline-none"
          />
        </div>

        <select
          value={effectiveSede}
          disabled={Boolean(lockedSede)}
          onChange={(e) => setSedeFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-[#0A2958] bg-slate-50 disabled:opacity-75"
        >
          {!lockedSede && <option value="TODAS">Todas las Sedes</option>}
          {sedes.map((s) => (
            <option key={s.id} value={s.id}>
              {formatSedeShort(s.codigo)}
            </option>
          ))}
        </select>

        {(activeTab === 'listado' || activeTab === 'concepto') && (
          <select
            value={aptitudFilter}
            onChange={(e) => setAptitudFilter(e.target.value as any)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 bg-white"
          >
            <option value="TODOS">Aptitud: Todas</option>
            <option value="APTO">Apto</option>
            <option value="NO_APTO">No Apto</option>
            <option value="PENDIENTE">Pendiente</option>
          </select>
        )}

        {activeTab === 'listado' && (
          <button
            type="button"
            onClick={() => brigadaPdfService.exportListadoToExcel(consolidado)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Excel</span>
          </button>
        )}

        {activeTab === 'botiquin_incentivo' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const pdf = await brigadaPdfService.generateBotiquinIncentivoPdf(
                  filteredBotiquinIncentivos,
                  effectiveSede
                );
                setPdfPreview(pdf);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#0A2958] cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#E60000]" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                brigadaPdfService.exportBotiquinIncentivoToExcel(filteredBotiquinIncentivos)
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Excel</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: LISTADO DE BRIGADISTAS */}
      {activeTab === 'listado' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Brigadista</th>
                  <th className="px-4 py-3">Sede / Área</th>
                  <th className="px-4 py-3">Rol / Contacto</th>
                  <th className="px-4 py-3">Acta Inscripción</th>
                  <th className="px-4 py-3">Hoja de Vida</th>
                  <th className="px-4 py-3">Concepto Aptitud</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consolidado.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-500">
                      <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No hay brigadistas registrados</p>
                      <p className="text-xs mt-1">
                        Diligencia un <strong>Acta de inscripción</strong> o{' '}
                        <strong>Hoja de Vida Brigada</strong> para conformar el listado.
                      </p>
                    </td>
                  </tr>
                ) : (
                  consolidado.map((row) => (
                    <tr key={row.cedula} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {row.fotoBrigadista ? (
                            <img
                              src={row.fotoBrigadista}
                              alt={row.nombre}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-[#0A2958] text-white font-bold text-xs flex items-center justify-center shrink-0">
                              {row.nombre.slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-[#0A2958]">{row.nombre}</div>
                            <div className="text-[11px] text-slate-500">
                              C.C. {row.cedula}
                              {row.grupoSanguineoRH ? ` · RH ${row.grupoSanguineoRH}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-bold text-[#0A2958] mr-1">
                          {row.sedeId}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {row.area} · {row.cargo}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{row.rolBrigada}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.celular || 'Sin celular'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {row.inscripcion ? (
                          <button
                            type="button"
                            onClick={() => handleOpenInscripcionPdf(row.inscripcion!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#E60000]" />
                            <span>Ver PDF</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canEdit()}
                            onClick={() => {
                              setInscripcionToEdit(null);
                              setIsInscripcionOpen(true);
                            }}
                            className="text-[11px] font-semibold text-slate-500 hover:text-[#0A2958] underline cursor-pointer disabled:no-underline"
                          >
                            Pendiente
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {row.hojaVida ? (
                          <button
                            type="button"
                            onClick={() => handleOpenHojaVidaPdf(row.hojaVida!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-blue-100 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#E60000]" />
                            <span>Ver PDF</span>
                          </button>
                        ) : canEdit() ? (
                          <button
                            type="button"
                            onClick={() => {
                              setHojaVidaToEdit(null);
                              setHojaVidaPrefillCedula(row.cedula);
                              setIsHojaVidaOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-[#0A2958] hover:text-[#0A2958] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Crear HV</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Pendiente</span>
                        )}
                      </td>
                      <td className="px-4 py-3">{renderAptitudBadge(row.estadoAptitud)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canEdit() && (
                          <button
                            type="button"
                            onClick={() => {
                              setConceptoToEdit(row.concepto || null);
                              setConceptoPrefillCedula(row.cedula);
                              setIsConceptoOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-slate-100 cursor-pointer"
                          >
                            <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Aptitud</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ACTA DE INSCRIPCIÓN */}
      {activeTab === 'inscripcion' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">N° Acta / Fecha Ingreso</th>
                  <th className="px-4 py-3">Solicitante</th>
                  <th className="px-4 py-3">Sede / Rol</th>
                  <th className="px-4 py-3">EPS / ARL / RH</th>
                  <th className="px-4 py-3">Celular / Firmas</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInscripciones.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-500">
                      <ClipboardSignature className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No hay actas de inscripción registradas</p>
                      <p className="text-xs mt-1">
                        Haz clic en <strong>"Nueva Inscripción"</strong> para diligenciar el formato y generar el PDF.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredInscripciones.map((ins) => (
                    <tr key={ins.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-[#0A2958]">{ins.numeroActa}</div>
                        <div className="text-[11px] text-slate-500">{ins.fechaIngresoBrigada}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{ins.nombreApellidos}</div>
                        <div className="text-[11px] text-slate-500">
                          C.C. {ins.cedula} {ins.cedulaDe ? `de ${ins.cedulaDe}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-bold text-[#0A2958]">
                          {ins.sedeId}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {ins.rolBrigada || 'Brigadista Integral'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700 font-medium">{ins.eps || 'N/A'}</div>
                        <div className="text-[11px] text-slate-500">
                          {ins.arl || 'N/A'} · RH {ins.grupoSanguineoRH}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700">{ins.celular || ins.numeroCelularFirma || 'N/A'}</div>
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          {ins.firmaSolicitante ? '✓ Firmada' : 'Sin firma digital'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenInscripcionPdf(ins)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-blue-50 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#E60000]" />
                          <span>Ver PDF</span>
                        </button>
                        {canEdit() && (
                          <button
                            type="button"
                            onClick={() => {
                              setInscripcionToEdit(ins);
                              setIsInscripcionOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {canAdmin() && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'inscripcion',
                                id: ins.id,
                                label: `${ins.numeroActa} - ${ins.nombreApellidos}`,
                              })
                            }
                            className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: HOJA DE VIDA BRIGADA */}
      {activeTab === 'hoja_vida' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Candidato</th>
                  <th className="px-4 py-3">Sede / Área / Cargo</th>
                  <th className="px-4 py-3">Jefe Inmediato / Antigüedad</th>
                  <th className="px-4 py-3">Exp. y Capacitaciones</th>
                  <th className="px-4 py-3">Concepto Médico</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHojasVida.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-500">
                      <FileUser className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No hay Hojas de Vida registradas</p>
                      <p className="text-xs mt-1">
                        Haz clic en <strong>"Nueva Hoja de Vida"</strong> para diligenciar el formato completo.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredHojasVida.map((hv) => (
                    <tr key={hv.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {hv.fotoBrigadista ? (
                            <img
                              src={hv.fotoBrigadista}
                              alt={hv.apellidosNombres}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#0A2958] font-bold text-xs flex items-center justify-center shrink-0">
                              {hv.apellidosNombres.slice(0, 2)}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-[#0A2958]">{hv.apellidosNombres}</div>
                            <div className="text-[11px] text-slate-500">
                              C.C. {hv.cedula} · {hv.codigoDocumento}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-bold text-[#0A2958]">
                          {hv.sedeId}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {hv.areaTrabajo || 'N/A'} · {hv.cargoDesempenado || 'N/A'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700 font-medium">
                          {hv.nombreJefeInmediato || 'N/A'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {hv.antiguedadMeses ? `${hv.antiguedadMeses} meses en empresa` : 'Antigüedad N/R'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[11px] text-slate-700">
                          {hv.experienciasPrevias.length} experiencias ·{' '}
                          {hv.capacitaciones.length} cursos
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {renderAptitudBadge(
                          hv.aceptaCandidato === 'SI'
                            ? 'APTO'
                            : hv.aceptaCandidato === 'NO'
                            ? 'NO_APTO'
                            : 'PENDIENTE'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenHojaVidaPdf(hv)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-blue-50 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#E60000]" />
                          <span>Ver PDF</span>
                        </button>
                        {canEdit() && (
                          <button
                            type="button"
                            onClick={() => {
                              setHojaVidaToEdit(hv);
                              setHojaVidaPrefillCedula(undefined);
                              setIsHojaVidaOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {canAdmin() && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'hoja_vida',
                                id: hv.id,
                                label: `${hv.codigoDocumento} - ${hv.apellidosNombres}`,
                              })
                            }
                            className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3B: ENTREGA DE BOTIQUIN E INCENTIVO */}
      {activeTab === 'botiquin_incentivo' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="bg-[#0070C0] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-black tracking-wide uppercase">
              ENTREGA DE BOTIQUIN E INCENTIVO
            </span>
            {canEdit() && (
              <button
                type="button"
                onClick={() => {
                  setBotiquinToEdit(null);
                  setIsBotiquinModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva Entrega</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-700">
                <tr>
                  <th className="px-3 py-3 text-center">N°</th>
                  <th className="px-3 py-3">NOMBRES Y APELLIDOS</th>
                  <th className="px-3 py-3">AREA</th>
                  <th className="px-3 py-3">ESTADO DEL BOTIQUIN</th>
                  <th className="px-3 py-3 text-center">TAPABOCAS</th>
                  <th className="px-3 py-3 text-center">MONOGAFAS</th>
                  <th className="px-3 py-3 text-center">GUANTES DE VAQUETA</th>
                  <th className="px-3 py-3 text-center">GUANTE QUIRURGICO</th>
                  <th className="px-3 py-3 text-center">SILBATO</th>
                  <th className="px-3 py-3 text-center">LIBRETA</th>
                  <th className="px-3 py-3 text-right">ACCIONES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBotiquinIncentivos.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-10 text-center text-slate-500">
                      <PackageCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">
                        No hay registros de Entrega de Botiquín e Incentivo
                      </p>
                      <p className="text-xs mt-1">
                        Haz clic en <strong>"Botiquín e Incentivo"</strong> o{' '}
                        <strong>"Nueva Entrega"</strong> para diligenciar el formato.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredBotiquinIncentivos.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 text-center font-black text-[#0A2958]">
                        {item.numeroItem}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-[#0A2958]">{item.nombresApellidos}</div>
                        <div className="text-[10px] text-slate-500">
                          {item.sedeId}
                          {item.fechaEntrega ? ` · ${item.fechaEntrega}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-700">{item.area}</td>
                      <td className="px-3 py-2.5">
                        <span className="inline-block rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-[#0A2958]">
                          {item.estadoBotiquin}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.tapabocas}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.monogafas}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.guantesVaqueta}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.guanteQuirurgico}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.silbato}
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                        {item.libreta}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                        {canEdit() && (
                          <button
                            type="button"
                            onClick={() => {
                              setBotiquinToEdit(item);
                              setIsBotiquinModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {canAdmin() && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'botiquin_incentivo',
                                id: item.id,
                                label: `N° ${item.numeroItem} - ${item.nombresApellidos}`,
                              })
                            }
                            className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CONCEPTO DE APTITUD */}
      {activeTab === 'concepto' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Fecha Concepto</th>
                  <th className="px-4 py-3">Brigadista</th>
                  <th className="px-4 py-3">Sede / Rol</th>
                  <th className="px-4 py-3">Resultado</th>
                  <th className="px-4 py-3">Justificación / Médico</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConceptos.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-500">
                      <Stethoscope className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-700">No hay conceptos de aptitud registrados</p>
                      <p className="text-xs mt-1">
                        Registra la valoración médica desde el botón <strong>"Concepto Aptitud"</strong> o en la Sección 7 de la Hoja de Vida.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredConceptos.map((con) => (
                    <tr key={con.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-slate-800">{con.fechaConcepto || 'Pendiente'}</div>
                        {con.fechaVigenciaHasta && (
                          <div className="text-[11px] text-slate-500">
                            Vigencia: {con.fechaVigenciaHasta}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0A2958]">{con.nombreBrigadista}</div>
                        <div className="text-[11px] text-slate-500">C.C. {con.cedula}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-bold text-[#0A2958]">
                          {con.sedeId}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {con.rolBrigada || 'Brigadista Integral'}
                        </div>
                      </td>
                      <td className="px-4 py-3">{renderAptitudBadge(con.estadoAptitud)}</td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="truncate text-slate-700 font-medium">
                          {con.justificacionConcepto}
                        </p>
                        <div className="text-[11px] text-slate-500">
                          Médico: {con.nombreMedico || 'No especificado'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenConceptoPdf(con)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0A2958] hover:bg-blue-50 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#E60000]" />
                          <span>PDF</span>
                        </button>
                        {con.soporteArchivo && (
                          <a
                            href={con.soporteArchivo}
                            download={con.soporteNombre || `Soporte_${con.cedula}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Adjunto</span>
                          </a>
                        )}
                        {canEdit() && (
                          <button
                            type="button"
                            onClick={() => {
                              setConceptoToEdit(con);
                              setConceptoPrefillCedula(undefined);
                              setIsConceptoOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {canAdmin() && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: 'concepto',
                                id: con.id,
                                label: `${con.nombreBrigadista} (C.C. ${con.cedula})`,
                              })
                            }
                            className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modales */}
      <BrigadaInscripcionModal
        isOpen={isInscripcionOpen}
        onClose={() => setIsInscripcionOpen(false)}
        recordToEdit={inscripcionToEdit}
        onSaved={async (saved, showPdf) => {
          setIsInscripcionOpen(false);
          setBanner({
            type: 'success',
            message: `Acta de inscripción ${saved.numeroActa} guardada correctamente.`,
          });
          if (showPdf) {
            const pdf = await brigadaPdfService.generateInscripcionPdf(saved);
            setPdfPreview(pdf);
          }
        }}
      />

      <BrigadaHojaVidaModal
        isOpen={isHojaVidaOpen}
        onClose={() => setIsHojaVidaOpen(false)}
        recordToEdit={hojaVidaToEdit}
        prefillCedula={hojaVidaPrefillCedula}
        onSaved={async (saved, showPdf) => {
          setIsHojaVidaOpen(false);
          setBanner({
            type: 'success',
            message: `Hoja de Vida ${saved.codigoDocumento} guardada correctamente.`,
          });
          if (showPdf) {
            const pdf = await brigadaPdfService.generateHojaVidaPdf(saved);
            setPdfPreview(pdf);
          }
        }}
      />

      <BrigadaConceptoModal
        isOpen={isConceptoOpen}
        onClose={() => setIsConceptoOpen(false)}
        recordToEdit={conceptoToEdit}
        prefillCedula={conceptoPrefillCedula}
        onSaved={(saved) => {
          setIsConceptoOpen(false);
          setBanner({
            type: 'success',
            message: `Concepto de aptitud (${saved.estadoAptitud === 'APTO' ? 'Apto' : saved.estadoAptitud === 'NO_APTO' ? 'No Apto' : 'Pendiente'}) actualizado para ${saved.nombreBrigadista}.`,
          });
        }}
      />

      <BrigadaBotiquinIncentivoModal
        isOpen={isBotiquinModalOpen}
        onClose={() => setIsBotiquinModalOpen(false)}
        recordToEdit={botiquinToEdit}
        nextNumeroItem={
          botiquinIncentivos.reduce((max, x) => Math.max(max, Number(x.numeroItem) || 0), 0) + 1
        }
        onSaved={(saved) => {
          setIsBotiquinModalOpen(false);
          setActiveTab('botiquin_incentivo');
          setBanner({
            type: 'success',
            message: `Entrega de botiquín e incentivo N° ${saved.numeroItem} guardada para ${saved.nombresApellidos}.`,
          });
        }}
      />

      <BrigadaPdfPreviewModal
        pdfResult={pdfPreview}
        onClose={() => setPdfPreview(null)}
      />

      {/* Confirmación Eliminación */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-red-50 border-b border-red-100 p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-red-900">Confirmar Eliminación</h3>
                <p className="text-[11px] text-red-700">Esta acción quedará registrada en auditoría.</p>
              </div>
            </div>
            <div className="p-5 text-xs text-slate-700">
              ¿Está seguro de eliminar el registro <strong>{deleteTarget.label}</strong>?
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-[#E60000] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
