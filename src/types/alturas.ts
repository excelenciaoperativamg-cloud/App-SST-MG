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

export interface TrabajadorAutorizadoTSA {
  id: string;
  nombre: string;
  cedula: string;
  cargo: string;
  vigenciaCursoAlturas: string;
  aptoMedico: 'SI' | 'NO' | '';
  firma: string;
}

export interface VerificacionTSADef {
  id: string;
  label: string;
  detalle?: string;
}

export const PERMISO_TSA_VERIFICACIONES: VerificacionTSADef[] = [
  {
    id: 'ptsa-1',
    label: 'Los trabajadores cuentan con certificado vigente de trabajo seguro en alturas y seguridad social al día.',
  },
  {
    id: 'ptsa-2',
    label: 'Se verificó aptitud médica ocupacional vigente para trabajo en alturas.',
  },
  {
    id: 'ptsa-3',
    label: 'Se realizó la charla preoperacional de seguridad y análisis de trabajo seguro (ATS).',
  },
  {
    id: 'ptsa-4',
    label: 'El área de trabajo se encuentra delimitada, señalizada y libre de personal ajeno a la actividad.',
  },
  {
    id: 'ptsa-5',
    label: 'Las condiciones climáticas son seguras (sin lluvia, tormenta eléctrica ni vientos fuertes).',
  },
  {
    id: 'ptsa-6',
    label: 'Se inspeccionó previamente el sistema de acceso (escalera, andamio, plataforma o línea de vida).',
  },
  {
    id: 'ptsa-7',
    label: 'Los puntos de anclaje y líneas de vida están certificados, inspeccionados y en buen estado.',
  },
  {
    id: 'ptsa-8',
    label: 'Los equipos de protección contra caídas (arnés, eslinga, conectores, casco con barbuquejo) fueron inspeccionados.',
  },
  {
    id: 'ptsa-9',
    label: 'Se identificaron y controlaron peligros eléctricos, redes energizadas o estructuras inestables.',
  },
  {
    id: 'ptsa-10',
    label: 'Se cuenta con ayudante de seguridad en el área cuando la labor lo requiere.',
  },
  {
    id: 'ptsa-11',
    label: 'Se dispone de plan de rescate, botiquín de trauma y medios de comunicación operativos.',
  },
  {
    id: 'ptsa-12',
    label: 'Las herramientas y materiales están asegurados para evitar caída de objetos.',
  },
];

export const PERMISO_TSA_EPP_ITEMS: { id: string; label: string }[] = [
  { id: 'epp-casco', label: 'Casco con barbuquejo' },
  { id: 'epp-arnes', label: 'Arnés de cuerpo completo' },
  { id: 'epp-eslinga', label: 'Eslinga con absorbedor de energía' },
  { id: 'epp-posicionamiento', label: 'Eslinga de posicionamiento' },
  { id: 'epp-freno', label: 'Freno / arrestador de caídas' },
  { id: 'epp-gafas', label: 'Gafas de seguridad' },
  { id: 'epp-guantes', label: 'Guantes antideslizantes' },
  { id: 'epp-botas', label: 'Botas de seguridad' },
  { id: 'epp-chaleco', label: 'Chaleco reflectivo' },
  { id: 'epp-auditiva', label: 'Protección auditiva' },
];

export const PERMISO_TSA_PELIGROS_ITEMS: { id: string; label: string }[] = [
  { id: 'pel-caida-distinto', label: 'Caída a distinto nivel' },
  { id: 'pel-caida-objetos', label: 'Caída de objetos' },
  { id: 'pel-electrico', label: 'Riesgo eléctrico / líneas aéreas' },
  { id: 'pel-climatico', label: 'Condiciones climáticas adversas' },
  { id: 'pel-superficie', label: 'Superficies húmedas, frágiles o inestables' },
  { id: 'pel-biomecanico', label: 'Sobreesfuerzo / postura prolongada' },
  { id: 'pel-mecanico', label: 'Atrapamiento o golpes con herramientas' },
  { id: 'pel-quimico', label: 'Exposición a agroquímicos o polvos' },
];

export const SISTEMAS_ACCESO_TIPOS = [
  'Escalera de extensión dieléctrica',
  'Escalera de tijera',
  'Escalera fija / tipo gato',
  'Andamio certificado',
  'Plataforma elevadora / manlift',
  'Línea de vida / sistema de anclaje',
  'Otro sistema de acceso',
];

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
  horaInicio: string;
  horaFin: string;
  alturaAproximada: string;
  tipoActividad: string;
  sistemaAcceso: string;
  descripcionTarea: string;

  // Trabajadores autorizados
  trabajadores: TrabajadorAutorizadoTSA[];

  // EPP y peligros seleccionados
  eppSeleccionados: string[];
  peligrosSeleccionados: string[];
  controlesAdicionales: string;

  // Verificaciones previas (SI / NO / NA)
  verificaciones: Record<string, { respuesta: RespuestaTSA; observaciones: string }>;

  // Responsables y firmas
  ayudanteSeguridad: string;
  coordinadorTSA: string;
  firmaCoordinador: string;
  responsableEmision: string;
  cargoEmision: string;
  firmaEmision: string;

  // Estado y cierre del permiso
  estado: EstadoPermisoTSA;
  horaCierre?: string;
  observacionesCierre?: string;
  novedadesEmergencia?: string;

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type TipoChecklistTSA = 'sistemas_acceso' | 'invernaderos';

export const CHECKLIST_SISTEMAS_ACCESO_ITEMS: InspeccionEscaleraItemDef[] = [
  {
    id: 'sa-1',
    aspecto: 'El sistema de acceso cuenta con identificación legible, etiqueta de capacidad de carga y trazabilidad.',
  },
  {
    id: 'sa-2',
    aspecto: 'La estructura (largueros, parales, crucetas, marcos o plataforma) está libre de grietas, fisuras, corrosión o deformaciones.',
  },
  {
    id: 'sa-3',
    aspecto: 'Los peldaños, escalones o superficies de trabajo están completos, firmes, antideslizantes y sin holguras.',
  },
  {
    id: 'sa-4',
    aspecto: 'Las zapatas antideslizantes, ruedas con freno o bases de nivelación se encuentran en buen estado y operativas.',
  },
  {
    id: 'sa-5',
    aspecto: 'Los seguros, trabapeldaños, pasadores, pines, poleas, cuerdas y frenos funcionan correctamente.',
  },
  {
    id: 'sa-6',
    aspecto: 'Barandas, rodapiés y líneas de protección (cuando aplique) están completos, firmes y a la altura reglamentaria.',
  },
  {
    id: 'sa-7',
    aspecto: 'El equipo se encuentra limpio y libre de barro, grasa, aceite, pintura o humedad que afecte su seguridad o aislamiento dieléctrico.',
  },
  {
    id: 'sa-8',
    aspecto: 'El terreno o superficie de apoyo es firme, estable y nivelado.',
  },
  {
    id: 'sa-9',
    aspecto: 'El sistema de acceso mantiene la inclinación segura (regla 4:1 / 75° en escaleras de extensión) y sobresale mínimo 1 m del punto de acceso.',
  },
  {
    id: 'sa-10',
    aspecto: 'Está asegurado contra movimientos involuntarios (amarre superior, vientos, frenos bloqueados o estabilizadores extendidos).',
  },
  {
    id: 'sa-11',
    aspecto: 'La zona de montaje está alejada de puertas, tránsito peatonal/vehicular y redes eléctricas energizadas.',
  },
  {
    id: 'sa-12',
    aspecto: 'Se verificó prueba de funcionalidad y el transporte/armado se realiza por personal autorizado (mínimo 2 personas en escaleras extensibles).',
  },
];

export const CHECKLIST_INVERNADEROS_ITEMS: InspeccionEscaleraItemDef[] = [
  {
    id: 'inv-1',
    aspecto: 'La estructura metálica o de madera (arcos, postes, cerchas, correas y tensores) no presenta corrosión severa, deformación ni piezas sueltas.',
  },
  {
    id: 'inv-2',
    aspecto: 'Las canales recolectoras y soportes de cubierta se encuentran firmes y sin signos de hundimiento o desprendimiento.',
  },
  {
    id: 'inv-3',
    aspecto: 'Los plásticos, polietileno o cubiertas están señalizados como superficie frágil (prohibido caminar directamente sobre el plástico).',
  },
  {
    id: 'inv-4',
    aspecto: 'Existen puntos de anclaje, guayas o líneas de vida identificadas, certificadas e inspeccionadas para el tramo a intervenir.',
  },
  {
    id: 'inv-5',
    aspecto: 'Las condiciones climáticas son seguras para el trabajo en cubierta (sin lluvia, tormenta eléctrica ni ráfagas fuertes de viento).',
  },
  {
    id: 'inv-6',
    aspecto: 'Las redes eléctricas, luminarias, motores de cortinas y tableros cercanos están revisados, aislados o desenergizados según aplique.',
  },
  {
    id: 'inv-7',
    aspecto: 'Las tuberías, cables y sistemas antiheladas no obstaculizan ni generan riesgo de caída o tropiezo durante la maniobra.',
  },
  {
    id: 'inv-8',
    aspecto: 'El terreno de apoyo alrededor y dentro del invernadero es firme, drenado y libre de charcos o superficies resbalosas.',
  },
  {
    id: 'inv-9',
    aspecto: 'El acceso al invernadero se realiza mediante sistema certificado (escalera dieléctrica de mínimo 8 m o plataforma adecuada) debidamente asegurado.',
  },
  {
    id: 'inv-10',
    aspecto: 'El perímetro inferior del invernadero está delimitado y señalizado para impedir el paso de personal durante la labor.',
  },
  {
    id: 'inv-11',
    aspecto: 'Los trabajadores cuentan con EPP completo, protección contra caídas ajustada y herramientas aseguradas.',
  },
  {
    id: 'inv-12',
    aspecto: 'Se verificó la disponibilidad del ayudante de seguridad, plan de rescate en invernadero y botiquín de trauma cercano.',
  },
];

export interface InspeccionTSAChecklistRecord {
  id: string;
  tipoLista: TipoChecklistTSA;
  versionDocumento: string;
  fechaDocumento: string;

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
  items: Record<string, { respuesta: RespuestaTSA; observaciones: string }>;

  // Cierre
  enOptimasCondiciones: 'SI' | 'NO' | '';
  observacionesGenerales: string;

  // Auditoría
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}


