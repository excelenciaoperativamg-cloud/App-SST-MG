/**
 * Módulo Alturas — Hoja de Vida de Escaleras de Extensión
 * Basado en el formato "Hoja de Vida de Escaleras de Extensión" (Versión 1, Junio 2023)
 */

export type EstadoEscalera = 'APTO' | 'NO_APTO';

export interface EscaleraInspeccionRegistro {
  id: string;
  fecha: string;
  estado: EstadoEscalera | '';
  personaCompetente: string;
}

export interface EscaleraHojaVida {
  id: string;
  // Encabezado documental
  versionDocumento: string;
  fechaDocumento: string;

  // 1. Registro fotográfico (3 espacios según formato)
  foto1?: string;
  foto2?: string;
  foto3?: string;

  // 2. Ubicación
  nombreEmpresa: string;
  sedeId: string; // Código sede para filtros (ej. MG-HA) o vacío
  centroTrabajo: string;
  ubicacionFisica: string;

  // 3. Datos generales del equipo
  identificador: string;
  familiaEquipo: string;
  tipo: string;
  normativaCumple: string;
  tamanoEscalera: string;
  alturaMaximoTrabajo: string;
  caracteristicas: string;
  capacidadCarga: string;
  nivelMaximoPararse: string;
  marca: string;
  longitudTotalSecciones: string;
  modeloReferencia: string;
  fechaFabricacion: string;
  lote: string;
  fechaCompra: string;
  serie: string;
  fechaPrimerUso: string;

  // 4. Personal encargado
  responsableElemento: string;
  cargoPersona: string;
  area: string;

  // 5. Fecha última inspección (historial + último estado)
  inspecciones: EscaleraInspeccionRegistro[];

  // Metadatos de auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export const getUltimaInspeccionEscalera = (
  hv: EscaleraHojaVida
): EscaleraInspeccionRegistro | null => {
  const valid = (hv.inspecciones || []).filter(
    (item) => item.fecha || item.estado || item.personaCompetente
  );
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => {
    const ta = a.fecha ? Date.parse(a.fecha) : 0;
    const tb = b.fecha ? Date.parse(b.fecha) : 0;
    return tb - ta;
  });
  return sorted[0];
};

export type RespuestaInspeccionEscalera = 'SI' | 'NO' | 'NA' | '';

export interface InspeccionEscaleraItemDef {
  id: string;
  aspecto: string;
  detalle?: string;
  grupo?: string;
  subgrupo?: string;
}

export const INSPECCION_ESCALERA_ITEMS: InspeccionEscaleraItemDef[] = [
  {
    id: 'ie-1',
    aspecto:
      '¿Los largueros presentan alguna deformidad, grietas, afloramiento de fibras de vidrio, pandeada o añadidura?',
  },
  {
    id: 'ie-2',
    aspecto: '¿Se encuentran en buen estado las punteras (plásticas) de los largueros?',
  },
  {
    id: 'ie-3',
    aspecto: '¿Se encuentran en buen estado los porta zapatas?',
    detalle:
      'Verificar la existencia de la goma antideslizante, bulón, tuerca de sujeción y perfecto pivoteo de la zapata.',
  },
  {
    id: 'ie-4',
    aspecto: '¿Se encuentran en buen estado los ganchos traba peldaños?',
    detalle:
      'Verificar que los cuerpos no presenten roturas y que los resortes funcionen correctamente.',
  },
  {
    id: 'ie-5',
    aspecto: '¿Los peldaños o travesaños presentan deformidad, hendiduras o añadiduras?',
    detalle: 'Verificar que todos los peldaños se encuentren fijos y sin movimiento.',
  },
  {
    id: 'ie-6',
    aspecto: '¿Los peldaños se encuentran asegurados, ajustados al larguero de la escalera?',
  },
  {
    id: 'ie-7',
    aspecto: '¿Se encuentran en buen estado el conjunto de remaches y piezas de ajuste?',
  },
  {
    id: 'ie-8',
    aspecto: '¿En buen estado guías superiores, ajuste y sujeción?',
    detalle: 'Guías y riel de sección deslizan sin afectación y corre sin esfuerzo.',
  },
  {
    id: 'ie-9',
    aspecto: '¿Se dispone de cuerda, soga para izaje?',
    detalle:
      'Cuerda resistente para trabajo pesado, maniobra del segundo cuerpo (levantamiento).',
  },
  {
    id: 'ie-10',
    aspecto: '¿Roldana de paso de cuerda para izaje en buen estado?',
    detalle:
      'Verificar existencia y las condiciones en las que se encuentran (desgaste, roturas, etc.).',
  },
  {
    id: 'ie-11',
    aspecto: '¿Condiciones generales de limpieza óptimas?',
    detalle:
      'Verificar la ausencia de barro, grasa, aceite, pintura u otros materiales que afecten la protección dieléctrica.',
  },
  {
    id: 'ie-12',
    aspecto:
      '¿La escalera cuenta con su respectiva señalización de seguridad y clasificación, esta se encuentra en buen estado?',
    detalle: 'Son legibles, completas.',
  },
  {
    id: 'ie-13',
    aspecto:
      '¿La escalera permite desarrollar la prueba de funcionalidad sin complicaciones? (Se desliza con facilidad, funcionan los trabapeldaños y la polea).',
  },
];

export interface InspeccionEscaleraRespuesta {
  respuesta: RespuestaInspeccionEscalera;
  observaciones: string;
}

export interface EscaleraInspeccionFormato {
  id: string;
  // Encabezado documental
  versionDocumento: string;
  fechaDocumento: string;

  // Vinculación opcional con HV Escalera
  escaleraId?: string;
  escaleraIdentificador?: string;
  sedeId: string;

  // Encabezado de inspección
  area: string;
  responsableNombre: string;
  cargo: string;
  firma: string;
  fechaInspeccion: string;

  // Datos del equipo (panel izquierdo)
  marca: string;
  serial: string;
  fechaFabricacion: string;

  // Resultados por ítem (ie-1 .. ie-13)
  items: Record<string, InspeccionEscaleraRespuesta>;

  // Resultado final
  enOptimasCondiciones: 'SI' | 'NO' | '';
  observacionesGenerales: string;

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

// ============================================================
// MÓDULO ALTURAS — PERMISO TSA Y LISTAS DE VERIFICACIÓN
// (Basado en Resolución 4272 de 2021 — Trabajo Seguro en Alturas)
// ============================================================

export type RespuestaTSA = 'SI' | 'NO' | 'NA' | '';

export type EstadoPermisoTSA = 'VIGENTE' | 'CERRADO' | 'SUSPENDIDO';

export type EstadoElementoEPP = 'B' | 'M' | '';

export interface ElementosEPPVerificacion {
  arnes: EstadoElementoEPP;
  eslinga1: EstadoElementoEPP;
  eslinga2: EstadoElementoEPP;
  cascoTipoII: EstadoElementoEPP;
  barbuquejo: EstadoElementoEPP;
  lentesSeguridad: EstadoElementoEPP;
  guantes: EstadoElementoEPP;
  portaherramientas: EstadoElementoEPP;
  botaMilitar: EstadoElementoEPP;
}

export const PERMISO_TSA_ELEMENTOS_ESTADO: { key: keyof ElementosEPPVerificacion; label: string }[] = [
  { key: 'arnes', label: '(1) Arnés' },
  { key: 'eslinga1', label: '1era eslinga' },
  { key: 'eslinga2', label: '2da eslinga' },
  { key: 'cascoTipoII', label: '(1) Casco Tipo II' },
  { key: 'barbuquejo', label: '(1) Barbuquejo' },
  { key: 'lentesSeguridad', label: '(1) Lentes de seguridad' },
  { key: 'guantes', label: '(1) Guantes' },
  { key: 'portaherramientas', label: '(1) Portaherramientas' },
  { key: 'botaMilitar', label: 'Bota tipo Militar' },
];

export const EMPTY_ELEMENTOS_EPP: ElementosEPPVerificacion = {
  arnes: '',
  eslinga1: '',
  eslinga2: '',
  cascoTipoII: '',
  barbuquejo: '',
  lentesSeguridad: '',
  guantes: '',
  portaherramientas: '',
  botaMilitar: '',
};

export interface TrabajadorAutorizadoTSA {
  id: string;
  nombre: string;
  cedula: string;
  cargo: string;
  arl?: string;
  saludOptima?: 'SI' | 'NO' | '';
  aptoMedico: 'SI' | 'NO' | '';
  afiliadoSS?: 'SI' | 'NO' | '';
  certificadoVigente?: 'SI' | 'NO' | '';
  vigenciaCursoAlturas: string;
  elementos?: ElementosEPPVerificacion;
  firma: string;
}

export interface VerificacionTSADef {
  id: string;
  grupo?: string;
  label: string;
  detalle?: string;
}

export const PERMISO_TSA_INSTRUCCIONES: string[] = [
  'Uso permanente del equipo de protección contra caídas, el cual deberá estar anclado a la línea de vida o puntos de anclaje certificados.',
  'Mantener señalizada el área de trabajo.',
  'No trabajar fuera del área establecida para la labor, prohibido movilizar andamios, escaleras y elevadores de personal con personas dentro.',
  'Garantizar la supervisión permanente a nivel del piso, por parte de una persona debidamente capacitada y certificada.',
  'Si se realizan labores en áreas descubiertas y empieza a llover se debe suspender la labor de manera INMEDIATA.',
  'Dar cumplimiento a la totalidad de los ítems relacionados a continuación.',
];

// EQUIPOS DE PROTECCIÓN CONTRA CAÍDAS (7 ítems)
export const PERMISO_TSA_EPCC_ITEMS: VerificacionTSADef[] = [
  {
    id: 'epcc-esl-1',
    grupo: 'ESLINGAS',
    label:
      'Las eslingas contra caídas son certificadas, con una longitud máxima de 1.8 m y cuentan con gancho de sistema de cierre de doble seguridad. No tienen desgaste excesivo, piezas ausentes o flojas, partes deshilachadas o con presencia de quemaduras.',
  },
  {
    id: 'epcc-esl-2',
    grupo: 'ESLINGAS',
    label:
      'Las eslingas de posicionamiento son certificadas y cuentan con gancho de sistema de cierre de doble seguridad. No tienen desgaste excesivo, piezas ausentes o flojas, partes deshilachadas o con presencia de quemaduras.',
  },
  {
    id: 'epcc-esl-3',
    grupo: 'ESLINGAS',
    label:
      'En caso de realizar trabajos en cubiertas, se cuenta con eslinga (s) con absorbedor de energía, con gancho de sistema de doble seguridad, que no presenten: desgaste, piezas ausentes o flojas, partes deshilachadas o con presencia de quemaduras.',
  },
  {
    id: 'epcc-anc-1',
    grupo: 'ANCLAJES Y LÍNEAS DE VIDA CERTIFICADAS',
    label:
      'Las líneas de vida portátiles no presentan: fibras cortadas, desgastadas, deshilachadas, uniones no contempladas en el diseño original, añadiduras, quemaduras, extremo libre deshilachado o marcas generadas por contacto con productos químicos.',
  },
  {
    id: 'epcc-anc-2',
    grupo: 'ANCLAJES Y LÍNEAS DE VIDA CERTIFICADAS',
    label:
      'Las líneas de vida fijas no presentan: fibras cortadas, desgastadas, deshilachadas, uniones no contempladas en el diseño original o añadiduras.',
  },
  {
    id: 'epcc-anc-3',
    grupo: 'ANCLAJES Y LÍNEAS DE VIDA CERTIFICADAS',
    label:
      'La línea de vida vertical, cuenta con arrestador de caídas automático en su función de bloqueo, compatible para las líneas de vida que se utilizan.',
  },
  {
    id: 'epcc-mos-1',
    grupo: 'MOSQUETONES',
    label:
      'Los mosquetones son de mínimo doble seguro y de cierre con bloqueo automático y certificados. No presentan óxido o corrosión excesivo.',
  },
];

// SISTEMAS DE ACCESO (4 filas)
export interface SistemaAccesoCheckItem {
  id: string;
  utilizara: 'SI' | 'NO' | '';
  cumple: 'CUMPLE' | 'NO CUMPLE' | '';
  observaciones: string;
  cual?: string;
}

export const PERMISO_TSA_SISTEMAS_ACCESO_ITEMS: { id: string; label: string; isOther?: boolean }[] = [
  { id: 'sa-andamios', label: 'ANDAMIOS' },
  { id: 'sa-escaleras', label: 'ESCALERAS' },
  { id: 'sa-elevadores', label: 'ELEVADORES' },
  { id: 'sa-otro', label: 'Otro, ¿Cuál?', isOther: true },
];

// VERIFICACIÓN DE CONDICIONES (16 ítems en 6 grupos)
export const PERMISO_TSA_VERIFICACIONES: VerificacionTSADef[] = [
  // Líneas de vida
  {
    id: 'vc-lv-1',
    grupo: 'Líneas de vida',
    label: 'Se cuenta con un número suficiente de líneas de vida (cuerdas) necesarias para realizar la labor.',
  },
  {
    id: 'vc-lv-2',
    grupo: 'Líneas de vida',
    label: 'Las cuerdas para línea de vida están en buen estado, sin añadiduras ni desgarro del material.',
  },
  {
    id: 'vc-lv-3',
    grupo: 'Líneas de vida',
    label: 'La cuerda para línea de vida cuenta con un mosquetón en uno de los extremos para ser asegurada.',
  },
  // Invernaderos
  {
    id: 'vc-inv-1',
    grupo: 'Invernaderos',
    label: 'Los invernaderos a trabajar cuentan con sistema de línea soporte para instalación de líneas de vida.',
  },
  {
    id: 'vc-inv-2',
    grupo: 'Invernaderos',
    label: 'Las cerchas de los invernaderos están en buen estado y permiten la movilización segura del equipo de trabajo.',
  },
  {
    id: 'vc-inv-3',
    grupo: 'Invernaderos',
    label: 'Se aplicó la lista de chequeo para invernaderos y cumple para realizar la labor.',
  },
  // Zona de trabajo
  {
    id: 'vc-zt-1',
    grupo: 'Zona de trabajo',
    label: 'Se han instalado cintas, barreras o barandas para aislar la zona y no permitir el paso de vehículos o personas.',
  },
  {
    id: 'vc-zt-2',
    grupo: 'Zona de trabajo',
    label: 'Se garantiza la aplicación del procedimiento de trabajo seguro para labores en invernaderos a menos de 7 metros de proximidad a líneas de media tensión.',
  },
  {
    id: 'vc-zt-3',
    grupo: 'Zona de trabajo',
    label: 'Se garantizan óptimas condiciones climáticas para el desarrollo de la labor.',
  },
  // Elementos de trabajo
  {
    id: 'vc-et-1',
    grupo: 'Elementos de trabajo',
    label: 'Los elementos y herramientas para realizar la labor se encuentran en buenas condiciones.',
  },
  {
    id: 'vc-et-2',
    grupo: 'Elementos de trabajo',
    label: 'Se cuenta con escaleras dieléctricas para realizar la labor.',
  },
  // Trabajo en cubiertas
  {
    id: 'vc-tc-1',
    grupo: 'Trabajo en cubiertas',
    label: 'La cubierta está en buen estado para su tránsito.',
  },
  {
    id: 'vc-tc-2',
    grupo: 'Trabajo en cubiertas',
    label: 'Se cuenta con línea de vida conectada a anclaje fijo certificado.',
  },
  // Personas
  {
    id: 'vc-per-1',
    grupo: 'Personas',
    label: 'Las personas encargadas de ejecutar la labor han recibido instrucciones para realizarla en forma segura.',
  },
  {
    id: 'vc-per-2',
    grupo: 'Personas',
    label: 'Se verifica la integridad de los puntos de anclaje por trabajador.',
  },
  {
    id: 'vc-per-3',
    grupo: 'Personas',
    label: 'Se supervisa la labor durante la ejecución de la labor.',
  },
];

export const PERMISO_TSA_EPP_ITEMS: { id: string; label: string }[] = [
  { id: 'epp-casco', label: 'Casco Tipo II' },
  { id: 'epp-barbuquejo', label: 'Barbuquejo' },
  { id: 'epp-arnes', label: 'Arnés' },
  { id: 'epp-eslinga1', label: '1era eslinga' },
  { id: 'epp-eslinga2', label: '2da eslinga' },
  { id: 'epp-lentes', label: 'Lentes de seguridad' },
  { id: 'epp-guantes', label: 'Guantes' },
  { id: 'epp-portaherramientas', label: 'Portaherramientas' },
  { id: 'epp-botas', label: 'Bota tipo Militar' },
];

// RIESGOS ASOCIADOS (9 ítems exactos del formato oficial)
export const PERMISO_TSA_PELIGROS_ITEMS: { id: string; label: string }[] = [
  { id: 'ra-quimico', label: 'QUÍMICO' },
  { id: 'ra-biomecanico', label: 'BIOMECÁNICO' },
  { id: 'ra-electrico', label: 'ELÉCTRICO: Líneas de media tensión a menos de 7 metros del área de trabajo' },
  { id: 'ra-mecanico', label: 'MECÁNICO' },
  { id: 'ra-locativo', label: 'LOCATIVO' },
  { id: 'ra-caliente', label: 'TRABAJO EN CALIENTE' },
  { id: 'ra-fisico', label: 'FÍSICO' },
  { id: 'ra-confinados', label: 'ESPACIOS CONFINADOS' },
  { id: 'ra-otro', label: 'OTRO' },
];

export const SISTEMAS_ACCESO_TIPOS = [
  'Andamios',
  'Escaleras',
  'Elevadores',
  'Otro sistema de acceso',
];

export interface ATSPasoTSA {
  id: string;
  paso: string;
  peligros: string;
  controles: string;
}

export interface RescateTSA {
  elementosRescate: 'SI' | 'NO' | '';
  elementosRescateNombres: string;
  botiquinTipoB: 'SI' | 'NO' | '';
  botiquinNombres: string;
  personalRescate: 'SI' | 'NO' | '';
  personalRescateNombres: string;
}

export interface PermisoTSARecord {
  id: string;
  consecutivo: string;
  versionDocumento: string;
  fechaDocumento: string;

  // Ubicación y vigencia
  sedeId: string;
  area: string;
  lugarExacto: string;
  fechaTrabajo: string;
  fechaFin?: string;
  horaInicio: string;
  horaFin: string;
  alturaAproximada: string;
  tipoActividad: string;
  sistemaAcceso: string;
  descripcionTarea: string;

  // Revisiones iniciales y responsables generales
  docsSeguridadSocialId?: 'SI' | 'NO' | '';
  tipoTrabajoRutinario?: 'RUTINARIO' | 'NO RUTINARIO' | '';
  tipoPersonal?: 'PROPIO' | 'CONTRATISTA' | '';
  adminPPPCCEmpresa?: string;
  adminPPPCCContratista?: string;
  coordinadorTSAContratista?: string;

  // Equipos de protección contra caídas (ESLINGAS, ANCLAJES, MOSQUETONES)
  epccChecks?: Record<string, { respuesta: RespuestaTSA; observaciones: string }>;

  // Sistemas de acceso (matriz oficial)
  sistemasAccesoChecks?: Record<string, SistemaAccesoCheckItem>;

  // Trabajadores autorizados y Ayudantes de seguridad
  trabajadores: TrabajadorAutorizadoTSA[];
  ayudantesSeguridad?: TrabajadorAutorizadoTSA[];

  // Análisis de Trabajo Seguro (ATS) y Herramientas
  atsPasos?: ATSPasoTSA[];
  herramientasTrabajo?: string;

  // Condiciones previas y líneas de vida
  numLineasVida?: string;
  verificaciones: Record<string, { respuesta: RespuestaTSA; observaciones: string }>;

  // EPP y peligros / riesgos asociados
  eppSeleccionados: string[];
  peligrosSeleccionados: string[];
  otroRiesgoTexto?: string;
  controlesAdicionales: string;

  // Emergencia y rescate
  emergenciaJefe?: string;
  emergenciaJefeTel?: string;
  emergenciaBrigadista?: string;
  emergenciaBrigadistaTel?: string;
  emergenciaOtro?: string;
  rescate?: RescateTSA;

  // Observaciones adicionales
  observacionesAdicionales?: string;

  // Responsables y firmas (4 bloques oficiales)
  jefeAreaAutoriza?: string;
  firmaJefeArea?: string;
  ayudanteSeguridad: string;
  firmaAyudanteSeguridad?: string;
  coordinadorTSA: string;
  firmaCoordinador: string;
  responsableEmision: string;
  cargoEmision: string;
  firmaEmision: string;
  firmaCoordinadorContratista?: string;

  // Estado, cierre y suspensión
  estado: EstadoPermisoTSA;
  nombreCierre?: string;
  firmaCierre?: string;
  fechaSuspension?: string;
  horaCierre?: string;
  autoridadSuspension?: string;
  observacionesCierre?: string;
  novedadesEmergencia?: string;

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type TipoChecklistTSA = 'sistemas_acceso' | 'invernaderos';

export const CHECKLIST_SISTEMAS_ACCESO_ITEMS: InspeccionEscaleraItemDef[] = [
  // ANDAMIOS (8 ítems)
  {
    id: 'sa-and-1',
    grupo: 'ANDAMIOS',
    aspecto: 'Cuenta con base firme y nivelada',
  },
  {
    id: 'sa-and-2',
    grupo: 'ANDAMIOS',
    aspecto: 'Llantas con freno en buen estado',
  },
  {
    id: 'sa-and-3',
    grupo: 'ANDAMIOS',
    aspecto: 'El andamio cuenta con el sistema de amarre en sus cuatro (4) extremos.',
  },
  {
    id: 'sa-and-4',
    grupo: 'ANDAMIOS',
    aspecto: 'Cuenta con escalera de acceso seguro.',
  },
  {
    id: 'sa-and-5',
    grupo: 'ANDAMIOS',
    aspecto: 'Plataforma totalmente entablada',
  },
  {
    id: 'sa-and-6',
    grupo: 'ANDAMIOS',
    aspecto: 'Tablones sin grietas y amarrados al andamio',
  },
  {
    id: 'sa-and-7',
    grupo: 'ANDAMIOS',
    aspecto: 'Distancia máxima de 35 cm de separación entre el andamio y el parámetro vertical',
  },
  {
    id: 'sa-and-8',
    grupo: 'ANDAMIOS',
    aspecto: 'Todas las partes (tubos, pernos, tijeras) están sujetas con tornillos, abrazaderas firmes y completas',
  },

  // ELEVADORES (9 ítems)
  {
    id: 'sa-ele-1',
    grupo: 'ELEVADORES',
    aspecto: 'Interruptor de encendido y mandos de Subir y Bajar la canastilla se encuentra en buen estado. (Libre de golpes, piezas sueltas o incompletas).',
  },
  {
    id: 'sa-ele-2',
    grupo: 'ELEVADORES',
    aspecto: 'Las mangueras de los fluidos se encuentran en buen estado. (Libre de fugas).',
  },
  {
    id: 'sa-ele-3',
    grupo: 'ELEVADORES',
    aspecto: 'La cadena del elevador se encuentra templada y posicionada en las poleas (SI APLICA)',
  },
  {
    id: 'sa-ele-4',
    grupo: 'ELEVADORES',
    aspecto: 'Estructura en óptimas condiciones (Libre de golpes, fisuras o elementos desoldados)',
  },
  {
    id: 'sa-ele-5',
    grupo: 'ELEVADORES',
    aspecto: 'El punto de anclaje se encuentra totalmente unido al soporte del elevador. (No se encuentra doblado ni suelto)',
  },
  {
    id: 'sa-ele-6',
    grupo: 'ELEVADORES',
    aspecto: 'Los frenos funcionan correctamente y estabilizadores dan la apertura completa',
  },
  {
    id: 'sa-ele-7',
    grupo: 'ELEVADORES',
    aspecto: 'El elevador cuenta con mecanismos de emergencia en buen estado.',
  },
  {
    id: 'sa-ele-8',
    grupo: 'ELEVADORES',
    aspecto: 'Las barandas laterales que permiten el soporte de la mercancía se encuentran en buen estado.',
  },
  {
    id: 'sa-ele-9',
    grupo: 'ELEVADORES',
    aspecto: 'El elevador cuenta con la siguiente señalización visible y en buen estado.',
  },

  // ESCALERAS — Tipo Avión (4 ítems)
  {
    id: 'sa-esc-av-1',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Avión:',
    aspecto: 'Cuenta con zapatas antideslizantes.',
  },
  {
    id: 'sa-esc-av-2',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Avión:',
    aspecto: 'Las barandas se encuentran en buen estado.',
  },
  {
    id: 'sa-esc-av-3',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Avión:',
    aspecto: 'Mecanismo para bloquear las ruedas.',
  },
  {
    id: 'sa-esc-av-4',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Avión:',
    aspecto: 'Peldaños en buen estado.',
  },

  // ESCALERAS — Tipo Extensión (4 ítems)
  {
    id: 'sa-esc-ex-1',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Extensión:',
    aspecto: 'Cuenta con zapatas antideslizantes, los largueros, peldaños y traba peldaños se encuentran en perfectas condiciones.',
  },
  {
    id: 'sa-esc-ex-2',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Extensión:',
    aspecto: 'La base de la escalera, con respecto a la pared no puede estar a una distancia mayor a 1/3 de la altura total de la escalera.',
  },
  {
    id: 'sa-esc-ex-3',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Extensión:',
    aspecto: 'El punto de apoyo de la escalera, en la parte superior debe sobrepasar 1 metro.',
  },
  {
    id: 'sa-esc-ex-4',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo Extensión:',
    aspecto: 'La escalera se debe amarrar en la parte superior a un punto fijo.',
  },

  // ESCALERAS — Tipo A (3 ítems)
  {
    id: 'sa-esc-a-1',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo A:',
    aspecto: 'Cuenta con zapatas antideslizantes',
  },
  {
    id: 'sa-esc-a-2',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo A:',
    aspecto: 'La escalera se debe amarrar de la parte superior a un punto fijo.',
  },
  {
    id: 'sa-esc-a-3',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Tipo A:',
    aspecto: 'Cuenta con una persona que sostenga la escalera, en trabajos de más de 2 metros',
  },

  // ESCALERAS — Fija o Tipo Gato (3 ítems)
  {
    id: 'sa-esc-fg-1',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Fija o Tipo Gato:',
    aspecto: 'Los parales se encuentran en buen estado',
  },
  {
    id: 'sa-esc-fg-2',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Fija o Tipo Gato:',
    aspecto: 'La estructura y la fijación de la escalera están firmes y se encuentran en buen estado.',
  },
  {
    id: 'sa-esc-fg-3',
    grupo: 'ESCALERAS (marque según sea el caso)',
    subgrupo: 'Fija o Tipo Gato:',
    aspecto: 'La escalera no tiene presencia de óxido',
  },
];

export type EvaluacionPosteInvernadero = 'C' | 'NC' | '';

export interface ChecklistTSARespuesta {
  respuesta: RespuestaTSA;
  observaciones: string;
  poste1?: EvaluacionPosteInvernadero;
  poste2?: EvaluacionPosteInvernadero;
  poste3?: EvaluacionPosteInvernadero;
}

export const CHECKLIST_INVERNADEROS_ITEMS: InspeccionEscaleraItemDef[] = [
  // COLUMNAS (6 ítems)
  {
    id: 'inv-col-1',
    grupo: 'COLUMNAS',
    aspecto:
      'El sistema TSA tiene el número de columnas completo. Una columna en cada esquina del invernadero y una cada 20 metros como máximo. (Mínimo 6 postes en invernaderos pequeños)',
  },
  {
    id: 'inv-col-2',
    grupo: 'COLUMNAS',
    aspecto: 'Cuenta con columnas ya sean propias del invernadero o independientes.',
  },
  {
    id: 'inv-col-3',
    grupo: 'COLUMNAS',
    aspecto: 'Las extensiones de las columnas propias del invernadero están libres de torceduras.',
  },
  {
    id: 'inv-col-4',
    grupo: 'COLUMNAS',
    aspecto:
      'Los postes de las columnas en madera están libres de grietas con un ancho superior a 5 mm, con una profundidad superior a 1/4 del diámetro mínimo del limatón y/o con longitud de grieta superior a 80 cm?',
  },
  {
    id: 'inv-col-5',
    grupo: 'COLUMNAS',
    aspecto: 'Las columnas metálicas están libres de abolladuras y/o torceduras permanentes.',
  },
  {
    id: 'inv-col-6',
    grupo: 'COLUMNAS',
    aspecto: 'Las columnas metálicas están libres de corrosión en alguna parte de su superficie.',
  },

  // TENSORES (2 ítems)
  {
    id: 'inv-ten-1',
    grupo: 'TENSORES',
    aspecto: 'Los tensores están libres de corrosión y/o salto de pintura.',
  },
  {
    id: 'inv-ten-2',
    grupo: 'TENSORES',
    aspecto: 'Los tensores están mínimo a 3,20 m de distancia de las columnas.',
  },

  // LÍNEA SOPORTE (7 ítems)
  {
    id: 'inv-ls-1',
    grupo: 'LÍNEA SOPORTE',
    aspecto: 'La guaya utilizada como línea soporte es mínimo super GX 3/16.',
  },
  {
    id: 'inv-ls-2',
    grupo: 'LÍNEA SOPORTE',
    aspecto:
      'Los cables que sirven de soporte al sistema TSA están debidamente asegurados en todas las cerchas.',
  },
  {
    id: 'inv-ls-3',
    grupo: 'LÍNEA SOPORTE',
    aspecto:
      'Todos los amarres de cables y tensores están asegurados con dos perros de trabajo pesado, como mínimo, por cable en cada extremo.',
  },
  {
    id: 'inv-ls-4',
    grupo: 'LÍNEA SOPORTE',
    aspecto:
      'Dispone el sistema TSA de la cantidad mínima de líneas soporte? (mínimo 5 y pueden aumentar de acuerdo con el número de columnas correspondiente al tamaño del invernadero).',
  },
  {
    id: 'inv-ls-5',
    grupo: 'LÍNEA SOPORTE',
    aspecto:
      'Las guayas que sirven de soporte del sistema TSA están libres de torceduras o daños físicos aparentes. (Corrosión)',
  },
  {
    id: 'inv-ls-6',
    grupo: 'LÍNEA SOPORTE',
    aspecto: 'Todas las guayas de la línea soporte están tensadas.',
  },
  {
    id: 'inv-ls-7',
    grupo: 'LÍNEA SOPORTE',
    aspecto: 'No se instalan guayas para ser utilizadas como líneas de vida.',
  },

  // LÍNEAS DE MEDIA TENSIÓN (2 ítems)
  {
    id: 'inv-lmt-1',
    grupo: 'LÍNEAS DE MEDIA TENSIÓN',
    aspecto:
      'Si el invernadero está a menos de 7m de líneas de media tensión, la zona se encuentra señalizada.',
  },
  {
    id: 'inv-lmt-2',
    grupo: 'LÍNEAS DE MEDIA TENSIÓN',
    aspecto: 'Se cuenta con seccionadores para desenergizar.',
  },
];

export interface InspeccionTSAChecklistRecord {
  id: string;
  tipoLista: TipoChecklistTSA;
  versionDocumento: string;
  fechaDocumento: string;

  // Enlace con Permiso TSA
  permisoId?: string;
  permisoConsecutivo?: string;

  // Ubicación y contexto
  sedeId: string;
  area: string;
  fechaInspeccion: string;

  // Campos específicos Sistemas de acceso
  tipoSistemaAcceso?: string;
  identificadorEquipo?: string;
  marca?: string;
  serial?: string;
  ubicacionEspecifica?: string;

  // Campos específicos Invernaderos
  bloqueInvernadero?: string;
  naveSector?: string;
  laborARealizar?: string;
  condicionClimatica?: string;
  velocidadViento?: string;

  // Responsable de la inspección
  responsableNombre: string;
  cargo: string;
  firma: string;

  // Ítems evaluados
  items: Record<string, ChecklistTSARespuesta>;

  // Cierre
  enOptimasCondiciones: 'SI' | 'NO' | '';
  observacionesGenerales: string;

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

// ============================================================
// MÓDULO ALTURAS — HOJA DE VIDA DE EPCC (ARNÉS Y ESLINGA)
// (Basado en Resolución 4272 de 2021 — Trabajo en Alturas)
// Omitiendo logo, empresa y bloque código/versión/fecha del formato origen
// ============================================================

export type TipoEPCCAlturas = 'arnes' | 'eslinga';

export type EstadoActualEPCC = 'EN_SERVICIO' | 'EN_CUARENTENA' | 'RETIRADO' | '';

export interface EPCCCriterioInspeccionDef {
  componente: string;
  aspecto: string;
}

export const ARNES_NORMAS_FABRICACION: string[] = [
  'ANSI Z359.11',
  'ANSI Z359.12',
  'CSA Z259.12',
  'NTC 2037',
  'EN 361',
];

export const ESLINGA_NORMAS_FABRICACION: string[] = [
  'ANSI Z359.3 (eslinga)',
  'ANSI Z359.12',
  'CSA Z259.12',
  'EN 362 (ganchos)',
  'ANSI Z359.13',
];

export const ARNES_CRITERIOS_INSPECCION: EPCCCriterioInspeccionDef[] = [
  {
    componente: 'Reatas / cintas',
    aspecto:
      'Cortes, deshilachados, abrasión, quemaduras, salpicaduras químicas o de pintura, decoloración, rigidez, fibras expuestas.',
  },
  {
    componente: 'Costuras',
    aspecto:
      'Hilos rotos, sueltos o cortados; costuras de seguridad o indicadores de impacto activados.',
  },
  {
    componente: 'Argollas en D',
    aspecto:
      'Deformación, fisuras, corrosión, bordes filosos, desgaste o movimiento anormal en su sitio.',
  },
  {
    componente: 'Hebillas y ajustadores',
    aspecto:
      'Funcionamiento correcto, deformación, corrosión, dientes o barras dobladas, cierre seguro.',
  },
  {
    componente: 'Almohadilla dorsal y pasadores',
    aspecto:
      'Fisuras, roturas, piezas faltantes; guías y presillas completas.',
  },
  {
    componente: 'Etiquetas',
    aspecto:
      'Presentes y legibles: modelo, lote, serie, fecha, norma y capacidad.',
  },
  {
    componente: 'Indicador de caída',
    aspecto:
      'Si el arnés detuvo una caída o el indicador está activado: retirar de servicio de inmediato.',
  },
];

export const ESLINGA_CRITERIOS_INSPECCION: EPCCCriterioInspeccionDef[] = [
  {
    componente: 'Reata',
    aspecto:
      'Cortes, deshilachados, abrasión, quemaduras, salpicaduras químicas o de pintura, decoloración, rigidez, nudos o fibras expuestas.',
  },
  {
    componente: 'Costuras',
    aspecto:
      'Hilos rotos, sueltos, cortados o desgastados en los extremos y ojales.',
  },
  {
    componente: 'Ganchos',
    aspecto:
      'Deformación, fisuras, corrosión, bordes filosos; seguro doble y cierre automático funcionando (la compuerta debe cerrar y trabar sola).',
  },
  {
    componente: 'Hebilla de ajuste',
    aspecto:
      'Deformación, corrosión, desgaste; debe deslizar y trabar la reata correctamente sin que se suelte.',
  },
  {
    componente: 'Ojales / terminales',
    aspecto:
      'Protectores completos, sin desgaste en el punto de unión con los ganchos.',
  },
  {
    componente: 'Etiquetas',
    aspecto:
      'Presentes y legibles: modelo, lote, serie, fecha, longitud y norma.',
  },
  {
    componente: 'Uso indebido',
    aspecto:
      'Si la eslinga soportó una caída o una carga de impacto: retirar de servicio de inmediato.',
  },
];

export interface EPCCInspeccionPeriodicaRow {
  id: string;
  fecha: string;
  tipo: 'P' | 'E' | ''; // P = Periódica, E = Extraordinaria
  resultado: 'C' | 'NC' | ''; // C = Cumple, NC = No cumple
  hallazgos: string;
  inspector: string;
  firma: string;
}

export interface EPCCLimpiezaMantenimientoRow {
  id: string;
  fecha: string;
  actividad: string;
  descripcion: string;
  responsable: string;
  firma: string;
}

export interface EPCCNovedadEventoRow {
  id: string;
  fecha: string;
  novedad: string;
  accionTomada: string;
  actaBajaNo: string;
  responsable: string;
}

export interface EPCCControlCambioRow {
  id: string;
  version: string;
  fecha: string;
  descripcion: string;
}

export interface EpccHojaVidaRecord {
  id: string;
  tipoEquipo: TipoEPCCAlturas;

  // 1. Identificación del equipo
  empresa: string;
  sedeId: string;
  centroTrabajo: string;
  tipoEpcc: string;
  codigoInterno: string;
  marcaFabricante: string;
  referenciaModelo: string;
  descripcionComercial: string;
  tallaOLongitud: string; // Talla (Arnés) o Longitud / Size (Eslinga)
  lote: string;
  noSerie: string;
  fechaFabricacion: string;
  cantidad: string;
  proveedor: string;
  facturaRemision: string;
  fechaAdquisicion: string;
  fechaPuestaServicio: string;
  vidaUtil: string;
  fechaEstimadaRetiro: string;
  certificadoConformidad: 'SI' | 'NO' | '';
  certificadoDetalle: string;
  fichaTecnicaManual: 'SI' | 'NO' | '';
  fichaTecnicaDetalle: string;

  // 2. Registro fotográfico
  fotoEquipo?: string; // Vista frontal/posterior (Arnés) o Imagen de referencia (Eslinga)
  fotoEtiqueta?: string; // Etiqueta de identificación del fabricante

  // 3. Características técnicas (ficha técnica del fabricante)
  // Campos compartidos
  capacidadCarga: string;
  reata: string;
  costuras: string;
  normasFabricacion: string[];

  // Campos Arnés
  tipoArnes?: string;
  argollaDorsal?: string;
  argollaEsternal?: string;
  argollasCadera?: string;
  argollasD?: string;
  hebillasConexion?: string;
  indicadorImpacto?: string;
  tallaAjuste?: string;
  usoPrevisto?: string;

  // Campos Eslinga
  tipoEslinga?: string;
  funcion?: string;
  conexionArnes?: string;
  longitudTecnica?: string;
  ganchos?: string;
  hebillaAjuste?: string;
  restriccionUso?: string;

  // 5. Registro de inspecciones periódicas
  inspeccionesPeriodicas: EPCCInspeccionPeriodicaRow[];

  // 6. Limpieza, mantenimiento y almacenamiento
  limpiezaMantenimiento: EPCCLimpiezaMantenimientoRow[];

  // 7. Novedades, eventos y retiro de servicio
  novedadesEventos: EPCCNovedadEventoRow[];
  estadoActual: EstadoActualEPCC;
  observacionesRetiro: string;

  // 8. Control de elaboración y aprobación
  elaboroNombre?: string;
  elaboroCargo?: string;
  revisoNombre?: string;
  revisoCargo?: string;
  aproboNombre?: string;
  aproboCargo?: string;
  controlCambios?: EPCCControlCambioRow[];

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export const getUltimaInspeccionEPCC = (
  hv: EpccHojaVidaRecord
): EPCCInspeccionPeriodicaRow | null => {
  const valid = (hv.inspeccionesPeriodicas || []).filter(
    (r) => r.fecha || r.resultado || r.inspector || r.hallazgos
  );
  if (valid.length === 0) return null;
  const sorted = [...valid].sort((a, b) => {
    const ta = a.fecha ? Date.parse(a.fecha) : 0;
    const tb = b.fecha ? Date.parse(b.fecha) : 0;
    return tb - ta;
  });
  return sorted[0];
};



