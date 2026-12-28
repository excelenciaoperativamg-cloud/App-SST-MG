export type AccidentalidadViewMode = 'resumen' | 'indicadores';

export interface AccidentalidadRecord {
  id: string;
  sheetName: string;
  sede: string;
  estadoRegistro: string;
  expediente: string;
  cedula: string;
  nombreTrabajador: string;
  fechaActualizacion: string;
  fechaIngreso: string;
  antiguedad: string;
  rangoAntiguedad: string;
  fechaNacimiento: string;
  edad: number;
  rangoEdad: string;
  sexo: 'FEMENINO' | 'MASCULINO' | 'SIN DATO';
  idEmpresa: string;
  empresa: string;
  cargo: string;
  area: string;
  nombreArea: string;
  oficioHabitual: string;
  tareaMomentoAccidente: string;
  dia: string;
  mes: string;
  mesIndex: number; // 0 = ENERO .. 11 = DICIEMBRE, -1 = desconocido
  anio: number;
  horaAccidente: string;
  idDiagnostico: string;
  diagnostico: string;
  diasIncapacidadEmpresa: number;
  diasIncapacidadArl: number;
  pagosSiniestralidadArl: number;
  diasIncArlUltimoAnio: number;
  pagosSiniestralidadUltimoAnio: number;
  tipoEvento: string; // 'SI AT' | 'AT NEGADO' | otro
  parteCuerpo: string;
  naturalezaLesion: string;
  agenteLesion: string;
  tipoAccidente: string;
  peligro: string;
  origenAccidente: string;
  causaPrincipal: string;
  accidenteGrave: boolean;
  accidenteSevero: boolean;
  accidenteMortal: boolean;
  fechaReporteArl: string;
  descripcionAccidente: string;
  investigado: string;
  observaciones: string;
  planesPropuestos: number;
  planesEjecutados: number;
  porcentajeCumplimientoPlanes: number | null;
  tipoContratacion: string;
}

export interface AccidentalidadSheetMeta {
  sheetName: string;
  sedeCode: string;
  recordCount: number;
}

export interface AccidentalidadDataset {
  source: 'drive' | 'upload' | 'attached';
  spreadsheetId?: string;
  spreadsheetName: string;
  syncedAt: string;
  sheets: AccidentalidadSheetMeta[];
  records: AccidentalidadRecord[];
}

export interface AccidentalidadKPIs {
  promedioPersonas: number;
  totalAT: number;
  tasaAT: number;
  diasIncEmpresa: number;
  atGraves: number;
  atSeveros: number;
  atMortales: number;
  siniestralidadAnioActual: number;
  siniestralidadTotal: number;
  atNegados: number;
  tasaATNegados: number;
  atFemenino: number;
  atMasculino: number;
  diasIncArl: number;
  atNegadosFemenino: number;
  atNegadosMasculino: number;
}

export const MESES_ES_ORDEN = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
] as const;

export const MESES_CORTOS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const RANGO_ANTIGUEDAD_ORDER = [
  'MENOR O IGUAL A 1 AÑO',
  '1.1 A 5 AÑOS',
  '5.1 A 10 AÑOS',
  '10.1 A 15 AÑOS',
  'MAYOR A 15 AÑOS',
];

export const RANGO_EDAD_ORDER = [
  '18 A 20 AÑOS',
  '21 A 30 AÑOS',
  '31 A 40 AÑOS',
  '41 A 50 AÑOS',
  '51 A 60 AÑOS',
  'MAYOR A 61 AÑOS',
];

export function normalizeTextKey(val: unknown): string {
  return String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function normalizeSedeCode(raw: unknown, fallbackSheetName?: string): string {
  const candidate = normalizeTextKey(raw) || normalizeTextKey(fallbackSheetName);
  if (!candidate) return 'MG-MG';

  if (candidate.startsWith('MG-')) return candidate;
  if (candidate.includes('SCARLETT') || candidate.includes('SANTA CRUZ') || candidate === 'SC') {
    return 'MG-SC';
  }
  if (candidate.includes('HACIENDA') || candidate === 'HA') {
    return 'MG-HA';
  }
  if (candidate.includes('JARDIN') || candidate === 'JA') {
    return 'MG-JA';
  }
  if (candidate.includes('RETIRO') || candidate === 'ER') {
    return 'MG-ER';
  }
  if (candidate === 'MG' || candidate.includes('PRINCIPAL') || candidate.includes('MG-MG')) {
    return 'MG-MG';
  }

  return candidate.replace(/\s+/g, '-');
}

export function parseNumericValue(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw ?? '')
    .replace(/\$/g, '')
    .replace(/%/g, '')
    .replace(/COP/gi, '')
    .replace(/\s+/g, '')
    .replace(/O/gi, '0')
    .trim();

  if (!cleaned || cleaned === '-' || cleaned === '#DIV/0!' || cleaned === '#N/A' || cleaned === '#VALUE!') {
    return 0;
  }

  // Handle Colombian/US decimal formats: "1.234,56" vs "1,234.56" vs "0.00"
  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = cleaned.split(',');
    normalized = parts.length === 2 && parts[1].length <= 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  }

  const parsed = Number.parseFloat(normalized.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parsePercentValue(raw: unknown): number | null {
  const s = String(raw ?? '').trim();
  if (!s || s === '#DIV/0!' || s === '#N/A' || s === '#VALUE!' || s === '-') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Google Sheets / Excel percentages sometimes arrive as 0..1 decimals
    if (raw >= 0 && raw <= 1 && !s.includes('%')) return Math.round(raw * 1000) / 10;
    return Math.round(raw * 10) / 10;
  }
  const hasPct = s.includes('%');
  const val = parseNumericValue(s);
  if (!hasPct && val > 0 && val <= 1) return Math.round(val * 1000) / 10;
  return Math.round(val * 10) / 10;
}

export function resolveMonthIndex(rawMonth: unknown): number {
  const key = normalizeTextKey(rawMonth);
  if (!key) return -1;
  const exactIdx = MESES_ES_ORDEN.findIndex((m) => m === key);
  if (exactIdx !== -1) return exactIdx;
  const prefixIdx = MESES_ES_ORDEN.findIndex((m) => key.startsWith(m.slice(0, 3)));
  if (prefixIdx !== -1) return prefixIdx;
  const asNum = Number.parseInt(key, 10);
  if (Number.isFinite(asNum) && asNum >= 1 && asNum <= 12) return asNum - 1;
  return -1;
}

function normalizeSexo(raw: unknown): 'FEMENINO' | 'MASCULINO' | 'SIN DATO' {
  const key = normalizeTextKey(raw);
  if (key.startsWith('F') || key.includes('MUJER')) return 'FEMENINO';
  if (key.startsWith('M') || key.includes('HOMBRE')) return 'MASCULINO';
  return 'SIN DATO';
}

function isAffirmative(raw: unknown): boolean {
  const key = normalizeTextKey(raw);
  return key === 'SI' || key === 'S' || key === 'TRUE' || key === '1' || key === 'X';
}

function isExcludedSheetName(sheetName: string): boolean {
  const key = normalizeTextKey(sheetName);
  return (
    key === 'INICIO' ||
    key === 'RESUMEN' ||
    key === 'MENU' ||
    key === 'DASHBOARD' ||
    key === 'PARAMETROS' ||
    key === 'CATALOGOS' ||
    key === 'LISTAS' ||
    key === 'TABLAS' ||
    key === 'INDICADORES' ||
    key.startsWith('GRAFIC') ||
    key.startsWith('HOJA ') ||
    key === 'CONFIG'
  );
}

export function parseAccidentalidadRows(
  rows: unknown[][],
  sheetName: string
): AccidentalidadRecord[] {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  if (isExcludedSheetName(sheetName) && rows.length < 3) return [];

  // Find header row within first 5 rows (supports sheets with title banner rows)
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const candidate = (rows[i] || []).map((cell) => normalizeTextKey(cell));
    const hasCedula = candidate.some((h) => h.includes('CEDULA') || h.includes('EXPEDIENTE'));
    const hasEvento = candidate.some((h) => h.includes('TIPO EVENTO') || h.includes('DIAS INCAPACIDAD'));
    if (hasCedula || hasEvento) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) return [];

  const normHeaders = (rows[headerRowIdx] || []).map((h) => normalizeTextKey(h));

  const findCol = (...patterns: string[]): number => {
    for (const p of patterns) {
      const target = normalizeTextKey(p);
      const exact = normHeaders.findIndex((h) => h === target);
      if (exact !== -1) return exact;
    }
    for (const p of patterns) {
      const target = normalizeTextKey(p);
      const partial = normHeaders.findIndex((h) => h.includes(target));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const cSede = findCol('SEDE');
  const cEstadoReg = findCol('ESTADO REGISTRO');
  const cExpediente = findCol('EXPEDIENTE');
  const cCedula = findCol('NUMERO DE CEDULA', 'CEDULA', 'DOCUMENTO');
  const cNombre = findCol('NOMBRE DEL TRABAJADOR', 'NOMBRE TRABAJADOR', 'NOMBRE');
  const cFechaAct = findCol('FECHA DE ACTUALIZACION');
  const cFechaIng = findCol('FECHA DE INGRESO');
  const cAntig = findCol('ANTIGUEDAD');
  const cRangoAntig = findCol('RANGO ANTIGUEDAD', 'RANGO DE ANTIGUEDAD');
  const cFechaNac = findCol('FECHA DE NACIMIENTO');
  const cEdad = findCol('EDAD');
  const cRangoEdad = findCol('RANGO EDAD', 'RANGO DE EDAD');
  const cSexo = findCol('SEXO', 'GENERO');
  const cIdEmpresa = findCol('ID EMPRESA');
  const cEmpresa = findCol('EMPRESA');
  const cCargo = findCol('CARGO');
  const cArea = findCol('AREA');
  const cNombreArea = findCol('NOMBRE DEL AREA', 'NOMBRE AREA');
  const cOficio = findCol('OFICIO HABITUAL');
  const cTarea = findCol('TAREA AL MOMENTO');
  const cDia = findCol('DIA');
  const cMes = findCol('MES');
  const cAnio = findCol('ANO', 'ANIO');
  const cHora = findCol('HORA DEL ACCIDENTE', 'HORA');
  const cIdDiag = findCol('ID DIAGNOSTICO');
  const cDiag = findCol('DIAGNOSTICO');
  const cDiasEmp = findCol('DIAS INCAPACIDAD EMPRESA', 'DIAS INC EMP');
  const cDiasArl = findCol('DIAS INCAPACIDAD RECOBRADOS ARL', 'DIAS INC ARL');
  const cPagosArl = findCol('PAGOS SINIESTRALIDAD ARL');
  const cDiasArlUlt = findCol('DIAS INC RECOBRADOS ARL ULTIMO ANO');
  const cPagosArlUlt = findCol('PAGOS SINIESTRALIDAD ARL ULTIMO ANO');
  const cTipoEvento = findCol('TIPO EVENTO', 'TIPO DE EVENTO');
  const cParteCuerpo = findCol('PARTE DEL CUERPO AFECTADA', 'PARTE DEL CUERPO');
  const cNaturaleza = findCol('NATURALEZA DE LA LESION', 'NATURALEZA');
  const cAgente = findCol('AGENTE DE LA LESION', 'AGENTE');
  const cTipoAcc = findCol('TIPO DE ACCIDENTE');
  const cPeligro = findCol('PELIGRO');
  const cOrigen = findCol('ORIGEN DEL ACCIDENTE', 'ORIGEN');
  const cCausa = findCol('CAUSA PRINCIPAL DEL ACCIDENTE', 'CAUSA PRINCIPAL');
  const cGrave = findCol('ACCIDENTE GRAVE', 'AT GRAVE');
  const cSevero = findCol('ACCIDENTE SEVERO', 'AT SEVERO');
  const cFechaArl = findCol('FECHA DE REPORTE A LA ARL');
  const cDesc = findCol('DESCRIPCION DEL ACCIDENTE', 'DESCRIPCION');
  const cInvestigado = findCol('INVESTIGADO');
  const cObs = findCol('OBSERVACIONES');
  const cPropuestos = findCol('PLANES DE ACCION PROPUESTOS', 'N DE PLANES DE ACCION PROPUESTOS');
  const cEjecutados = findCol('PLANES DE ACCION EJECUTADOS', 'N DE PLANES DE ACCION EJECUTADOS');
  const cPctPlanes = findCol('PORCENTAJE DE CUMPLIMIENTO PLANES', 'CUMPLIMIENTO PLANES');
  const cContrato = findCol('TIPO DE CONTRATACION', 'CONTRATACION', 'CONTRATO');
  const cMortal = findCol('ACCIDENTE MORTAL', 'AT MORTAL');

  const getCell = (row: unknown[], idx: number): string => {
    if (idx < 0 || idx >= row.length) return '';
    return String(row[idx] ?? '').replace(/\s+/g, ' ').trim();
  };

  // Ensure cArea points strictly to 'AREA' and not 'NOMBRE DEL AREA'
  const exactAreaIdx = normHeaders.findIndex((h) => h === 'AREA');
  const resolvedAreaIdx = exactAreaIdx !== -1 ? exactAreaIdx : cArea;
  // Ensure cPagosArl points to total, not ultimo ano
  const exactPagosTotalIdx = normHeaders.findIndex((h) => h === 'PAGOS SINIESTRALIDAD ARL');
  const resolvedPagosTotalIdx = exactPagosTotalIdx !== -1 ? exactPagosTotalIdx : cPagosArl;
  // Ensure cEdad points strictly to 'EDAD' and not 'RANGO EDAD'
  const exactEdadIdx = normHeaders.findIndex((h) => h === 'EDAD');
  const resolvedEdadIdx = exactEdadIdx !== -1 ? exactEdadIdx : cEdad;
  // Ensure cAntig points strictly to 'ANTIGUEDAD' and not 'RANGO ANTIGUEDAD'
  const exactAntigIdx = normHeaders.findIndex((h) => h === 'ANTIGUEDAD');
  const resolvedAntigIdx = exactAntigIdx !== -1 ? exactAntigIdx : cAntig;
  // Ensure cEmpresa points strictly to 'EMPRESA' and not 'ID EMPRESA'
  const exactEmpresaIdx = normHeaders.findIndex((h) => h === 'EMPRESA');
  const resolvedEmpresaIdx = exactEmpresaIdx !== -1 ? exactEmpresaIdx : cEmpresa;

  const records: AccidentalidadRecord[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const hasContent = row.some((v) => String(v ?? '').trim() !== '');
    if (!hasContent) continue;

    const cedula = getCell(row, cCedula);
    const nombre = getCell(row, cNombre);
    const tipoEventoRaw = normalizeTextKey(getCell(row, cTipoEvento));
    const expediente = getCell(row, cExpediente);

    // Skip summary/total rows
    if (
      !cedula &&
      !nombre &&
      !expediente &&
      !tipoEventoRaw
    ) {
      continue;
    }
    if (normalizeTextKey(nombre) === 'TOTAL' || normalizeTextKey(cedula) === 'TOTAL') {
      continue;
    }

    const rawMes = getCell(row, cMes);
    const mesIndex = resolveMonthIndex(rawMes);
    const mes = mesIndex >= 0 ? MESES_ES_ORDEN[mesIndex] : normalizeTextKey(rawMes) || 'SIN MES';
    const rawAnio = parseNumericValue(cAnio >= 0 ? row[cAnio] : 0);
    const anio = rawAnio >= 2000 && rawAnio <= 2100 ? Math.round(rawAnio) : 0;

    const planesPropuestos = Math.max(0, parseNumericValue(cPropuestos >= 0 ? row[cPropuestos] : 0));
    const planesEjecutados = Math.max(0, parseNumericValue(cEjecutados >= 0 ? row[cEjecutados] : 0));
    let pctPlanes = cPctPlanes >= 0 ? parsePercentValue(row[cPctPlanes]) : null;
    if (pctPlanes === null && planesPropuestos > 0) {
      pctPlanes = Math.round((planesEjecutados / planesPropuestos) * 1000) / 10;
    }

    const rawSede = getCell(row, cSede);
    const sede = normalizeSedeCode(rawSede, sheetName);

    let tipoEvento = tipoEventoRaw;
    if (tipoEvento.includes('NEGADO')) tipoEvento = 'AT NEGADO';
    else if (tipoEvento === 'SI AT' || tipoEvento === 'SI' || tipoEvento === 'AT') tipoEvento = 'SI AT';
    else if (!tipoEvento) tipoEvento = 'SIN DATO';

    const rawCausa = normalizeTextKey(getCell(row, cCausa));
    const causaPrincipal = rawCausa.includes('ACTO')
      ? 'ACTO INSEGURO'
      : rawCausa.includes('CONDIC')
      ? 'CONDICIÓN INSEGURA'
      : rawCausa || 'SIN DATO';

    const rawPeligro = normalizeTextKey(getCell(row, cPeligro))
      .replace('LOCATIVO', 'LOCATIVO')
      .replace('BIOMECANICO', 'BIOMECÁNICO')
      .replace('MECANICO', 'MECÁNICO')
      .replace('QUIMICO', 'QUÍMICO')
      .replace('BIOLOGICO', 'BIOLÓGICO')
      .replace('FISICO', 'FÍSICO')
      .replace('ELECTRICO', 'ELÉCTRICO')
      .replace('TRANSITO', 'TRÁNSITO');

    records.push({
      id: `${sheetName}-${r + 1}-${expediente || cedula}`,
      sheetName,
      sede,
      estadoRegistro: getCell(row, cEstadoReg),
      expediente,
      cedula,
      nombreTrabajador: nombre,
      fechaActualizacion: getCell(row, cFechaAct),
      fechaIngreso: getCell(row, cFechaIng),
      antiguedad: getCell(row, resolvedAntigIdx),
      rangoAntiguedad: normalizeTextKey(getCell(row, cRangoAntig)) || 'SIN DATO',
      fechaNacimiento: getCell(row, cFechaNac),
      edad: Math.round(parseNumericValue(resolvedEdadIdx >= 0 ? row[resolvedEdadIdx] : 0)),
      rangoEdad: normalizeTextKey(getCell(row, cRangoEdad)) || 'SIN DATO',
      sexo: normalizeSexo(getCell(row, cSexo)),
      idEmpresa: getCell(row, cIdEmpresa),
      empresa: getCell(row, resolvedEmpresaIdx),
      cargo: getCell(row, cCargo),
      area: normalizeTextKey(getCell(row, resolvedAreaIdx)) || 'SIN ÁREA',
      nombreArea: normalizeTextKey(getCell(row, cNombreArea)) || 'SIN DATO',
      oficioHabitual: getCell(row, cOficio),
      tareaMomentoAccidente: getCell(row, cTarea),
      dia: getCell(row, cDia),
      mes,
      mesIndex,
      anio,
      horaAccidente: getCell(row, cHora),
      idDiagnostico: getCell(row, cIdDiag),
      diagnostico: getCell(row, cDiag),
      diasIncapacidadEmpresa: Math.max(0, parseNumericValue(cDiasEmp >= 0 ? row[cDiasEmp] : 0)),
      diasIncapacidadArl: Math.max(0, parseNumericValue(cDiasArl >= 0 ? row[cDiasArl] : 0)),
      pagosSiniestralidadArl: Math.max(0, parseNumericValue(resolvedPagosTotalIdx >= 0 ? row[resolvedPagosTotalIdx] : 0)),
      diasIncArlUltimoAnio: Math.max(0, parseNumericValue(cDiasArlUlt >= 0 ? row[cDiasArlUlt] : 0)),
      pagosSiniestralidadUltimoAnio: Math.max(0, parseNumericValue(cPagosArlUlt >= 0 ? row[cPagosArlUlt] : 0)),
      tipoEvento,
      parteCuerpo: normalizeTextKey(getCell(row, cParteCuerpo)) || 'SIN DATO',
      naturalezaLesion: normalizeTextKey(getCell(row, cNaturaleza)) || 'SIN DATO',
      agenteLesion: normalizeTextKey(getCell(row, cAgente)) || 'SIN DATO',
      tipoAccidente: normalizeTextKey(getCell(row, cTipoAcc)) || 'SIN DATO',
      peligro: rawPeligro || 'SIN DATO',
      origenAccidente: normalizeTextKey(getCell(row, cOrigen)) || 'SIN DATO',
      causaPrincipal,
      accidenteGrave: isAffirmative(getCell(row, cGrave)),
      accidenteSevero: cSevero >= 0 ? isAffirmative(getCell(row, cSevero)) : false,
      accidenteMortal: isAffirmative(getCell(row, cMortal)),
      fechaReporteArl: getCell(row, cFechaArl),
      descripcionAccidente: getCell(row, cDesc),
      investigado: normalizeTextKey(getCell(row, cInvestigado)),
      observaciones: getCell(row, cObs),
      planesPropuestos,
      planesEjecutados,
      porcentajeCumplimientoPlanes: pctPlanes,
      tipoContratacion: normalizeTextKey(getCell(row, cContrato)) || 'DIRECTO',
    });
  }

  return records;
}

export function computeAccidentalidadKPIs(
  records: AccidentalidadRecord[],
  promedioPersonas: number
): AccidentalidadKPIs {
  const siAT = records.filter((r) => r.tipoEvento === 'SI AT');
  const negados = records.filter((r) => r.tipoEvento === 'AT NEGADO');
  const safeHeadcount = promedioPersonas > 0 ? promedioPersonas : 0;

  const totalAT = siAT.length;
  const atNegados = negados.length;
  const tasaAT = safeHeadcount > 0 ? (totalAT / safeHeadcount) * 100 : 0;
  const tasaATNegados = safeHeadcount > 0 ? (atNegados / safeHeadcount) * 100 : 0;

  return {
    promedioPersonas: safeHeadcount,
    totalAT,
    tasaAT,
    diasIncEmpresa: siAT.reduce((sum, r) => sum + r.diasIncapacidadEmpresa, 0),
    atGraves: siAT.filter((r) => r.accidenteGrave).length,
    atSeveros: siAT.filter((r) => r.accidenteSevero).length,
    atMortales: siAT.filter((r) => r.accidenteMortal).length,
    siniestralidadAnioActual: siAT.reduce((sum, r) => sum + r.pagosSiniestralidadUltimoAnio, 0),
    siniestralidadTotal: siAT.reduce((sum, r) => sum + r.pagosSiniestralidadArl, 0),
    atNegados,
    tasaATNegados,
    atFemenino: siAT.filter((r) => r.sexo === 'FEMENINO').length,
    atMasculino: siAT.filter((r) => r.sexo === 'MASCULINO').length,
    diasIncArl: siAT.reduce((sum, r) => sum + r.diasIncapacidadArl, 0),
    atNegadosFemenino: negados.filter((r) => r.sexo === 'FEMENINO').length,
    atNegadosMasculino: negados.filter((r) => r.sexo === 'MASCULINO').length,
  };
}
