import {
  PersonnelWorker,
  SSTRecord,
  Sede,
  Supervisor,
  EPS,
  ARL,
  MasterImportHistory,
  AuditLog,
} from '../types';
import {
  EntregaEPPMGRecord,
  EPPCatalogItem,
  CATALOGO_EPPS,
  CATALOGO_LABORES,
  CATALOGO_AREAS,
  CATALOGO_TIPO_ENTREGA,
  getMesEspanol,
  getAnioFecha,
  EPPDeliveryRecord,
  SSTResponsableItem,
  DEFAULT_SST_RESPONSABLES,
} from '../types/epp';
import {
  EmergencySheetData,
  EmergencySheetRow,
  EmergencyResponsableSST,
} from '../types/emergency';
import {
  BrigadaInscripcion,
  BrigadaHojaVida,
  BrigadaConceptoAptitud,
  BrigadistaConsolidado,
  BrigadaConceptoEstado,
  BrigadaBotiquinIncentivo,
} from '../types/brigada';
import {
  EscaleraHojaVida,
  EscaleraInspeccionFormato,
  PermisoTSARecord,
  InspeccionTSAChecklistRecord,
  TipoChecklistTSA,
  EpccHojaVidaRecord,
  TipoEPCCAlturas,
} from '../types/alturas';
import {
  ReservorioPermisoRecord,
  computeReservorioEstado,
} from '../types/reservorio';
import {
  CondicionInseguraRecord,
  DEFAULT_CONDICIONES_AREAS,
  normalizeTextKey,
} from '../types/condicionesInseguras';
import {
  APP_PERMISSION_MODULES,
  AllowedPersonEntry,
  AppModulePermissionKey,
  FormPermissionConfig,
  FormPermissionsMap,
  createDefaultFormPermission,
  createDefaultFormPermissionsMap,
  samePersonEntry,
} from '../types/permissions';
import { permissionsFirebaseService } from './permissionsFirebaseService';
import {
  INITIAL_SEDES,
  INITIAL_SUPERVISORES,
  INITIAL_EPS,
  INITIAL_ARL,
} from '../config/constants';
import { auditService } from './auditService';

// Storage keys
const KEYS = {
  PERSONNEL: 'mg_sst_personnel_master',
  RECORDS: 'mg_sst_records',
  EPP_DELIVERIES: 'mg_sst_entrega_epp_mg_v2',
  EPP_CATALOG: 'mg_sst_epps_catalog',
  EPP_LABORES: 'mg_sst_epps_labores',
  EPP_AREAS: 'mg_sst_epps_areas',
  EPP_TIPOS: 'mg_sst_epps_tipos_entrega',
  SEDES: 'mg_sst_sedes',
  SUPERVISORES: 'mg_sst_supervisores',
  EPS: 'mg_sst_eps',
  ARL: 'mg_sst_arl',
  IMPORT_HISTORY: 'mg_sst_import_history',
  EMERGENCY_SHEETS: 'mg_sst_emergency_sheets_v1',
  EMERGENCY_RESPONSABLES: 'mg_sst_emergency_responsables_v1',
  BRIGADA_INSCRIPCIONES: 'mg_sst_brigada_inscripciones_v1',
  BRIGADA_HOJAS_VIDA: 'mg_sst_brigada_hojas_vida_v1',
  BRIGADA_CONCEPTOS: 'mg_sst_brigada_conceptos_v1',
  BRIGADA_BOTIQUIN_INCENTIVO: 'mg_sst_brigada_botiquin_incentivo_v1',
  SST_RESPONSABLES: 'mg_sst_responsables_sst_v1',
  SST_RESPONSABLES_SEED_VERSION: 'mg_sst_responsables_seed_v',
  PLANES_ACCION: 'mg_sst_planes_accion_v1',
  ALTURAS_HV_ESCALERAS: 'mg_sst_alturas_hv_escaleras_v1',
  ALTURAS_INSPECCIONES_ESCALERA: 'mg_sst_alturas_inspecciones_escalera_v1',
  ALTURAS_PERMISOS_TSA: 'mg_sst_alturas_permisos_tsa_v1',
  ALTURAS_CHECKLISTS_TSA: 'mg_sst_alturas_checklists_tsa_v1',
  ALTURAS_HV_EPCC: 'mg_sst_alturas_hv_epcc_v1',
  RESERVORIO_PERMISOS: 'mg_sst_reservorio_permisos_v1',
  CONDICIONES_INSEGURAS: 'mg_sst_condiciones_inseguras_v1',
  CONDICIONES_AREAS: 'mg_sst_condiciones_areas_v1',
  FORM_PERMISSIONS: 'mg_sst_form_permissions_v2',
};

const SST_RESPONSABLES_SEED_VERSION = '2026-12-21-v2';

const DEFAULT_PLANES_ACCION: string[] = [
  'Limpieza',
  'Mantenimiento',
  'Cambio',
  'No Aplica',
];

// Initial sample seed workers from sheet Maestro of App_SST MG
const SEED_WORKERS: PersonnelWorker[] = [
  {
    id: '161008',
    cedula: '161008',
    nombre: 'ANGULO VEGA LUIS FERNANDO',
    fechaNacimiento: '1990-05-14',
    edad: 35,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-03-15',
    puesto: 'MIPE',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-03-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '125935',
    cedula: '125935',
    nombre: 'MEDINA PATIÑO DANIA LINEY',
    fechaNacimiento: '1993-08-20',
    edad: 32,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-06-01',
    puesto: 'CORTE - GYZ',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-06-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '743',
    cedula: '743',
    nombre: 'NOGUERA GETIAL MARGARITA DEL CARMEN',
    fechaNacimiento: '1985-11-04',
    edad: 40,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-11-10',
    puesto: 'CORTE - GYZ',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-11-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '191447',
    cedula: '191447',
    nombre: 'MONTILLA CABRERA LEONARDO',
    fechaNacimiento: '1989-02-17',
    edad: 37,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-02-01',
    puesto: 'RESIDUO POSCOSECHA',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-02-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '121184',
    cedula: '121184',
    nombre: 'AVILA CABALLERO GRISELDA',
    fechaNacimiento: '1992-09-30',
    edad: 33,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-08-15',
    puesto: 'BONCHADOR',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-08-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '153491',
    cedula: '153491',
    nombre: 'VELASQUEZ MERCADO CRISTIAN DAVID',
    fechaNacimiento: '1996-04-12',
    edad: 29,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-01-15',
    puesto: 'SURTIDO',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-01-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '131636',
    cedula: '131636',
    nombre: 'RAMIREZ ROMERO SEIDY WINNEHT',
    fechaNacimiento: '1994-07-22',
    edad: 31,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-09-01',
    puesto: 'BONCHADOR',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-09-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '120729',
    cedula: '120729',
    nombre: 'BOYACA CASTILLO JENNY LORENA',
    fechaNacimiento: '1991-10-18',
    edad: 34,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-05-10',
    puesto: 'BONCHADOR',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-05-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '204938',
    cedula: '204938',
    nombre: 'RIVAS SALAZAR WILFERDO JOSE',
    fechaNacimiento: '1987-12-05',
    edad: 38,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-03-20',
    puesto: 'RESIDUO POSCOSECHA',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-03-20T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '203402',
    cedula: '203402',
    nombre: 'MARTINEZ MARTINEZ LUIS MANUEL',
    fechaNacimiento: '1988-06-14',
    edad: 37,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-02-15',
    puesto: 'RESIDUO POSCOSECHA',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-02-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '14148',
    cedula: '14148',
    nombre: 'MERCADO CERPA ADRIANA MARCELA',
    fechaNacimiento: '1993-01-15',
    edad: 33,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-04-10',
    puesto: 'BONCHADOR',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-04-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '204174',
    cedula: '204174',
    nombre: 'VASQUEZ ORTIZ ANA MILENA',
    fechaNacimiento: '1995-03-25',
    edad: 31,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-04-01',
    puesto: 'BONCHADOR',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-04-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '203881',
    cedula: '203881',
    nombre: 'BAÑOS PONTON MARISOL',
    fechaNacimiento: '1990-11-12',
    edad: 35,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-03-01',
    puesto: 'BONCHADOR',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-03-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '77478',
    cedula: '77478',
    nombre: 'ALVARADO COLO DIANA PAOLA',
    fechaNacimiento: '1989-07-08',
    edad: 36,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-01-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-01-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '113605',
    cedula: '113605',
    nombre: 'LARA BRICEÑO JOSE ALEXANDER',
    fechaNacimiento: '1986-09-17',
    edad: 39,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-08-20',
    puesto: 'TRANSPORTADOR',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-08-20T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '3064',
    cedula: '3064',
    nombre: 'DELGADO LOZANO OSCAR ANTONIO',
    fechaNacimiento: '1984-05-30',
    edad: 41,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2018-06-15',
    puesto: 'TRANSPORTADOR',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2018-06-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '187205',
    cedula: '187205',
    nombre: 'CARDENAS PALLARES YULI KATERIN',
    fechaNacimiento: '1994-12-14',
    edad: 31,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-04-10',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-04-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '167186',
    cedula: '167186',
    nombre: 'GONZALEZ GONZALEZ DANNY CAROLINA',
    fechaNacimiento: '1992-03-08',
    edad: 33,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-09-01',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-09-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '164304',
    cedula: '164304',
    nombre: 'SUAREZ ANAYA ANA CAROLINA',
    fechaNacimiento: '1991-08-19',
    edad: 34,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-07-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-07-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '12942',
    cedula: '12942',
    nombre: 'AYALA JIMENEZ INGRITH ESTELA',
    fechaNacimiento: '1988-01-22',
    edad: 38,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-02-10',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-02-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '75409',
    cedula: '75409',
    nombre: 'LUNA HOYOS SANDRA MILENA',
    fechaNacimiento: '1987-04-16',
    edad: 38,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-05-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-05-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '93693',
    cedula: '93693',
    nombre: 'MARTINEZ SUAREZ CARLOS ALBEIRO',
    fechaNacimiento: '1985-10-30',
    edad: 40,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2018-09-01',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2018-09-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '187832',
    cedula: '187832',
    nombre: 'ROJAS GUILLEN KEINER',
    fechaNacimiento: '1993-06-05',
    edad: 32,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-05-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-05-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '150118',
    cedula: '150118',
    nombre: 'PEDROZO NIEVES ANDRES ALFONSO',
    fechaNacimiento: '1992-02-18',
    edad: 34,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-03-10',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-03-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '4048',
    cedula: '4048',
    nombre: 'ROMERO MORENO DIEGO ANDRES',
    fechaNacimiento: '1986-11-28',
    edad: 39,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2018-10-01',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2018-10-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '205205',
    cedula: '205205',
    nombre: 'FAJARDO OROZCO NEIDER FELIPE',
    fechaNacimiento: '1995-08-14',
    edad: 30,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2022-05-20',
    puesto: 'CORTE-BASES ALZ',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2022-05-20T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '169261',
    cedula: '169261',
    nombre: 'MOYA MIRANDA ABIMAEL DAVID',
    fechaNacimiento: '1993-09-02',
    edad: 32,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-01-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-01-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '173528',
    cedula: '173528',
    nombre: 'PUSHAINA JUSAYU LUIS EDUARDO',
    fechaNacimiento: '1994-04-20',
    edad: 31,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-03-01',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-03-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '109757',
    cedula: '109757',
    nombre: 'PEÑALOZA NUÑEZ JUAN ANTONIO',
    fechaNacimiento: '1988-12-10',
    edad: 37,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-07-15',
    puesto: 'DESBOTONE',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-07-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '4248',
    cedula: '4248',
    nombre: 'MAMBUSCAY PIEDAD ANGELY',
    fechaNacimiento: '1985-03-17',
    edad: 40,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2018-04-10',
    puesto: 'DESBOTONE',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2018-04-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '167841',
    cedula: '167841',
    nombre: 'ESCALANTE SILVA RUBI YUMARY',
    fechaNacimiento: '1992-07-29',
    edad: 33,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-11-01',
    puesto: 'CORTE-BASES ALZ',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-11-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '184629',
    cedula: '184629',
    nombre: 'HERNANDEZ MARTINEZ KATERINE',
    fechaNacimiento: '1994-01-15',
    edad: 32,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-08-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Salud Total EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-08-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '193584',
    cedula: '193584',
    nombre: 'GUTIÉRREZ GONZALEZ HUMBERTO ALBERTO',
    fechaNacimiento: '1990-10-04',
    edad: 35,
    genero: 'M',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-10-20',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Sanitas EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-10-20T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '125190',
    cedula: '125190',
    nombre: 'MARTINEZ NUÑEZ DINA LUZ',
    fechaNacimiento: '1988-05-18',
    edad: 37,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2019-09-01',
    puesto: 'SUPERVISOR',
    eps: 'Compensar EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2019-09-01T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '177123',
    cedula: '177123',
    nombre: 'HERNANDEZ JAIMES MARLIX KARINA',
    fechaNacimiento: '1993-03-12',
    edad: 32,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2021-02-15',
    puesto: 'CORTE-BASES ALZ',
    eps: 'Nueva EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2021-02-15T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: '151631',
    cedula: '151631',
    nombre: 'PUSHAINA IPUANA ROSA ISELA',
    fechaNacimiento: '1992-11-25',
    edad: 33,
    genero: 'F',
    sedeId: 'MG-HA',
    fechaIngreso: '2020-04-10',
    puesto: 'CORTE-BASES ALZ',
    eps: 'SURA EPS',
    arl: 'ARL SURA',
    estado: 'ACTIVO',
    createdAt: '2020-04-10T08:00:00.000Z',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
];

const LEGACY_FAKE_WORKER_CEDULAS = new Set(['1017123456', '1020456789', '1035678901']);
const LEGACY_FAKE_SUPERVISOR_IDS = new Set(['sup-1', 'sup-2', 'sup-3', 'sup-4', 'sup-5', 'sup-6', 'sup-7']);
const LEGACY_FAKE_SUPERVISOR_NAMES = new Set([
  'CARLOS MARIO RESTREPO',
  'ANDRÉS FELIPE GÓMEZ',
  'ANDRES FELIPE GOMEZ',
  'MARÍA EUGENIA SALAZAR',
  'MARIA EUGENIA SALAZAR',
  'JUAN DAVID CORREA',
  'GUILLERMO LEÓN VÉLEZ',
  'GUILLERMO LEON VELEZ',
  'MARTHA LUCÍA HENAO',
  'MARTHA LUCIA HENAO',
  'JORGE ELIÉCER MORA',
  'JORGE ELIECER MORA',
]);

// Initial SST Records for demonstration (real company names only)
const SEED_RECORDS: SSTRecord[] = [
  {
    id: 'rec-2026-001',
    numeroRegistro: 'EXT-2026-001',
    menuId: 'd19d30b0',
    subMenuId: 'sub-em-1',
    moduloNombre: 'Plan Emergencias',
    subModuloNombre: 'Extintores',
    fecha: '2026-02-15',
    sedeId: 'MG-MG',
    area: 'MIPE',
    supervisor: 'JERSSON SUAREZ',
    responsableRegistro: 'Supervisor SST',
    responsableEmail: 'sst@mgconsultores.com',
    estado: 'CERRADO',
    observaciones: 'Inspección mensual reglamentaria. Extintor multipropósito ABC 20lbs verificado. Presión en verde, pasador y precinto intactos, acceso despejado.',
    hallazgos: 'Todo en conformidad con la norma NFPA 10.',
    accionesPropuestas: 'Mantener señalización visible.',
    evidencias: [],
    createdAt: '2026-02-15T09:30:00.000Z',
    updatedAt: '2026-02-15T10:00:00.000Z',
    createdBy: 'sst@mgconsultores.com',
  },
  {
    id: 'rec-2026-002',
    numeroRegistro: 'EPP-2026-014',
    menuId: 'c9189227',
    subMenuId: 'sub-per-1',
    moduloNombre: 'Personal',
    subModuloNombre: 'Entrega EPP\'s',
    fecha: '2026-03-01',
    sedeId: 'MG-HA',
    area: 'GYPSO',
    supervisor: 'JULIO LOPEZ',
    cedulaTrabajador: '125935',
    nombreTrabajador: 'MEDINA PATIÑO DANIA LINEY',
    puestoTrabajador: 'CORTE - GYZ',
    responsableRegistro: 'Coordinador SST Sede',
    responsableEmail: 'sst@mgconsultores.com',
    estado: 'CERRADO',
    observaciones: 'Entrega de dotación de protección personal: Guante Kleenguard G40.',
    accionesPropuestas: 'Seguimiento de reposición.',
    evidencias: [],
    createdAt: '2026-03-01T14:15:00.000Z',
    updatedAt: '2026-03-01T14:30:00.000Z',
    createdBy: 'sst@mgconsultores.com',
  },
];

const SEED_ENTREGA_EPP_MG: EntregaEPPMGRecord[] = [];
const LEGACY_SEED_EPP_IDS = new Set(['epp-rec-001', 'epp-rec-002', 'epp-rec-003', 'epp-rec-004']);

let _batchDepth = 0;
let _pendingNotify = false;

export const storageService = {
  // Purge legacy demo workers, supervisors, and deliveries from browser cache
  cleanupLegacyCache() {
    try {
      // Remove obsolete old delivery cache key if present
      localStorage.removeItem('mg_sst_epp_deliveries');

      // Clean cached workers
      const storedWorkers = localStorage.getItem(KEYS.PERSONNEL);
      if (storedWorkers) {
        const parsed: PersonnelWorker[] = JSON.parse(storedWorkers);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(
            (w) => !LEGACY_FAKE_WORKER_CEDULAS.has(String(w.cedula || '').trim())
          );
          if (cleaned.length !== parsed.length) {
            localStorage.setItem(KEYS.PERSONNEL, JSON.stringify(cleaned));
          }
        }
      }

      // Clean cached supervisors
      const storedSups = localStorage.getItem(KEYS.SUPERVISORES);
      if (storedSups) {
        const parsed: Supervisor[] = JSON.parse(storedSups);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(
            (s) =>
              !LEGACY_FAKE_SUPERVISOR_IDS.has(String(s.id || '').trim()) &&
              !LEGACY_FAKE_SUPERVISOR_NAMES.has(String(s.supervisor || '').trim().toUpperCase())
          );
          if (cleaned.length !== parsed.length) {
            const next = cleaned.length > 0 ? cleaned : INITIAL_SUPERVISORES;
            localStorage.setItem(KEYS.SUPERVISORES, JSON.stringify(next));
          }
        }
      }

      // Clean cached SST records containing fake workers/supervisors
      const storedRecords = localStorage.getItem(KEYS.RECORDS);
      if (storedRecords) {
        const parsed: SSTRecord[] = JSON.parse(storedRecords);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(
            (r) =>
              !LEGACY_FAKE_WORKER_CEDULAS.has(String(r.cedulaTrabajador || '').trim()) &&
              !LEGACY_FAKE_SUPERVISOR_NAMES.has(String(r.supervisor || '').trim().toUpperCase())
          );
          if (cleaned.length !== parsed.length) {
            localStorage.setItem(KEYS.RECORDS, JSON.stringify(cleaned));
          }
        }
      }

      // Clean legacy seed EPP deliveries & compact oversized cached Base64 photos
      const storedDeliveries = localStorage.getItem(KEYS.EPP_DELIVERIES);
      if (storedDeliveries) {
        const parsed: EntregaEPPMGRecord[] = JSON.parse(storedDeliveries);
        if (Array.isArray(parsed)) {
          let changed = false;
          const cleaned = parsed
            .filter((d) => {
              const keep = !LEGACY_SEED_EPP_IDS.has(d.id);
              if (!keep) changed = true;
              return keep;
            })
            .map((d, idx) => {
              const next = { ...d };
              if (idx > 15 && typeof next.Foto_Entrega === 'string' && next.Foto_Entrega.startsWith('data:image') && next.Foto_Entrega.length > 40000) {
                next.Foto_Entrega = '[Imagen sincronizada]';
                changed = true;
              }
              return next;
            });
          if (changed) {
            this.safeSetItem(KEYS.EPP_DELIVERIES, JSON.stringify(cleaned));
          }
        }
      }

      // Compact any bloated audit logs from previous sessions
      auditService.compactLogs();
      localStorage.removeItem(KEYS.IMPORT_HISTORY);
    } catch {
      // Ignore parse errors
    }
  },

  safeSetItem(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (err: any) {
      const isQuota =
        err?.name === 'QuotaExceededError' ||
        err?.code === 22 ||
        err?.code === 1014 ||
        String(err?.message || '').toLowerCase().includes('quota');
      if (!isQuota) return false;

      // Free space by compacting audit logs first
      auditService.compactLogs();
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
  },

  saveDeliveriesWithQuotaFallback(list: EntregaEPPMGRecord[], priorityId?: string): void {
    if (this.safeSetItem(KEYS.EPP_DELIVERIES, JSON.stringify(list))) return;

    // Compact heavy base64 images on older items while preserving the newest/active item
    const compacted = list.map((item, idx) => {
      const isPriority = priorityId ? (item.id === priorityId || item.Id_Epp === priorityId) : idx === 0;
      if (isPriority) return item;
      const copy = { ...item };
      if (typeof copy.Foto_Entrega === 'string' && copy.Foto_Entrega.startsWith('data:image') && copy.Foto_Entrega.length > 15000) {
        copy.Foto_Entrega = '[Foto respaldada]';
      }
      if (typeof copy.Firma_Trabajador === 'string' && copy.Firma_Trabajador.startsWith('data:image') && copy.Firma_Trabajador.length > 15000) {
        copy.Firma_Trabajador = '[Firma digital]';
      }
      if (typeof copy.Firma_SST === 'string' && copy.Firma_SST.startsWith('data:image') && copy.Firma_SST.length > 15000) {
        copy.Firma_SST = '[Firma SST]';
      }
      return copy;
    });
    if (this.safeSetItem(KEYS.EPP_DELIVERIES, JSON.stringify(compacted))) return;

    // Last resort: compact even priority item's oversized image so metadata & text record always saves
    const minimal = compacted.map((item) => {
      const copy = { ...item };
      if (typeof copy.Foto_Entrega === 'string' && copy.Foto_Entrega.startsWith('data:image') && copy.Foto_Entrega.length > 80000) {
        copy.Foto_Entrega = '[Foto respaldada en Drive]';
      }
      return copy;
    });
    this.safeSetItem(KEYS.EPP_DELIVERIES, JSON.stringify(minimal));
  },

  saveRecordsWithQuotaFallback(list: SSTRecord[], priorityId?: string): void {
    if (this.safeSetItem(KEYS.RECORDS, JSON.stringify(list))) return;

    const compacted = list.map((rec, idx) => {
      const isPriority = priorityId ? rec.id === priorityId : idx === 0;
      if (isPriority) return rec;
      if (!rec.evidencias || rec.evidencias.length === 0) return rec;
      return {
        ...rec,
        evidencias: rec.evidencias.map((ev) => ({
          ...ev,
          url: ev.url.startsWith('data:image') && ev.url.length > 15000 ? '[Evidencia respaldada]' : ev.url,
        })),
      };
    });
    if (this.safeSetItem(KEYS.RECORDS, JSON.stringify(compacted))) return;

    const minimal = compacted.map((rec) => ({
      ...rec,
      evidencias: (rec.evidencias || []).map((ev) => ({
        ...ev,
        url: ev.url.startsWith('data:image') && ev.url.length > 80000 ? '[Evidencia en Drive]' : ev.url,
      })),
    }));
    this.safeSetItem(KEYS.RECORDS, JSON.stringify(minimal));
  },

  saveEmergencySheetsWithQuotaFallback(sheets: EmergencySheetData[]): void {
    if (this.safeSetItem(KEYS.EMERGENCY_SHEETS, JSON.stringify(sheets))) return;

    const compacted = sheets.map((sh) => ({
      ...sh,
      rows: sh.rows.map((row, idx) => {
        if (idx === 0) return row;
        const nextValues: Record<string, string> = {};
        Object.entries(row.values).forEach(([k, v]) => {
          nextValues[k] =
            typeof v === 'string' && v.startsWith('data:image') && v.length > 15000
              ? '[Imagen respaldada]'
              : v;
        });
        return { ...row, values: nextValues };
      }),
    }));
    this.safeSetItem(KEYS.EMERGENCY_SHEETS, JSON.stringify(compacted));
  },

  // Initialize storage with seeds if empty and scrub legacy fake cache entries
  init() {
    this.cleanupLegacyCache();

    if (!localStorage.getItem(KEYS.SEDES)) {
      localStorage.setItem(KEYS.SEDES, JSON.stringify(INITIAL_SEDES));
    }
    if (!localStorage.getItem(KEYS.SUPERVISORES)) {
      localStorage.setItem(KEYS.SUPERVISORES, JSON.stringify(INITIAL_SUPERVISORES));
    }
    if (!localStorage.getItem(KEYS.EPS)) {
      localStorage.setItem(KEYS.EPS, JSON.stringify(INITIAL_EPS));
    }
    if (!localStorage.getItem(KEYS.ARL)) {
      localStorage.setItem(KEYS.ARL, JSON.stringify(INITIAL_ARL));
    }
    if (!localStorage.getItem(KEYS.PERSONNEL)) {
      localStorage.setItem(KEYS.PERSONNEL, JSON.stringify(SEED_WORKERS));
    }
    if (!localStorage.getItem(KEYS.RECORDS)) {
      localStorage.setItem(KEYS.RECORDS, JSON.stringify(SEED_RECORDS));
    }
    if (!localStorage.getItem(KEYS.EPP_CATALOG)) {
      localStorage.setItem(KEYS.EPP_CATALOG, JSON.stringify(CATALOGO_EPPS));
    }
    if (!localStorage.getItem(KEYS.EPP_DELIVERIES)) {
      localStorage.setItem(KEYS.EPP_DELIVERIES, JSON.stringify(SEED_ENTREGA_EPP_MG));
    }
    if (localStorage.getItem(KEYS.SST_RESPONSABLES_SEED_VERSION) !== SST_RESPONSABLES_SEED_VERSION) {
      this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify(DEFAULT_SST_RESPONSABLES));
      this.safeSetItem(KEYS.EMERGENCY_RESPONSABLES, JSON.stringify([]));
      this.safeSetItem(KEYS.SST_RESPONSABLES_SEED_VERSION, SST_RESPONSABLES_SEED_VERSION);
    }
  },

  // ---------------- PERSONNEL MASTER ----------------
  isActiveWorkerRecord(worker?: Partial<PersonnelWorker> | null): boolean {
    if (!worker) return false;
    const estadoUpper = String(worker.estado || 'ACTIVO').trim().toUpperCase();
    return estadoUpper === 'ACTIVO' || estadoUpper === 'ACTIVA';
  },

  getWorkers(): PersonnelWorker[] {
    try {
      const stored = localStorage.getItem(KEYS.PERSONNEL);
      if (!stored) return SEED_WORKERS.filter((w) => this.isActiveWorkerRecord(w));
      const parsed: PersonnelWorker[] = JSON.parse(stored);
      if (!Array.isArray(parsed)) return SEED_WORKERS.filter((w) => this.isActiveWorkerRecord(w));
      const cleaned = parsed.filter(
        (w) =>
          !LEGACY_FAKE_WORKER_CEDULAS.has(String(w.cedula).trim()) &&
          this.isActiveWorkerRecord(w)
      );
      if (cleaned.length !== parsed.length) {
        this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      return SEED_WORKERS.filter((w) => this.isActiveWorkerRecord(w));
    }
  },

  getWorkerByCedula(cedula: string): PersonnelWorker | undefined {
    const list = this.getWorkers();
    return list.find((w) => String(w.cedula).trim() === String(cedula).trim());
  },

  saveWorker(worker: PersonnelWorker, auditUser: { email: string; name: string }): PersonnelWorker {
    const workers = this.getWorkers();
    const index = workers.findIndex((w) => w.cedula === worker.cedula);

    if (!this.isActiveWorkerRecord(worker)) {
      if (index !== -1) {
        const updatedWorkers = workers.filter((w) => w.cedula !== worker.cedula);
        this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(updatedWorkers));
        auditService.log(
          auditUser.email,
          auditUser.name,
          'CAMBIO_ESTADO',
          'Maestro de Personal',
          worker.cedula,
          `Retiro del Maestro de Personal: ${worker.nombre} (C.C. ${worker.cedula})`
        );
        this.notify();
      }
      return worker;
    }

    let updatedWorkers: PersonnelWorker[];
    const isNew = index === -1;
    const activeWorker: PersonnelWorker = { ...worker, estado: 'ACTIVO' };

    if (isNew) {
      updatedWorkers = [activeWorker, ...workers];
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        'Maestro de Personal',
        activeWorker.cedula,
        `Ingreso de trabajador ${activeWorker.nombre} (C.C. ${activeWorker.cedula})`,
        undefined,
        activeWorker
      );
    } else {
      const prev = workers[index];
      updatedWorkers = [...workers];
      updatedWorkers[index] = { ...activeWorker, updatedAt: new Date().toISOString() };
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        'Maestro de Personal',
        activeWorker.cedula,
        `Actualización de trabajador ${activeWorker.nombre} (C.C. ${activeWorker.cedula})`,
        prev,
        activeWorker
      );
    }

    this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(updatedWorkers));
    this.notify();
    return activeWorker;
  },

  bulkUpsertWorkers(
    workersToUpsert: PersonnelWorker[],
    auditUser: { email: string; name: string }
  ) {
    const existingWorkers = this.getWorkers();
    const map = new Map<string, PersonnelWorker>();
    existingWorkers.forEach((w) => {
      if (this.isActiveWorkerRecord(w)) {
        map.set(w.cedula, w);
      }
    });

    let activeCount = 0;
    workersToUpsert.forEach((w) => {
      if (this.isActiveWorkerRecord(w)) {
        map.set(w.cedula, { ...w, estado: 'ACTIVO' });
        activeCount++;
      } else {
        map.delete(w.cedula);
      }
    });

    const updatedList = Array.from(map.values());
    this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(updatedList));

    auditService.log(
      auditUser.email,
      auditUser.name,
      'ACTUALIZAR_MAESTRO',
      'Maestro de Personal',
      `bulk-${Date.now()}`,
      `Actualización masiva: ${activeCount} trabajadores activos procesados.`,
      undefined,
      { count: activeCount }
    );

    this.notify();
  },

  replaceWorkersFromRemote(remoteWorkers: PersonnelWorker[]) {
    if (!Array.isArray(remoteWorkers) || remoteWorkers.length === 0) return;
    const existingMap = new Map(this.getWorkers().map((w) => [String(w.cedula).trim(), w]));
    const cleaned = remoteWorkers
      .filter(
        (w) =>
          !LEGACY_FAKE_WORKER_CEDULAS.has(String(w.cedula).trim()) &&
          this.isActiveWorkerRecord(w)
      )
      .map((w) => {
        const prev = existingMap.get(String(w.cedula).trim());
        const hasRemoteBirth = Boolean(w.fechaNacimiento && String(w.fechaNacimiento).trim());
        const hasRemoteJoin = Boolean(w.fechaIngreso && String(w.fechaIngreso).trim());
        const hasRemoteAge = typeof w.edad === 'number' && w.edad > 0;

        const fechaNacimiento = hasRemoteBirth ? String(w.fechaNacimiento).trim() : (prev?.fechaNacimiento || '');
        const fechaIngreso = hasRemoteJoin ? String(w.fechaIngreso).trim() : (prev?.fechaIngreso || '');

        let edad = hasRemoteAge ? w.edad : (prev?.edad && prev.edad > 0 ? prev.edad : 0);
        if ((!edad || edad <= 0) && fechaNacimiento && /^\d{4}-\d{2}-\d{2}/.test(fechaNacimiento)) {
          const [y, m, d] = fechaNacimiento.split('-').map(Number);
          const today = new Date();
          let calc = today.getFullYear() - y;
          if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) {
            calc--;
          }
          if (calc > 0 && calc < 110) edad = calc;
        }

        const genero =
          hasRemoteBirth || hasRemoteAge
            ? w.genero || prev?.genero || 'M'
            : prev?.genero || w.genero || 'M';

        return {
          ...w,
          estado: 'ACTIVO' as const,
          fechaNacimiento,
          fechaIngreso,
          edad,
          genero,
        };
      });
    this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(cleaned));
    this.notify();
  },

  markWorkersInactive(
    cedulas: string[],
    auditUser: { email: string; name: string }
  ) {
    if (cedulas.length === 0) return;
    const workers = this.getWorkers();
    const cedulaSet = new Set(cedulas.map((c) => String(c).trim()));
    const updated = workers.filter(
      (w) => !cedulaSet.has(String(w.cedula).trim()) && this.isActiveWorkerRecord(w)
    );
    const removedCount = workers.length - updated.length;

    this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(updated));

    auditService.log(
      auditUser.email,
      auditUser.name,
      'CAMBIO_ESTADO',
      'Maestro de Personal',
      `retiro-${Date.now()}`,
      `Retirados del Maestro de Personal ${removedCount} trabajadores inactivos o no presentes en archivo maestro.`,
      undefined,
      { cedulas }
    );

    this.notify();
  },

  // ---------------- SST RECORDS ----------------
  getRecords(filters?: {
    sedeId?: string;
    menuId?: string;
    subMenuId?: string;
    estado?: string;
    fechaInicio?: string;
    fechaFin?: string;
    cedulaTrabajador?: string;
    search?: string;
  }): SSTRecord[] {
    let list: SSTRecord[] = [];
    try {
      const stored = localStorage.getItem(KEYS.RECORDS);
      const parsed = stored ? JSON.parse(stored) : SEED_RECORDS;
      list = Array.isArray(parsed)
        ? parsed.filter(
            (r) =>
              !LEGACY_FAKE_WORKER_CEDULAS.has(String(r.cedulaTrabajador || '').trim()) &&
              !LEGACY_FAKE_SUPERVISOR_NAMES.has(String(r.supervisor || '').trim().toUpperCase())
          )
        : SEED_RECORDS;
    } catch {
      list = SEED_RECORDS;
    }

    if (!filters) return list;

    return list.filter((r) => {
      if (filters.sedeId && filters.sedeId !== 'TODAS' && r.sedeId !== filters.sedeId) return false;
      if (filters.menuId && r.menuId !== filters.menuId) return false;
      if (filters.subMenuId && r.subMenuId !== filters.subMenuId) return false;
      if (filters.estado && filters.estado !== 'TODOS' && r.estado !== filters.estado) return false;
      if (filters.cedulaTrabajador && r.cedulaTrabajador !== filters.cedulaTrabajador) return false;
      if (filters.fechaInicio && r.fecha < filters.fechaInicio) return false;
      if (filters.fechaFin && r.fecha > filters.fechaFin) return false;
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const matches =
          r.numeroRegistro.toLowerCase().includes(query) ||
          r.moduloNombre.toLowerCase().includes(query) ||
          r.subModuloNombre.toLowerCase().includes(query) ||
          r.area.toLowerCase().includes(query) ||
          (r.nombreTrabajador && r.nombreTrabajador.toLowerCase().includes(query)) ||
          (r.cedulaTrabajador && r.cedulaTrabajador.toLowerCase().includes(query)) ||
          r.observaciones.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });
  },

  getRecordById(id: string): SSTRecord | undefined {
    const list = this.getRecords();
    return list.find((r) => r.id === id);
  },

  saveRecord(record: SSTRecord, auditUser: { email: string; name: string }): SSTRecord {
    const records = this.getRecords();
    const index = records.findIndex((r) => r.id === record.id);
    let updatedRecords: SSTRecord[];
    const isNew = index === -1;

    if (isNew) {
      updatedRecords = [record, ...records];
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        record.subModuloNombre,
        record.numeroRegistro,
        `Creación de registro ${record.numeroRegistro} en sede ${record.sedeId}`,
        undefined,
        record
      );
    } else {
      const prev = records[index];
      updatedRecords = [...records];
      updatedRecords[index] = { ...record, updatedAt: new Date().toISOString() };
      
      const accion = prev.estado !== record.estado ? 'CAMBIO_ESTADO' : 'EDITAR';
      auditService.log(
        auditUser.email,
        auditUser.name,
        accion,
        record.subModuloNombre,
        record.numeroRegistro,
        `Modificación de registro ${record.numeroRegistro} (Estado: ${record.estado})`,
        prev,
        record
      );
    }

    this.saveRecordsWithQuotaFallback(updatedRecords, record.id);
    this.notify();
    return record;
  },

  deleteRecord(id: string, auditUser: { email: string; name: string }): boolean {
    const records = this.getRecords();
    const target = records.find((r) => r.id === id);
    if (!target) return false;

    const filtered = records.filter((r) => r.id !== id);
    this.saveRecordsWithQuotaFallback(filtered);

    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      target.subModuloNombre,
      target.numeroRegistro,
      `Eliminación autorizada de registro ${target.numeroRegistro} por administrador`,
      target,
      undefined
    );

    this.notify();
    return true;
  },

  syncSSTRecordsFromRemote(remoteRecords: SSTRecord[]) {
    if (!Array.isArray(remoteRecords)) return;
    const cleaned = remoteRecords.filter(
      (r) =>
        !LEGACY_FAKE_WORKER_CEDULAS.has(String(r.cedulaTrabajador || '').trim()) &&
        !LEGACY_FAKE_SUPERVISOR_NAMES.has(String(r.supervisor || '').trim().toUpperCase())
    );
    this.saveRecordsWithQuotaFallback(cleaned);
    this.notify();
  },

  // ---------------- HOJA OFICIAL: ENTREGA EPP'S MG ----------------
  getEntregaEPPRecords(filters?: {
    sedeId?: string;
    estado?: string;
    search?: string;
    cedulaTrabajador?: string;
  }): EntregaEPPMGRecord[] {
    let list: EntregaEPPMGRecord[];
    try {
      const stored = localStorage.getItem(KEYS.EPP_DELIVERIES);
      const parsed: EntregaEPPMGRecord[] = stored ? JSON.parse(stored) : SEED_ENTREGA_EPP_MG;
      list = Array.isArray(parsed)
        ? parsed.filter((item) => !LEGACY_SEED_EPP_IDS.has(item.id))
        : [];
    } catch {
      list = [];
    }

    if (!filters) return list;

    return list.filter((item) => {
      if (filters.sedeId && filters.sedeId !== 'TODAS' && item.Sede !== filters.sedeId) return false;
      if (filters.estado && filters.estado !== 'TODOS' && item.Estado !== filters.estado) return false;
      if (filters.cedulaTrabajador && item.Cédula !== filters.cedulaTrabajador) return false;
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const matches =
          (item.Id_Epp && item.Id_Epp.toLowerCase().includes(query)) ||
          (item.Nombre && item.Nombre.toLowerCase().includes(query)) ||
          (item.Cédula && item.Cédula.toLowerCase().includes(query)) ||
          (item.Labor && item.Labor.toLowerCase().includes(query)) ||
          (item.Area && item.Area.toLowerCase().includes(query)) ||
          (item.Supervisor && item.Supervisor.toLowerCase().includes(query)) ||
          (item.Código_Epp && item.Código_Epp.toLowerCase().includes(query)) ||
          (item.Epp && item.Epp.toLowerCase().includes(query));
        if (!matches) return false;
      }
      return true;
    });
  },

  getEntregaEPPRecordById(id: string): EntregaEPPMGRecord | undefined {
    const list = this.getEntregaEPPRecords();
    return list.find((d) => d.id === id || d.Id_Epp === id);
  },

  saveEntregaEPPRecord(record: EntregaEPPMGRecord, auditUser: { email: string; name: string }): EntregaEPPMGRecord {
    const list = this.getEntregaEPPRecords();
    const index = list.findIndex((d) => d.id === record.id || d.Id_Epp === record.Id_Epp);
    let updated: EntregaEPPMGRecord[];
    const isNew = index === -1;

    // Ensure year and month are auto-calculated from date
    const itemToSave: EntregaEPPMGRecord = {
      ...record,
      Año: record.Año || getAnioFecha(record.Fecha),
      Mes: record.Mes || getMesEspanol(record.Fecha),
      updatedAt: new Date().toISOString(),
    };

    if (isNew) {
      updated = [itemToSave, ...list];
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        "Entrega Epp´s MG",
        itemToSave.Id_Epp,
        `Registro de Entrega de EPP ${itemToSave.Id_Epp} para ${itemToSave.Nombre} (C.C. ${itemToSave.Cédula}) en sede ${itemToSave.Sede}. Elemento: ${itemToSave.Epp} | Costo: $${itemToSave.Costo}`,
        undefined,
        itemToSave
      );
    } else {
      const prev = list[index];
      updated = [...list];
      updated[index] = itemToSave;
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        "Entrega Epp´s MG",
        itemToSave.Id_Epp,
        `Actualización de Entrega de EPP ${itemToSave.Id_Epp} para ${itemToSave.Nombre}`,
        prev,
        itemToSave
      );
    }

    this.saveDeliveriesWithQuotaFallback(updated, itemToSave.id);
    this.notify();
    return itemToSave;
  },

  deleteEntregaEPPRecord(id: string, auditUser: { email: string; name: string }): boolean {
    const list = this.getEntregaEPPRecords();
    const target = list.find((d) => d.id === id || d.Id_Epp === id);
    if (!target) return false;

    const updated = list.filter((d) => d.id !== id && d.Id_Epp !== id);
    this.saveDeliveriesWithQuotaFallback(updated);

    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      "Entrega Epp´s MG",
      target.Id_Epp,
      `Eliminación del registro de Entrega de EPP ${target.Id_Epp} del trabajador ${target.Nombre}`,
      target,
      undefined
    );

    this.notify();
    return true;
  },

  // ---------------- HOJA DE COSTOS: EPP'S ----------------
  getEPPCatalog(): EPPCatalogItem[] {
    try {
      const stored = localStorage.getItem(KEYS.EPP_CATALOG);
      return stored ? JSON.parse(stored) : CATALOGO_EPPS;
    } catch {
      return CATALOGO_EPPS;
    }
  },

  getEPPCost(codigoEpp: string): number {
    const catalog = this.getEPPCatalog();
    const found = catalog.find(
      (c) =>
        c.codigoEpp.toLowerCase() === codigoEpp.toLowerCase() ||
        c.epp.toLowerCase() === codigoEpp.toLowerCase()
    );
    return found?.costo || 0;
  },

  saveEPPCatalogItem(item: EPPCatalogItem, auditUser: { email: string; name: string }): EPPCatalogItem {
    const list = this.getEPPCatalog();
    const idx = list.findIndex((c) => c.codigoEpp === item.codigoEpp);
    let updated: EPPCatalogItem[];
    if (idx === -1) {
      updated = [...list, item];
    } else {
      updated = [...list];
      updated[idx] = item;
    }
    localStorage.setItem(KEYS.EPP_CATALOG, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      "Catálogo Epp´s",
      item.codigoEpp,
      `Actualización de costo de ${item.epp}: $${item.costo}`
    );
    this.notify();
    return item;
  },

  setEPPCatalog(items: EPPCatalogItem[]) {
    if (!items || items.length === 0) return;
    localStorage.setItem(KEYS.EPP_CATALOG, JSON.stringify(items));
    this.notify();
  },

  getLabores(): string[] {
    try {
      const stored = localStorage.getItem(KEYS.EPP_LABORES);
      const parsed = stored ? JSON.parse(stored) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : CATALOGO_LABORES;
    } catch {
      return CATALOGO_LABORES;
    }
  },

  setLabores(items: string[]) {
    if (!items || items.length === 0) return;
    localStorage.setItem(KEYS.EPP_LABORES, JSON.stringify(items));
    this.notify();
  },

  getAreas(): string[] {
    try {
      const stored = localStorage.getItem(KEYS.EPP_AREAS);
      const parsed = stored ? JSON.parse(stored) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : CATALOGO_AREAS;
    } catch {
      return CATALOGO_AREAS;
    }
  },

  setAreas(items: string[]) {
    if (!items || items.length === 0) return;
    localStorage.setItem(KEYS.EPP_AREAS, JSON.stringify(items));
    this.notify();
  },

  getTiposEntrega(): string[] {
    try {
      const stored = localStorage.getItem(KEYS.EPP_TIPOS);
      const parsed = stored ? JSON.parse(stored) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : CATALOGO_TIPO_ENTREGA;
    } catch {
      return CATALOGO_TIPO_ENTREGA;
    }
  },

  setTiposEntrega(items: string[]) {
    if (!items || items.length === 0) return;
    localStorage.setItem(KEYS.EPP_TIPOS, JSON.stringify(items));
    this.notify();
  },

  syncDeliveriesFromRemote(remoteRecords: EntregaEPPMGRecord[]) {
    if (!Array.isArray(remoteRecords)) return;
    this.saveDeliveriesWithQuotaFallback(remoteRecords);
    this.notify();
  },

  // Métodos de conveniencia para compatibilidad
  getEPPDeliveries(filters?: any): any[] {
    return this.getEntregaEPPRecords(filters);
  },
  getEPPDeliveryById(id: string): any {
    return this.getEntregaEPPRecordById(id);
  },
  saveEPPDelivery(delivery: any, auditUser: { email: string; name: string }): any {
    return this.saveEntregaEPPRecord(delivery, auditUser);
  },
  deleteEPPDelivery(id: string, auditUser: { email: string; name: string }): boolean {
    return this.deleteEntregaEPPRecord(id, auditUser);
  },

  // ---------------- CATALOGS ----------------
  getSedes(): Sede[] {
    try {
      const stored = localStorage.getItem(KEYS.SEDES);
      return stored ? JSON.parse(stored) : INITIAL_SEDES;
    } catch {
      return INITIAL_SEDES;
    }
  },

  saveSede(sede: Sede, auditUser: { email: string; name: string }): Sede {
    const list = this.getSedes();
    const index = list.findIndex((s) => s.id === sede.id);
    let updated: Sede[];
    if (index === -1) {
      updated = [...list, sede];
    } else {
      updated = [...list];
      updated[index] = sede;
    }
    localStorage.setItem(KEYS.SEDES, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'CREAR',
      'Catálogo Sedes',
      sede.id,
      `Actualización de sede ${sede.nombre}`
    );
    this.notify();
    return sede;
  },

  getSupervisores(): Supervisor[] {
    try {
      const stored = localStorage.getItem(KEYS.SUPERVISORES);
      if (!stored) return INITIAL_SUPERVISORES;
      const parsed: Supervisor[] = JSON.parse(stored);
      if (!Array.isArray(parsed)) return INITIAL_SUPERVISORES;
      const cleaned = parsed.filter(
        (s) =>
          !LEGACY_FAKE_SUPERVISOR_IDS.has(String(s.id || '').trim()) &&
          !LEGACY_FAKE_SUPERVISOR_NAMES.has(String(s.supervisor || '').trim().toUpperCase())
      );
      if (cleaned.length !== parsed.length) {
        const next = cleaned.length > 0 ? cleaned : INITIAL_SUPERVISORES;
        localStorage.setItem(KEYS.SUPERVISORES, JSON.stringify(next));
        return next;
      }
      return cleaned;
    } catch {
      return INITIAL_SUPERVISORES;
    }
  },

  saveSupervisor(sup: Supervisor, auditUser: { email: string; name: string }): Supervisor {
    const list = this.getSupervisores();
    const index = list.findIndex((s) => s.id === sup.id);
    let updated: Supervisor[];
    if (index === -1) {
      updated = [...list, sup];
    } else {
      updated = [...list];
      updated[index] = sup;
    }
    localStorage.setItem(KEYS.SUPERVISORES, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'CREAR',
      'Catálogo Supervisores',
      sup.id,
      `Actualización de supervisor ${sup.supervisor}`
    );
    this.notify();
    return sup;
  },

  getEPS(): EPS[] {
    try {
      const stored = localStorage.getItem(KEYS.EPS);
      return stored ? JSON.parse(stored) : INITIAL_EPS;
    } catch {
      return INITIAL_EPS;
    }
  },

  getARL(): ARL[] {
    try {
      const stored = localStorage.getItem(KEYS.ARL);
      return stored ? JSON.parse(stored) : INITIAL_ARL;
    } catch {
      return INITIAL_ARL;
    }
  },

  // ---------------- IMPORT HISTORY ----------------
  getImportHistory(): MasterImportHistory[] {
    return [];
  },

  saveImportHistory(_entry: MasterImportHistory) {
    // Historial de Maestro deshabilitado por requerimiento operativo
  },

  // ---------------- BACKUP & RESTORE ----------------
  createFullBackup(auditUser: { email: string; name: string }) {
    const backupData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      exportedBy: auditUser.email,
      sedes: this.getSedes(),
      supervisores: this.getSupervisores(),
      eps: this.getEPS(),
      arl: this.getARL(),
      personnel: this.getWorkers(),
      records: this.getRecords(),
      eppDeliveries: this.getEPPDeliveries(),
      importHistory: this.getImportHistory(),
      auditLogs: auditService.getLogs(),
    };

    auditService.log(
      auditUser.email,
      auditUser.name,
      'RESPALDO',
      'Respaldos',
      `backup-${Date.now()}`,
      'Generación y descarga de respaldo completo de la base de datos SST'
    );

    return backupData;
  },

  restoreFullBackup(backupData: any, auditUser: { email: string; name: string }): { success: boolean; message: string } {
    if (!backupData || !backupData.personnel || !backupData.records) {
      return { success: false, message: 'El archivo de respaldo no tiene el formato válido requerido.' };
    }

    try {
      if (Array.isArray(backupData.sedes)) this.safeSetItem(KEYS.SEDES, JSON.stringify(backupData.sedes));
      if (Array.isArray(backupData.supervisores)) this.safeSetItem(KEYS.SUPERVISORES, JSON.stringify(backupData.supervisores));
      if (Array.isArray(backupData.eps)) this.safeSetItem(KEYS.EPS, JSON.stringify(backupData.eps));
      if (Array.isArray(backupData.arl)) this.safeSetItem(KEYS.ARL, JSON.stringify(backupData.arl));
      if (Array.isArray(backupData.personnel)) this.safeSetItem(KEYS.PERSONNEL, JSON.stringify(backupData.personnel));
      if (Array.isArray(backupData.records)) this.saveRecordsWithQuotaFallback(backupData.records);
      if (Array.isArray(backupData.eppDeliveries)) this.saveDeliveriesWithQuotaFallback(backupData.eppDeliveries);
      if (Array.isArray(backupData.importHistory)) this.safeSetItem(KEYS.IMPORT_HISTORY, JSON.stringify(backupData.importHistory));

      auditService.log(
        auditUser.email,
        auditUser.name,
        'RESPALDO',
        'Respaldos',
        `restore-${Date.now()}`,
        `Restauración total de información realizada por administrador. ${backupData.personnel.length} trabajadores y ${backupData.records.length} registros restaurados.`
      );

      this.notify();
      return { success: true, message: 'Base de datos restaurada exitosamente.' };
    } catch (e: any) {
      return { success: false, message: `Error al restaurar: ${e.message}` };
    }
  },

  isResponsablesSSTSheetName(sheetName: string): boolean {
    const norm = String(sheetName || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return norm === 'responsables sst' || norm === 'responsable sst';
  },

  resolveEmergencySedeCode(rawSede: string): string {
    const clean = String(rawSede || '').trim();
    if (!clean) return '';
    const upper = clean
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    if (upper === 'TODAS' || upper === 'ALL' || upper === 'GENERAL') {
      return 'TODAS';
    }
    const sedes = this.getSedes();
    const matched = sedes.find((s) => {
      const sId = s.id.toUpperCase();
      const sCod = s.codigo.toUpperCase();
      const sShort = sCod.includes('-') ? sCod.split('-').pop() || '' : sCod;
      const sNom = s.nombre
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return (
        sId === upper ||
        sCod === upper ||
        (sShort && sShort === upper) ||
        upper.startsWith(`${sCod} `) ||
        upper.startsWith(`${sCod}-`) ||
        upper.startsWith(`${sCod}—`) ||
        sNom === upper ||
        sNom.includes(upper)
      );
    });
    return matched ? matched.id : clean;
  },

  parseResponsablesSSTFromSheet(sheet: EmergencySheetData): EmergencyResponsableSST[] {
    if (!sheet || !Array.isArray(sheet.headers) || !Array.isArray(sheet.rows)) return [];
    const normH = (h: string) =>
      String(h || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

    const sedeHeader =
      sheet.headers.find((h) => {
        const nh = normH(h);
        return nh === 'sede' || nh === 'sede id' || nh === 'id sede' || nh === 'codigo sede' || nh.includes('sede');
      }) || '';

    const cedulaHeader =
      sheet.headers.find((h) => {
        const nh = normH(h);
        return nh.includes('cedula') || nh.includes('documento') || nh.includes('identificacion');
      }) || '';

    const cargoHeader =
      sheet.headers.find((h) => {
        const nh = normH(h);
        return nh.includes('cargo') || nh.includes('puesto') || nh.includes('labor') || nh === 'rol';
      }) || '';

    const estadoHeader =
      sheet.headers.find((h) => {
        const nh = normH(h);
        return nh === 'estado' || nh === 'activo' || nh === 'vigente';
      }) || '';

    const nameHeader =
      sheet.headers.find((h) => {
        const nh = normH(h);
        if (nh.includes('sede') || nh.includes('cedula') || nh.includes('cargo') || nh === 'estado' || nh === 'activo') {
          return false;
        }
        return (
          nh.includes('responsable') ||
          nh.includes('nombre') ||
          nh.includes('inspector') ||
          nh.includes('encargado') ||
          nh.includes('sst')
        );
      }) ||
      sheet.headers.find((h) => {
        const nh = normH(h);
        return (
          h !== sedeHeader &&
          h !== cedulaHeader &&
          h !== cargoHeader &&
          h !== estadoHeader &&
          nh !== 'id'
        );
      }) ||
      '';

    if (!nameHeader) return [];

    const parsed: EmergencyResponsableSST[] = [];
    const seen = new Set<string>();

    // Keep spreadsheet row order (sheet.rows is reversed on sync, so restore top-to-bottom order)
    const orderedRows = [...sheet.rows].sort(
      (a, b) => (a.rowNumber || 0) - (b.rowNumber || 0)
    );

    orderedRows.forEach((row) => {
      const nombre = String(row.values?.[nameHeader] || '').trim();
      if (!nombre) return;

      const estadoRaw = estadoHeader ? String(row.values?.[estadoHeader] || '').trim() : '';
      const estadoUpper = estadoRaw.toUpperCase();
      if (
        estadoUpper === 'INACTIVO' ||
        estadoUpper === 'INACTIVA' ||
        estadoUpper === 'NO' ||
        estadoUpper === 'FALSE' ||
        estadoUpper === '0'
      ) {
        return;
      }

      const sedeRaw = sedeHeader ? String(row.values?.[sedeHeader] || '').trim() : '';
      const sedeId = sedeRaw ? this.resolveEmergencySedeCode(sedeRaw) : 'TODAS';
      const dedupeKey = `${nombre.toUpperCase()}::${sedeId.toUpperCase()}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);

      parsed.push({
        nombre,
        sedeId,
        sedeRaw: sedeRaw || undefined,
        cedula: cedulaHeader ? String(row.values?.[cedulaHeader] || '').trim() || undefined : undefined,
        cargo: cargoHeader ? String(row.values?.[cargoHeader] || '').trim() || undefined : undefined,
        estado: estadoRaw || undefined,
      });
    });

    return parsed;
  },

  getEmergencyResponsables(): EmergencyResponsableSST[] {
    try {
      const stored = localStorage.getItem(KEYS.EMERGENCY_RESPONSABLES);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  setEmergencyResponsables(items: EmergencyResponsableSST[]) {
    if (!Array.isArray(items)) return;
    this.safeSetItem(KEYS.EMERGENCY_RESPONSABLES, JSON.stringify(items));
    this.notify();
  },

  getEmergencyResponsablesBySede(sedeId?: string): EmergencyResponsableSST[] {
    const emergencyAll = this.getEmergencyResponsables();
    const all: EmergencyResponsableSST[] =
      emergencyAll.length > 0
        ? emergencyAll
        : this.getSSTResponsables().map((item) => ({
            nombre: item.nombre,
            sedeId: item.sedeId,
            cargo: 'Responsable SST',
          }));
    const resolvedTarget = sedeId ? this.resolveEmergencySedeCode(sedeId).toUpperCase() : '';
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return all;
    }
    return all.filter((item) => {
      const itemSede = this.resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '').toUpperCase();
      return itemSede === resolvedTarget || itemSede === 'TODAS' || !itemSede;
    });
  },

  // ---------------- RESPONSABLES SST POR SEDE (AGREGAR / ELIMINAR) ----------------
  getSSTResponsables(): SSTResponsableItem[] {
    try {
      const stored = localStorage.getItem(KEYS.SST_RESPONSABLES);
      if (stored === null) {
        this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify(DEFAULT_SST_RESPONSABLES));
        return [...DEFAULT_SST_RESPONSABLES];
      }
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [...DEFAULT_SST_RESPONSABLES];
    }
  },

  getSSTResponsablesBySede(sedeId?: string): SSTResponsableItem[] {
    const all = this.getSSTResponsables();
    const resolvedTarget = sedeId ? this.resolveEmergencySedeCode(sedeId).toUpperCase() : '';
    if (!resolvedTarget || resolvedTarget === 'TODAS') {
      return all;
    }
    return all.filter(
      (item) => this.resolveEmergencySedeCode(item.sedeId).toUpperCase() === resolvedTarget
    );
  },

  addSSTResponsable(
    sedeId: string,
    nombre: string,
    auditUser?: { email: string; name: string }
  ): { added: boolean; item?: SSTResponsableItem; error?: string } {
    const cleanName = String(nombre || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      return { added: false, error: 'Ingresa el nombre del responsable SST.' };
    }
    const resolvedSede = this.resolveEmergencySedeCode(sedeId || 'MG-HA').toUpperCase();
    if (!resolvedSede || resolvedSede === 'TODAS') {
      return { added: false, error: 'Selecciona una sede específica para agregar el responsable.' };
    }

    const norm = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const list = this.getSSTResponsables();
    const duplicate = list.find(
      (item) =>
        this.resolveEmergencySedeCode(item.sedeId).toUpperCase() === resolvedSede &&
        norm(item.nombre) === norm(cleanName)
    );
    if (duplicate) {
      return {
        added: false,
        error: `"${duplicate.nombre}" ya está registrado en la sede ${resolvedSede}.`,
      };
    }

    const newItem: SSTResponsableItem = {
      id: `sst-resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sedeId: resolvedSede,
      nombre: cleanName,
    };

    const updated = [...list, newItem];
    this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify(updated));

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        'Responsable SST',
        newItem.id,
        `Agregado responsable SST "${newItem.nombre}" a la sede ${newItem.sedeId}`
      );
    }

    this.notify();
    return { added: true, item: newItem };
  },

  deleteSSTResponsable(id: string, auditUser?: { email: string; name: string }): boolean {
    const list = this.getSSTResponsables();
    const target = list.find((item) => item.id === id);
    if (!target) return false;

    const updated = list.filter((item) => item.id !== id);
    this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify(updated));

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        'Responsable SST',
        id,
        `Eliminado responsable SST "${target.nombre}" de la sede ${target.sedeId}`
      );
    }

    this.notify();
    return true;
  },

  addInspectionResponsable(
    sedeId: string,
    nombre: string,
    cargo = 'Responsable SST',
    auditUser?: { email: string; name: string }
  ): { added: boolean; item?: EmergencyResponsableSST; error?: string } {
    const cleanName = String(nombre || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      return { added: false, error: 'Ingresa el nombre del responsable de inspección.' };
    }
    const resolvedSede = this.resolveEmergencySedeCode(sedeId || '').toUpperCase();
    if (!resolvedSede || resolvedSede === 'TODAS') {
      return { added: false, error: 'Selecciona una sede específica para agregar el responsable.' };
    }

    const norm = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const emergencyList = this.getEmergencyResponsables();
    const sstList = this.getSSTResponsables();

    const activePool: EmergencyResponsableSST[] =
      emergencyList.length > 0
        ? emergencyList
        : sstList.map((s) => ({ nombre: s.nombre, sedeId: s.sedeId, cargo: 'Responsable SST' }));

    const duplicate = activePool.find((item) => {
      const itemSede = this.resolveEmergencySedeCode(item.sedeId || item.sedeRaw || '').toUpperCase();
      return (
        (itemSede === resolvedSede || itemSede === 'TODAS' || !itemSede) &&
        norm(item.nombre) === norm(cleanName)
      );
    });
    if (duplicate) {
      return {
        added: false,
        error: `"${duplicate.nombre}" ya está registrado en la sede ${resolvedSede}.`,
      };
    }

    const newEmergencyItem: EmergencyResponsableSST = {
      nombre: cleanName,
      sedeId: resolvedSede,
      cargo: String(cargo || '').trim() || 'Responsable SST',
    };

    if (emergencyList.length > 0) {
      this.safeSetItem(
        KEYS.EMERGENCY_RESPONSABLES,
        JSON.stringify([...emergencyList, newEmergencyItem])
      );
    }

    const sstDup = sstList.some(
      (item) =>
        this.resolveEmergencySedeCode(item.sedeId).toUpperCase() === resolvedSede &&
        norm(item.nombre) === norm(cleanName)
    );
    if (!sstDup) {
      const newSstItem: SSTResponsableItem = {
        id: `sst-resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sedeId: resolvedSede,
        nombre: cleanName,
      };
      this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify([...sstList, newSstItem]));
    }

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        'Responsable Inspección',
        `${resolvedSede}-${cleanName}`,
        `Agregado responsable de inspección "${cleanName}" en sede ${resolvedSede}`
      );
    }

    this.notify();
    return { added: true, item: newEmergencyItem };
  },

  deleteInspectionResponsable(
    sedeId: string,
    nombre: string,
    auditUser?: { email: string; name: string }
  ): boolean {
    const cleanName = String(nombre || '').trim();
    if (!cleanName) return false;
    const resolvedSede = this.resolveEmergencySedeCode(sedeId || '').toUpperCase();

    const norm = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const matchesTarget = (itemNombre: string, itemSedeRaw?: string) => {
      if (norm(itemNombre) !== norm(cleanName)) return false;
      if (!resolvedSede || resolvedSede === 'TODAS') return true;
      const itemSede = this.resolveEmergencySedeCode(itemSedeRaw || '').toUpperCase();
      return itemSede === resolvedSede || itemSede === 'TODAS' || !itemSede;
    };

    let removed = false;
    const emergencyList = this.getEmergencyResponsables();
    if (emergencyList.length > 0) {
      const filteredEmergency = emergencyList.filter(
        (item) => !matchesTarget(item.nombre, item.sedeId || item.sedeRaw)
      );
      if (filteredEmergency.length !== emergencyList.length) {
        this.safeSetItem(KEYS.EMERGENCY_RESPONSABLES, JSON.stringify(filteredEmergency));
        removed = true;
      }
    }

    const sstList = this.getSSTResponsables();
    const filteredSst = sstList.filter((item) => !matchesTarget(item.nombre, item.sedeId));
    if (filteredSst.length !== sstList.length) {
      this.safeSetItem(KEYS.SST_RESPONSABLES, JSON.stringify(filteredSst));
      removed = true;
    }

    if (!removed) return false;

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        'Responsable Inspección',
        `${resolvedSede || 'TODAS'}-${cleanName}`,
        `Eliminado responsable de inspección "${cleanName}" (${resolvedSede || 'TODAS'})`
      );
    }

    this.notify();
    return true;
  },

  // ---------------- PLANES DE ACCIÓN (AGREGAR / ELIMINAR OPCIONES) ----------------
  getPlanesAccion(): string[] {
    try {
      const stored = localStorage.getItem(KEYS.PLANES_ACCION);
      if (stored === null) {
        this.safeSetItem(KEYS.PLANES_ACCION, JSON.stringify(DEFAULT_PLANES_ACCION));
        return [...DEFAULT_PLANES_ACCION];
      }
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
    } catch {
      return [...DEFAULT_PLANES_ACCION];
    }
  },

  addPlanAccion(
    option: string,
    auditUser?: { email: string; name: string }
  ): { added: boolean; options: string[]; item?: string; error?: string } {
    const clean = String(option || '').trim().replace(/\s+/g, ' ');
    const current = this.getPlanesAccion();
    if (!clean) {
      return { added: false, options: current, error: 'Ingresa el nombre del plan de acción.' };
    }
    const norm = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const duplicate = current.find((item) => norm(item) === norm(clean));
    if (duplicate) {
      return {
        added: false,
        options: current,
        error: `La opción "${duplicate}" ya existe en Planes de Acción.`,
      };
    }

    const updated = [...current, clean];
    this.safeSetItem(KEYS.PLANES_ACCION, JSON.stringify(updated));

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'CREAR',
        'Planes de Acción',
        clean,
        `Agregada opción "${clean}" a Planes de Acción`
      );
    }

    this.notify();
    return { added: true, options: updated, item: clean };
  },

  deletePlanAccion(
    option: string,
    auditUser?: { email: string; name: string }
  ): string[] {
    const current = this.getPlanesAccion();
    const norm = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const targetNorm = norm(option);
    const updated = current.filter((item) => norm(item) !== targetNorm);
    if (updated.length === current.length) return current;

    this.safeSetItem(KEYS.PLANES_ACCION, JSON.stringify(updated));

    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        'Planes de Acción',
        option,
        `Eliminada opción "${option}" de Planes de Acción`
      );
    }

    this.notify();
    return updated;
  },

  // ---------------- INSPECCIÓN EMERGENCIAS (DRIVE SHEETS DINÁMICOS) ----------------
  isExcludedEmergencySheet(sheetName: string): boolean {
    const norm = String(sheetName || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return [
      'tipo extintor',
      'tipos extintor',
      'datos extintores',
      'datos extintor',
      'datos kit',
      'estado ie',
      'estados ie',
      'responsables sst',
      'responsable sst',
    ].includes(norm);
  },

  getEmergencySheets(): EmergencySheetData[] {
    try {
      const stored = localStorage.getItem(KEYS.EMERGENCY_SHEETS);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed)
        ? parsed.filter((s: EmergencySheetData) => s && !this.isExcludedEmergencySheet(s.sheetName))
        : [];
    } catch {
      return [];
    }
  },

  setEmergencySheets(sheets: EmergencySheetData[]) {
    if (!Array.isArray(sheets)) return;
    // Se mantiene la lista curada en KEYS.SST_RESPONSABLES para no sobrescribir
    // los responsables oficiales de inspección con hojas antiguas de Drive.
    const filtered = sheets.filter((s) => s && !this.isExcludedEmergencySheet(s.sheetName));
    this.saveEmergencySheetsWithQuotaFallback(filtered);
    this.notify();
  },

  upsertEmergencySheetRow(
    sheetName: string,
    row: EmergencySheetRow,
    auditUser?: { email: string; name: string }
  ) {
    const sheets = this.getEmergencySheets();
    const norm = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const targetIdx = sheets.findIndex((s) => norm(s.sheetName) === norm(sheetName));
    if (targetIdx === -1) return;

    const targetSheet = sheets[targetIdx];
    const existingIdx = targetSheet.rows.findIndex(
      (r) =>
        (row.rowNumber && r.rowNumber === row.rowNumber) ||
        (row.rowId && r.rowId === row.rowId)
    );

    const updatedRows = [...targetSheet.rows];
    if (existingIdx !== -1) {
      updatedRows[existingIdx] = row;
    } else {
      updatedRows.unshift(row);
    }

    // Update suggestions from saved row values
    const nextSuggestions: Record<string, string[]> = { ...(targetSheet.suggestions || {}) };
    Object.entries(row.values).forEach(([header, val]) => {
      const cleanVal = String(val || '').trim();
      if (cleanVal && !cleanVal.startsWith('data:image') && cleanVal.length <= 60) {
        const list = nextSuggestions[header] || [];
        if (!list.includes(cleanVal)) {
          nextSuggestions[header] = [...list, cleanVal].sort();
        }
      }
    });

    const updatedSheets = [...sheets];
    updatedSheets[targetIdx] = {
      ...targetSheet,
      rows: updatedRows,
      suggestions: nextSuggestions,
    };

    this.saveEmergencySheetsWithQuotaFallback(updatedSheets);
    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        existingIdx === -1 ? 'CREAR' : 'EDITAR',
        `Plan Emergencias - ${targetSheet.sheetName}`,
        row.rowId,
        `${existingIdx === -1 ? 'Nuevo registro' : 'Actualización'} en hoja "${targetSheet.sheetName}"`
      );
    }
    this.notify();
  },

  deleteEmergencySheetRow(
    sheetName: string,
    rowId: string,
    rowNumber?: number,
    auditUser?: { email: string; name: string }
  ): boolean {
    const sheets = this.getEmergencySheets();
    const norm = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const targetIdx = sheets.findIndex((s) => norm(s.sheetName) === norm(sheetName));
    if (targetIdx === -1) return false;

    const targetSheet = sheets[targetIdx];
    const filtered = targetSheet.rows.filter(
      (r) => !((rowNumber && r.rowNumber === rowNumber) || (rowId && r.rowId === rowId))
    );
    if (filtered.length === targetSheet.rows.length) return false;

    const updatedSheets = [...sheets];
    updatedSheets[targetIdx] = {
      ...targetSheet,
      rows: filtered,
    };

    this.saveEmergencySheetsWithQuotaFallback(updatedSheets);
    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        'EDITAR',
        `Plan Emergencias - ${targetSheet.sheetName}`,
        rowId,
        `Eliminación de registro ${rowId} de la hoja "${targetSheet.sheetName}"`
      );
    }
    this.notify();
    return true;
  },

  // ---------------- BRIGADA DE EMERGENCIAS ----------------
  getBrigadaInscripciones(sedeId?: string): BrigadaInscripcion[] {
    try {
      const stored = localStorage.getItem(KEYS.BRIGADA_INSCRIPCIONES);
      const list: BrigadaInscripcion[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      return list.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === sedeId.trim().toUpperCase()
      );
    } catch {
      return [];
    }
  },

  saveBrigadaInscripcion(
    item: BrigadaInscripcion,
    auditUser: { email: string; name: string }
  ): BrigadaInscripcion {
    const list = this.getBrigadaInscripciones();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: BrigadaInscripcion = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };
    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.BRIGADA_INSCRIPCIONES, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Brigada - Acta de Inscripción',
      toSave.numeroActa,
      `${index === -1 ? 'Registro' : 'Actualización'} de inscripción de brigadista ${toSave.nombreApellidos} (C.C. ${toSave.cedula}) en sede ${toSave.sedeId}`
    );
    this.notify();
    return toSave;
  },

  deleteBrigadaInscripcion(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getBrigadaInscripciones();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.BRIGADA_INSCRIPCIONES, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Brigada - Acta de Inscripción',
      target.numeroActa,
      `Eliminación de acta de inscripción ${target.numeroActa} (${target.nombreApellidos})`
    );
    this.notify();
    return true;
  },

  getBrigadaHojasVida(sedeId?: string): BrigadaHojaVida[] {
    try {
      const stored = localStorage.getItem(KEYS.BRIGADA_HOJAS_VIDA);
      const list: BrigadaHojaVida[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      return list.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === sedeId.trim().toUpperCase()
      );
    } catch {
      return [];
    }
  },

  saveBrigadaHojaVida(
    item: BrigadaHojaVida,
    auditUser: { email: string; name: string }
  ): BrigadaHojaVida {
    const list = this.getBrigadaHojasVida();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: BrigadaHojaVida = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };
    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.BRIGADA_HOJAS_VIDA, JSON.stringify(updated));

    // Sincronizar automáticamente el Concepto de Aptitud si se diligenció en la Sección 7
    if (
      toSave.aceptaCandidato === 'SI' ||
      toSave.aceptaCandidato === 'NO' ||
      toSave.justificacionConcepto.trim() ||
      toSave.firmaMedico
    ) {
      const conceptos = this.getBrigadaConceptos();
      const existingConcepto = conceptos.find(
        (c) =>
          c.hojaVidaId === toSave.id ||
          (c.cedula && String(c.cedula).trim() === String(toSave.cedula).trim())
      );
      const estadoAptitud: BrigadaConceptoEstado =
        toSave.aceptaCandidato === 'SI'
          ? 'APTO'
          : toSave.aceptaCandidato === 'NO'
          ? 'NO_APTO'
          : 'PENDIENTE';

      const syncedConcepto: BrigadaConceptoAptitud = {
        id: existingConcepto?.id || `con-${Date.now()}`,
        sedeId: toSave.sedeId,
        cedula: toSave.cedula,
        nombreBrigadista: toSave.apellidosNombres,
        cargo: toSave.cargoDesempenado,
        area: toSave.areaTrabajo,
        rolBrigada: toSave.rolBrigada || existingConcepto?.rolBrigada,
        estadoAptitud,
        aceptaCandidato: toSave.aceptaCandidato,
        justificacionConcepto: toSave.justificacionConcepto,
        restriccionesRecomendaciones: existingConcepto?.restriccionesRecomendaciones || '',
        fechaConcepto: toSave.fechaConcepto || existingConcepto?.fechaConcepto || '',
        fechaVigenciaHasta: existingConcepto?.fechaVigenciaHasta || '',
        nombreMedico: toSave.nombreMedico || existingConcepto?.nombreMedico || '',
        registroMedico: toSave.registroMedico || existingConcepto?.registroMedico || '',
        ipsEntidad: existingConcepto?.ipsEntidad || '',
        firmaMedico: toSave.firmaMedico || existingConcepto?.firmaMedico || '',
        soporteArchivo: existingConcepto?.soporteArchivo,
        soporteNombre: existingConcepto?.soporteNombre,
        hojaVidaId: toSave.id,
        inscripcionId: existingConcepto?.inscripcionId,
        createdAt: existingConcepto?.createdAt || now,
        updatedAt: now,
        createdBy: existingConcepto?.createdBy || auditUser.email,
      };

      const updatedConceptos = existingConcepto
        ? conceptos.map((c) => (c.id === existingConcepto.id ? syncedConcepto : c))
        : [syncedConcepto, ...conceptos];
      this.safeSetItem(KEYS.BRIGADA_CONCEPTOS, JSON.stringify(updatedConceptos));
    }

    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Brigada - Hoja de Vida',
      toSave.codigoDocumento,
      `${index === -1 ? 'Creación' : 'Actualización'} de Hoja de Vida de brigadista ${toSave.apellidosNombres} (C.C. ${toSave.cedula})`
    );
    this.notify();
    return toSave;
  },

  deleteBrigadaHojaVida(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getBrigadaHojasVida();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.BRIGADA_HOJAS_VIDA, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Brigada - Hoja de Vida',
      target.codigoDocumento,
      `Eliminación de Hoja de Vida ${target.codigoDocumento} (${target.apellidosNombres})`
    );
    this.notify();
    return true;
  },

  getBrigadaConceptos(sedeId?: string): BrigadaConceptoAptitud[] {
    try {
      const stored = localStorage.getItem(KEYS.BRIGADA_CONCEPTOS);
      const list: BrigadaConceptoAptitud[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      return list.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === sedeId.trim().toUpperCase()
      );
    } catch {
      return [];
    }
  },

  saveBrigadaConcepto(
    item: BrigadaConceptoAptitud,
    auditUser: { email: string; name: string }
  ): BrigadaConceptoAptitud {
    const list = this.getBrigadaConceptos();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const estadoAptitud: BrigadaConceptoEstado =
      item.aceptaCandidato === 'SI'
        ? 'APTO'
        : item.aceptaCandidato === 'NO'
        ? 'NO_APTO'
        : 'PENDIENTE';

    const toSave: BrigadaConceptoAptitud = {
      ...item,
      estadoAptitud,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.BRIGADA_CONCEPTOS, JSON.stringify(updated));

    // Reflejar el concepto médico en la Hoja de Vida vinculada por ID o Cédula
    const hojas = this.getBrigadaHojasVida();
    const linkedHvIdx = hojas.findIndex(
      (h) =>
        (toSave.hojaVidaId && h.id === toSave.hojaVidaId) ||
        (toSave.cedula && String(h.cedula).trim() === String(toSave.cedula).trim())
    );
    if (linkedHvIdx !== -1) {
      const hv = hojas[linkedHvIdx];
      const nextHojas = [...hojas];
      nextHojas[linkedHvIdx] = {
        ...hv,
        aceptaCandidato: toSave.aceptaCandidato,
        justificacionConcepto: toSave.justificacionConcepto,
        fechaConcepto: toSave.fechaConcepto,
        nombreMedico: toSave.nombreMedico,
        registroMedico: toSave.registroMedico,
        firmaMedico: toSave.firmaMedico || hv.firmaMedico,
        updatedAt: now,
      };
      this.safeSetItem(KEYS.BRIGADA_HOJAS_VIDA, JSON.stringify(nextHojas));
    }

    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Brigada - Concepto de Aptitud',
      toSave.cedula,
      `Concepto de aptitud (${estadoAptitud}) registrado para ${toSave.nombreBrigadista} (C.C. ${toSave.cedula})`
    );
    this.notify();
    return toSave;
  },

  deleteBrigadaConcepto(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getBrigadaConceptos();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.BRIGADA_CONCEPTOS, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Brigada - Concepto de Aptitud',
      target.cedula,
      `Eliminación de concepto de aptitud de ${target.nombreBrigadista} (C.C. ${target.cedula})`
    );
    this.notify();
    return true;
  },

  getBrigadaConsolidado(sedeId?: string): BrigadistaConsolidado[] {
    const inscripciones = this.getBrigadaInscripciones(sedeId);
    const hojas = this.getBrigadaHojasVida(sedeId);
    const conceptos = this.getBrigadaConceptos(sedeId);
    const workers = this.getWorkers();
    const workerByCedula = new Map(workers.map((w) => [String(w.cedula).trim(), w]));

    const map = new Map<string, BrigadistaConsolidado>();

    const ensureEntry = (cedulaRaw: string, fallbackNombre: string, fallbackSede: string) => {
      const cedula = String(cedulaRaw || '').trim();
      const key = cedula || `NOMBRE::${fallbackNombre.trim().toUpperCase()}`;
      if (!map.has(key)) {
        const master = cedula ? workerByCedula.get(cedula) : undefined;
        map.set(key, {
          cedula: cedula || 'S/N',
          nombre: master?.nombre || fallbackNombre || 'Sin nombre',
          sedeId: fallbackSede || master?.sedeId || 'MG-MG',
          area: master?.area || 'Sin área',
          cargo: master?.cargo || master?.puesto || 'Sin cargo',
          rolBrigada: 'Brigadista Integral',
          celular: '',
          grupoSanguineoRH: '',
          eps: master?.eps || '',
          arl: master?.arl || '',
          fechaIngresoBrigada: '',
          estadoBrigadista: 'ACTIVO',
          estadoAptitud: 'PENDIENTE',
        });
      }
      return map.get(key)!;
    };

    inscripciones.forEach((ins) => {
      const entry = ensureEntry(ins.cedula, ins.nombreApellidos, ins.sedeId);
      entry.inscripcion = ins;
      entry.nombre = ins.nombreApellidos || entry.nombre;
      entry.sedeId = ins.sedeId || entry.sedeId;
      entry.rolBrigada = ins.rolBrigada || entry.rolBrigada;
      entry.celular = ins.celular || ins.numeroCelularFirma || entry.celular;
      entry.grupoSanguineoRH = ins.grupoSanguineoRH || entry.grupoSanguineoRH;
      entry.eps = ins.eps || entry.eps;
      entry.arl = ins.arl || entry.arl;
      entry.fechaIngresoBrigada = ins.fechaIngresoBrigada || entry.fechaIngresoBrigada;
      entry.estadoBrigadista = ins.estado || 'ACTIVO';
    });

    hojas.forEach((hv) => {
      const entry = ensureEntry(hv.cedula, hv.apellidosNombres, hv.sedeId);
      entry.hojaVida = hv;
      entry.nombre = hv.apellidosNombres || entry.nombre;
      entry.sedeId = hv.sedeId || entry.sedeId;
      entry.area = hv.areaTrabajo || entry.area;
      entry.cargo = hv.cargoDesempenado || entry.cargo;
      entry.rolBrigada = hv.rolBrigada || entry.rolBrigada;
      entry.celular = hv.celularPersonal || hv.celularLaboral || entry.celular;
      entry.grupoSanguineoRH = hv.grupoSanguineoRH || entry.grupoSanguineoRH;
      entry.fotoBrigadista = hv.fotoBrigadista || entry.fotoBrigadista;
      if (hv.aceptaCandidato === 'SI') entry.estadoAptitud = 'APTO';
      else if (hv.aceptaCandidato === 'NO') entry.estadoAptitud = 'NO_APTO';
    });

    conceptos.forEach((con) => {
      const entry = ensureEntry(con.cedula, con.nombreBrigadista, con.sedeId);
      entry.concepto = con;
      entry.nombre = con.nombreBrigadista || entry.nombre;
      entry.sedeId = con.sedeId || entry.sedeId;
      entry.area = con.area || entry.area;
      entry.cargo = con.cargo || entry.cargo;
      entry.rolBrigada = con.rolBrigada || entry.rolBrigada;
      entry.estadoAptitud =
        con.aceptaCandidato === 'SI'
          ? 'APTO'
          : con.aceptaCandidato === 'NO'
          ? 'NO_APTO'
          : con.estadoAptitud || 'PENDIENTE';
    });

    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
  },

  getBrigadaBotiquinIncentivos(sedeId?: string): BrigadaBotiquinIncentivo[] {
    try {
      const stored = localStorage.getItem(KEYS.BRIGADA_BOTIQUIN_INCENTIVO);
      const list: BrigadaBotiquinIncentivo[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      const sorted = [...list].sort((a, b) => (a.numeroItem || 0) - (b.numeroItem || 0));
      if (!sedeId || sedeId === 'TODAS') return sorted;
      return sorted.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === sedeId.trim().toUpperCase()
      );
    } catch {
      return [];
    }
  },

  saveBrigadaBotiquinIncentivo(
    item: BrigadaBotiquinIncentivo,
    auditUser: { email: string; name: string }
  ): BrigadaBotiquinIncentivo {
    const list = this.getBrigadaBotiquinIncentivos();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const maxNum = list.reduce((max, x) => Math.max(max, Number(x.numeroItem) || 0), 0);
    const toSave: BrigadaBotiquinIncentivo = {
      ...item,
      numeroItem: Number(item.numeroItem) > 0 ? Number(item.numeroItem) : maxNum + 1,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [...list, toSave]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.BRIGADA_BOTIQUIN_INCENTIVO, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Brigada - Entrega de Botiquín e Incentivo',
      toSave.id,
      `Entrega de botiquín e incentivo registrada para ${toSave.nombresApellidos} (N° ${toSave.numeroItem})`
    );
    this.notify();
    return toSave;
  },

  deleteBrigadaBotiquinIncentivo(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getBrigadaBotiquinIncentivos();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.BRIGADA_BOTIQUIN_INCENTIVO, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Brigada - Entrega de Botiquín e Incentivo',
      id,
      `Eliminación de entrega de botiquín e incentivo de ${target.nombresApellidos} (N° ${target.numeroItem})`
    );
    this.notify();
    return true;
  },

  // ---------------- ALTURAS: HV ESCALERAS ----------------

  getAlturasHVEscaleras(sedeId?: string): EscaleraHojaVida[] {
    try {
      const stored = localStorage.getItem(KEYS.ALTURAS_HV_ESCALERAS);
      const list: EscaleraHojaVida[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      const target = sedeId.trim().toUpperCase();
      return list.filter(
        (item) =>
          String(item.sedeId || '').trim().toUpperCase() === target ||
          String(item.centroTrabajo || '').trim().toUpperCase().includes(target)
      );
    } catch {
      return [];
    }
  },

  saveAlturasHVEscalera(
    item: EscaleraHojaVida,
    auditUser: { email: string; name: string }
  ): EscaleraHojaVida {
    const list = this.getAlturasHVEscaleras();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: EscaleraHojaVida = {
      ...item,
      identificador: item.identificador.trim(),
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.ALTURAS_HV_ESCALERAS, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Alturas - HV Escaleras',
      toSave.identificador || toSave.id,
      `${index === -1 ? 'Creación' : 'Actualización'} de Hoja de Vida de escalera ${toSave.identificador}`
    );
    this.notify();
    return toSave;
  },

  deleteAlturasHVEscalera(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getAlturasHVEscaleras();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.ALTURAS_HV_ESCALERAS, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Alturas - HV Escaleras',
      target.identificador || id,
      `Eliminación de Hoja de Vida de escalera ${target.identificador}`
    );
    this.notify();
    return true;
  },

  // ---------------- ALTURAS: INSPECCIÓN DE ESCALERA ----------------

  getAlturasInspeccionesEscalera(sedeId?: string): EscaleraInspeccionFormato[] {
    try {
      const stored = localStorage.getItem(KEYS.ALTURAS_INSPECCIONES_ESCALERA);
      const list: EscaleraInspeccionFormato[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      const target = sedeId.trim().toUpperCase();
      return list.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === target
      );
    } catch {
      return [];
    }
  },

  saveAlturasInspeccionEscalera(
    item: EscaleraInspeccionFormato,
    auditUser: { email: string; name: string }
  ): EscaleraInspeccionFormato {
    const list = this.getAlturasInspeccionesEscalera();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: EscaleraInspeccionFormato = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.ALTURAS_INSPECCIONES_ESCALERA, JSON.stringify(updated));

    // Sincronizar automáticamente la última inspección en la HV vinculada (Sección 5)
    if (toSave.escaleraId && toSave.fechaInspeccion) {
      const hvs = this.getAlturasHVEscaleras();
      const hvIdx = hvs.findIndex((h) => h.id === toSave.escaleraId);
      if (hvIdx !== -1) {
        const hv = hvs[hvIdx];
        const inspId = `sync-${toSave.id}`;
        const estado: 'APTO' | 'NO_APTO' | '' =
          toSave.enOptimasCondiciones === 'SI'
            ? 'APTO'
            : toSave.enOptimasCondiciones === 'NO'
            ? 'NO_APTO'
            : '';
        const newRow = {
          id: inspId,
          fecha: toSave.fechaInspeccion,
          estado,
          personaCompetente: toSave.responsableNombre || '',
        };
        const existingRowIdx = (hv.inspecciones || []).findIndex(
          (r) => r.id === inspId
        );
        const nextInspList =
          existingRowIdx === -1
            ? [newRow, ...(hv.inspecciones || [])]
            : hv.inspecciones.map((r, i) => (i === existingRowIdx ? newRow : r));
        const nextHvs = [...hvs];
        nextHvs[hvIdx] = { ...hv, inspecciones: nextInspList, updatedAt: now };
        this.safeSetItem(KEYS.ALTURAS_HV_ESCALERAS, JSON.stringify(nextHvs));
      }
    }

    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Alturas - Inspección de Escalera',
      toSave.escaleraIdentificador || toSave.serial || toSave.id,
      `${index === -1 ? 'Registro' : 'Actualización'} de inspección de escalera ${toSave.escaleraIdentificador || toSave.serial || ''} (${toSave.enOptimasCondiciones === 'SI' ? 'Apta' : toSave.enOptimasCondiciones === 'NO' ? 'No apta' : 'Pendiente'})`
    );
    this.notify();
    return toSave;
  },

  deleteAlturasInspeccionEscalera(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getAlturasInspeccionesEscalera();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.ALTURAS_INSPECCIONES_ESCALERA, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Alturas - Inspección de Escalera',
      target.escaleraIdentificador || target.serial || id,
      `Eliminación de inspección de escalera ${target.escaleraIdentificador || target.serial || id}`
    );
    this.notify();
    return true;
  },

  // ---------------- ALTURAS: PERMISO TSA ----------------

  getAlturasPermisosTSA(sedeId?: string): PermisoTSARecord[] {
    try {
      const stored = localStorage.getItem(KEYS.ALTURAS_PERMISOS_TSA);
      const list: PermisoTSARecord[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      if (!sedeId || sedeId === 'TODAS') return list;
      const target = sedeId.trim().toUpperCase();
      return list.filter(
        (item) => String(item.sedeId || '').trim().toUpperCase() === target
      );
    } catch {
      return [];
    }
  },

  getNextPermisoTSAConsecutivo(): string {
    const existing = this.getAlturasPermisosTSA();
    const year = new Date().getFullYear();
    const prefix = `TSA-${year}-`;
    let maxNum = 0;
    existing.forEach((p) => {
      const m = String(p.consecutivo || '')
        .trim()
        .match(new RegExp(`^TSA-${year}-(\\d+)$`, 'i'));
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    });
    return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
  },

  saveAlturasPermisoTSA(
    item: PermisoTSARecord,
    auditUser: { email: string; name: string }
  ): PermisoTSARecord {
    const list = this.getAlturasPermisosTSA();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const consecutivo =
      String(item.consecutivo || '').trim() || this.getNextPermisoTSAConsecutivo();
    const toSave: PermisoTSARecord = {
      ...item,
      consecutivo,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.ALTURAS_PERMISOS_TSA, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Alturas - Permiso TSA',
      toSave.consecutivo || toSave.id,
      `${index === -1 ? 'Emisión' : 'Actualización'} de Permiso TSA ${toSave.consecutivo || ''} (${toSave.sedeId || 'Sin sede'} - ${toSave.estado})`
    );
    this.notify();
    return toSave;
  },

  deleteAlturasPermisoTSA(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getAlturasPermisosTSA();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.ALTURAS_PERMISOS_TSA, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Alturas - Permiso TSA',
      target.consecutivo || id,
      `Eliminación de Permiso TSA ${target.consecutivo || id}`
    );
    this.notify();
    return true;
  },

  // ---------------- ALTURAS: LISTAS DE VERIFICACIÓN TSA ----------------

  getAlturasChecklistsTSA(
    tipoLista?: TipoChecklistTSA,
    sedeId?: string
  ): InspeccionTSAChecklistRecord[] {
    try {
      const stored = localStorage.getItem(KEYS.ALTURAS_CHECKLISTS_TSA);
      const list: InspeccionTSAChecklistRecord[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      return list.filter((item) => {
        if (tipoLista && item.tipoLista !== tipoLista) return false;
        if (sedeId && sedeId !== 'TODAS') {
          return (
            String(item.sedeId || '').trim().toUpperCase() ===
            sedeId.trim().toUpperCase()
          );
        }
        return true;
      });
    } catch {
      return [];
    }
  },

  saveAlturasChecklistTSA(
    item: InspeccionTSAChecklistRecord,
    auditUser: { email: string; name: string }
  ): InspeccionTSAChecklistRecord {
    const list = this.getAlturasChecklistsTSA();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: InspeccionTSAChecklistRecord = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };

    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));

    this.safeSetItem(KEYS.ALTURAS_CHECKLISTS_TSA, JSON.stringify(updated));
    const moduleLabel =
      toSave.tipoLista === 'invernaderos'
        ? 'Alturas - Lista Invernaderos'
        : 'Alturas - Lista Sistemas de Acceso';
    const refLabel =
      toSave.tipoLista === 'invernaderos'
        ? toSave.bloqueInvernadero || toSave.area || toSave.id
        : toSave.identificadorEquipo || toSave.serial || toSave.id;
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      moduleLabel,
      refLabel,
      `${index === -1 ? 'Registro' : 'Actualización'} de verificación (${toSave.enOptimasCondiciones === 'SI' ? 'Apto' : toSave.enOptimasCondiciones === 'NO' ? 'No apto' : 'Pendiente'})`
    );
    this.notify();
    return toSave;
  },

  deleteAlturasChecklistTSA(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getAlturasChecklistsTSA();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.ALTURAS_CHECKLISTS_TSA, JSON.stringify(filtered));
    const moduleLabel =
      target.tipoLista === 'invernaderos'
        ? 'Alturas - Lista Invernaderos'
        : 'Alturas - Lista Sistemas de Acceso';
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      moduleLabel,
      target.identificadorEquipo || target.bloqueInvernadero || id,
      `Eliminación de verificación ${id}`
    );
    this.notify();
    return true;
  },

  // ---------------- ALTURAS: HV EPCC (ARNÉS Y ESLINGA) ----------------

  getAlturasHVEpcc(
    tipoEquipo?: TipoEPCCAlturas,
    sedeId?: string
  ): EpccHojaVidaRecord[] {
    try {
      const stored = localStorage.getItem(KEYS.ALTURAS_HV_EPCC);
      const list: EpccHojaVidaRecord[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      return list.filter((item) => {
        if (tipoEquipo && item.tipoEquipo !== tipoEquipo) return false;
        if (sedeId && sedeId !== 'TODAS') {
          const target = sedeId.trim().toUpperCase();
          return (
            String(item.sedeId || '').trim().toUpperCase() === target ||
            String(item.centroTrabajo || '').trim().toUpperCase().includes(target)
          );
        }
        return true;
      });
    } catch {
      return [];
    }
  },

  saveAlturasHVEpcc(
    item: EpccHojaVidaRecord,
    auditUser: { email: string; name: string }
  ): EpccHojaVidaRecord {
    const list = this.getAlturasHVEpcc();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const toSave: EpccHojaVidaRecord = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };
    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));
    this.safeSetItem(KEYS.ALTURAS_HV_EPCC, JSON.stringify(updated));
    const moduleLabel =
      toSave.tipoEquipo === 'arnes' ? 'Alturas - HV Arnés' : 'Alturas - HV Eslinga';
    const refLabel = toSave.codigoInterno || toSave.noSerie || toSave.id;
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      moduleLabel,
      refLabel,
      `${index === -1 ? 'Registro' : 'Actualización'} de HV ${
        toSave.tipoEquipo === 'arnes' ? 'Arnés' : 'Eslinga'
      } ${refLabel}`
    );
    this.notify();
    return toSave;
  },

  deleteAlturasHVEpcc(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getAlturasHVEpcc();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.ALTURAS_HV_EPCC, JSON.stringify(filtered));
    const moduleLabel =
      target.tipoEquipo === 'arnes' ? 'Alturas - HV Arnés' : 'Alturas - HV Eslinga';
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      moduleLabel,
      target.codigoInterno || target.noSerie || id,
      `Eliminación de HV ${target.tipoEquipo === 'arnes' ? 'Arnés' : 'Eslinga'} ${
        target.codigoInterno || id
      }`
    );
    this.notify();
    return true;
  },

  // ---------------- RESERVORIO: PERMISOS DE TRABAJO SEGURO ----------------

  getNextReservorioConsecutivo(): string {
    const year = new Date().getFullYear();
    const prefix = `RES-${year}-`;
    const list = this.getReservorioPermisos();
    let maxNum = 0;
    list.forEach((p) => {
      const c = String(p.consecutivo || '').trim();
      if (c.startsWith(prefix)) {
        const num = parseInt(c.slice(prefix.length), 10);
        if (Number.isFinite(num) && num > maxNum) maxNum = num;
      }
    });
    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
  },

  getReservorioPermisos(sedeId?: string): ReservorioPermisoRecord[] {
    try {
      const stored = localStorage.getItem(KEYS.RESERVORIO_PERMISOS);
      const list: ReservorioPermisoRecord[] = stored ? JSON.parse(stored) : [];
      if (!Array.isArray(list)) return [];
      return list.filter((item) => {
        if (sedeId && sedeId !== 'TODAS') {
          const target = sedeId.trim().toUpperCase();
          return (
            String(item.sedeId || '').trim().toUpperCase() === target ||
            String(item.ubicacion || '').trim().toUpperCase().includes(target)
          );
        }
        return true;
      });
    } catch {
      return [];
    }
  },

  saveReservorioPermiso(
    item: ReservorioPermisoRecord,
    auditUser: { email: string; name: string }
  ): ReservorioPermisoRecord {
    const list = this.getReservorioPermisos();
    const index = list.findIndex((x) => x.id === item.id);
    const now = new Date().toISOString();
    const consecutivo =
      String(item.consecutivo || '').trim() || this.getNextReservorioConsecutivo();
    const toSave: ReservorioPermisoRecord = {
      ...item,
      consecutivo,
      estado: computeReservorioEstado(item),
      updatedAt: now,
      createdAt: item.createdAt || now,
    };
    const updated =
      index === -1
        ? [toSave, ...list]
        : list.map((x, idx) => (idx === index ? toSave : x));
    this.safeSetItem(KEYS.RESERVORIO_PERMISOS, JSON.stringify(updated));
    auditService.log(
      auditUser.email,
      auditUser.name,
      index === -1 ? 'CREAR' : 'EDITAR',
      'Reservorio - Permiso de Trabajo Seguro',
      consecutivo,
      `${index === -1 ? 'Registro' : 'Actualización'} de permiso ${consecutivo}`
    );
    this.notify();
    return toSave;
  },

  deleteReservorioPermiso(
    id: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getReservorioPermisos();
    const target = list.find((x) => x.id === id);
    if (!target) return false;
    const filtered = list.filter((x) => x.id !== id);
    this.safeSetItem(KEYS.RESERVORIO_PERMISOS, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Reservorio - Permiso de Trabajo Seguro',
      target.consecutivo || id,
      `Eliminación de permiso ${target.consecutivo || id}`
    );
    this.notify();
    return true;
  },

  // ==================== PERSONAL - CONDICIONES INSEGURAS ====================
  getCondicionesInseguras(sedeId?: string): CondicionInseguraRecord[] {
    try {
      const raw = localStorage.getItem(KEYS.CONDICIONES_INSEGURAS);
      const list: CondicionInseguraRecord[] = raw ? JSON.parse(raw) : [];
      const sorted = list.sort((a, b) => {
        const keyA = `${a.fecha || ''} ${a.hora || ''} ${a.updatedAt || ''}`;
        const keyB = `${b.fecha || ''} ${b.hora || ''} ${b.updatedAt || ''}`;
        return keyB.localeCompare(keyA);
      });
      if (!sedeId || sedeId === 'ALL' || sedeId === 'TODAS') return sorted;
      const targetShort = sedeId.replace(/^MG-/i, '').toUpperCase();
      return sorted.filter(
        (item) =>
          (item.sede || '').replace(/^MG-/i, '').toUpperCase() === targetShort
      );
    } catch {
      return [];
    }
  },

  saveCondicionInsegura(
    item: CondicionInseguraRecord,
    auditUser?: { email: string; name: string }
  ): CondicionInseguraRecord {
    const list = this.getCondicionesInseguras();
    const idx = list.findIndex((x) => x.idReporte === item.idReporte);
    const now = new Date().toISOString();
    const record: CondicionInseguraRecord = {
      ...item,
      updatedAt: now,
      createdAt: item.createdAt || now,
    };
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...record };
    } else {
      list.unshift(record);
    }
    this.safeSetItem(KEYS.CONDICIONES_INSEGURAS, JSON.stringify(list));
    if (auditUser) {
      auditService.log(
        auditUser.email,
        auditUser.name,
        idx >= 0 ? 'EDITAR' : 'CREAR',
        'Personal - Condiciones Inseguras',
        record.idReporte,
        `${idx >= 0 ? 'Actualización' : 'Registro'} de condición insegura (${record.estado}) - ${record.nombre}`
      );
    }
    this.notify();
    return record;
  },

  deleteCondicionInsegura(
    idReporte: string,
    auditUser: { email: string; name: string }
  ): boolean {
    const list = this.getCondicionesInseguras();
    const target = list.find((x) => x.idReporte === idReporte);
    if (!target) return false;
    const filtered = list.filter((x) => x.idReporte !== idReporte);
    this.safeSetItem(KEYS.CONDICIONES_INSEGURAS, JSON.stringify(filtered));
    auditService.log(
      auditUser.email,
      auditUser.name,
      'EDITAR',
      'Personal - Condiciones Inseguras',
      idReporte,
      `Eliminación de condición insegura ${idReporte}`
    );
    this.notify();
    return true;
  },

  replaceCondicionesInsegurasFromRemote(
    remoteItems: CondicionInseguraRecord[]
  ): CondicionInseguraRecord[] {
    const existing = this.getCondicionesInseguras();
    const remoteIds = new Set(remoteItems.map((r) => r.idReporte));
    // Conservar registros locales aún no sincronizados para no perder trabajo offline
    const unsyncedLocal = existing.filter(
      (local) => !local.syncedToDrive && !remoteIds.has(local.idReporte)
    );
    const merged = [
      ...unsyncedLocal,
      ...remoteItems.map((r) => {
        const prev = existing.find((e) => e.idReporte === r.idReporte);
        return {
          ...r,
          // Si Drive no devolvió imagen/firma pero localmente ya existía, conservarla
          area: r.area || prev?.area || '',
          foto: r.foto || prev?.foto || '',
          firma: r.firma || prev?.firma || '',
          fotoCierre: r.fotoCierre || prev?.fotoCierre || '',
          notificado: r.notificado || prev?.notificado || 'No',
          syncedToDrive: true,
        };
      }),
    ];
    this.safeSetItem(KEYS.CONDICIONES_INSEGURAS, JSON.stringify(merged));
    this.notify();
    return merged;
  },

  getCondicionesAreas(): string[] {
    try {
      const raw = localStorage.getItem(KEYS.CONDICIONES_AREAS);
      const custom: string[] = raw ? JSON.parse(raw) : [];
      const seen = new Set<string>();
      const out: string[] = [];
      const pushUnique = (val: string) => {
        const clean = String(val || '').trim();
        if (!clean) return;
        const key = normalizeTextKey(clean);
        if (seen.has(key)) return;
        seen.add(key);
        out.push(clean);
      };
      DEFAULT_CONDICIONES_AREAS.forEach(pushUnique);
      if (Array.isArray(custom)) custom.forEach(pushUnique);
      this.getCondicionesInseguras().forEach((r) => {
        if (r.area) pushUnique(r.area);
      });
      return out;
    } catch {
      return [...DEFAULT_CONDICIONES_AREAS];
    }
  },

  addCondicionArea(newArea: string): string[] {
    const clean = String(newArea || '').trim();
    const current = this.getCondicionesAreas();
    if (!clean) return current;
    const key = normalizeTextKey(clean);
    if (current.some((a) => normalizeTextKey(a) === key)) {
      return current;
    }
    const updated = [...current, clean];
    this.safeSetItem(KEYS.CONDICIONES_AREAS, JSON.stringify(updated));
    this.notify();
    return updated;
  },

  // ==================== ADMINISTRACIÓN - PERMISOS FORMULARIOS ====================
  getFormPermissions(): FormPermissionsMap {
    const defaults = createDefaultFormPermissionsMap();
    try {
      const raw = localStorage.getItem(KEYS.FORM_PERMISSIONS);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<FormPermissionsMap>;
      for (const mod of APP_PERMISSION_MODULES) {
        const saved = parsed?.[mod.key];
        if (saved) {
          defaults[mod.key] = {
            moduleKey: mod.key,
            allowAll: Boolean(saved.allowAll),
            allowedSedes: Array.isArray(saved.allowedSedes) ? saved.allowedSedes : [],
            cargoKeywords: Array.isArray(saved.cargoKeywords) ? saved.cargoKeywords : [],
            allowedCargos: Array.isArray(saved.allowedCargos) ? saved.allowedCargos : [],
            allowedPersonas: Array.isArray(saved.allowedPersonas) ? saved.allowedPersonas : [],
            deniedPersonas: Array.isArray(saved.deniedPersonas) ? saved.deniedPersonas : [],
            updatedAt: saved.updatedAt,
            updatedBy: saved.updatedBy,
          };
        }
      }
      return defaults;
    } catch {
      return defaults;
    }
  },

  applyRemoteFormPermissions(remotePartial: Partial<FormPermissionsMap>): FormPermissionsMap {
    const current = this.getFormPermissions();
    const merged: FormPermissionsMap = { ...current };
    let changed = false;

    for (const mod of APP_PERMISSION_MODULES) {
      const remote = remotePartial?.[mod.key];
      if (!remote) continue;
      merged[mod.key] = {
        moduleKey: mod.key,
        allowAll: Boolean(remote.allowAll),
        allowedSedes: Array.isArray(remote.allowedSedes) ? remote.allowedSedes : [],
        cargoKeywords: Array.isArray(remote.cargoKeywords) ? remote.cargoKeywords : [],
        allowedCargos: Array.isArray(remote.allowedCargos) ? remote.allowedCargos : [],
        allowedPersonas: Array.isArray(remote.allowedPersonas) ? remote.allowedPersonas : [],
        deniedPersonas: Array.isArray(remote.deniedPersonas) ? remote.deniedPersonas : [],
        updatedAt: remote.updatedAt,
        updatedBy: remote.updatedBy,
      };
      changed = true;
    }

    if (changed) {
      this.safeSetItem(KEYS.FORM_PERMISSIONS, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('mg-sst-permissions-updated'));
      this.notify();
    }
    return merged;
  },

  saveFormPermission(
    config: FormPermissionConfig,
    auditUser: { email: string; name: string }
  ): FormPermissionsMap {
    const map = this.getFormPermissions();
    const updated: FormPermissionConfig = {
      ...config,
      deniedPersonas: Array.isArray(config.deniedPersonas) ? config.deniedPersonas : [],
      updatedAt: new Date().toISOString(),
      updatedBy: auditUser.email || auditUser.name,
    };
    map[config.moduleKey] = updated;
    this.safeSetItem(KEYS.FORM_PERMISSIONS, JSON.stringify(map));
    void permissionsFirebaseService.saveRemoteFormPermission(updated);
    const modMeta = APP_PERMISSION_MODULES.find((m) => m.key === config.moduleKey);
    auditService.log(
      auditUser.email,
      auditUser.name,
      'CAMBIO_PERMISO',
      'Administración - Permisos Formularios',
      config.moduleKey,
      `Actualización de permisos en "${modMeta?.label || config.moduleKey}" (${
        updated.allowAll
          ? `Acceso libre${updated.deniedPersonas?.length ? `, ${updated.deniedPersonas.length} excluido(s)` : ''}`
          : `${updated.allowedSedes.length} sedes, ${updated.allowedCargos.length} cargos, ${updated.cargoKeywords.length} reglas, ${updated.allowedPersonas.length} personas, ${updated.deniedPersonas?.length || 0} excluidos`
      })`
    );
    window.dispatchEvent(new CustomEvent('mg-sst-permissions-updated'));
    this.notify();
    return map;
  },

  setUserFormsBulk(
    personEntry: AllowedPersonEntry,
    allowedKeys: AppModulePermissionKey[],
    auditUser: { email: string; name: string }
  ): FormPermissionsMap {
    const allowedSet = new Set(allowedKeys);
    const map = this.getFormPermissions();
    const now = new Date().toISOString();
    const updatedBy = auditUser.email || auditUser.name;

    for (const mod of APP_PERMISSION_MODULES) {
      const cfg = map[mod.key];
      const nextAllowed = cfg.allowedPersonas.filter((p) => !samePersonEntry(p, personEntry));
      const nextDenied = (cfg.deniedPersonas || []).filter((p) => !samePersonEntry(p, personEntry));

      if (allowedSet.has(mod.key)) {
        if (!cfg.allowAll) {
          nextAllowed.push(personEntry);
        }
      } else {
        nextDenied.push(personEntry);
      }

      map[mod.key] = {
        ...cfg,
        allowedPersonas: nextAllowed,
        deniedPersonas: nextDenied,
        updatedAt: now,
        updatedBy,
      };
    }

    this.safeSetItem(KEYS.FORM_PERMISSIONS, JSON.stringify(map));
    void permissionsFirebaseService.saveRemoteFormPermissionsBulk(map);
    auditService.log(
      auditUser.email,
      auditUser.name,
      'CAMBIO_PERMISO',
      'Administración - Permisos Formularios',
      personEntry.id,
      `Permisos actualizados para "${personEntry.nombre}" (${personEntry.id}): ${allowedKeys.length} de ${APP_PERMISSION_MODULES.length} formularios habilitados.`
    );
    window.dispatchEvent(new CustomEvent('mg-sst-permissions-updated'));
    this.notify();
    return map;
  },

  resetFormPermission(
    moduleKey: AppModulePermissionKey,
    auditUser: { email: string; name: string }
  ): FormPermissionsMap {
    return this.saveFormPermission(createDefaultFormPermission(moduleKey), auditUser);
  },

  batchUpdate(fn: () => void) {
    _batchDepth += 1;
    try {
      fn();
    } finally {
      _batchDepth -= 1;
      if (_batchDepth === 0 && _pendingNotify) {
        _pendingNotify = false;
        window.dispatchEvent(new CustomEvent('mg-sst-data-change'));
      }
    }
  },

  // Notify listeners across components
  notify() {
    if (_batchDepth > 0) {
      _pendingNotify = true;
      return;
    }
    window.dispatchEvent(new CustomEvent('mg-sst-data-change'));
  },
};

// Auto initialize on module load
storageService.init();
