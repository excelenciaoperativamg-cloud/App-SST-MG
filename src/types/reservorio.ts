export type ReservorioRespuesta = 'SI' | 'NO' | '';

export interface ReservorioChecklistItemDef {
  id: string;
  categoria: 'INSTALACIONES' | 'PROCESO' | 'PERSONAS';
  pregunta: string;
}

export interface ReservorioChecklistResponse {
  respuesta: ReservorioRespuesta;
  observaciones: string;
}

export interface ReservorioSocializacionRow {
  id: string;
  nombre: string;
  cedula: string;
  firma: string;
}

export interface ReservorioFirmaCargo {
  nombre: string;
  firma: string;
}

export interface ReservorioCancelacion {
  cancelado: boolean;
  situacionRiesgo: string;
  fechaCancelacion: string;
  hora: string;
  informadaPor: string;
  informadaCargo: string;
  verificadaPor: string;
  verificadaCargo: string;
}

export type ReservorioEstado = 'AUTORIZADO' | 'NO_AUTORIZADO' | 'FINALIZADO' | 'CANCELADO' | 'PENDIENTE';

export interface ReservorioPermisoRecord {
  id: string;
  consecutivo: string;
  versionDocumento: string;
  fechaDocumento: string;
  sedeId: string;
  ubicacion: string;
  fechaInicio: string;
  fechaFin: string;
  horaInicio: string;
  horaFinalizacion: string;
  descripcionTrabajo: string;
  respuestas: Record<string, ReservorioChecklistResponse>;
  socializacion: ReservorioSocializacionRow[];
  trabajoAutorizado: 'SI' | 'NO' | '';
  autorizadoMantenimiento: ReservorioFirmaCargo;
  autorizadoMirfe: ReservorioFirmaCargo;
  autorizadoCoordinadorTsa: ReservorioFirmaCargo;
  autorizadoJefeSst: ReservorioFirmaCargo;
  revisadoMirfe: ReservorioFirmaCargo;
  revisadoJefeSst: ReservorioFirmaCargo;
  cancelacion: ReservorioCancelacion;
  estado: ReservorioEstado;
  createdAt: string;
  updatedAt: string;
}

export const RESERVORIO_NOTA_ENCABEZADO =
  'ES IMPORTANTE REALIZAR LA SIGUIENTE LISTA DE CHEQUEO ANTES DE REALIZAR CUALQUIER TRABAJO EN RESERVORIOS';

export const RESERVORIO_TEXTO_SOCIALIZACION =
  '“Comprendo las precauciones que deben ser tomadas y me comprometo a desarrollar el trabajo cumpliendo las medidas de seguridad establecidas, procurando el autocuidado, cumpliendo procedimientos y evitando actos inseguros, así como reportar cualquier daño de equipos o incidentes y/o accidentes presentados”.';

export const RESERVORIO_TEXTO_AUTORIZACION =
  '“Personalmente hemos verificado la preparación de los equipos y el área de trabajo, lo consideramos seguro para proceder con la ejecución de la labor y nos comprometemos a velar por las condiciones de seguridad establecidas en el presente permiso para que se mantengan durante la ejecución del trabajo, con el objetivo de evitar que ocurran accidentes y/o incidentes a las personas, equipos, instalaciones, medio ambiente”.';

export const RESERVORIO_CHECKLIST_ITEMS: ReservorioChecklistItemDef[] = [
  // INSTALACIONES
  {
    id: 'inst_1',
    categoria: 'INSTALACIONES',
    pregunta:
      '¿Cuenta con columnas en madera inmunizada o material resistente, colocadas con una separación entre columnas de 3 metros?',
  },
  {
    id: 'inst_2',
    categoria: 'INSTALACIONES',
    pregunta:
      '¿Se cuenta con pié de amigo en las columnas o limatones esquineros?',
  },
  {
    id: 'inst_3',
    categoria: 'INSTALACIONES',
    pregunta:
      '¿El área a trabajar cuenta con la línea de vida y es como mínimo de cable súper GX de diámetro 3/16?',
  },
  {
    id: 'inst_4',
    categoria: 'INSTALACIONES',
    pregunta:
      '¿La línea de vida se encuentra asegurada a los limatones con grapas y estas se encuentran sobre el borde contrario a la lámina de agua?',
  },
  {
    id: 'inst_5',
    categoria: 'INSTALACIONES',
    pregunta: '¿La línea de vida está en perfecto estado?',
  },

  // PROCESO
  {
    id: 'proc_1',
    categoria: 'PROCESO',
    pregunta:
      '¿Todos los integrantes fueron formados en los riesgos asociados a la labor y sus controles?',
  },
  {
    id: 'proc_2',
    categoria: 'PROCESO',
    pregunta:
      'Si el trabajo es en horas extras ¿Se tiene la debida autorización?',
  },
  {
    id: 'proc_3',
    categoria: 'PROCESO',
    pregunta: '¿Se encuentran los trabajadores en perfecto estado de salud?',
  },
  {
    id: 'proc_4',
    categoria: 'PROCESO',
    pregunta: '¿Se encuentran dos o más personas para realizar la labor?',
  },
  {
    id: 'proc_5',
    categoria: 'PROCESO',
    pregunta:
      '¿Se cuenta con flotador en buen estado, sin cortes, rasgaduras, orificios, marcas de abrasión, quemaduras o estrías?',
  },
  {
    id: 'proc_6',
    categoria: 'PROCESO',
    pregunta:
      '¿Se cuenta con cuerda plástica amarilla de mínimo 25mts y se encuentra en buen estado?',
  },

  // PERSONAS
  {
    id: 'pers_1',
    categoria: 'PERSONAS',
    pregunta: '¿Se cuenta con eslinga y se encuentra en perfecto estado?',
  },
  {
    id: 'pers_2',
    categoria: 'PERSONAS',
    pregunta: '¿Se cuenta con arnés y se encuentra en perfecto estado?',
  },
  {
    id: 'pers_3',
    categoria: 'PERSONAS',
    pregunta:
      '¿Está en perfecto estado el chaleco salvavidas, sin protuberancias, puntas salientes o cortantes y aristas vivas?',
  },
];

export const RESERVORIO_CATEGORIAS: Array<'INSTALACIONES' | 'PROCESO' | 'PERSONAS'> = [
  'INSTALACIONES',
  'PROCESO',
  'PERSONAS',
];

export function computeReservorioEstado(
  record: Pick<
    ReservorioPermisoRecord,
    'cancelacion' | 'revisadoMirfe' | 'revisadoJefeSst' | 'trabajoAutorizado'
  >
): ReservorioEstado {
  if (record.cancelacion?.cancelado) return 'CANCELADO';
  if (
    (record.revisadoMirfe?.nombre?.trim() || record.revisadoMirfe?.firma) &&
    (record.revisadoJefeSst?.nombre?.trim() || record.revisadoJefeSst?.firma)
  ) {
    return 'FINALIZADO';
  }
  if (record.trabajoAutorizado === 'SI') return 'AUTORIZADO';
  if (record.trabajoAutorizado === 'NO') return 'NO_AUTORIZADO';
  return 'PENDIENTE';
}

export function createEmptyReservorioRespuestas(): Record<string, ReservorioChecklistResponse> {
  const map: Record<string, ReservorioChecklistResponse> = {};
  RESERVORIO_CHECKLIST_ITEMS.forEach((item) => {
    map[item.id] = { respuesta: '', observaciones: '' };
  });
  return map;
}
