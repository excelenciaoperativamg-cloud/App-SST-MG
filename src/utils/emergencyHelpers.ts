/**
 * Shared helpers for Inspección Emergencias (Cumple / No Cumple, Extintores recharge, hidden Año/Mes).
 */

export const normalizeEmergencyHeader = (text: string): string =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const isEmergencyIdHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  return (
    n === 'id' ||
    n.startsWith('id ') ||
    n.endsWith(' id') ||
    n === 'idregistro' ||
    n === 'n registro' ||
    n === 'nro registro'
  );
};

export const isYearOrMonthHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  return n === 'ano' || n === 'año' || n === 'mes';
};

export const isExtintoresSheetName = (name: string): boolean =>
  normalizeEmergencyHeader(name).includes('extintor');

export const isPuntoEncuentroSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return n.includes('punto') && n.includes('encuentro');
};

export const isSalidaEmergenciaSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return n.includes('salida') && n.includes('emergencia');
};

export const isBotiquinAlturasSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return n.includes('botiquin') && n.includes('altura');
};

/**
 * Returns the minimum required unit count for an item in Botiquín Alturas (Botiquín Tipo B)
 * matched against a Google Drive sheet column header.
 */
export const getBotiquinAlturasRequiredUnits = (header: string): number | null => {
  const n = normalizeEmergencyHeader(header);
  if (!n) return null;

  const rules: Array<[boolean, number]> = [
    [n.includes('gasa') && n.includes('limpia'), 10],
    [n.includes('gasa') && n.includes('esteril'), 10],
    [n.includes('bajalengua') || n.includes('baja lengua'), 10],
    [n.includes('cura'), 10],
    [n.includes('isopo') || n.includes('hisopo'), 10],
    [n.includes('toallita') && n.includes('alcohol'), 5],
    [n.includes('toallita') && n.includes('isodin'), 5],
    [n.includes('guante'), 4],
    [n.includes('venda') && n.includes('elastica') && /\b5\b/.test(n), 4],
    [n.includes('venda') && n.includes('elastica') && /\b10\b/.test(n), 4],
    [n.includes('venda') && n.includes('elastica') && /\b15\b/.test(n), 4],
    [n.includes('triangular'), 4],
    [n.includes('tapaboca'), 4],
    [n.includes('compresa'), 4],
    [n.includes('jeringa'), 3],
    [n.includes('venda') && n.includes('algodon'), 2],
    [n.includes('bolsa') && n.includes('roja'), 2],
    [n.includes('parche') && n.includes('ocular'), 2],
    [n.includes('sabana') && (n.includes('emergencia') || n.includes('aluminio')), 2],
    [n.includes('esparadrapo'), 1],
    [n.includes('cinta') && n.includes('adhesiva'), 1],
    [n.includes('solucion') && n.includes('salina'), 1],
    [n.includes('solucion') && n.includes('ojos'), 1],
    [n.includes('tensiometro'), 1],
    [n.includes('fonendoscopio'), 1],
    [n.includes('rcp'), 1],
    [n.includes('linterna'), 1],
    [n.includes('micropore'), 1],
    [n.includes('torniquete'), 1],
    [n.includes('gafa'), 1],
    [n.includes('termometro'), 1],
    [n.includes('camilla'), 1],
    [n.includes('inmovilizador') && n.includes('superior'), 2],
    [n.includes('ferula') && n.includes('superior'), 2],
    [n.includes('inmovilizador') && n.includes('inferior'), 2],
    [n.includes('ferula') && n.includes('inferior'), 2],
    [n.includes('inmovilizador') && n.includes('cervical'), 1],
    [n.includes('pito'), 1],
    [n.includes('bvm') || n.includes('ambu'), 1],
  ];

  for (const [matched, units] of rules) {
    if (matched) return units;
  }
  return null;
};

export const isBotiquinCasinoPorteriaSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return n.includes('botiquin') && (n.includes('casino') || n.includes('porteria'));
};

export const isBotiquinMipeMirfeSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return (
    n.includes('botiquin') &&
    (n.includes('mipe') || n.includes('mirfe') || n.includes('almacen') || n.includes('caseta'))
  );
};

export const isAlarmasEmergenciaSheetName = (name: string): boolean => {
  const n = normalizeEmergencyHeader(name);
  return n.includes('alarma');
};

export const isYesNoCambioHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  return (
    n.includes('requiere cambio') ||
    (n.includes('algun elemento') && n.includes('si o no'))
  );
};

export const isMandatoryPhotoHeader = (header: string): boolean =>
  normalizeEmergencyHeader(header).includes('obligatori');

export const isPrimaryInspectionDateHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  return (
    n === 'fecha' ||
    n === 'fecha inspeccion' ||
    n === 'fecha de la inspeccion' ||
    n === 'fecha registro'
  );
};

export const isFechaRecargaHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  if (!n.includes('recarga')) return false;
  if (
    n.includes('proxima') ||
    n.includes('proximo') ||
    n.includes('siguiente') ||
    n.includes('prox') ||
    n.includes('vencimiento')
  ) {
    return false;
  }
  return n.includes('fecha') || n.includes('ultima') || n === 'recarga';
};

export const isFechaProximaRecargaHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  if (
    n.includes('recarga') &&
    (n.includes('proxima') ||
      n.includes('proximo') ||
      n.includes('siguiente') ||
      n.includes('prox') ||
      n.includes('vencimiento'))
  ) {
    return true;
  }
  if (n.includes('proxima') && (n.includes('fecha') || n.includes('recarga'))) {
    return true;
  }
  return false;
};

export const isEmergencyDateHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  if (isFechaRecargaHeader(header) || isFechaProximaRecargaHeader(header)) {
    return true;
  }
  return n.includes('fecha') || n.startsWith('vencimiento') || n.startsWith('proxima');
};

export const parseCalendarDateParts = (
  val: string | undefined
): { year: number; month: number; day: number } | null => {
  const str = String(val || '').trim();
  if (!str) return null;

  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  const dmy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
};

export const toISODateString = (parts: {
  year: number;
  month: number;
  day: number;
}): string => {
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(
    parts.day
  ).padStart(2, '0')}`;
};

/**
 * Computes exactly +1 calendar year from a date string (handles leap day Feb 29 -> Feb 28).
 */
export const addOneYearISO = (dateVal: string | undefined): string => {
  const parts = parseCalendarDateParts(dateVal);
  if (!parts) return '';
  const nextYear = parts.year + 1;
  let nextDay = parts.day;
  const check = new Date(nextYear, parts.month - 1, nextDay);
  if (check.getMonth() !== parts.month - 1) {
    nextDay = 28;
  }
  return toISODateString({ year: nextYear, month: parts.month, day: nextDay });
};

export interface ExtintorRechargeAlert {
  status: 'expired' | 'upcoming' | 'ok' | 'none';
  daysRemaining: number | null;
  nextDateISO: string;
  label: string;
}

export const EXTINTOR_RECHARGE_ALERT_DAYS = 30;

export const getExtintorRechargeAlert = (
  fechaProximaRecarga?: string,
  fechaRecarga?: string
): ExtintorRechargeAlert => {
  const nextParts =
    parseCalendarDateParts(fechaProximaRecarga) ||
    parseCalendarDateParts(addOneYearISO(fechaRecarga));

  if (!nextParts) {
    return { status: 'none', daysRemaining: null, nextDateISO: '', label: '' };
  }

  const nextDateISO = toISODateString(nextParts);
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMs = new Date(nextParts.year, nextParts.month - 1, nextParts.day).getTime();
  const daysRemaining = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return {
      status: 'expired',
      daysRemaining,
      nextDateISO,
      label: `Recarga vencida (${Math.abs(daysRemaining)} d)`,
    };
  }

  if (daysRemaining <= EXTINTOR_RECHARGE_ALERT_DAYS) {
    return {
      status: 'upcoming',
      daysRemaining,
      nextDateISO,
      label:
        daysRemaining === 0
          ? 'Recargar hoy'
          : `Próxima recarga (${daysRemaining} d)`,
    };
  }

  return {
    status: 'ok',
    daysRemaining,
    nextDateISO,
    label: 'Vigente',
  };
};

export interface ComplianceStats {
  cumpleCount: number;
  noCumpleCount: number;
  evaluatedCount: number;
  percentage: number | null;
  formatted: string;
}

export const isCompliancePercentageHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  return (
    (n.includes('cumplimiento') &&
      (header.includes('%') ||
        n.includes('porcentaje') ||
        n === 'cumplimiento' ||
        n === 'cumplimiento total')) ||
    (n.includes('porcentaje') && n.includes('cumpl'))
  );
};

export const isWorkerCedulaHeader = (header: string): boolean => {
  const n = normalizeEmergencyHeader(header);
  if (
    n.includes('etiqueta') ||
    n.includes('rotulo') ||
    n.includes('senal') ||
    n.includes('tarjeta') ||
    n.includes('placa') ||
    n.includes('extintor') ||
    n.includes('camilla') ||
    n.includes('cilindro') ||
    n.includes('kit') ||
    n.includes('sensor') ||
    n.includes('lampara') ||
    n.includes('lava')
  ) {
    return false;
  }
  return (
    n.includes('cedula') ||
    n === 'documento' ||
    n.includes('numero documento') ||
    n.includes('documento trabajador') ||
    n === 'identificacion' ||
    n.includes('numero identificacion') ||
    n.includes('identificacion trabajador') ||
    n.includes('identificacion inspector')
  );
};

export const calculateComplianceStats = (
  evalValues: Array<string | undefined>
): ComplianceStats => {
  let cumpleCount = 0;
  let noCumpleCount = 0;

  evalValues.forEach((raw) => {
    const norm = normalizeCumpleValue(raw);
    if (norm === 'Cumple') cumpleCount += 1;
    else if (norm === 'No Cumple') noCumpleCount += 1;
  });

  const evaluatedCount = cumpleCount + noCumpleCount;
  if (evaluatedCount === 0) {
    return {
      cumpleCount: 0,
      noCumpleCount: 0,
      evaluatedCount: 0,
      percentage: null,
      formatted: '',
    };
  }

  // Cumple = 1, No Cumple = 0, divided by the quantity of evaluated items in this form
  const rawPct = (cumpleCount / evaluatedCount) * 100;
  const percentage = Math.round(rawPct * 10) / 10;
  const formatted = `${Number.isInteger(percentage) ? percentage : percentage.toFixed(1)}%`;

  return {
    cumpleCount,
    noCumpleCount,
    evaluatedCount,
    percentage,
    formatted,
  };
};

const CUMPLE_TOKENS = new Set([
  'CUMPLE',
  'BUENO',
  'SI',
  'SÍ',
  'OPTIMO',
  'ÓPTIMO',
  'OPERATIVO',
  'APROBADO',
  'OK',
]);

const NO_CUMPLE_TOKENS = new Set([
  'NO CUMPLE',
  'NO',
  'MALO',
  'DEFICIENTE',
  'CRITICO',
  'CRÍTICO',
  'NO OPERATIVO',
  'RECHAZADO',
  'REGULAR',
]);

export const normalizeCumpleValue = (
  raw: string | undefined
): 'Cumple' | 'No Cumple' | '' => {
  const upper = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  if (!upper) return '';
  if (CUMPLE_TOKENS.has(upper)) return 'Cumple';
  if (NO_CUMPLE_TOKENS.has(upper)) return 'No Cumple';
  return '';
};

export const isNoCumpleValue = (raw: string | undefined): boolean =>
  normalizeCumpleValue(raw) === 'No Cumple';

const EVALUATION_SUGGESTION_TOKENS = new Set([
  'BUENO',
  'REGULAR',
  'MALO',
  'SI',
  'SÍ',
  'NO',
  'CUMPLE',
  'NO CUMPLE',
  'OPTIMO',
  'ÓPTIMO',
  'DEFICIENTE',
  'OPERATIVO',
  'NO OPERATIVO',
  'APROBADO',
  'RECHAZADO',
  'N/A',
  'NA',
]);

const EVALUATION_KEYWORDS = [
  'estado',
  'condicion',
  'presion',
  'manometro',
  'manguera',
  'boquilla',
  'corneta',
  'tobera',
  'cilindro',
  'pintura',
  'corrosion',
  'soporte',
  'altura',
  'ruedas',
  'correas',
  'inmovilizador',
  'collarin',
  'limpieza',
  'limpia',
  'limpio',
  'aseo',
  'autonomia',
  'bateria',
  'pilas',
  'led',
  'indicador',
  'luz',
  'bombillo',
  'foco',
  'senalizacion',
  'senalizad',
  'visible',
  'legible',
  'acceso',
  'despejado',
  'desbloquead',
  'bloquead',
  'libre',
  'obstruc',
  'facil',
  'facilmente',
  'sentido de evacuacion',
  'antipanico',
  'apertura',
  'bisagra',
  'mantenimiento',
  'existen materiales',
  'materiales almacenados',
  'conoce',
  'piso',
  'precinto',
  'pasador',
  'sello',
  'seguro',
  'etiqueta',
  'tarjeta',
  'rotulo',
  'cumple',
  'funciona',
  'funcionamiento',
  'operativo',
  'operatividad',
  'completo',
  'completitud',
  'valvula',
  'anclaje',
  'cadena',
  'tapa',
  'tapon',
  'flujo',
  'drenaje',
  'panos',
  'absorbente',
  'cordones',
  'guantes',
  'pala',
  'chaleco',
  'aro',
  'cuerda',
  'salvavidas',
  'silbato',
  'botiquin',
  'gabinete',
  'vidrio',
  'acrilico',
  'puerta',
  'chapa',
  'cerradura',
  'alarma',
  'pulsador',
  'sirena',
  'detector',
  'sensor',
  'criterio',
  'evaluacion',
  'resultado',
  'verificacion',
  'prueba',
  'vigente',
  'insumos',
  'carga',
  // Botiquín Alturas / insumos de primeros auxilios
  'gasa',
  'bajalengua',
  'cura',
  'isopo',
  'hisopo',
  'toallita',
  'guante',
  'venda',
  'vendaje',
  'tapaboca',
  'compresa',
  'jeringa',
  'bolsa',
  'parche',
  'sabana',
  'esparadrapo',
  'cinta',
  'solucion',
  'tensiometro',
  'fonendoscopio',
  'rcp',
  'linterna',
  'micropore',
  'torniquete',
  'gafas',
  'termometro',
  'camilla',
  'ferula',
  'pito',
  'bvm',
  'ambu',
  // Botiquín Casino y Portería
  'reparil',
  'voltaren',
  'linimento',
  'cotonete',
  'agua',
  'tijera',
  'alcohol',
  'rifocina',
  'baja lengua',
  // Botiquín Caseta MIPE, MIRFE y Almacén
  'delantal',
  'aeromascara',
  'toalla',
];

export const isEvaluationHeader = (
  header: string,
  suggestions?: string[]
): boolean => {
  const n = normalizeEmergencyHeader(header);
  if (!n) return false;

  if (
    isEmergencyIdHeader(header) ||
    isYearOrMonthHeader(header) ||
    isEmergencyDateHeader(header) ||
    isCompliancePercentageHeader(header) ||
    isWorkerCedulaHeader(header) ||
    isYesNoCambioHeader(header) ||
    n.includes('supera el rango') ||
    n.includes('tiene mas unidades') ||
    n.includes('ausencia de elementos')
  ) {
    return false;
  }

  // Non-evaluation metadata/media/text columns
  if (
    n.includes('firma') ||
    n.includes('foto') ||
    n.includes('imagen') ||
    n.includes('evidencia') ||
    n.includes('observacion') ||
    n.includes('hallazgo') ||
    n.includes('accion') ||
    n.includes('comentario') ||
    n.includes('recomendacion') ||
    n.includes('novedad') ||
    n.includes('sede') ||
    n.includes('supervisor') ||
    n.includes('inspector') ||
    n.includes('responsable') ||
    n === 'nombre' ||
    n.includes('nombre trabajador') ||
    n === 'trabajador' ||
    n === 'cargo' ||
    n === 'labor' ||
    n === 'puesto' ||
    n === 'area' ||
    n === 'ubicacion' ||
    n.startsWith('ubicacion ') ||
    n === 'lugar' ||
    n.startsWith('lugar ') ||
    n.startsWith('tipo') ||
    n.includes('clase') ||
    n.includes('agente') ||
    n.includes('capacidad') ||
    n.includes('peso') ||
    n.includes('libras') ||
    n.includes('kilos') ||
    n.includes('marca') ||
    n.includes('serial') ||
    n.includes('modelo') ||
    n === 'cantidad' ||
    n.startsWith('nro') ||
    n.startsWith('numero') ||
    n.startsWith('n ') ||
    n.includes('codigo') ||
    n.includes('consecutivo')
  ) {
    return false;
  }

  // Check if existing sheet values in this column are evaluation tokens
  if (suggestions && suggestions.length > 0) {
    const upperVals = suggestions
      .map((s) => String(s || '').trim().toUpperCase())
      .filter(Boolean);
    if (
      upperVals.length > 0 &&
      upperVals.every((v) => EVALUATION_SUGGESTION_TOKENS.has(v))
    ) {
      return true;
    }
  }

  return EVALUATION_KEYWORDS.some((kw) => n.includes(kw));
};

const GENERIC_IMAGE_WORDS = new Set([
  'foto',
  'fotos',
  'fotografia',
  'fotografica',
  'imagen',
  'imagenes',
  'evidencia',
  'evidencias',
  'hallazgo',
  'hallazgos',
  'general',
  'registro',
  'no',
  'cumple',
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'por',
]);

/**
 * Pairs an image/photo header (e.g. "Foto_Visib") with its corresponding evaluation header
 * (e.g. "Visibilidad"). Returns null when the image header is a general evidence field.
 */
export const resolveLinkedEvaluationHeaderForImage = (
  imageHeader: string,
  imageIdx: number,
  headers: string[],
  evaluationHeaders: string[]
): string | null => {
  if (evaluationHeaders.length === 0) return null;

  // 1. Direct adjacent pairing: evaluation column immediately followed by its Foto_* column
  if (imageIdx > 0) {
    const prevHeader = headers[imageIdx - 1];
    if (prevHeader && evaluationHeaders.includes(prevHeader)) {
      return prevHeader;
    }
  }

  // 2. Semantic stem matching (e.g. "Foto_Visib" -> "Visibilidad", "Foto_Aseo" -> "Aseo")
  const tokens = normalizeEmergencyHeader(imageHeader)
    .split(' ')
    .filter((t) => t && !GENERIC_IMAGE_WORDS.has(t));

  if (tokens.length === 0) return null;

  let bestMatch: string | null = null;
  let bestScore = 0;

  for (const evalHeader of evaluationHeaders) {
    const evalWords = normalizeEmergencyHeader(evalHeader)
      .split(' ')
      .filter((w) => w.length >= 2 && !GENERIC_IMAGE_WORDS.has(w));
    const evalFull = evalWords.join(' ');
    let score = 0;

    for (const tok of tokens) {
      if (tok.length < 3) continue;
      if (evalFull.includes(tok)) {
        score += tok.length * 3;
        continue;
      }
      for (const ew of evalWords) {
        if (ew.startsWith(tok) || tok.startsWith(ew)) {
          score += Math.min(tok.length, ew.length) * 3;
        } else if (tok.length >= 3 && ew.length >= 3 && tok.slice(0, 3) === ew.slice(0, 3)) {
          score += 5;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = evalHeader;
    }
  }

  return bestScore >= 5 ? bestMatch : null;
};

const SHEET_STOP_WORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e']);
const SHEET_GENERIC_WORDS = new Set(['botiquin', 'emergencia', 'emergencias', 'kit']);

const toStem = (word: string): string => {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
};

const extractSheetWords = (label: string): string[] => {
  const cleaned = normalizeEmergencyHeader(label)
    .replace(/\blava\s+ojos\b/g, 'lavaojos')
    .replace(/[^a-z0-9\s]/g, ' ');
  return cleaned
    .split(/\s+/)
    .filter((w) => w && !SHEET_STOP_WORDS.has(w))
    .map(toStem);
};

/**
 * Assigns each Google Drive emergency sheet to at most one submenu tab using exact,
 * singular/plural, and distinguishing-token matching so similarly named forms
 * (e.g. multiple Botiquines, Cilindros de Gas, Lava Ojos / Ducha Emergencia) match accurately.
 */
export const matchEmergencySheetsToSubmenus = <
  TSub extends { id: string; nombre: string },
  TSheet extends { sheetName: string }
>(
  submenus: TSub[],
  sheets: TSheet[]
): {
  matchedBySubId: Record<string, TSheet | undefined>;
  unmatchedSheets: TSheet[];
} => {
  const matchedBySubId: Record<string, TSheet | undefined> = {};
  const usedSheetNames = new Set<string>();

  // Pass 1: Exact normalized name match
  for (const sub of submenus) {
    const subNorm = normalizeEmergencyHeader(sub.nombre);
    const exact = sheets.find(
      (sh) =>
        !usedSheetNames.has(sh.sheetName) &&
        normalizeEmergencyHeader(sh.sheetName) === subNorm
    );
    if (exact) {
      matchedBySubId[sub.id] = exact;
      usedSheetNames.add(exact.sheetName);
    }
  }

  // Pass 2: Exact stemmed word-set match (handles plural/singular and stopwords)
  for (const sub of submenus) {
    if (matchedBySubId[sub.id]) continue;
    const subKey = extractSheetWords(sub.nombre).join(' ');
    const found = sheets.find(
      (sh) =>
        !usedSheetNames.has(sh.sheetName) &&
        extractSheetWords(sh.sheetName).join(' ') === subKey
    );
    if (found) {
      matchedBySubId[sub.id] = found;
      usedSheetNames.add(found.sheetName);
    }
  }

  // Pass 3: Specific token overlap (e.g. "Cilindros" -> "Cilindros de Gas", "Botiquín MIPE" -> "Botiquín Caseta MIPE, MIRFE y Almacén")
  for (const sub of submenus) {
    if (matchedBySubId[sub.id]) continue;
    const subWords = extractSheetWords(sub.nombre);
    const subSpecific = subWords.filter((w) => !SHEET_GENERIC_WORDS.has(w));
    const subFull = subWords.join(' ');

    let bestSheet: TSheet | undefined;
    let bestScore = 0;

    for (const sh of sheets) {
      if (usedSheetNames.has(sh.sheetName)) continue;
      const shWords = extractSheetWords(sh.sheetName);
      const shSpecific = shWords.filter((w) => !SHEET_GENERIC_WORDS.has(w));
      const shFull = shWords.join(' ');

      let score = 0;
      if (shFull && subFull && (shFull.includes(subFull) || subFull.includes(shFull))) {
        score += 6;
      }

      const sharedSpecific = subSpecific.filter((w) =>
        shSpecific.some((sw) => sw === w || (w.length >= 4 && sw.length >= 4 && (sw.startsWith(w) || w.startsWith(sw))))
      );

      if (sharedSpecific.length === 0 && subSpecific.length > 0 && shSpecific.length > 0) {
        continue;
      }

      score += sharedSpecific.length * 10;
      const sharedGeneric = subWords.filter((w) => SHEET_GENERIC_WORDS.has(w) && shWords.includes(w));
      score += sharedGeneric.length * 2;

      // Penalize mismatched specific words (e.g. Botiquín Alturas vs Botiquín Enfermería)
      const unmatchedShSpecific = shSpecific.filter(
        (sw) => !subSpecific.some((w) => sw === w || (w.length >= 4 && sw.length >= 4 && (sw.startsWith(w) || w.startsWith(sw))))
      );
      score -= unmatchedShSpecific.length * 4;

      if (score > bestScore) {
        bestScore = score;
        bestSheet = sh;
      }
    }

    if (bestSheet && bestScore >= 6) {
      matchedBySubId[sub.id] = bestSheet;
      usedSheetNames.add(bestSheet.sheetName);
    }
  }

  const unmatchedSheets = sheets.filter((sh) => !usedSheetNames.has(sh.sheetName));
  return { matchedBySubId, unmatchedSheets };
};


