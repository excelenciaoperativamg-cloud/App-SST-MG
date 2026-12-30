import { Role, UserProfile } from './index';
import { formatSedeShort } from '../config/constants';

export type AppModulePermissionKey =
  | 'dashboard_sst'
  | 'epp'
  | 'condiciones_inseguras'
  | 'emergencias_inspecciones'
  | 'emergencias_brigada'
  | 'emergencias_coe'
  | 'emergencias_lideres'
  | 'pesv'
  | 'alturas_hv'
  | 'alturas_permiso_tsa'
  | 'reservorio'
  | 'mipe';

export interface PermissionModuleMeta {
  key: AppModulePermissionKey;
  group: string;
  label: string;
  description: string;
}

export const APP_PERMISSION_MODULES: PermissionModuleMeta[] = [
  {
    key: 'dashboard_sst',
    group: 'General',
    label: 'Dashboard SST',
    description: 'Panel principal con gráficas, métricas y KPIs del sistema SG-SST.',
  },
  {
    key: 'epp',
    group: 'Personal',
    label: 'Entrega Epp´s MG',
    description: 'Registro y control de entrega de elementos de protección personal.',
  },
  {
    key: 'condiciones_inseguras',
    group: 'Personal',
    label: 'Condiciones Inseguras',
    description: 'Reporte y seguimiento de condiciones inseguras conectadas con Otras Inspecciones.',
  },
  {
    key: 'emergencias_inspecciones',
    group: 'Plan Emergencias',
    label: 'Inspecciones Emergencias',
    description: 'Formatos de inspección de extintores, botiquines, camillas y salidas.',
  },
  {
    key: 'emergencias_brigada',
    group: 'Plan Emergencias',
    label: 'Brigada',
    description: 'Inscripciones, hojas de vida, conceptos de aptitud y gestión de brigadistas.',
  },
  {
    key: 'emergencias_coe',
    group: 'Plan Emergencias',
    label: 'COE',
    description: 'Módulo del Comité Operativo de Emergencias.',
  },
  {
    key: 'emergencias_lideres',
    group: 'Plan Emergencias',
    label: 'Líderes Evacuación',
    description: 'Rutas de evacuación, puntos de encuentro y conteo por sede.',
  },
  {
    key: 'pesv',
    group: 'PESV',
    label: 'Movilidad Segura',
    description: 'Plan Estratégico de Seguridad Vial, vehículos, conductores y documentos.',
  },
  {
    key: 'alturas_hv',
    group: 'Alturas',
    label: 'HV Escaleras',
    description: 'Hojas de vida e inspecciones de escaleras, arnés y eslinga.',
  },
  {
    key: 'alturas_permiso_tsa',
    group: 'Alturas',
    label: 'Permiso TSA',
    description: 'Permiso de Trabajo Seguro en Alturas y listas de verificación.',
  },
  {
    key: 'reservorio',
    group: 'Reservorio',
    label: 'Permiso Trabajo en Reservorio',
    description: 'Permiso para trabajo seguro en reservorio, lista de chequeo, socialización, autorización y cierre.',
  },
  {
    key: 'mipe',
    group: 'MIPE',
    label: 'Plagas y Enfermedades',
    description: 'Módulo de Manejo Integrado de Plagas y Enfermedades.',
  },
];

export interface AllowedPersonEntry {
  id: string; // cédula, código, correo o usuario (ej: paula.hernandez)
  nombre: string;
  cargo?: string;
  sede?: string; // formato corto MG, HA, SC, JA, ER o TODAS
  source?: 'maestro' | 'usuario';
}

export interface FormPermissionConfig {
  moduleKey: AppModulePermissionKey;
  allowAll: boolean; // Acceso libre para todo el personal del Maestro
  allowedSedes: string[]; // Códigos cortos: MG, HA, SC, JA, ER
  cargoKeywords: string[]; // Reglas "Contiene: ..."
  allowedCargos: string[]; // Cargos exactos seleccionados del Maestro
  allowedPersonas: AllowedPersonEntry[]; // Personas/usuarios específicamente habilitados
  deniedPersonas?: AllowedPersonEntry[]; // Personas/usuarios explícitamente excluidos
  updatedAt?: string;
  updatedBy?: string;
}

export type FormPermissionsMap = Record<AppModulePermissionKey, FormPermissionConfig>;

export interface ModulePermissionLevel {
  view: boolean;
  edit: boolean;
  delete: boolean;
}

export function normalizePermText(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getUsernamePrefix(emailOrId?: string): string {
  const norm = normalizePermText(emailOrId);
  return norm.includes('@') ? norm.split('@')[0] : norm;
}

export function personMatchesUser(
  entry: AllowedPersonEntry,
  user: Pick<UserProfile, 'uid' | 'email' | 'displayName'>
): boolean {
  const pid = normalizePermText(entry.id);
  const pname = normalizePermText(entry.nombre);
  const userUid = normalizePermText(user.uid);
  const userEmail = normalizePermText(user.email);
  const userPrefix = getUsernamePrefix(userEmail);
  const userName = normalizePermText(user.displayName);

  if (pid) {
    if (pid === userUid || pid === userEmail || (userPrefix && pid === userPrefix)) {
      return true;
    }
    const pidPrefix = getUsernamePrefix(pid);
    if (pidPrefix && userPrefix && pid.includes('@') === false && pidPrefix === userPrefix) {
      return true;
    }
    if (pid.includes('@') && pidPrefix && pidPrefix === userPrefix) {
      return true;
    }
  }

  if (pname && userName && pname === userName) {
    return true;
  }

  return false;
}

export function samePersonEntry(a: AllowedPersonEntry, b: AllowedPersonEntry): boolean {
  const aid = normalizePermText(a.id);
  const bid = normalizePermText(b.id);
  if (aid && bid) {
    if (aid === bid) return true;
    const ap = getUsernamePrefix(aid);
    const bp = getUsernamePrefix(bid);
    if ((aid.includes('@') || bid.includes('@')) && ap && ap === bp) {
      return true;
    }
  }
  const an = normalizePermText(a.nombre);
  const bn = normalizePermText(b.nombre);
  return Boolean(an && bn && an === bn);
}

export function createDefaultFormPermission(
  moduleKey: AppModulePermissionKey
): FormPermissionConfig {
  return {
    moduleKey,
    allowAll: true,
    allowedSedes: [],
    cargoKeywords: [],
    allowedCargos: [],
    allowedPersonas: [],
    deniedPersonas: [],
  };
}

export function createDefaultFormPermissionsMap(): FormPermissionsMap {
  const map = {} as FormPermissionsMap;
  for (const mod of APP_PERMISSION_MODULES) {
    map[mod.key] = createDefaultFormPermission(mod.key);
  }
  return map;
}

/**
 * Calcula cuántos trabajadores activos del Maestro tienen acceso según la configuración del formulario
 */
export function countEnabledWorkersForForm(
  config: FormPermissionConfig,
  activeWorkers: Array<{
    id?: string;
    cedula?: string;
    nombre?: string;
    cargo?: string;
    puesto?: string;
    sedeId?: string;
  }>
): number {
  const deniedList = config.deniedPersonas || [];
  const deniedIds = new Set(deniedList.map((p) => normalizePermText(p.id)).filter(Boolean));
  const deniedNames = new Set(deniedList.map((p) => normalizePermText(p.nombre)).filter(Boolean));

  const isDenied = (w: { id?: string; cedula?: string; nombre?: string }) => {
    const wId = normalizePermText(w.cedula || w.id);
    const wName = normalizePermText(w.nombre);
    return (wId && deniedIds.has(wId)) || (wName && deniedNames.has(wName));
  };

  if (config.allowAll) {
    if (deniedList.length === 0) return activeWorkers.length;
    return activeWorkers.filter((w) => !isDenied(w)).length;
  }

  const sedesSet = new Set(config.allowedSedes.map((s) => formatSedeShort(s)));
  const cargosSet = new Set(config.allowedCargos.map((c) => normalizePermText(c)));
  const keywords = config.cargoKeywords.map((k) => normalizePermText(k)).filter(Boolean);
  const personasIds = new Set(
    config.allowedPersonas.map((p) => normalizePermText(p.id)).filter(Boolean)
  );
  const personasNames = new Set(
    config.allowedPersonas.map((p) => normalizePermText(p.nombre)).filter(Boolean)
  );

  let count = 0;
  for (const w of activeWorkers) {
    if (isDenied(w)) continue;
    const wId = normalizePermText(w.cedula || w.id);
    const wName = normalizePermText(w.nombre);
    const wSede = formatSedeShort(w.sedeId);
    const wCargo = normalizePermText(w.cargo || w.puesto);

    const byPersona =
      (wId && personasIds.has(wId)) || (wName && personasNames.has(wName));
    const bySede = Boolean(wSede && sedesSet.has(wSede));
    const byCargoExact = Boolean(wCargo && cargosSet.has(wCargo));
    const byKeyword = Boolean(
      wCargo && keywords.some((kw) => wCargo.includes(kw))
    );

    if (byPersona || bySede || byCargoExact || byKeyword) {
      count += 1;
    }
  }
  return count;
}

export function getDefaultModulePermissionForRole(role: Role): ModulePermissionLevel {
  if (role === 'admin') {
    return { view: true, edit: true, delete: true };
  }
  if (role === 'sst_lead' || role === 'site_lead') {
    return { view: true, edit: true, delete: false };
  }
  return { view: true, edit: false, delete: false };
}

/**
 * Resuelve el permiso efectivo de un usuario para un formulario/módulo.
 * Los administradores siempre conservan acceso garantizado.
 * Las exclusiones explícitas (deniedPersonas) tienen prioridad sobre acceso libre/sede/cargo.
 */
export function resolveFormPermission(
  user: UserProfile | null,
  moduleKey: AppModulePermissionKey,
  permissionsMap: FormPermissionsMap
): ModulePermissionLevel {
  if (!user) return { view: false, edit: false, delete: false };
  if (user.role === 'admin') return { view: true, edit: true, delete: true };

  const cfg = permissionsMap?.[moduleKey] || createDefaultFormPermission(moduleKey);
  const base = getDefaultModulePermissionForRole(user.role);

  const denied = (cfg.deniedPersonas || []).some((p) => personMatchesUser(p, user));
  if (denied) {
    return { view: false, edit: false, delete: false };
  }

  if (cfg.allowAll) {
    return base;
  }

  const userSede = formatSedeShort(user.siteId);
  const userCargo = normalizePermText(user.cargo);

  const bySede =
    userSede &&
    userSede !== 'TODAS' &&
    cfg.allowedSedes.some((s) => formatSedeShort(s) === userSede);

  const byCargoExact =
    userCargo &&
    cfg.allowedCargos.some((c) => normalizePermText(c) === userCargo);

  const byKeyword =
    userCargo &&
    cfg.cargoKeywords.some((kw) => {
      const n = normalizePermText(kw);
      return n && userCargo.includes(n);
    });

  const byPersona = cfg.allowedPersonas.some((p) => personMatchesUser(p, user));

  if (bySede || byCargoExact || byKeyword || byPersona) {
    return base;
  }

  return { view: false, edit: false, delete: false };
}

