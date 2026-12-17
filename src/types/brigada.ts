/**
 * Tipos oficiales para la gestión de Brigada de Emergencias - MG Consultores S.A.S.
 * Basado en los formatos oficiales:
 *  - FORMATO DE INSCRIPCIÓN BRIGADAS DE EMERGENCIA
 *  - HOJA DE VIDA DEL BRIGADISTA Y/O LÍDER DE EVACUACIÓN
 *  - CONCEPTO DE APTITUD MÉDICA
 */

export type BrigadaSubTab =
  | 'listado'
  | 'inscripcion'
  | 'hoja_vida'
  | 'botiquin_incentivo'
  | 'concepto';

export type BrigadaConceptoEstado = 'PENDIENTE' | 'APTO' | 'NO_APTO';

export type BrigadaRol =
  | 'Brigadista Integral'
  | 'Líder de Evacuación'
  | 'Primeros Auxilios'
  | 'Control de Incendios'
  | 'Búsqueda y Rescate'
  | 'Comunicaciones';

export const BRIGADA_ROLES: BrigadaRol[] = [
  'Brigadista Integral',
  'Líder de Evacuación',
  'Primeros Auxilios',
  'Control de Incendios',
  'Búsqueda y Rescate',
  'Comunicaciones',
];

export const GRUPOS_SANGUINEOS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const ESTADOS_CIVILES = [
  'Soltero(a)',
  'Casado(a)',
  'Unión Libre',
  'Divorciado(a)',
  'Viudo(a)',
];

export const NIVELES_ESTUDIO = [
  'Primaria',
  'Secundaria',
  'Bachiller',
  'Técnico',
  'Tecnólogo',
  'Profesional',
  'Especialización / Posgrado',
];

export interface BrigadaInscripcion {
  id: string;
  numeroActa: string;
  sedeId: string;
  rolBrigada?: BrigadaRol;
  // Datos personales del formato oficial
  nombreApellidos: string;
  sexo: 'F' | 'M';
  lugarNacimiento: string;
  fechaNacimiento: string;
  edad: string;
  cedula: string;
  cedulaDe: string;
  grupoSanguineoRH: string;
  estatura: string;
  peso: string;
  eps: string;
  arl: string;
  limitacionesFisicas: 'NO' | 'SI';
  limitacionesCual: string;
  estadoCivil: string;
  numeroHijos: string;
  usaAnteojos: 'NO' | 'SI';
  direccionResidencia: string;
  barrio: string;
  telefono: string;
  celular: string;
  email: string;
  nivelEstudios: string;
  fechaIngresoBrigada: string;
  // Compromiso y firmas
  aceptaCompromisoVoluntario: boolean;
  firmaSolicitante: string; // DataURL PNG
  numeroCelularFirma: string;
  voboAnalistaSSTNombre: string;
  voboAnalistaSSTFirma: string; // DataURL PNG
  // Metadatos
  estado: 'ACTIVO' | 'RETIRADO';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface BrigadaExperienciaPrevia {
  nombreGrupo: string;
  empresa: string;
  cargoGrupo: string;
  tiempoMeses: string;
}

export interface BrigadaCapacitacion {
  nombreCurso: string;
  duracionHoras: string;
  institucion: string;
}

export interface BrigadaHojaVida {
  id: string;
  codigoDocumento: string;
  sedeId: string;
  rolBrigada?: BrigadaRol;
  fechaSolicitud: string; // YYYY-MM-DD
  // 1. Datos laborales del Candidato a Brigadista + Foto
  apellidosNombres: string;
  areaTrabajo: string;
  cargoDesempenado: string;
  antiguedadMeses: string;
  nombreJefeInmediato: string;
  celularLaboral: string;
  fotoBrigadista?: string; // DataURL JPEG comprimido
  // 2. Datos Personales del Brigadista
  cedula: string;
  edad: string;
  celularPersonal: string;
  grupoSanguineoRH: string;
  estaturaMts: string;
  pesoKg: string;
  estadoCivil: string;
  fechaNacimiento: string;
  lugarNacimiento: string;
  direccionDomicilio: string;
  telefonos: string;
  contactoEmergenciaNombre: string;
  contactoEmergenciaParentesco: string;
  contactoEmergenciaTelefonosFijos: string;
  contactoEmergenciaCelular: string;
  // 3. Experiencia previa en Brigadas o Grupos de Socorro
  experienciasPrevias: BrigadaExperienciaPrevia[];
  // 4. Capacitaciones recibidas en brigadas o temas relacionados
  capacitaciones: BrigadaCapacitacion[];
  // 6. Estado de Salud
  tieneLimitacionesMedicas: 'NO' | 'SI';
  razonesMedicasDetalle: string;
  firmaCandidato: string; // DataURL PNG
  // 7. Concepto del Médico (sincronizado con Concepto de Aptitud)
  aceptaCandidato: 'SI' | 'NO' | 'PENDIENTE';
  justificacionConcepto: string;
  fechaConcepto: string;
  nombreMedico: string;
  registroMedico?: string;
  firmaMedico: string; // DataURL PNG
  // Metadatos
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface BrigadaConceptoAptitud {
  id: string;
  sedeId: string;
  cedula: string;
  nombreBrigadista: string;
  cargo?: string;
  area?: string;
  rolBrigada?: BrigadaRol;
  estadoAptitud: BrigadaConceptoEstado;
  aceptaCandidato: 'SI' | 'NO' | 'PENDIENTE';
  justificacionConcepto: string;
  restriccionesRecomendaciones?: string;
  fechaConcepto: string;
  fechaVigenciaHasta?: string;
  nombreMedico: string;
  registroMedico?: string;
  ipsEntidad?: string;
  firmaMedico: string; // DataURL PNG
  soporteArchivo?: string; // DataURL PDF/imagen opcional
  soporteNombre?: string;
  hojaVidaId?: string;
  inscripcionId?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface BrigadistaConsolidado {
  cedula: string;
  nombre: string;
  sedeId: string;
  area: string;
  cargo: string;
  rolBrigada: BrigadaRol;
  celular: string;
  grupoSanguineoRH: string;
  eps: string;
  arl: string;
  fechaIngresoBrigada: string;
  fotoBrigadista?: string;
  estadoBrigadista: 'ACTIVO' | 'RETIRADO';
  inscripcion?: BrigadaInscripcion;
  hojaVida?: BrigadaHojaVida;
  concepto?: BrigadaConceptoAptitud;
  estadoAptitud: BrigadaConceptoEstado;
}

export interface BrigadaBotiquinIncentivo {
  id: string;
  numeroItem: number;
  sedeId: string;
  cedula?: string;
  nombresApellidos: string;
  area: string;
  estadoBotiquin: string;
  tapabocas: string;
  monogafas: string;
  guantesVaqueta: string;
  guanteQuirurgico: string;
  silbato: string;
  libreta: string;
  fechaEntrega?: string;
  observaciones?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}
