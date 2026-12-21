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

