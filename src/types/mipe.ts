export type MipeTabKey = 'asperjadores' | 'bomberos' | 'supervisores' | 'jefes';

export interface MipeTabMeta {
  key: MipeTabKey;
  label: string;
  description: string;
}

export const MIPE_TABS: MipeTabMeta[] = [
  {
    key: 'asperjadores',
    label: 'Asperjadores',
    description: 'Seguimiento de turnos, exámenes médicos ocupacionales y curso SENA de asperjadores.',
  },
  {
    key: 'bomberos',
    label: 'Bomberos',
    description: 'Seguimiento de turnos y exámenes ocupacionales del personal bomberos MIPE.',
  },
  {
    key: 'supervisores',
    label: 'Supervisores',
    description: 'Seguimiento de exámenes ocupacionales de supervisores MIPE.',
  },
  {
    key: 'jefes',
    label: 'Jefes',
    description: 'Seguimiento de exámenes ocupacionales de jefes MIPE.',
  },
];

export interface MipeExamenRecord {
  id: string;
  tab: MipeTabKey;
  sheetName: string;
  turno: string;
  cargo: string;
  estado: string;
  idRh: string;
  nombre: string;
  tipoDocumento: string;
  numeroDocumento: string;
  fechaExpedicionDocumento: string;
  fechaNacimiento: string;
  edad: string;
  fechaIngresoTurno: string;
  fechaExIngreso: string;
  fechaExPeriodico: string;
  fechaExRetiro: string;
  cursoSena: string;
  observacion: string;
  extraFields?: Record<string, string>;
}

export interface MipeSheetMeta {
  tab: MipeTabKey;
  sheetName: string;
  recordCount: number;
  headers: string[];
  extraHeaders: string[];
}

export interface MipeSkippedSheet {
  sheetName: string;
  reason: string;
}

export interface MipeDataset {
  source: 'drive' | 'upload' | 'attached';
  spreadsheetId?: string;
  spreadsheetName: string;
  syncedAt: string;
  sheets: MipeSheetMeta[];
  records: MipeExamenRecord[];
  detectedSheetNames?: string[];
  skippedSheets?: MipeSkippedSheet[];
}

export function normalizeMipeText(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function resolveMipeTabFromSheetName(
  sheetName: string,
  fallback?: MipeTabKey
): MipeTabKey | null {
  const n = normalizeMipeText(sheetName);
  if (!n) return fallback || null;
  if (n.includes('asperj') || n.includes('fumig') || n.includes('aplicad')) {
    return 'asperjadores';
  }
  if (n.includes('bomber') || n.includes('preparador') || n.includes('mezclad')) {
    return 'bomberos';
  }
  if (
    n.includes('supervis') ||
    n.includes('supervid') ||
    n.includes('coordinador')
  ) {
    return 'supervisores';
  }
  if (
    n.includes('jefe') ||
    n.includes('lider') ||
    n.includes('gerent') ||
    n.includes('director') ||
    n.includes('ingenier')
  ) {
    return 'jefes';
  }
  return fallback || null;
}

/**
 * Convierte seriales numéricos de Excel (p. ej. 42026) a formato DD/MM/YYYY.
 * Conserva textos especiales como "CARTA 03/01/2024", "N/A", "MARZO", etc.
 */
export function formatMipeCellDate(val: unknown): string {
  const raw = String(val ?? '').trim();
  if (!raw) return '';

  // Pure 5-digit Excel serial date (between 1954 and 2091)
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const num = Math.floor(Number(raw));
    if (num >= 20000 && num <= 70000) {
      const utcMs = (num - 25569) * 86400 * 1000;
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = d.getUTCFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    }
  }

  return raw;
}

interface ParsedColumnPlan {
  headerRowIdx: number;
  headers: string[];
  turno: number;
  cargo: number;
  estado: number;
  idRh: number;
  nombre: number;
  tipoDocumento: number;
  numeroDocumento: number;
  fechaExpedicionDocumento: number;
  fechaNacimiento: number;
  edad: number;
  fechaIngresoTurno: number;
  fechaExIngreso: number;
  fechaExPeriodico: number;
  fechaExRetiro: number;
  cursoSena: number;
  observacion: number;
  extraCols: Array<{ idx: number; label: string }>;
}

function detectHeaderAndColumns(
  rows: unknown[][],
  allowFallback = false
): ParsedColumnPlan | null {
  const maxScan = Math.min(rows.length, 25);
  let headerRowIdx = -1;

  for (let r = 0; r < maxScan; r++) {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    const normCells = row.map(normalizeMipeText);
    const hasNombre = normCells.some(
      (c) =>
        c.includes('nombre') ||
        c.includes('trabajador') ||
        c.includes('colaborador') ||
        c.includes('empleado') ||
        c.includes('funcionario') ||
        c.includes('operario') ||
        c.includes('apellido') ||
        c === 'persona' ||
        c === 'personal'
    );
    const hasOtherKey = normCells.some(
      (c) =>
        c.includes('cargo') ||
        c.includes('turno') ||
        c.includes('documento') ||
        c.includes('cedula') ||
        c.includes('identificacion') ||
        c.includes('id rh') ||
        c.includes('idrh') ||
        c.includes('ex ingreso') ||
        c.includes('ex periodico') ||
        c.includes('periodico') ||
        c.includes('ingreso') ||
        c.includes('retiro') ||
        c.includes('sena') ||
        c.includes('edad') ||
        c.includes('fecha') ||
        c.includes('puesto') ||
        c.includes('rol')
    );
    if (hasNombre && hasOtherKey) {
      headerRowIdx = r;
      break;
    }
  }

  // Fallback for known MIPE sheet tabs with non-standard headers
  if (headerRowIdx === -1 && allowFallback) {
    let bestRow = -1;
    let bestCount = 0;
    for (let r = 0; r < maxScan; r++) {
      const row = Array.isArray(rows[r]) ? rows[r] : [];
      const nonEmptyTextCells = row.filter((cell) => {
        const s = String(cell ?? '').trim();
        return s.length > 0 && !/^\d+([.,]\d+)?$/.test(s);
      }).length;
      if (nonEmptyTextCells >= 3 && nonEmptyTextCells > bestCount) {
        bestCount = nonEmptyTextCells;
        bestRow = r;
        if (nonEmptyTextCells >= 5) break;
      }
    }
    headerRowIdx = bestRow;
  }

  if (headerRowIdx === -1) return null;

  const rawHeaders = (rows[headerRowIdx] || []).map((c) => String(c ?? '').trim());
  const normHeaders = rawHeaders.map(normalizeMipeText);

  const plan: ParsedColumnPlan = {
    headerRowIdx,
    headers: rawHeaders,
    turno: -1,
    cargo: -1,
    estado: -1,
    idRh: -1,
    nombre: -1,
    tipoDocumento: -1,
    numeroDocumento: -1,
    fechaExpedicionDocumento: -1,
    fechaNacimiento: -1,
    edad: -1,
    fechaIngresoTurno: -1,
    fechaExIngreso: -1,
    fechaExPeriodico: -1,
    fechaExRetiro: -1,
    cursoSena: -1,
    observacion: -1,
    extraCols: [],
  };

  const usedIndices = new Set<number>();
  const assign = (
    field: keyof Omit<ParsedColumnPlan, 'headerRowIdx' | 'headers' | 'extraCols'>,
    idx: number
  ) => {
    if (plan[field] === -1 && idx !== -1) {
      plan[field] = idx;
      usedIndices.add(idx);
    }
  };

  normHeaders.forEach((h, i) => {
    if (!h) return;
    if (h === 'turno' || (h.includes('turno') && !h.includes('ingreso'))) {
      assign('turno', i);
    } else if (
      h === 'estado' ||
      h === 'situacion' ||
      h === 'estatus' ||
      h === 'status'
    ) {
      assign('estado', i);
    } else if (h === 'cargo' || h === 'rol' || h === 'puesto') {
      if (plan.cargo === -1) {
        assign('cargo', i);
      } else if (plan.estado === -1) {
        // The MIPE sheet has a duplicate "CARGO" header where the 2nd column holds ACTIVO / RETIRO
        assign('estado', i);
      }
    } else if (
      h.includes('id rh') ||
      h === 'idrh' ||
      h === 'codigo' ||
      h === 'id'
    ) {
      assign('idRh', i);
    } else if (
      h.includes('nombre') ||
      h.includes('trabajador') ||
      h.includes('colaborador') ||
      h.includes('empleado') ||
      h.includes('funcionario') ||
      h.includes('operario') ||
      h.includes('apellido') ||
      h === 'persona' ||
      h === 'personal'
    ) {
      assign('nombre', i);
    } else if (h.includes('tipo') && h.includes('doc')) {
      assign('tipoDocumento', i);
    } else if (
      (h.includes('numero') && h.includes('doc')) ||
      (h.includes('num') && h.includes('doc')) ||
      (h.includes('nro') && h.includes('doc')) ||
      h.includes('cedula') ||
      h.includes('identificacion') ||
      h === 'documento' ||
      h === 'cc' ||
      h === 'c.c' ||
      h === 'no documento'
    ) {
      assign('numeroDocumento', i);
    } else if (h.includes('expedicion')) {
      assign('fechaExpedicionDocumento', i);
    } else if (h.includes('nacimiento')) {
      assign('fechaNacimiento', i);
    } else if (h === 'edad') {
      assign('edad', i);
    } else if (
      (h.includes('ingreso') && h.includes('turno')) ||
      (h.includes('fecha') &&
        h.includes('ingreso') &&
        !h.includes('ex') &&
        !h.includes('examen'))
    ) {
      assign('fechaIngresoTurno', i);
    } else if (
      (h.includes('ex') && h.includes('ingreso')) ||
      (h.includes('examen') && h.includes('ingreso'))
    ) {
      assign('fechaExIngreso', i);
    } else if (h.includes('periodico') || h.includes('periodic')) {
      assign('fechaExPeriodico', i);
    } else if (
      (h.includes('ex') && h.includes('retiro')) ||
      (h.includes('examen') && h.includes('retiro'))
    ) {
      assign('fechaExRetiro', i);
    } else if (h.includes('sena') || h.includes('curso')) {
      assign('cursoSena', i);
    } else if (h.includes('observ')) {
      assign('observacion', i);
    }
  });

  // Track any extra non-empty columns (helpful for Bomberos / Supervisores / Jefes)
  rawHeaders.forEach((label, idx) => {
    if (!usedIndices.has(idx) && label) {
      plan.extraCols.push({ idx, label });
    }
  });

  return plan;
}

export function parseMipeSheetRows(
  rows: unknown[][],
  sheetName: string,
  tab: MipeTabKey
): { records: MipeExamenRecord[]; meta: MipeSheetMeta; reason?: string } {
  const plan = detectHeaderAndColumns(rows, true);
  if (!plan) {
    return {
      records: [],
      meta: {
        tab,
        sheetName,
        recordCount: 0,
        headers: [],
        extraHeaders: [],
      },
      reason: 'No se encontraron encabezados válidos en las primeras 25 filas',
    };
  }

  const getCell = (row: unknown[], idx: number): string => {
    if (idx < 0 || idx >= row.length) return '';
    return String(row[idx] ?? '').trim();
  };

  const hasIdentityColumns =
    plan.nombre !== -1 || plan.numeroDocumento !== -1 || plan.idRh !== -1;

  const records: MipeExamenRecord[] = [];
  for (let r = plan.headerRowIdx + 1; r < rows.length; r++) {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    const nombre = getCell(row, plan.nombre);
    const numeroDocumento = getCell(row, plan.numeroDocumento);
    const idRh = getCell(row, plan.idRh);

    const extraFields: Record<string, string> = {};
    plan.extraCols.forEach((col) => {
      const val = formatMipeCellDate(getCell(row, col.idx));
      if (val) extraFields[col.label] = val;
    });

    if (hasIdentityColumns) {
      if (!nombre && !numeroDocumento && !idRh) continue;
    } else {
      const nonEmptyCount = row.filter((c) => String(c ?? '').trim() !== '').length;
      if (nonEmptyCount < 2) continue;
    }

    const rawEstado = getCell(row, plan.estado).toUpperCase();
    const estado = rawEstado || '';

    records.push({
      id: `${tab}-${r}-${idRh || numeroDocumento || r}`,
      tab,
      sheetName,
      turno: getCell(row, plan.turno).replace(/\s+/g, ' '),
      cargo: getCell(row, plan.cargo),
      estado,
      idRh,
      nombre,
      tipoDocumento: getCell(row, plan.tipoDocumento),
      numeroDocumento,
      fechaExpedicionDocumento: formatMipeCellDate(
        getCell(row, plan.fechaExpedicionDocumento)
      ),
      fechaNacimiento: formatMipeCellDate(getCell(row, plan.fechaNacimiento)),
      edad: getCell(row, plan.edad),
      fechaIngresoTurno: formatMipeCellDate(getCell(row, plan.fechaIngresoTurno)),
      fechaExIngreso: formatMipeCellDate(getCell(row, plan.fechaExIngreso)),
      fechaExPeriodico: formatMipeCellDate(getCell(row, plan.fechaExPeriodico)),
      fechaExRetiro: formatMipeCellDate(getCell(row, plan.fechaExRetiro)),
      cursoSena: formatMipeCellDate(getCell(row, plan.cursoSena)),
      observacion: getCell(row, plan.observacion),
      extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
    });
  }

  return {
    records,
    meta: {
      tab,
      sheetName,
      recordCount: records.length,
      headers: plan.headers.filter(Boolean),
      extraHeaders: plan.extraCols.map((c) => c.label),
    },
    reason:
      records.length === 0 ? 'La hoja no contiene filas de datos válidas' : undefined,
  };
}

export function hasRealSenaDate(val?: string): boolean {
  const s = normalizeMipeText(val);
  if (!s) return false;
  if (s.includes('sin curso') || s === 'n/a' || s === 'na' || s === '-' || s === 'no') {
    return false;
  }
  return true;
}

export function hasRealExamValue(val?: string): boolean {
  const s = normalizeMipeText(val);
  if (!s) return false;
  if (
    s === 'n/a' ||
    s === 'na' ||
    s === '-' ||
    s.includes('sin lectura') ||
    s.includes('pte') ||
    s.includes('pendiente') ||
    s === 'retiro'
  ) {
    return false;
  }
  return true;
}
