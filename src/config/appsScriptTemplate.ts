/**
 * Plantilla oficial de Google Apps Script (.gs) para conectar automáticamente
 * la plataforma SG-SST MG Consultores con:
 * - Libro "Entrega Epp´s MG" (ID: 1LWD6Bg6wHavMIPBa_AlwOfxDPS2FZMs2J4Dbcbbx9k)
 * - Carpeta "App_SST MG.V2" (ID: 1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7) y archivo "App_SST MG"
 */

export const APPS_SCRIPT_CODE = `// ============================================================================
// GOOGLE APPS SCRIPT - CONEXIÓN AUTOMÁTICA ENTREGA EPP'S MG & APP_SST MG.V2
// MG Consultores S.A.S. - Sistema SG-SST
// ============================================================================

const ENTREGA_EPP_SPREADSHEET_ID = '1LWD6Bg6wHavMIPBa_AlwOfxDPS2FZMs2J4Dbcbbx9k';
const DRIVE_FOLDER_ID = '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7';
const IMAGES_SUBFOLDER_NAME = 'Entrega Epps_Images';

/**
 * Obtiene el libro activo si el script está vinculado a Entrega Epp´s MG,
 * o lo abre por ID como respaldo.
 */
function getTargetSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(ENTREGA_EPP_SPREADSHEET_ID);
}

/**
 * Normaliza nombres de hojas ignorando tildes, apóstrofes distintos (' vs ´) y espacios
 */
function normalizeSheetName_(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[´'’\`]/g, '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}

/**
 * Busca una hoja por lista de candidatos tolerando diferencias de apóstrofe o mayúsculas
 */
function findSheet_(ss, candidates) {
  const sheets = ss.getSheets();
  for (let c = 0; c < candidates.length; c++) {
    const exact = ss.getSheetByName(candidates[c]);
    if (exact) return exact;
  }
  const normalizedCandidates = candidates.map(normalizeSheetName_);
  for (let i = 0; i < sheets.length; i++) {
    const norm = normalizeSheetName_(sheets[i].getName());
    if (normalizedCandidates.indexOf(norm) !== -1) {
      return sheets[i];
    }
  }
  return null;
}

/**
 * Convierte un valor de fecha de Sheets a YYYY-MM-DD
 */
function formatDateISO_(val, tz) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  // Si viene DD/MM/YYYY convertir a YYYY-MM-DD
  const dmy = str.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return dmy[3] + '-' + mm + '-' + dd;
  }
  return str;
}

/**
 * Convierte YYYY-MM-DD a DD/MM/YYYY para guardar en Google Sheets
 */
function formatDateSheets_(fechaStr) {
  if (!fechaStr) return '';
  const str = String(fechaStr).trim();
  const ymd = str.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (ymd) {
    return ymd[3] + '/' + ymd[2] + '/' + ymd[1];
  }
  return str;
}

/**
 * Busca la carpeta de imágenes o la crea dentro de App_SST MG.V2
 */
function getOrCreateImagesFolder_() {
  const parent = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const folders = parent.getFoldersByName(IMAGES_SUBFOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parent.createFolder(IMAGES_SUBFOLDER_NAME);
}

/**
 * Guarda imagen Base64 en Google Drive y retorna ruta relativa compatible con AppSheet/Sheets
 */
function saveBase64ImageToDrive_(dataUrl, fileName) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (!dataUrl.startsWith('data:image')) return dataUrl; // Ya es ruta o URL

  try {
    const parts = dataUrl.split(',');
    const meta = parts[0] || '';
    const base64Data = parts[1];
    if (!base64Data) return '';

    const mimeMatch = meta.match(/data:(image\\/[a-zA-Z0-9.+-]+);base64/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);

    const folder = getOrCreateImagesFolder_();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return IMAGES_SUBFOLDER_NAME + '/' + file.getName();
  } catch (err) {
    return 'Imagen adjunta (Drive)';
  }
}

/**
 * Lee columna simple de catálogos (Labores, Area, Tipo_Entrega)
 */
function readSingleColumnCatalog_(ss, sheetCandidates) {
  const sheet = findSheet_(ss, sheetCandidates);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const v = String(values[i][0] || '').trim();
    if (v && list.indexOf(v) === -1) {
      list.push(v);
    }
  }
  return list;
}

/**
 * Lee el catálogo de la hoja Epp´s (Código Epp, Epp, Costo)
 */
function readEppsCatalog_(ss) {
  const sheet = findSheet_(ss, ["Epp´s", "Epp's", "Epps", "EPP"]);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(function (h) { return normalizeSheetName_(h); });

  let codeIdx = headers.findIndex(function (h) { return h.indexOf('codigo') !== -1; });
  let nameIdx = headers.findIndex(function (h) { return h === 'epp' || h.indexOf('descripcion') !== -1 || h.indexOf('nombre') !== -1; });
  let costIdx = headers.findIndex(function (h) { return h.indexOf('costo') !== -1 || h.indexOf('precio') !== -1 || h.indexOf('valor') !== -1; });
  let catIdx = headers.findIndex(function (h) { return h.indexOf('categoria') !== -1; });

  if (codeIdx === -1) codeIdx = 0;
  if (nameIdx === -1) nameIdx = 1;
  if (costIdx === -1) costIdx = 2;

  const result = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const codigoEpp = String(row[codeIdx] || '').trim();
    const epp = String(row[nameIdx] || '').trim();
    if (!codigoEpp && !epp) continue;
    const rawCost = String(row[costIdx] || '0').replace(/[^0-9.-]/g, '');
    result.push({
      codigoEpp: codigoEpp,
      epp: epp,
      costo: Math.round(Number(rawCost) || 0),
      categoria: catIdx !== -1 ? String(row[catIdx] || 'EPP') : 'EPP',
    });
  }
  return result;
}

/**
 * Lee los registros de entregas de la hoja Entrega Epp´s
 */
function readDeliveries_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheet = findSheet_(ss, ["Entrega Epp´s", "Entrega Epp's", "Entrega Epps", "Entrega Epp´s MG"]);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastRow = sheet.getLastRow();
  const numCols = Math.max(sheet.getLastColumn(), 19);
  const data = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  const records = [];

  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const idEpp = String(r[0] || '').trim();
    const nombre = String(r[6] || '').trim();
    const cedula = String(r[5] || '').trim();
    if (!idEpp && !nombre && !cedula) continue;

    const rawCosto = String(r[13] || '0').replace(/[^0-9.-]/g, '');
    const fechaISO = formatDateISO_(r[1], tz);

    records.push({
      id: 'drive-epp-' + (idEpp || (i + 2)),
      Id_Epp: idEpp || ('EPP-' + (i + 2)),
      Fecha: fechaISO,
      Año: Number(r[2]) || (fechaISO ? Number(fechaISO.split('-')[0]) : new Date().getFullYear()),
      Mes: r[3] || (fechaISO ? Number(fechaISO.split('-')[1]) : 1),
      Sede: String(r[4] || 'MG-HA').trim(),
      Cédula: cedula,
      Nombre: nombre,
      Labor: String(r[7] || '').trim(),
      Area: String(r[8] || '').trim(),
      Supervisor: String(r[9] || '').trim(),
      Código_Epp: String(r[10] || '').split(' - ')[0].trim(),
      Epp: String(r[11] || '').trim(),
      Tipo_Entrega: String(r[12] || 'REPOSICIÓN').trim(),
      Costo: Math.round(Number(rawCosto) || 0),
      Estado: String(r[14] || 'Entregado y Firmado').trim(),
      Foto_Entrega: r[15] ? String(r[15]).trim() : '',
      Firma_Trabajador: r[16] ? String(r[16]).trim() : '',
      Responsable_SST: String(r[17] || 'Supervisor SST').trim(),
      Firma_SST: r[18] ? String(r[18]).trim() : '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: 'Google Drive (Apps Script)',
    });
  }

  return records.reverse(); // Más recientes primero
}

/**
 * Obtiene o busca el libro principal "App_SST MG" en la carpeta App_SST MG.V2
 */
function getAppSstSpreadsheet_() {
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      const name = f.getName().toLowerCase();
      if (
        (name.indexOf('app_sst mg') !== -1 || name.indexOf('app_sst') !== -1) &&
        f.getMimeType() === MimeType.GOOGLE_SHEETS
      ) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (err) {
    // Fallback al libro objetivo
  }
  return getTargetSpreadsheet_();
}

/**
 * Busca el archivo "App_SST MG" en la carpeta App_SST MG.V2 para leer Maestro y Usuario
 */
function readAppSstMgData_() {
  const output = { maestro: [], usuarios: [] };
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    let appSstId = null;

    while (files.hasNext()) {
      const f = files.next();
      const name = f.getName().toLowerCase();
      if (
        (name.indexOf('app_sst mg') !== -1 || name.indexOf('app_sst') !== -1) &&
        f.getMimeType() === MimeType.GOOGLE_SHEETS
      ) {
        appSstId = f.getId();
        break;
      }
    }

    if (!appSstId) return output;

    const ss = SpreadsheetApp.openById(appSstId);

    // 1. Leer hoja Maestro (en App_SST MG o como respaldo en Entrega Epp´s MG)
    let maestroSS = ss;
    let maestroSheet = findSheet_(ss, ['Maestro', 'Personal', 'Trabajadores']);
    if (!maestroSheet) {
      const targetSs = getTargetSpreadsheet_();
      const fallbackSheet = findSheet_(targetSs, ['Maestro', 'Personal', 'Trabajadores']);
      if (fallbackSheet) {
        maestroSS = targetSs;
        maestroSheet = fallbackSheet;
      }
    }

    if (maestroSheet && maestroSheet.getLastRow() >= 2) {
      const mTz = maestroSS.getSpreadsheetTimeZone();
      const mData = maestroSheet.getDataRange().getValues();
      const mHeaders = mData[0].map(normalizeSheetName_);
      const idxCed = mHeaders.findIndex(function (h) { return h.indexOf('cedula') !== -1 || h.indexOf('documento') !== -1 || h.indexOf('identificacion') !== -1; });
      const idxNom = mHeaders.findIndex(function (h) { return h.indexOf('nombre') !== -1; });
      const idxNac = mHeaders.findIndex(function (h) { return h.indexOf('nacimiento') !== -1 || h.indexOf('f. nac') !== -1 || h.indexOf('f nac') !== -1; });
      const idxEdad = mHeaders.findIndex(function (h) { return h === 'edad' || h.indexOf('edad') !== -1; });
      const idxGen = mHeaders.findIndex(function (h) { return h === 'genero' || h === 'sexo' || h.indexOf('genero') !== -1 || h.indexOf('sexo') !== -1; });
      const idxSede = mHeaders.findIndex(function (h) { return h.indexOf('sede') !== -1; });
      const idxIng = mHeaders.findIndex(function (h) { return h.indexOf('ingreso') !== -1; });
      let idxCargo = mHeaders.findIndex(function (h) { return h === 'cargo' || h.indexOf('cargo') !== -1; });
      let idxPuesto = mHeaders.findIndex(function (h) { return h === 'puesto' || h === 'labor' || h.indexOf('puesto') !== -1 || h.indexOf('labor') !== -1; });
      if (idxCargo === -1) idxCargo = idxPuesto;
      if (idxPuesto === -1) idxPuesto = idxCargo;
      const idxArea = mHeaders.findIndex(function (h) { return h.indexOf('area') !== -1; });
      const idxSup = mHeaders.findIndex(function (h) { return h.indexOf('supervisor') !== -1; });
      const idxEst = mHeaders.findIndex(function (h) { return h.indexOf('estado') !== -1; });

      for (let i = 1; i < mData.length; i++) {
        const row = mData[i];
        const cedula = String(row[idxCed !== -1 ? idxCed : 0] || '').trim();
        const nombre = String(row[idxNom !== -1 ? idxNom : 1] || '').trim();
        if (!cedula || !nombre) continue;

        const cargoVal = idxCargo !== -1 ? String(row[idxCargo] || '').trim() : '';
        const puestoVal = idxPuesto !== -1 ? String(row[idxPuesto] || '').trim() : cargoVal;
        const fechaNac = idxNac !== -1 ? formatDateISO_(row[idxNac], mTz) : '';
        const fechaIng = idxIng !== -1 ? formatDateISO_(row[idxIng], mTz) : '';

        let edadVal = idxEdad !== -1 ? parseInt(String(row[idxEdad] || '').replace(/[^0-9]/g, ''), 10) : 0;
        if ((!edadVal || isNaN(edadVal)) && fechaNac && /^\\d{4}-\\d{2}-\\d{2}$/.test(fechaNac)) {
          const parts = fechaNac.split('-');
          const today = new Date();
          let calc = today.getFullYear() - Number(parts[0]);
          if (today.getMonth() + 1 < Number(parts[1]) || (today.getMonth() + 1 === Number(parts[1]) && today.getDate() < Number(parts[2]))) {
            calc--;
          }
          if (calc > 0 && calc < 110) edadVal = calc;
        }
        if (isNaN(edadVal)) edadVal = 0;

        const rawGen = idxGen !== -1 ? normalizeSheetName_(row[idxGen]).toUpperCase() : '';
        let generoVal = 'M';
        if (rawGen.indexOf('F') === 0 || rawGen === 'MUJER') generoVal = 'F';
        else if (rawGen.indexOf('M') === 0 || rawGen === 'HOMBRE') generoVal = 'M';
        else if (rawGen) generoVal = 'OTRO';

        const estadoRaw = idxEst !== -1 ? String(row[idxEst] || '').toUpperCase().trim() : '';
        if (estadoRaw.indexOf('INACTIV') !== -1 || estadoRaw.indexOf('RETIR') !== -1) {
          continue;
        }

        output.maestro.push({
          id: cedula,
          cedula: cedula,
          nombre: nombre,
          sedeId: idxSede !== -1 ? String(row[idxSede] || 'MG-HA').trim() : 'MG-HA',
          puesto: puestoVal || cargoVal,
          cargo: cargoVal || puestoVal,
          area: idxArea !== -1 ? String(row[idxArea] || '').trim() : '',
          supervisor: idxSup !== -1 ? String(row[idxSup] || '').trim() : '',
          estado: 'ACTIVO',
          fechaNacimiento: fechaNac,
          edad: edadVal,
          genero: generoVal,
          fechaIngreso: fechaIng,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }

    // 2. Leer hoja Usuario / Usuarios
    const userSheet = findSheet_(ss, ['Usuario', 'Usuarios']);
    if (userSheet && userSheet.getLastRow() >= 2) {
      const uData = userSheet.getDataRange().getValues();
      const uHeaders = uData[0].map(normalizeSheetName_);
      output.usuarios = uData.slice(1).map(function (row) {
        const obj = {};
        uHeaders.forEach(function (h, idx) {
          obj[h] = String(row[idx] || '').trim();
        });
        return obj;
      });
    }
  } catch (err) {
    // Silencioso si no tiene permisos sobre App_SST MG aún
  }
  return output;
}

/**
 * Busca el libro "Inspección Emergencias" por ID o en la carpeta App_SST MG.V2
 */
function getEmergencySpreadsheet_(customId) {
  if (customId) {
    return SpreadsheetApp.openById(String(customId).trim());
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normalizeSheetName_(active.getName()).indexOf('emergencia') !== -1) {
    return active;
  }
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      const normName = normalizeSheetName_(f.getName());
      if (normName.indexOf('emergencia') !== -1 || (normName.indexOf('inspeccion') !== -1 && normName.indexOf('integral') === -1)) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  }
  const globalSearch = DriveApp.searchFiles("title contains 'Emergencia' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  if (globalSearch.hasNext()) {
    return SpreadsheetApp.openById(globalSearch.next().getId());
  }
  throw new Error('No se encontró el archivo "Inspección Emergencias" en la carpeta App_SST MG.V2. Indica el ID del archivo en la configuración.');
}

/**
 * Busca el libro "Otras inspecciones" dentro de la carpeta App_SST MG.V2 o en Drive
 */
function getOtrasInspeccionesSpreadsheet_(customId) {
  if (customId) {
    try {
      return SpreadsheetApp.openById(String(customId).trim());
    } catch (e) {}
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normalizeSheetName_(active.getName()).indexOf('otras inspecciones') !== -1) {
    return active;
  }
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      const normName = normalizeSheetName_(f.getName());
      if (normName.indexOf('otras inspecciones') !== -1 || (normName.indexOf('otras') !== -1 && normName.indexOf('inspeccion') !== -1)) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  }
  const globalSearch = DriveApp.searchFiles("title contains 'Otras' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  while (globalSearch.hasNext()) {
    const gf = globalSearch.next();
    const gn = normalizeSheetName_(gf.getName());
    if (gn.indexOf('inspeccion') !== -1) {
      return SpreadsheetApp.openById(gf.getId());
    }
  }
  throw new Error('No se encontró el archivo "Otras inspecciones" en Google Drive.');
}

function readCondicionesInseguras_(ss) {
  const sheet = findSheet_(ss, ['Condiciones Inseguras', 'Condiciones_Inseguras', 'Condiciones inseguras']);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(function (h) { return String(h || '').trim(); });
  const findCol = function (names) {
    const norms = names.map(normalizeSheetName_);
    for (let i = 0; i < headers.length; i++) {
      if (norms.indexOf(normalizeSheetName_(headers[i])) !== -1) return i;
    }
    return -1;
  };
  const cId = findCol(['Id_Reporte', 'Id Reporte', 'ID']);
  const cFecha = findCol(['Fecha']);
  const cAnio = findCol(['Año', 'Anio', 'Ano']);
  const cMes = findCol(['Mes']);
  const cSemana = findCol(['Semana']);
  const cHora = findCol(['Hora']);
  const cCargo = findCol(['Cargo']);
  const cSede = findCol(['Sede']);
  const cArea = findCol(['Área', 'Area']);
  const cNombre = findCol(['Nombre']);
  const cObsEn = findCol(['¿Lo observo en?', 'Lo observo en?', 'Lo observo en']);
  const cDesc = findCol(['Descripción', 'Descripcion']);
  const cLugar = findCol(['Lugar']);
  const cFoto = findCol(['Foto', 'Fotografía']);
  const cFirma = findCol(['Firma']);
  const cEstado = findCol(['Estado']);
  const cCierre = findCol(['Fecha cierre', 'Fecha de cierre', 'Fecha_Cierre']);
  const cFotoCierre = findCol(['Foto Cierre', 'Foto cierre', 'Foto_Cierre', 'Fotografía Cierre', 'Fotografia Cierre']);
  const cNotificado = findCol(['Notificado', 'Notificada']);
  const out = [];
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const hasVal = row.some(function (v) { return String(v === null || v === undefined ? '' : v).trim() !== ''; });
    if (!hasVal) continue;
    const val = function (idx) {
      if (idx < 0) return '';
      const raw = row[idx];
      if (raw instanceof Date) {
        return Utilities.formatDate(raw, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      }
      return String(raw === null || raw === undefined ? '' : raw).trim();
    };
    const rawHora = cHora >= 0 ? row[cHora] : '';
    const horaStr = (rawHora instanceof Date)
      ? Utilities.formatDate(rawHora, ss.getSpreadsheetTimeZone(), 'HH:mm')
      : String(rawHora || '').trim();
    out.push({
      idReporte: val(cId) || ('CI-ROW-' + (r + 1)),
      fecha: val(cFecha),
      anio: Number(val(cAnio)) || 0,
      mes: val(cMes),
      semana: Number(val(cSemana)) || 0,
      hora: horaStr,
      cargo: val(cCargo),
      sede: val(cSede),
      area: val(cArea),
      nombre: val(cNombre),
      loObservoEn: val(cObsEn),
      descripcion: val(cDesc),
      lugar: val(cLugar),
      foto: val(cFoto),
      firma: val(cFirma),
      estado: val(cEstado) || 'Abierto',
      fechaCierre: val(cCierre),
      fotoCierre: val(cFotoCierre),
      notificado: val(cNotificado) || 'No',
      rowNumber: r + 1,
    });
  }
  return out.reverse();
}

function isExcludedEmergencySheet_(name) {
  const norm = normalizeSheetName_(name).replace(/[^a-z0-9]+/g, ' ').trim();
  const excluded = [
    'tipo extintor',
    'tipos extintor',
    'datos extintores',
    'datos extintor',
    'datos kit',
    'estado ie',
    'estados ie',
    'responsables sst',
    'responsable sst',
  ];
  return excluded.indexOf(norm) !== -1;
}

function readEmergencyWorkbook_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];

  for (let s = 0; s < sheets.length; s++) {
    const sheet = sheets[s];
    if (isExcludedEmergencySheet_(sheet.getName())) continue;
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) continue;

    const rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const headers = [];
    for (let c = 0; c < rawHeaders.length; c++) {
      const h = String(rawHeaders[c] || '').trim();
      if (h) headers.push({ name: h, colIdx: c });
    }
    if (headers.length === 0) continue;

    const headerNames = headers.map(function (h) { return h.name; });
    const rows = [];
    const suggestionsMap = {};
    headerNames.forEach(function (hn) { suggestionsMap[hn] = {}; });

    if (lastRow >= 2) {
      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let r = 0; r < data.length; r++) {
        const rowArr = data[r];
        let hasAny = false;
        const valuesObj = {};

        for (let hIdx = 0; hIdx < headers.length; hIdx++) {
          const hInfo = headers[hIdx];
          const cellVal = rowArr[hInfo.colIdx];
          let strVal = '';
          if (cellVal instanceof Date) {
            strVal = formatDateISO_(cellVal, tz);
          } else if (cellVal !== null && cellVal !== undefined) {
            strVal = String(cellVal).trim();
            // Convert DD/MM/YYYY to YYYY-MM-DD when header looks like date
            if (normalizeSheetName_(hInfo.name).indexOf('fecha') !== -1) {
              strVal = formatDateISO_(strVal, tz);
            }
          }
          if (strVal !== '') hasAny = true;
          valuesObj[hInfo.name] = strVal;

          if (strVal && !strVal.startsWith('data:image') && strVal.length <= 60) {
            suggestionsMap[hInfo.name][strVal] = true;
          }
        }

        if (!hasAny) continue;
        const firstColVal = valuesObj[headerNames[0]] || ('ROW-' + (r + 2));
        rows.push({
          rowNumber: r + 2,
          rowId: String(firstColVal),
          values: valuesObj,
        });
      }
    }

    const suggestions = {};
    headerNames.forEach(function (hn) {
      const keys = Object.keys(suggestionsMap[hn]);
      if (keys.length > 0 && keys.length <= 40) {
        suggestions[hn] = keys.sort();
      }
    });

    result.push({
      sheetName: sheet.getName(),
      headers: headerNames,
      rows: rows.reverse(),
      suggestions: suggestions,
    });
  }

  return result;
}

function readEmergencyResponsablesSheet_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  for (let s = 0; s < sheets.length; s++) {
    const sheet = sheets[s];
    const norm = normalizeSheetName_(sheet.getName()).replace(/[^a-z0-9]+/g, ' ').trim();
    if (norm !== 'responsables sst' && norm !== 'responsable sst') continue;

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) return null;

    const rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const headers = [];
    for (let c = 0; c < rawHeaders.length; c++) {
      const h = String(rawHeaders[c] || '').trim();
      if (h) headers.push({ name: h, colIdx: c });
    }
    if (headers.length === 0) return null;

    const headerNames = headers.map(function (h) { return h.name; });
    const rows = [];
    if (lastRow >= 2) {
      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let r = 0; r < data.length; r++) {
        const rowArr = data[r];
        let hasAny = false;
        const valuesObj = {};
        for (let hIdx = 0; hIdx < headers.length; hIdx++) {
          const hInfo = headers[hIdx];
          const cellVal = rowArr[hInfo.colIdx];
          let strVal = '';
          if (cellVal instanceof Date) {
            strVal = formatDateISO_(cellVal, tz);
          } else if (cellVal !== null && cellVal !== undefined) {
            strVal = String(cellVal).trim();
          }
          if (strVal !== '') hasAny = true;
          valuesObj[hInfo.name] = strVal;
        }
        if (!hasAny) continue;
        rows.push({
          rowNumber: r + 2,
          rowId: String(valuesObj[headerNames[0]] || ('ROW-' + (r + 2))),
          values: valuesObj,
        });
      }
    }

    return {
      sheetName: sheet.getName(),
      headers: headerNames,
      rows: rows,
    };
  }
  return null;
}

const SST_RECORDS_HEADERS = [
  'Id',
  'NumeroRegistro',
  'MenuId',
  'SubMenuId',
  'Modulo',
  'Submodulo',
  'Fecha',
  'Sede',
  'Area',
  'Supervisor',
  'CedulaTrabajador',
  'NombreTrabajador',
  'PuestoTrabajador',
  'ResponsableRegistro',
  'ResponsableEmail',
  'Estado',
  'Observaciones',
  'Hallazgos',
  'AccionesPropuestas',
  'Evidencias',
  'CreatedAt',
  'UpdatedAt',
  'CreatedBy',
];

function getOrCreateSSTRecordsSheet_(ss, createIfMissing) {
  let sheet = findSheet_(ss, ['Registros_SST', 'Registros SST', 'SST_Registros']);
  if (!sheet && createIfMissing) {
    sheet = ss.insertSheet('Registros_SST');
    sheet.getRange(1, 1, 1, SST_RECORDS_HEADERS.length).setValues([SST_RECORDS_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readSSTRecords_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheet = getOrCreateSSTRecordsSheet_(ss, false);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const lastRow = sheet.getLastRow();
  const numCols = Math.max(sheet.getLastColumn(), SST_RECORDS_HEADERS.length);
  const data = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  const records = [];

  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    const id = String(r[0] || '').trim();
    const menuId = String(r[2] || '').trim();
    const subMenuId = String(r[3] || '').trim();
    if (!id && !menuId) continue;

    let evidencias = [];
    const rawEv = String(r[19] || '').trim();
    if (rawEv) {
      try {
        const parsedEv = JSON.parse(rawEv);
        if (Array.isArray(parsedEv)) evidencias = parsedEv;
      } catch (err) {
        evidencias = rawEv.split(',').map(function (item, idx) {
          const cleanItem = item.trim();
          return {
            id: 'ev-drive-' + i + '-' + idx,
            nombre: cleanItem.split('/').pop() || 'Evidencia',
            url: cleanItem,
            tipo: 'image/jpeg',
            fecha: formatDateISO_(r[6], tz),
          };
        }).filter(function (ev) { return Boolean(ev.url); });
      }
    }

    records.push({
      id: id || ('rec-drive-' + (i + 2)),
      numeroRegistro: String(r[1] || ('SST-' + (i + 2))).trim(),
      menuId: menuId,
      subMenuId: subMenuId,
      moduloNombre: String(r[4] || '').trim(),
      subModuloNombre: String(r[5] || '').trim(),
      fecha: formatDateISO_(r[6], tz),
      sedeId: String(r[7] || 'MG-MG').trim(),
      area: String(r[8] || '').trim(),
      supervisor: String(r[9] || '').trim() || undefined,
      cedulaTrabajador: String(r[10] || '').trim() || undefined,
      nombreTrabajador: String(r[11] || '').trim() || undefined,
      puestoTrabajador: String(r[12] || '').trim() || undefined,
      responsableRegistro: String(r[13] || 'Responsable SST').trim(),
      responsableEmail: String(r[14] || 'sst@mgconsultores.com').trim(),
      estado: String(r[15] || 'EN_PROCESO').trim(),
      observaciones: String(r[16] || '').trim(),
      hallazgos: String(r[17] || '').trim() || undefined,
      accionesPropuestas: String(r[18] || '').trim() || undefined,
      evidencias: evidencias,
      createdAt: String(r[20] || new Date().toISOString()).trim(),
      updatedAt: String(r[21] || new Date().toISOString()).trim(),
      createdBy: String(r[22] || 'Google Drive').trim(),
    });
  }

  return records.reverse();
}

function getAccidentalidadSpreadsheet_(customId) {
  const id = String(customId || '').trim();
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normalizeSheetName_(active.getName()).indexOf('accidentalidad') !== -1) {
    return active;
  }
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getMimeType() === MimeType.GOOGLE_SHEETS && normalizeSheetName_(f.getName()).indexOf('accidentalidad') !== -1) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (err) {}
  const search = DriveApp.searchFiles("title contains 'Accidentalidad' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  if (search.hasNext()) {
    return SpreadsheetApp.openById(search.next().getId());
  }
  throw new Error('No se encontró el archivo "Accidentalidad" en Google Drive. Indica su ID o URL en la configuración.');
}

function getMipeSpreadsheet_(customId) {
  const id = String(customId || '').trim();
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normalizeSheetName_(active.getName()).indexOf('mipe') !== -1) {
    return active;
  }
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getMimeType() === MimeType.GOOGLE_SHEETS && normalizeSheetName_(f.getName()).indexOf('mipe') !== -1) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (err) {}
  const search = DriveApp.searchFiles("title contains 'MIPE' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  if (search.hasNext()) {
    return SpreadsheetApp.openById(search.next().getId());
  }
  throw new Error('No se encontró el archivo "MIPE" en Google Drive. Indica su ID o URL en la configuración.');
}

function readAllMipeSheetsUnified_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];
  for (let i = 0; i < sheets.length; i++) {
    const sh = sheets[i];
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) continue;
    const raw = sh.getRange(1, 1, lastRow, lastCol).getValues();
    const rows = raw.map(function (row) {
      return row.map(function (cell) {
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, tz, 'dd/MM/yyyy');
        }
        return cell === null || cell === undefined ? '' : String(cell);
      });
    });
    result.push({
      sheetName: sh.getName(),
      rows: rows,
    });
  }
  return result;
}

function readAllAccidentalidadSheets_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];
  for (let i = 0; i < sheets.length; i++) {
    const sh = sheets[i];
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 2) continue;
    const raw = sh.getRange(1, 1, lastRow, lastCol).getValues();
    const rows = raw.map(function (row) {
      return row.map(function (cell) {
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, tz, 'dd/MM/yyyy');
        }
        return cell === null || cell === undefined ? '' : String(cell);
      });
    });
    result.push({
      sheetName: sh.getName(),
      rows: rows,
    });
  }
  return result;
}

/**
 * Endpoint GET - Sincronización automática de catálogos y registros de todos los formularios
 */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getAll';

    if (action === 'getEmergencySheets') {
      const customId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
      const emSs = getEmergencySpreadsheet_(customId);
      const emSheets = readEmergencyWorkbook_(emSs);
      const responsablesSST = readEmergencyResponsablesSheet_(emSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: emSs.getId(),
        spreadsheetName: emSs.getName(),
        sheets: emSheets,
        responsablesSST: responsablesSST,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getCondicionesInseguras') {
      const ciCustomId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
      const ciSs = getOtrasInspeccionesSpreadsheet_(ciCustomId);
      const ciRecords = readCondicionesInseguras_(ciSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: ciSs.getId(),
        spreadsheetName: ciSs.getName(),
        records: ciRecords,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getSSTRecords') {
      const appSs = getAppSstSpreadsheet_();
      const sstRecords = readSSTRecords_(appSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: appSs.getId(),
        spreadsheetName: appSs.getName(),
        records: sstRecords,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getPesvData' || action === 'setupPesvSheets') {
      const pesvCustomId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
      const pesvSs = getPesvSpreadsheet_(pesvCustomId);
      const createdSheets = ensurePesvStructure_(pesvSs);
      if (action === 'setupPesvSheets') {
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          spreadsheetId: pesvSs.getId(),
          spreadsheetName: pesvSs.getName(),
          createdSheets: createdSheets,
          sheets: pesvSs.getSheets().map(function (s) { return s.getName(); }),
          message: 'Base PESV creada/verificada en "' + pesvSs.getName() + '".',
          timestamp: new Date().toISOString(),
        })).setMimeType(ContentService.MimeType.JSON);
      }
      const pesvPayload = readPesvWorkbook_(pesvSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: pesvSs.getId(),
        spreadsheetName: pesvSs.getName(),
        workers: pesvPayload.workers,
        vehicles: pesvPayload.vehicles,
        tickets: pesvPayload.tickets,
        docs: pesvPayload.docs,
        areas: pesvPayload.areas,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getAccidentalidad') {
      const accCustomId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
      const accSs = getAccidentalidadSpreadsheet_(accCustomId);
      const accSheets = readAllAccidentalidadSheets_(accSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: accSs.getId(),
        spreadsheetName: accSs.getName(),
        sheets: accSheets,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getMipe') {
      const mipeCustomId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
      const mipeSs = getMipeSpreadsheet_(mipeCustomId);
      const mipeAllSheetNames = mipeSs.getSheets().map(function (s) { return s.getName(); });
      const mipeSheets = readAllMipeSheetsUnified_(mipeSs);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: mipeSs.getId(),
        spreadsheetName: mipeSs.getName(),
        sheetNames: mipeAllSheetNames,
        sheets: mipeSheets,
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = getTargetSpreadsheet_();

    if (action === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        app: 'SG-SST MG Consultores - Conexión Unificada',
        spreadsheetName: ss.getName(),
        sheets: ss.getSheets().map(function (s) { return s.getName(); }),
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const deliveries = readDeliveries_(ss);
    const epps = readEppsCatalog_(ss);
    const labores = readSingleColumnCatalog_(ss, ['Labores', 'Labor']);
    let areas = readSingleColumnCatalog_(ss, ['Area', 'Areas', 'Área']);
    const tiposEntrega = readSingleColumnCatalog_(ss, ['Tipo_Entrega', 'Tipo Entrega', 'Tipos']);
    const appSstData = readAppSstMgData_();
    if (areas.length === 0) {
      try {
        areas = readSingleColumnCatalog_(getAppSstSpreadsheet_(), ['Area', 'Areas', 'Área']);
      } catch (err) {
        areas = [];
      }
    }
    let sstRecords = [];
    try {
      sstRecords = readSSTRecords_(getAppSstSpreadsheet_());
    } catch (err) {
      sstRecords = [];
    }
    let emergencySheets = [];
    let emergencyResponsables = null;
    try {
      const emSsAll = getEmergencySpreadsheet_('');
      emergencySheets = readEmergencyWorkbook_(emSsAll);
      emergencyResponsables = readEmergencyResponsablesSheet_(emSsAll);
    } catch (err) {
      emergencySheets = [];
      emergencyResponsables = null;
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetName: ss.getName(),
      deliveries: deliveries,
      epps: epps,
      labores: labores,
      areas: areas,
      tiposEntrega: tiposEntrega,
      maestro: appSstData.maestro,
      usuarios: appSstData.usuarios,
      sstRecords: sstRecords,
      emergencySheets: emergencySheets,
      responsablesSST: emergencyResponsables,
      timestamp: new Date().toISOString(),
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Endpoint POST - Guardar o actualizar automáticamente registros en Entrega Epp´s MG
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'appendEntregaEPP';

    if (action && String(action).indexOf('Pesv') !== -1) {
      const pesvRes = handlePesvPostAction_(action, body);
      return ContentService.createTextOutput(JSON.stringify(pesvRes))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'syncCatalogArea') {
      const ssCatalog = getTargetSpreadsheet_();
      const areaSheet = findSheet_(ssCatalog, ['Area', 'Areas', 'Área']);
      if (!areaSheet) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          message: 'No se encontró la hoja "Area" en Entrega Epp´s MG.',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      const mode = String(body.mode || 'upsert').trim();
      const nombreArea = String(body.nombre || '').trim();
      const oldNombreArea = String(body.oldNombre || '').trim();
      const normNombre = normalizeSheetName_(nombreArea);
      const normOld = normalizeSheetName_(oldNombreArea);
      const lastAreaRow = areaSheet.getLastRow();

      if (lastAreaRow === 0) {
        areaSheet.getRange(1, 1).setValue('Area');
      }

      let foundRow = -1;
      if (areaSheet.getLastRow() >= 2) {
        const vals = areaSheet.getRange(2, 1, areaSheet.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < vals.length; i++) {
          const cellNorm = normalizeSheetName_(vals[i][0]);
          if ((normOld && cellNorm === normOld) || (normNombre && cellNorm === normNombre)) {
            foundRow = i + 2;
            break;
          }
        }
      }

      if (mode === 'delete') {
        if (foundRow !== -1) {
          areaSheet.deleteRow(foundRow);
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          deleted: foundRow !== -1,
          message: 'Área eliminada de la hoja Area en Entrega Epp´s MG.',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      if (nombreArea) {
        if (foundRow !== -1) {
          areaSheet.getRange(foundRow, 1).setValue(nombreArea);
        } else {
          areaSheet.appendRow([nombreArea]);
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: 'Área sincronizada en la hoja Area de Entrega Epp´s MG.',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'appendEmergencyRow' || action === 'deleteEmergencyRow') {
      const emSs = getEmergencySpreadsheet_(body.spreadsheetId || '');
      const targetSheet = findSheet_(emSs, [body.sheetName]);
      if (!targetSheet) {
        throw new Error('No se encontró la hoja "' + (body.sheetName || '') + '" en Inspección Emergencias.');
      }

      if (action === 'deleteEmergencyRow') {
        const targetRowId = String(body.rowId || '').trim();
        let deletedRow = -1;
        const lastRowEm = targetSheet.getLastRow();
        if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRowEm) {
          const cellVal = String(targetSheet.getRange(Number(body.rowNumber), 1).getValue() || '').trim();
          if (!targetRowId || cellVal === targetRowId) {
            deletedRow = Number(body.rowNumber);
          }
        }
        if (deletedRow === -1 && targetRowId && lastRowEm >= 2) {
          const ids = targetSheet.getRange(2, 1, lastRowEm - 1, 1).getValues();
          for (let i = 0; i < ids.length; i++) {
            if (String(ids[i][0] || '').trim() === targetRowId) {
              deletedRow = i + 2;
              break;
            }
          }
        }
        if (deletedRow !== -1) {
          targetSheet.deleteRow(deletedRow);
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          deleted: deletedRow !== -1,
          row: deletedRow,
          sheetName: targetSheet.getName(),
          message: deletedRow !== -1
            ? 'Registro eliminado de la hoja "' + targetSheet.getName() + '".'
            : 'No se encontró el registro en "' + targetSheet.getName() + '".',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      // appendEmergencyRow
      const lastColEm = Math.max(targetSheet.getLastColumn(), 1);
      const rawHeaders = targetSheet.getRange(1, 1, 1, lastColEm).getValues()[0];
      const valuesObj = body.values || {};
      const stampEm = Utilities.formatDate(new Date(), emSs.getSpreadsheetTimeZone(), 'dd-MM-yyyy-HHmmss');
      const rowArray = [];

      for (let c = 0; c < rawHeaders.length; c++) {
        const header = String(rawHeaders[c] || '').trim();
        if (!header) {
          rowArray.push('');
          continue;
        }
        let val = valuesObj[header] !== undefined ? valuesObj[header] : '';
        const normH = normalizeSheetName_(header);

        if (typeof val === 'string' && val.startsWith('data:image')) {
          const safeSheet = normalizeSheetName_(targetSheet.getName()).replace(/[^a-z0-9]/g, '_');
          const safeCol = normH.replace(/[^a-z0-9]/g, '_');
          val = saveBase64ImageToDrive_(val, stampEm + '_' + safeSheet + '_' + safeCol + '.jpg');
        } else if (normH.indexOf('fecha') !== -1 && typeof val === 'string') {
          val = formatDateSheets_(val);
        }
        rowArray.push(val);
      }

      let updateRow = -1;
      const lastRowEm = targetSheet.getLastRow();
      const rowIdVal = String(body.rowId || (rawHeaders[0] ? valuesObj[String(rawHeaders[0]).trim()] : '') || '').trim();
      if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRowEm) {
        updateRow = Number(body.rowNumber);
      } else if (rowIdVal && lastRowEm >= 2) {
        const existingIds = targetSheet.getRange(2, 1, lastRowEm - 1, 1).getValues();
        for (let i = 0; i < existingIds.length; i++) {
          if (String(existingIds[i][0] || '').trim() === rowIdVal) {
            updateRow = i + 2;
            break;
          }
        }
      }

      if (updateRow !== -1) {
        targetSheet.getRange(updateRow, 1, 1, rowArray.length).setValues([rowArray]);
      } else {
        targetSheet.appendRow(rowArray);
        updateRow = targetSheet.getLastRow();
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        row: updateRow,
        rowId: rowIdVal,
        sheetName: targetSheet.getName(),
        message: 'Registro guardado en la hoja "' + targetSheet.getName() + '" (Inspección Emergencias).',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'appendCondicionInsegura' || action === 'deleteCondicionInsegura') {
      const ciSs = getOtrasInspeccionesSpreadsheet_(body.spreadsheetId || '');
      let ciSheet = findSheet_(ciSs, [body.sheetName || 'Condiciones Inseguras', 'Condiciones Inseguras', 'Condiciones_Inseguras']);
      if (!ciSheet) {
        if (action === 'deleteCondicionInsegura') {
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            deleted: false,
            message: 'No se encontró la hoja Condiciones Inseguras.',
          })).setMimeType(ContentService.MimeType.JSON);
        }
        ciSheet = ciSs.insertSheet('Condiciones Inseguras');
        ciSheet.appendRow(['Id_Reporte', 'Fecha', 'Año', 'Mes', 'Semana', 'Hora', 'Nombre', 'Cargo', 'Sede', 'Área', '¿Lo observo en?', 'Descripción', 'Lugar', 'Foto', 'Firma', 'Estado', 'Fecha cierre', 'Foto Cierre', 'Notificado']);
      }

      if (action === 'deleteCondicionInsegura') {
        const targetIdCi = String(body.idReporte || '').trim();
        let delRowCi = -1;
        const lastRowCi = ciSheet.getLastRow();
        if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRowCi) {
          const valCi = String(ciSheet.getRange(Number(body.rowNumber), 1).getValue() || '').trim();
          if (!targetIdCi || valCi === targetIdCi) delRowCi = Number(body.rowNumber);
        }
        if (delRowCi === -1 && targetIdCi && lastRowCi >= 2) {
          const colA = ciSheet.getRange(2, 1, lastRowCi - 1, 1).getValues();
          for (let i = 0; i < colA.length; i++) {
            if (String(colA[i][0] || '').trim() === targetIdCi) {
              delRowCi = i + 2;
              break;
            }
          }
        }
        if (delRowCi !== -1) ciSheet.deleteRow(delRowCi);
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          deleted: delRowCi !== -1,
          row: delRowCi,
          sheetName: ciSheet.getName(),
          message: delRowCi !== -1
            ? 'Reporte eliminado de "' + ciSheet.getName() + '".'
            : 'No se encontró el reporte en "' + ciSheet.getName() + '".',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      // Asegurar columnas Foto Cierre y Notificado al final si no existen
      let lastColCi = Math.max(ciSheet.getLastColumn(), 1);
      let rawHeadersCi = ciSheet.getRange(1, 1, 1, lastColCi).getValues()[0];
      const ensureHeadersCi = ['Área', 'Foto Cierre', 'Notificado'];
      for (let eh = 0; eh < ensureHeadersCi.length; eh++) {
        const targetNorm = normalizeSheetName_(ensureHeadersCi[eh]);
        let exists = false;
        for (let cc = 0; cc < rawHeadersCi.length; cc++) {
          if (normalizeSheetName_(String(rawHeadersCi[cc] || '')) === targetNorm) {
            exists = true;
            break;
          }
        }
        if (!exists) {
          ciSheet.getRange(1, rawHeadersCi.length + 1).setValue(ensureHeadersCi[eh]);
          rawHeadersCi.push(ensureHeadersCi[eh]);
        }
      }
      lastColCi = rawHeadersCi.length;
      const valsCi = body.values || {};
      const stampCi = Utilities.formatDate(new Date(), ciSs.getSpreadsheetTimeZone(), 'dd-MM-yyyy-HHmmss');
      const rowArrCi = [];
      for (let c = 0; c < rawHeadersCi.length; c++) {
        const h = String(rawHeadersCi[c] || '').trim();
        if (!h) { rowArrCi.push(''); continue; }
        let v = valsCi[h] !== undefined ? valsCi[h] : '';
        if (v === '' || v === undefined) {
          const normH = normalizeSheetName_(h);
          const keys = Object.keys(valsCi);
          for (let k = 0; k < keys.length; k++) {
            if (normalizeSheetName_(keys[k]) === normH) { v = valsCi[keys[k]]; break; }
          }
        }
        const normHeader = normalizeSheetName_(h);
        if (typeof v === 'string' && v.startsWith('data:image')) {
          v = saveBase64ImageToDrive_(v, stampCi + '_cond_insegura_' + normHeader.replace(/[^a-z0-9]/g, '_') + '.jpg');
        } else if (normHeader.indexOf('fecha') !== -1 && typeof v === 'string' && v) {
          v = formatDateSheets_(v);
        }
        rowArrCi.push(v);
      }

      let updRowCi = -1;
      const lastRowCiUp = ciSheet.getLastRow();
      const idRepVal = String(body.idReporte || valsCi['Id_Reporte'] || '').trim();
      if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRowCiUp) {
        updRowCi = Number(body.rowNumber);
      } else if (idRepVal && lastRowCiUp >= 2) {
        const idsCi = ciSheet.getRange(2, 1, lastRowCiUp - 1, 1).getValues();
        for (let i = 0; i < idsCi.length; i++) {
          if (String(idsCi[i][0] || '').trim() === idRepVal) {
            updRowCi = i + 2;
            break;
          }
        }
      }

      if (updRowCi !== -1) {
        ciSheet.getRange(updRowCi, 1, 1, rowArrCi.length).setValues([rowArrCi]);
      } else {
        ciSheet.appendRow(rowArrCi);
        updRowCi = ciSheet.getLastRow();
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        row: updRowCi,
        idReporte: idRepVal,
        sheetName: ciSheet.getName(),
        message: 'Reporte guardado en "' + ciSs.getName() + '" → ' + ciSheet.getName() + '.',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'sendCondicionInseguraNotification') {
      const toRaw = String(body.to || '').trim();
      if (!toRaw) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          message: 'Indica al menos un correo destinatario para enviar la notificación.',
        })).setMimeType(ContentService.MimeType.JSON);
      }
      const recipients = toRaw.split(/[,;\\s]+/).map(function (e) { return e.trim(); }).filter(function (e) { return e.indexOf('@') !== -1; });
      if (recipients.length === 0) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          message: 'No se encontraron correos destinatarios válidos.',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      const rec = body.record || {};
      const fechaStr = String(rec.fecha || '—');
      const obsEnStr = String(rec.loObservoEn || '—');
      const descStr = String(rec.descripcion || '—');
      const lugarStr = String(rec.lugar || '—');
      const sedeStr = String(rec.sede || '');
      const idRepNotif = String(body.idReporte || rec.idReporte || '').trim();
      const fotoRaw = String(rec.foto || '').trim();

      const escapeHtml_ = function (s) {
        return String(s || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      };

      const inlineImages = {};
      const attachments = [];
      let fotoHtml = '<span style="color:#64748b;">Sin fotografía adjunta</span>';
      let fotoPlain = 'Sin fotografía adjunta';

      try {
        if (fotoRaw.indexOf('data:image') === 0) {
          const parts = fotoRaw.split(',');
          const meta = parts[0] || '';
          const b64 = parts[1] || '';
          if (b64) {
            const m = meta.match(/data:(image\\/[a-zA-Z0-9.+-]+);base64/);
            const mime = m ? m[1] : 'image/jpeg';
            const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, (idRepNotif || 'condicion') + '_foto.jpg');
            inlineImages['fotoCondicion'] = blob;
            attachments.push(blob);
            fotoHtml = '<img src="cid:fotoCondicion" alt="Foto condición insegura" style="max-width:520px;width:100%;height:auto;border-radius:8px;border:1px solid #cbd5e1;" />';
            fotoPlain = 'Foto adjunta en este correo.';
          }
        } else if (fotoRaw.indexOf('http://') === 0 || fotoRaw.indexOf('https://') === 0) {
          fotoHtml = '<a href="' + escapeHtml_(fotoRaw) + '" style="color:#0A2958;font-weight:bold;">Ver fotografía</a><br/><img src="' + escapeHtml_(fotoRaw) + '" alt="Foto condición insegura" style="max-width:520px;width:100%;height:auto;margin-top:8px;border-radius:8px;border:1px solid #cbd5e1;" />';
          fotoPlain = fotoRaw;
        } else if (fotoRaw) {
          const fname = fotoRaw.split('/').pop();
          if (fname) {
            const folder = getOrCreateImagesFolder_();
            const fIter = folder.getFilesByName(fname);
            if (fIter.hasNext()) {
              const drvFile = fIter.next();
              const drvBlob = drvFile.getBlob();
              inlineImages['fotoCondicion'] = drvBlob;
              fotoHtml = '<a href="' + escapeHtml_(drvFile.getUrl()) + '" style="color:#0A2958;font-weight:bold;">Abrir foto en Drive</a><br/><img src="cid:fotoCondicion" alt="Foto condición insegura" style="max-width:520px;width:100%;height:auto;margin-top:8px;border-radius:8px;border:1px solid #cbd5e1;" />';
              fotoPlain = drvFile.getUrl();
            } else {
              fotoHtml = escapeHtml_(fotoRaw);
              fotoPlain = fotoRaw;
            }
          }
        }
      } catch (imgErr) {
        fotoHtml = escapeHtml_(fotoRaw || 'No se pudo adjuntar la fotografía.');
        fotoPlain = fotoRaw || 'No se pudo adjuntar la fotografía.';
      }

      const subject = 'Notificación Condición Insegura' + (sedeStr ? ' - Sede ' + sedeStr : '') + ' (' + fechaStr + ')';
      const plainBody =
        'Se ha notificado una Condición Insegura registrada en el sistema SG-SST.\\n\\n' +
        'Fecha: ' + fechaStr + '\\n' +
        '¿Lo observo en?: ' + obsEnStr + '\\n' +
        'Descripción: ' + descStr + '\\n' +
        'Lugar: ' + lugarStr + '\\n' +
        'Foto: ' + fotoPlain + '\\n';

      const htmlBody =
        '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">' +
        '<div style="background:#0A2958;color:#ffffff;padding:16px 20px;border-bottom:3px solid #E60000;">' +
        '<h2 style="margin:0;font-size:16px;">Notificación de Condición Insegura</h2>' +
        '<p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">SG-SST · MG Consultores S.A.S.' + (sedeStr ? ' · Sede ' + escapeHtml_(sedeStr) : '') + '</p>' +
        '</div>' +
        '<div style="padding:18px 20px;font-size:13px;color:#1e293b;">' +
        '<table style="width:100%;border-collapse:collapse;">' +
        '<tr><td style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;font-weight:bold;width:155px;">Fecha</td><td style="padding:8px 10px;border:1px solid #e2e8f0;">' + escapeHtml_(fechaStr) + '</td></tr>' +
        '<tr><td style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;font-weight:bold;">¿Lo observo en?</td><td style="padding:8px 10px;border:1px solid #e2e8f0;">' + escapeHtml_(obsEnStr) + '</td></tr>' +
        '<tr><td style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;font-weight:bold;">Descripción</td><td style="padding:8px 10px;border:1px solid #e2e8f0;">' + escapeHtml_(descStr).replace(/\\n/g, '<br/>') + '</td></tr>' +
        '<tr><td style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;font-weight:bold;">Lugar</td><td style="padding:8px 10px;border:1px solid #e2e8f0;">' + escapeHtml_(lugarStr) + '</td></tr>' +
        '<tr><td style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;font-weight:bold;vertical-align:top;">Foto</td><td style="padding:8px 10px;border:1px solid #e2e8f0;">' + fotoHtml + '</td></tr>' +
        '</table>' +
        '</div>' +
        '</div>';

      const mailOpts = {
        to: recipients.join(','),
        subject: subject,
        body: plainBody,
        htmlBody: htmlBody,
        inlineImages: inlineImages,
      };
      if (attachments.length > 0) mailOpts.attachments = attachments;
      MailApp.sendEmail(mailOpts);

      // Marcar columna Notificado = "Si" en la hoja
      try {
        const ciSsN = getOtrasInspeccionesSpreadsheet_(body.spreadsheetId || '');
        const ciSheetN = findSheet_(ciSsN, [body.sheetName || 'Condiciones Inseguras', 'Condiciones Inseguras', 'Condiciones_Inseguras']);
        if (ciSheetN && ciSheetN.getLastRow() >= 2) {
          let lastColN = Math.max(ciSheetN.getLastColumn(), 1);
          const headersN = ciSheetN.getRange(1, 1, 1, lastColN).getValues()[0];
          let colNotif = -1;
          for (let hIdx = 0; hIdx < headersN.length; hIdx++) {
            if (normalizeSheetName_(String(headersN[hIdx] || '')) === normalizeSheetName_('Notificado')) {
              colNotif = hIdx + 1;
              break;
            }
          }
          if (colNotif === -1) {
            colNotif = headersN.length + 1;
            ciSheetN.getRange(1, colNotif).setValue('Notificado');
          }
          let targetRowN = -1;
          const lastRowN = ciSheetN.getLastRow();
          if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRowN) {
            targetRowN = Number(body.rowNumber);
          } else if (idRepNotif) {
            const idsN = ciSheetN.getRange(2, 1, lastRowN - 1, 1).getValues();
            for (let ri = 0; ri < idsN.length; ri++) {
              if (String(idsN[ri][0] || '').trim() === idRepNotif) {
                targetRowN = ri + 2;
                break;
              }
            }
          }
          if (targetRowN >= 2) {
            ciSheetN.getRange(targetRowN, colNotif).setValue('Si');
          }
        }
      } catch (sheetErr) {
        // Correo ya fue enviado; no fallar si falla la marca en hoja
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        notificado: 'Si',
        message: 'Notificación enviada por correo a ' + recipients.join(', ') + '.',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'appendSSTRecord' || action === 'deleteSSTRecord') {
      const appSs = getAppSstSpreadsheet_();
      const recSheet = getOrCreateSSTRecordsSheet_(appSs, action === 'appendSSTRecord');

      if (action === 'deleteSSTRecord') {
        if (!recSheet) {
          return ContentService.createTextOutput(JSON.stringify({
            success: true,
            deleted: false,
            message: 'No existe hoja Registros_SST en Drive aún.',
          })).setMimeType(ContentService.MimeType.JSON);
        }
        const targetId = String(body.id || '').trim();
        const targetNum = String(body.numeroRegistro || '').trim();
        let deletedRow = -1;
        const lastRowSst = recSheet.getLastRow();
        if (lastRowSst >= 2) {
          const ids = recSheet.getRange(2, 1, lastRowSst - 1, 2).getValues();
          for (let i = 0; i < ids.length; i++) {
            const cId = String(ids[i][0] || '').trim();
            const cNum = String(ids[i][1] || '').trim();
            if ((targetId && cId === targetId) || (targetNum && cNum === targetNum)) {
              deletedRow = i + 2;
              recSheet.deleteRow(deletedRow);
              break;
            }
          }
        }
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          deleted: deletedRow !== -1,
          row: deletedRow,
          sheetName: recSheet.getName(),
          message: deletedRow !== -1
            ? 'Registro eliminado de "' + recSheet.getName() + '" en Drive.'
            : 'El registro ya no estaba en Drive.',
        })).setMimeType(ContentService.MimeType.JSON);
      }

      const rec = body.record || body;
      if (!rec || !rec.menuId) {
        throw new Error('Faltan datos del registro SST para guardar en Drive.');
      }

      const stampSst = Utilities.formatDate(new Date(), appSs.getSpreadsheetTimeZone(), 'dd-MM-yyyy-HHmmss');
      const rawEvList = Array.isArray(rec.evidencias) ? rec.evidencias : [];
      const savedEvList = rawEvList.map(function (ev, idx) {
        let evUrl = ev && ev.url ? String(ev.url) : '';
        if (evUrl.startsWith('data:image')) {
          const safeMod = normalizeSheetName_(rec.subModuloNombre || rec.moduloNombre || 'sst').replace(/[^a-z0-9]/g, '_');
          evUrl = saveBase64ImageToDrive_(evUrl, stampSst + '_' + safeMod + '_' + idx + '.jpg');
        }
        return {
          id: (ev && ev.id) || ('ev-' + idx),
          nombre: (ev && ev.nombre) || ('Evidencia_' + (idx + 1)),
          url: evUrl,
          tipo: (ev && ev.tipo) || 'image/jpeg',
          tamanoKb: (ev && ev.tamanoKb) || undefined,
          fecha: (ev && ev.fecha) || rec.fecha,
        };
      });

      const recRow = [
        String(rec.id || ('rec-' + Date.now())).trim(),
        String(rec.numeroRegistro || '').trim(),
        String(rec.menuId || '').trim(),
        String(rec.subMenuId || '').trim(),
        String(rec.moduloNombre || '').trim(),
        String(rec.subModuloNombre || '').trim(),
        formatDateSheets_(rec.fecha),
        String(rec.sedeId || 'MG-MG').trim(),
        String(rec.area || '').trim(),
        String(rec.supervisor || '').trim(),
        String(rec.cedulaTrabajador || '').trim(),
        String(rec.nombreTrabajador || '').trim(),
        String(rec.puestoTrabajador || '').trim(),
        String(rec.responsableRegistro || '').trim(),
        String(rec.responsableEmail || '').trim(),
        String(rec.estado || 'EN_PROCESO').trim(),
        String(rec.observaciones || '').trim(),
        String(rec.hallazgos || '').trim(),
        String(rec.accionesPropuestas || '').trim(),
        savedEvList.length > 0 ? JSON.stringify(savedEvList) : '',
        String(rec.createdAt || new Date().toISOString()).trim(),
        String(rec.updatedAt || new Date().toISOString()).trim(),
        String(rec.createdBy || '').trim(),
      ];

      let targetSstRow = -1;
      const lastRowSst = recSheet.getLastRow();
      if (lastRowSst >= 2) {
        const existing = recSheet.getRange(2, 1, lastRowSst - 1, 2).getValues();
        for (let i = 0; i < existing.length; i++) {
          const cId = String(existing[i][0] || '').trim();
          const cNum = String(existing[i][1] || '').trim();
          if ((recRow[0] && cId === recRow[0]) || (recRow[1] && cNum === recRow[1])) {
            targetSstRow = i + 2;
            break;
          }
        }
      }

      if (targetSstRow !== -1) {
        recSheet.getRange(targetSstRow, 1, 1, recRow.length).setValues([recRow]);
      } else {
        recSheet.appendRow(recRow);
        targetSstRow = recSheet.getLastRow();
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        row: targetSstRow,
        id: recRow[0],
        sheetName: recSheet.getName(),
        message: 'Registro guardado automáticamente en "' + recSheet.getName() + '" (' + appSs.getName() + ').',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = getTargetSpreadsheet_();
    const sheet = findSheet_(ss, ["Entrega Epp´s", "Entrega Epp's", "Entrega Epps", "Entrega Epp´s MG"]);
    if (!sheet) {
      throw new Error('No se encontró la hoja "Entrega Epp´s" en el libro.');
    }

    if (action === 'deleteEntregaEPP') {
      const targetId = String(body.idEpp || (body.record && body.record.Id_Epp) || '').trim();
      if (!targetId) {
        throw new Error('Falta Id_Epp para eliminar el registro.');
      }
      const lastRow = sheet.getLastRow();
      let deletedRow = -1;
      if (lastRow >= 2) {
        const existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < existingIds.length; i++) {
          if (String(existingIds[i][0]).trim() === targetId) {
            deletedRow = i + 2;
            sheet.deleteRow(deletedRow);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        deleted: deletedRow !== -1,
        idEpp: targetId,
        row: deletedRow,
        sheetName: sheet.getName(),
        message: deletedRow !== -1
          ? 'Registro ' + targetId + ' eliminado de "' + sheet.getName() + '".'
          : 'El registro ' + targetId + ' ya no estaba en la hoja.',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const record = body.record || body;

    if (!record || !record.Cédula || !record.Nombre) {
      throw new Error('Faltan campos obligatorios (Cédula o Nombre) para guardar el registro.');
    }

    const idEpp = String(record.Id_Epp || ('EPP-' + Date.now())).trim();
    const fechaFormateada = formatDateSheets_(record.Fecha);
    const cleanCedula = String(record.Cédula || '').trim();
    const cleanNombre = String(record.Nombre || '').trim();
    const cleanCodigoEpp = String(record.Código_Epp || '').split(' - ')[0].trim();
    const cleanEpp = String(record.Epp || '').trim();

    // Guardar imagen de evidencia en Drive si viene en Base64
    const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd-MM-yyyy-HHmmss');
    let fotoVal = record.Foto_Entrega || '';
    if (fotoVal && fotoVal.startsWith('data:image')) {
      fotoVal = saveBase64ImageToDrive_(fotoVal, stamp + '_' + cleanCedula + '_FOTO_ENTREGA.jpg');
    }

    let firmaTrabVal = record.Firma_Trabajador || '';
    if (firmaTrabVal && firmaTrabVal.startsWith('data:image')) {
      firmaTrabVal = saveBase64ImageToDrive_(firmaTrabVal, stamp + '_' + cleanCedula + '_FIRMA_TRAB.png');
    }

    let firmaSstVal = record.Firma_SST || '';
    if (firmaSstVal && firmaSstVal.startsWith('data:image')) {
      firmaSstVal = saveBase64ImageToDrive_(firmaSstVal, stamp + '_' + cleanCedula + '_FIRMA_SST.png');
    }

    const rowValues = [
      idEpp,
      fechaFormateada,
      Number(record.Año) || new Date().getFullYear(),
      Number(record.Mes) || (new Date().getMonth() + 1),
      String(record.Sede || 'MG-HA').trim(),
      cleanCedula,
      cleanNombre,
      String(record.Labor || '').trim(),
      String(record.Area || '').trim(),
      String(record.Supervisor || '').trim(),
      cleanCodigoEpp,
      cleanEpp,
      String(record.Tipo_Entrega || 'REPOSICIÓN').trim(),
      Number(record.Costo) || 0,
      String(record.Estado || 'Entregado y Firmado').trim(),
      fotoVal,
      firmaTrabVal || 'Pendiente',
      String(record.Responsable_SST || 'Supervisor SST').trim(),
      firmaSstVal || 'Pendiente',
    ];

    // Verificar si ya existe el Id_Epp para actualizar en lugar de duplicar
    let targetRow = -1;
    const lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      const existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < existingIds.length; i++) {
        if (String(existingIds[i][0]).trim() === idEpp) {
          targetRow = i + 2;
          break;
        }
      }
    }

    if (targetRow !== -1) {
      sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
      targetRow = sheet.getLastRow();
    }

    // Aplicar formato moneda en columna Costo (N = columna 14)
    sheet.getRange(targetRow, 14).setNumberFormat('$#,##0');

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      idEpp: idEpp,
      row: targetRow,
      sheetName: sheet.getName(),
      message: 'Registro ' + idEpp + ' guardado automáticamente en "' + sheet.getName() + '".',
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// MÓDULO PESV (MG MOVILIDAD SEGURA) EN SCRIPT UNIFICADO
// ============================================================================
const PESV_FILES_SUBFOLDER = 'PESV_Documentos_Archivos';
const PESV_DEFAULT_AREAS_LIST = [
  'Alstroemerias', 'Bombas MIPE', 'Bombas MIRFE', 'MIRFE', 'MIPE',
  'Poscosecha', 'Oficinas', 'Gipsophilia', 'Astronovas', 'Cultivo',
  'Bloques', 'Mantenimiento', 'Riego', 'Fumigación', 'Cuartos fríos',
  'Bodega', 'Transporte', 'Casino', 'SST'
];

function getPesvSpreadsheet_(customId) {
  if (customId) {
    return SpreadsheetApp.openById(String(customId).trim());
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normalizeSheetName_(active.getName()).indexOf('pesv') !== -1) {
    return active;
  }
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      const n = normalizeSheetName_(f.getName());
      if (n.indexOf('pesv') !== -1 || n.indexOf('movilidad') !== -1) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  }
  throw new Error('No se encontró el archivo PESV en Drive. Pega la URL o ID de tu archivo en blanco en "Configurar Drive" dentro de PESV.');
}

function getOrCreatePesvFilesFolder_() {
  const parent = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const folders = parent.getFoldersByName(PESV_FILES_SUBFOLDER);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(PESV_FILES_SUBFOLDER);
}

function savePesvFileToDrive_(dataUrl, fileName) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.indexOf('data:') !== 0) return dataUrl;
  try {
    const parts = dataUrl.split(',');
    const meta = parts[0] || '';
    const base64Data = parts[1];
    if (!base64Data) return '';
    const mimeMatch = meta.match(/data:([^;]+);base64/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const folder = getOrCreatePesvFilesFolder_();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return file.getUrl();
  } catch (err) {
    return 'Archivo PESV adjunto (Drive)';
  }
}

function ensurePesvStructure_(ss) {
  const specs = [
    {
      name: 'Trabajadores',
      headers: ['ID', 'Cédula', 'Nombre', 'Sede', 'Área', 'Tipo_Usuario', 'Estado', 'Fecha_Registro', 'Última_Actualización']
    },
    {
      name: 'Vehículos',
      headers: ['ID', 'Sede', 'Tipo_Vehículo', 'Placa', 'Código_Interno', 'Tarjeta_Propiedad', 'ID_Trabajador', 'Cédula_Responsable', 'Nombre_Responsable', 'Área', 'Vencimiento_SOAT', 'Vencimiento_Tecnomecánica', 'Vencimiento_Licencia', 'URL_QR', 'Fecha_Registro']
    },
    {
      name: 'Comparendos_Educativos',
      headers: ['ID', 'Consecutivo', 'Fecha', 'Hora', 'Sede', 'ID_Trabajador', 'Cédula_Trabajador', 'Nombre_Trabajador', 'ID_Vehículo', 'Placa_o_Código', 'Tipo_Vehículo', 'Lugar_Novedad', 'Hallazgos_No_Cumple', 'Observaciones', 'Estado_Seguimiento', 'Respuestas_Checklist_JSON', 'Fecha_Registro']
    },
    {
      name: 'Documentos_Vehículos',
      headers: ['ID', 'Sede', 'ID_Vehículo', 'Placa_o_Código', 'Cédula_Responsable', 'Nombre_Responsable', 'Nombre_Documento', 'Número_Documento', 'Fecha_Expedición', 'Fecha_Vencimiento', 'Estado_Vigencia', 'Archivo_Drive_URL', 'Fecha_Registro']
    },
    {
      name: 'Áreas',
      headers: ['ID', 'Nombre_Área', 'Activo']
    }
  ];

  const created = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    let sh = findSheet_(ss, [spec.name]);
    if (!sh) {
      sh = ss.insertSheet(spec.name);
      created.push(spec.name);
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      sh.getRange(1, 1, 1, spec.headers.length)
        .setBackground('#0A2958')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }

  const areaSh = findSheet_(ss, ['Áreas', 'Areas']);
  if (areaSh && areaSh.getLastRow() < 2) {
    let initialAreaNames = PESV_DEFAULT_AREAS_LIST.slice();
    try {
      const catalogAreas = readSingleColumnCatalog_(getTargetSpreadsheet_(), ['Area', 'Areas', 'Área']);
      catalogAreas.forEach(function (ca) {
        const cleanCa = String(ca || '').trim();
        if (!cleanCa) return;
        const exists = initialAreaNames.some(function (n) {
          return normalizeSheetName_(n) === normalizeSheetName_(cleanCa);
        });
        if (!exists) initialAreaNames.push(cleanCa);
      });
    } catch (err) {
      // Fallback a lista base PESV
    }
    const areaRows = initialAreaNames.map(function (nombre, idx) {
      return ['area-pesv-' + (idx + 1), nombre, 'SI'];
    });
    areaSh.getRange(2, 1, areaRows.length, 3).setValues(areaRows);
  }

  let resumenSh = findSheet_(ss, ['Resumen_PESV', 'Resumen']);
  if (!resumenSh) {
    resumenSh = ss.insertSheet('Resumen_PESV', 0);
    created.unshift('Resumen_PESV');
  }
  if (resumenSh.getLastRow() === 0) {
    const resumenRows = [
      ['MG CONSULTORES S.A.S. — BASE DE DATOS PESV (MOVILIDAD SEGURA)', '', '', '', '', '', '', '', ''],
      ['Sede', 'Trabajadores Activos', 'Carros', 'Motocicletas', 'Moto Eléctrica', 'Patineta Eléctrica', 'Bicicletas', 'Total Vehículos', 'Comparendos'],
      ['HA', '=COUNTIFS(Trabajadores!D:D,"HA",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Bicicleta")', '=SUM(C3:G3)', '=COUNTIF(Comparendos_Educativos!E:E,"HA")'],
      ['SC', '=COUNTIFS(Trabajadores!D:D,"SC",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Bicicleta")', '=SUM(C4:G4)', '=COUNTIF(Comparendos_Educativos!E:E,"SC")'],
      ['MG', '=COUNTIFS(Trabajadores!D:D,"MG",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Bicicleta")', '=SUM(C5:G5)', '=COUNTIF(Comparendos_Educativos!E:E,"MG")'],
      ['TOTAL MG', '=SUM(B3:B5)', '=SUM(C3:C5)', '=SUM(D3:D5)', '=SUM(E3:E5)', '=SUM(F3:F5)', '=SUM(G3:G5)', '=SUM(H3:H5)', '=SUM(I3:I5)']
    ];
    resumenSh.getRange(1, 1, resumenRows.length, 9).setValues(resumenRows);
    resumenSh.getRange(1, 1, 1, 9).merge().setBackground('#0A2958').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(12);
    resumenSh.getRange(2, 1, 1, 9).setBackground('#E60000').setFontColor('#FFFFFF').setFontWeight('bold');
    resumenSh.getRange(6, 1, 1, 9).setBackground('#EFF6FF').setFontWeight('bold');
  }

  // Eliminar "Hoja 1" o "Sheet1" vacía si ya se crearon las hojas PESV
  const blankSheet = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (blankSheet && ss.getSheets().length > 1 && blankSheet.getLastRow() === 0) {
    ss.deleteSheet(blankSheet);
  }

  return created;
}

function readPesvWorkbook_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const wSh = findSheet_(ss, ['Trabajadores']);
  const vSh = findSheet_(ss, ['Vehículos', 'Vehiculos']);
  const tSh = findSheet_(ss, ['Comparendos_Educativos', 'Comparendos']);
  const dSh = findSheet_(ss, ['Documentos_Vehículos', 'Documentos']);
  const aSh = findSheet_(ss, ['Áreas', 'Areas']);

  const workers = [];
  if (wSh && wSh.getLastRow() >= 2) {
    const rows = wSh.getRange(2, 1, wSh.getLastRow() - 1, Math.max(wSh.getLastColumn(), 9)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[1] && !r[2]) return;
      workers.push({
        id: String(r[0] || '').trim(),
        cedula: String(r[1] || '').trim(),
        nombre: String(r[2] || '').trim(),
        sede: String(r[3] || 'HA').trim(),
        area: String(r[4] || '').trim(),
        tipo_usuario: String(r[5] || 'Trabajador').trim(),
        estado: String(r[6] || 'Activo').trim(),
        created_at: r[7] ? String(r[7]) : '',
        updated_at: r[8] ? String(r[8]) : '',
      });
    });
  }

  const vehicles = [];
  if (vSh && vSh.getLastRow() >= 2) {
    const rows = vSh.getRange(2, 1, vSh.getLastRow() - 1, Math.max(vSh.getLastColumn(), 15)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[2]) return;
      vehicles.push({
        id: String(r[0] || '').trim(),
        sede: String(r[1] || 'HA').trim(),
        tipo: String(r[2] || 'Carro').trim(),
        placa: r[3] ? String(r[3]).trim() : null,
        codigo_interno: r[4] ? String(r[4]).trim() : null,
        tarjeta_propiedad: r[5] ? String(r[5]).trim() : null,
        trabajador_id: String(r[6] || '').trim(),
        cedula_responsable: String(r[7] || '').trim(),
        area: String(r[9] || '').trim(),
        soat_vencimiento: r[10] ? formatDateISO_(r[10], tz) : null,
        tecnomecanica_vencimiento: r[11] ? formatDateISO_(r[11], tz) : null,
        licencia_vencimiento: r[12] ? formatDateISO_(r[12], tz) : null,
        created_at: r[14] ? String(r[14]) : '',
      });
    });
  }

  const tickets = [];
  if (tSh && tSh.getLastRow() >= 2) {
    const rows = tSh.getRange(2, 1, tSh.getLastRow() - 1, Math.max(tSh.getLastColumn(), 17)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[1]) return;
      let respuestas = {};
      try { if (r[15]) respuestas = JSON.parse(String(r[15])); } catch (err) { respuestas = {}; }
      const hallStr = String(r[12] || '').trim();
      tickets.push({
        id: String(r[0] || '').trim(),
        consecutivo: String(r[1] || '').trim(),
        fecha: formatDateISO_(r[2], tz),
        hora: r[3] ? String(r[3]).trim() : null,
        sede: String(r[4] || 'HA').trim(),
        trabajador_id: String(r[5] || '').trim(),
        vehiculo_id: String(r[8] || '').trim(),
        lugar: r[11] ? String(r[11]).trim() : null,
        hallazgos: hallStr ? hallStr.split(' | ').filter(Boolean) : [],
        observaciones: r[13] ? String(r[13]).trim() : null,
        estado_seguimiento: String(r[14] || 'Pendiente').trim(),
        respuestas: respuestas,
        created_at: r[16] ? String(r[16]) : '',
      });
    });
  }

  const docs = [];
  if (dSh && dSh.getLastRow() >= 2) {
    const rows = dSh.getRange(2, 1, dSh.getLastRow() - 1, Math.max(dSh.getLastColumn(), 13)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[6]) return;
      docs.push({
        id: String(r[0] || '').trim(),
        sede: String(r[1] || 'HA').trim(),
        vehiculo_id: String(r[2] || '').trim(),
        nombre_documento: String(r[6] || '').trim(),
        numero_documento: r[7] ? String(r[7]).trim() : null,
        fecha_expedicion: r[8] ? formatDateISO_(r[8], tz) : null,
        fecha_vencimiento: r[9] ? formatDateISO_(r[9], tz) : null,
        archivo_path: String(r[11] || '').trim(),
        created_at: r[12] ? String(r[12]) : '',
      });
    });
  }

  const areas = [];
  const knownAreaNorms = {};
  if (aSh && aSh.getLastRow() >= 2) {
    const rows = aSh.getRange(2, 1, aSh.getLastRow() - 1, Math.max(aSh.getLastColumn(), 3)).getValues();
    rows.forEach(function (r) {
      const nombre = String(r[1] || '').trim();
      const act = String(r[2] || 'SI').trim().toUpperCase();
      if (!nombre) return;
      const normName = normalizeSheetName_(nombre);
      knownAreaNorms[normName] = true;
      if (act === 'NO' || act === 'FALSE') return;
      areas.push({
        id: String(r[0] || nombre).trim(),
        nombre: nombre,
        activo: true,
      });
    });
  }
  try {
    const eppCatalogAreas = readSingleColumnCatalog_(getTargetSpreadsheet_(), ['Area', 'Areas', 'Área']);
    eppCatalogAreas.forEach(function (nombre, idx) {
      const cleanName = String(nombre || '').trim();
      const normName = normalizeSheetName_(cleanName);
      if (!cleanName || knownAreaNorms[normName]) return;
      knownAreaNorms[normName] = true;
      areas.push({
        id: 'epp-area-' + (idx + 1) + '-' + normName.replace(/[^a-z0-9]/g, '_'),
        nombre: cleanName,
        activo: true,
      });
    });
  } catch (err) {
    // Continuar solo con áreas de PESV si no es posible leer Entrega Epp´s MG
  }

  return {
    workers: workers,
    vehicles: vehicles.reverse(),
    tickets: tickets.reverse(),
    docs: docs,
    areas: areas,
  };
}

function upsertPesvSheetRow_(sheet, idValue, rowValues) {
  const lastRow = sheet.getLastRow();
  let targetRow = -1;
  if (idValue && lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === String(idValue).trim()) {
        targetRow = i + 2;
        break;
      }
    }
  }
  if (targetRow !== -1) {
    sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
    targetRow = sheet.getLastRow();
  }
  return targetRow;
}

function handlePesvPostAction_(action, body) {
  const ss = getPesvSpreadsheet_(body.spreadsheetId || '');
  ensurePesvStructure_(ss);
  const nowIso = new Date().toISOString();

  if (action === 'setupPesvSheets') {
    return {
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName(),
      message: 'Base de datos PESV creada y verificada en "' + ss.getName() + '".',
    };
  }

  if (action === 'savePesvWorker') {
    const sh = findSheet_(ss, ['Trabajadores']);
    const w = body.worker || {};
    const row = [
      String(w.id || ''),
      String(w.cedula || ''),
      String(w.nombre || ''),
      String(w.sede || 'HA'),
      String(w.area || ''),
      String(w.tipo_usuario || 'Trabajador'),
      String(w.estado || 'Activo'),
      String(w.created_at || nowIso),
      nowIso,
    ];
    const r = upsertPesvSheetRow_(sh, w.id, row);
    return { success: true, row: r, message: 'Trabajador guardado en Google Drive.' };
  }

  if (action === 'togglePesvWorkerState') {
    const sh = findSheet_(ss, ['Trabajadores']);
    const lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || '').trim() === String(body.workerId || '').trim()) {
          sh.getRange(i + 2, 7).setValue(String(body.nextState || 'Activo'));
          sh.getRange(i + 2, 9).setValue(nowIso);
          break;
        }
      }
    }
    return { success: true, message: 'Estado actualizado en Drive.' };
  }

  if (action === 'deletePesvWorker') {
    const sh = findSheet_(ss, ['Trabajadores']);
    const lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || '').trim() === String(body.workerId || '').trim()) {
          sh.deleteRow(i + 2);
          break;
        }
      }
    }
    return { success: true, message: 'Trabajador eliminado de Drive.' };
  }

  if (action === 'savePesvVehicle') {
    const sh = findSheet_(ss, ['Vehículos', 'Vehiculos']);
    const v = body.vehicle || {};
    const row = [
      String(v.id || ''),
      String(v.sede || 'HA'),
      String(v.tipo || ''),
      String(v.placa || ''),
      String(v.codigo_interno || ''),
      String(v.tarjeta_propiedad || ''),
      String(v.trabajador_id || ''),
      String(v.cedula_responsable || ''),
      String(body.workerName || ''),
      String(v.area || ''),
      formatDateSheets_(v.soat_vencimiento || ''),
      formatDateSheets_(v.tecnomecanica_vencimiento || ''),
      formatDateSheets_(v.licencia_vencimiento || ''),
      String(body.qrUrl || ''),
      String(v.created_at || nowIso),
    ];
    const r = upsertPesvSheetRow_(sh, v.id, row);
    return { success: true, row: r, message: 'Vehículo guardado en Google Drive.' };
  }

  if (action === 'savePesvTicket') {
    const sh = findSheet_(ss, ['Comparendos_Educativos', 'Comparendos']);
    const t = body.ticket || {};
    const hall = Array.isArray(t.hallazgos) ? t.hallazgos.join(' | ') : '';
    const row = [
      String(t.id || ''),
      String(t.consecutivo || ''),
      formatDateSheets_(t.fecha || ''),
      String(t.hora || ''),
      String(t.sede || 'HA'),
      String(t.trabajador_id || ''),
      String(body.workerCedula || ''),
      String(body.workerName || ''),
      String(t.vehiculo_id || ''),
      String(body.vehicleLabel || ''),
      String(body.vehicleType || ''),
      String(t.lugar || ''),
      hall,
      String(t.observaciones || ''),
      String(t.estado_seguimiento || 'Pendiente'),
      JSON.stringify(t.respuestas || {}),
      String(t.created_at || nowIso),
    ];
    const r = upsertPesvSheetRow_(sh, t.id, row);
    return { success: true, row: r, message: 'Comparendo guardado en Google Drive.' };
  }

  if (action === 'savePesvDocument') {
    const sh = findSheet_(ss, ['Documentos_Vehículos', 'Documentos']);
    const d = body.doc || {};
    let fileUrl = String(d.archivo_path || '');
    if (body.fileDataUrl && String(body.fileDataUrl).indexOf('data:') === 0) {
      fileUrl = savePesvFileToDrive_(body.fileDataUrl, String(body.fileName || ('PESV_' + Date.now())));
    }
    const row = [
      String(d.id || ''),
      String(d.sede || 'HA'),
      String(d.vehiculo_id || ''),
      String(body.vehicleLabel || ''),
      String(body.workerCedula || ''),
      String(body.workerName || ''),
      String(d.nombre_documento || ''),
      String(d.numero_documento || ''),
      formatDateSheets_(d.fecha_expedicion || ''),
      formatDateSheets_(d.fecha_vencimiento || ''),
      String(body.statusLabel || 'Vigente'),
      fileUrl,
      String(d.created_at || nowIso),
    ];
    const r = upsertPesvSheetRow_(sh, d.id, row);
    return { success: true, row: r, fileUrl: fileUrl, message: 'Documento guardado en Google Drive.' };
  }

  if (action === 'savePesvArea') {
    const sh = findSheet_(ss, ['Áreas', 'Areas']);
    const a = body.area || {};
    const oldNombreNorm = normalizeSheetName_(body.oldNombre || '');
    const newNombreNorm = normalizeSheetName_(a.nombre || '');
    const lastRow = sh.getLastRow();
    let matchedRow = -1;
    if (lastRow >= 2) {
      const rows = sh.getRange(2, 1, lastRow - 1, 2).getValues();
      for (let i = 0; i < rows.length; i++) {
        const rowId = String(rows[i][0] || '').trim();
        const rowNameNorm = normalizeSheetName_(rows[i][1]);
        if (
          (a.id && rowId === String(a.id).trim()) ||
          (oldNombreNorm && rowNameNorm === oldNombreNorm) ||
          (newNombreNorm && rowNameNorm === newNombreNorm)
        ) {
          matchedRow = i + 2;
          break;
        }
      }
    }
    const row = [String(a.id || ''), String(a.nombre || ''), 'SI'];
    if (matchedRow !== -1) {
      sh.getRange(matchedRow, 1, 1, 3).setValues([row]);
    } else {
      sh.appendRow(row);
      matchedRow = sh.getLastRow();
    }
    return { success: true, row: matchedRow, message: 'Área guardada en Google Drive.' };
  }

  if (action === 'disablePesvArea') {
    const sh = findSheet_(ss, ['Áreas', 'Areas']);
    const targetNameNorm = normalizeSheetName_(body.nombre || '');
    const lastRow = sh.getLastRow();
    let updated = false;
    if (lastRow >= 2) {
      const rows = sh.getRange(2, 1, lastRow - 1, 2).getValues();
      for (let i = 0; i < rows.length; i++) {
        const rowId = String(rows[i][0] || '').trim();
        const rowNameNorm = normalizeSheetName_(rows[i][1]);
        if (
          (body.areaId && rowId === String(body.areaId).trim()) ||
          (targetNameNorm && rowNameNorm === targetNameNorm)
        ) {
          sh.getRange(i + 2, 3).setValue('NO');
          updated = true;
          break;
        }
      }
    }
    if (!updated && body.nombre) {
      sh.appendRow([String(body.areaId || ('area-' + Date.now())), String(body.nombre), 'NO']);
    }
    return { success: true, message: 'Área desactivada en Google Drive.' };
  }

  throw new Error('Acción PESV no reconocida: ' + action);
}
`;

export const EMERGENCY_APPS_SCRIPT_CODE = `// ============================================================================
// GOOGLE APPS SCRIPT - CONEXIÓN AUTOMÁTICA INSPECCIÓN EMERGENCIAS
// MG Consultores S.A.S. - Sistema SG-SST
// Pégalo en Extensiones -> Apps Script dentro del archivo "Inspección Emergencias"
// ============================================================================

const DRIVE_FOLDER_ID = '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7';
const EMERGENCY_IMAGES_SUBFOLDER = 'Inspeccion_Emergencias_Images';

function getEmergencyTargetSpreadsheet_(customId) {
  if (customId) {
    return SpreadsheetApp.openById(String(customId).trim());
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS && normalizeName_(f.getName()).indexOf('emergencia') !== -1) {
      return SpreadsheetApp.openById(f.getId());
    }
  }
  throw new Error('No se pudo abrir el libro de Inspección Emergencias.');
}

function normalizeName_(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[´'’]/g, '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}

function findSheetByName_(ss, targetName) {
  const exact = ss.getSheetByName(targetName);
  if (exact) return exact;
  const normTarget = normalizeName_(targetName);
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (normalizeName_(sheets[i].getName()) === normTarget) {
      return sheets[i];
    }
  }
  return null;
}

function formatDateISO_(val, tz) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  const dmy = str.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/);
  if (dmy) {
    return dmy[3] + '-' + dmy[2].padStart(2, '0') + '-' + dmy[1].padStart(2, '0');
  }
  return str;
}

function formatDateSheets_(fechaStr) {
  if (!fechaStr) return '';
  const str = String(fechaStr).trim();
  const ymd = str.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (ymd) {
    return ymd[3] + '/' + ymd[2] + '/' + ymd[1];
  }
  return str;
}

function getOrCreateEmergencyImagesFolder_() {
  const parent = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const folders = parent.getFoldersByName(EMERGENCY_IMAGES_SUBFOLDER);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(EMERGENCY_IMAGES_SUBFOLDER);
}

function saveEmergencyImageToDrive_(dataUrl, fileName) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (!dataUrl.startsWith('data:image')) return dataUrl;
  try {
    const parts = dataUrl.split(',');
    const meta = parts[0] || '';
    const base64Data = parts[1];
    if (!base64Data) return '';
    const mimeMatch = meta.match(/data:(image\\/[a-zA-Z0-9.+-]+);base64/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const folder = getOrCreateEmergencyImagesFolder_();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return EMERGENCY_IMAGES_SUBFOLDER + '/' + file.getName();
  } catch (err) {
    return 'Imagen adjunta (Drive)';
  }
}

function isExcludedEmergencySheetName_(name) {
  const norm = normalizeName_(name).replace(/[^a-z0-9]+/g, ' ').trim();
  const excluded = [
    'tipo extintor',
    'tipos extintor',
    'datos extintores',
    'datos extintor',
    'datos kit',
    'estado ie',
    'estados ie',
    'responsables sst',
    'responsable sst',
  ];
  return excluded.indexOf(norm) !== -1;
}

function readAllEmergencySheets_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];

  for (let s = 0; s < sheets.length; s++) {
    const sheet = sheets[s];
    if (isExcludedEmergencySheetName_(sheet.getName())) continue;
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) continue;

    const rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const headers = [];
    for (let c = 0; c < rawHeaders.length; c++) {
      const h = String(rawHeaders[c] || '').trim();
      if (h) headers.push({ name: h, colIdx: c });
    }
    if (headers.length === 0) continue;

    const headerNames = headers.map(function (h) { return h.name; });
    const rows = [];
    const suggestionsMap = {};
    headerNames.forEach(function (hn) { suggestionsMap[hn] = {}; });

    if (lastRow >= 2) {
      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let r = 0; r < data.length; r++) {
        const rowArr = data[r];
        let hasAny = false;
        const valuesObj = {};

        for (let hIdx = 0; hIdx < headers.length; hIdx++) {
          const hInfo = headers[hIdx];
          const cellVal = rowArr[hInfo.colIdx];
          let strVal = '';
          if (cellVal instanceof Date) {
            strVal = formatDateISO_(cellVal, tz);
          } else if (cellVal !== null && cellVal !== undefined) {
            strVal = String(cellVal).trim();
            if (normalizeName_(hInfo.name).indexOf('fecha') !== -1) {
              strVal = formatDateISO_(strVal, tz);
            }
          }
          if (strVal !== '') hasAny = true;
          valuesObj[hInfo.name] = strVal;

          if (strVal && !strVal.startsWith('data:image') && strVal.length <= 60) {
            suggestionsMap[hInfo.name][strVal] = true;
          }
        }

        if (!hasAny) continue;
        const firstColVal = valuesObj[headerNames[0]] || ('ROW-' + (r + 2));
        rows.push({
          rowNumber: r + 2,
          rowId: String(firstColVal),
          values: valuesObj,
        });
      }
    }

    const suggestions = {};
    headerNames.forEach(function (hn) {
      const keys = Object.keys(suggestionsMap[hn]);
      if (keys.length > 0 && keys.length <= 40) {
        suggestions[hn] = keys.sort();
      }
    });

    result.push({
      sheetName: sheet.getName(),
      headers: headerNames,
      rows: rows.reverse(),
      suggestions: suggestions,
    });
  }

  return result;
}

function readResponsablesSSTSheet_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  for (let s = 0; s < sheets.length; s++) {
    const sheet = sheets[s];
    const norm = normalizeName_(sheet.getName()).replace(/[^a-z0-9]+/g, ' ').trim();
    if (norm !== 'responsables sst' && norm !== 'responsable sst') continue;

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) return null;

    const rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const headers = [];
    for (let c = 0; c < rawHeaders.length; c++) {
      const h = String(rawHeaders[c] || '').trim();
      if (h) headers.push({ name: h, colIdx: c });
    }
    if (headers.length === 0) return null;

    const headerNames = headers.map(function (h) { return h.name; });
    const rows = [];
    if (lastRow >= 2) {
      const data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let r = 0; r < data.length; r++) {
        const rowArr = data[r];
        let hasAny = false;
        const valuesObj = {};
        for (let hIdx = 0; hIdx < headers.length; hIdx++) {
          const hInfo = headers[hIdx];
          const cellVal = rowArr[hInfo.colIdx];
          let strVal = '';
          if (cellVal instanceof Date) {
            strVal = formatDateISO_(cellVal, tz);
          } else if (cellVal !== null && cellVal !== undefined) {
            strVal = String(cellVal).trim();
          }
          if (strVal !== '') hasAny = true;
          valuesObj[hInfo.name] = strVal;
        }
        if (!hasAny) continue;
        rows.push({
          rowNumber: r + 2,
          rowId: String(valuesObj[headerNames[0]] || ('ROW-' + (r + 2))),
          values: valuesObj,
        });
      }
    }

    return {
      sheetName: sheet.getName(),
      headers: headerNames,
      rows: rows,
    };
  }
  return null;
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getEmergencySheets';
    const customId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
    const ss = getEmergencyTargetSpreadsheet_(customId);

    if (action === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        app: 'Inspección Emergencias - SG-SST',
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        sheets: ss.getSheets().map(function (s) { return s.getName(); }),
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const sheets = readAllEmergencySheets_(ss);
    const responsablesSST = readResponsablesSSTSheet_(ss);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName(),
      sheets: sheets,
      responsablesSST: responsablesSST,
      timestamp: new Date().toISOString(),
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'appendEmergencyRow';
    const ss = getEmergencyTargetSpreadsheet_(body.spreadsheetId || '');
    const targetSheet = findSheetByName_(ss, body.sheetName);

    if (!targetSheet) {
      throw new Error('No se encontró la hoja "' + (body.sheetName || '') + '" en el archivo.');
    }

    if (action === 'deleteEmergencyRow') {
      const targetRowId = String(body.rowId || '').trim();
      let deletedRow = -1;
      const lastRow = targetSheet.getLastRow();

      if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRow) {
        const cellVal = String(targetSheet.getRange(Number(body.rowNumber), 1).getValue() || '').trim();
        if (!targetRowId || cellVal === targetRowId) {
          deletedRow = Number(body.rowNumber);
        }
      }
      if (deletedRow === -1 && targetRowId && lastRow >= 2) {
        const ids = targetSheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === targetRowId) {
            deletedRow = i + 2;
            break;
          }
        }
      }
      if (deletedRow !== -1) {
        targetSheet.deleteRow(deletedRow);
      }

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        deleted: deletedRow !== -1,
        row: deletedRow,
        sheetName: targetSheet.getName(),
        message: deletedRow !== -1
          ? 'Registro eliminado de "' + targetSheet.getName() + '".'
          : 'El registro ya no se encontraba en la hoja.',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const lastCol = Math.max(targetSheet.getLastColumn(), 1);
    const rawHeaders = targetSheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const valuesObj = body.values || {};
    const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd-MM-yyyy-HHmmss');
    const rowArray = [];

    for (let c = 0; c < rawHeaders.length; c++) {
      const header = String(rawHeaders[c] || '').trim();
      if (!header) {
        rowArray.push('');
        continue;
      }
      let val = valuesObj[header] !== undefined ? valuesObj[header] : '';
      const normH = normalizeName_(header);

      if (typeof val === 'string' && val.startsWith('data:image')) {
        const safeSheet = normalizeName_(targetSheet.getName()).replace(/[^a-z0-9]/g, '_');
        const safeCol = normH.replace(/[^a-z0-9]/g, '_');
        val = saveEmergencyImageToDrive_(val, stamp + '_' + safeSheet + '_' + safeCol + '.jpg');
      } else if (normH.indexOf('fecha') !== -1 && typeof val === 'string') {
        val = formatDateSheets_(val);
      }
      rowArray.push(val);
    }

    let updateRow = -1;
    const lastRow = targetSheet.getLastRow();
    const rowIdVal = String(body.rowId || (rawHeaders[0] ? valuesObj[String(rawHeaders[0]).trim()] : '') || '').trim();

    if (body.rowNumber && Number(body.rowNumber) >= 2 && Number(body.rowNumber) <= lastRow) {
      updateRow = Number(body.rowNumber);
    } else if (rowIdVal && lastRow >= 2) {
      const existingIds = targetSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < existingIds.length; i++) {
        if (String(existingIds[i][0] || '').trim() === rowIdVal) {
          updateRow = i + 2;
          break;
        }
      }
    }

    if (updateRow !== -1) {
      targetSheet.getRange(updateRow, 1, 1, rowArray.length).setValues([rowArray]);
    } else {
      targetSheet.appendRow(rowArray);
      updateRow = targetSheet.getLastRow();
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      row: updateRow,
      rowId: rowIdVal,
      sheetName: targetSheet.getName(),
      message: 'Registro guardado en la hoja "' + targetSheet.getName() + '".',
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
`;

export const PESV_APPS_SCRIPT_CODE = `// ============================================================================
// GOOGLE APPS SCRIPT - BASE DE DATOS PESV (MG MOVILIDAD SEGURA) EN DRIVE
// MG Consultores S.A.S. - Sistema SG-SST
// Pégalo en Extensiones -> Apps Script dentro de tu archivo PESV en Drive.
// Al ejecutarse por primera vez, crea automáticamente todas las hojas y columnas.
// ============================================================================

const DRIVE_FOLDER_ID = '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7';
const PESV_FILES_SUBFOLDER = 'PESV_Documentos_Archivos';
const PESV_DEFAULT_AREAS_LIST = [
  'Alstroemerias', 'Bombas MIPE', 'Bombas MIRFE', 'MIRFE', 'MIPE',
  'Poscosecha', 'Oficinas', 'Gipsophilia', 'Astronovas', 'Cultivo',
  'Bloques', 'Mantenimiento', 'Riego', 'Fumigación', 'Cuartos fríos',
  'Bodega', 'Transporte', 'Casino', 'SST'
];

function getPesvSpreadsheet_(customId) {
  if (customId) {
    return SpreadsheetApp.openById(String(customId).trim());
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('Vincula el script desde tu archivo de Google Sheets PESV o indica el ID del archivo.');
}

function normalizeName_(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[´'’]/g, '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}

function findSheetByName_(ss, candidates) {
  const sheets = ss.getSheets();
  for (let c = 0; c < candidates.length; c++) {
    const exact = ss.getSheetByName(candidates[c]);
    if (exact) return exact;
  }
  const normCandidates = candidates.map(normalizeName_);
  for (let i = 0; i < sheets.length; i++) {
    if (normCandidates.indexOf(normalizeName_(sheets[i].getName())) !== -1) {
      return sheets[i];
    }
  }
  return null;
}

function formatDateISO_(val, tz) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  const dmy = str.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/);
  if (dmy) {
    return dmy[3] + '-' + dmy[2].padStart(2, '0') + '-' + dmy[1].padStart(2, '0');
  }
  return str;
}

function formatDateSheets_(fechaStr) {
  if (!fechaStr) return '';
  const str = String(fechaStr).trim();
  const ymd = str.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  if (ymd) {
    return ymd[3] + '/' + ymd[2] + '/' + ymd[1];
  }
  return str;
}

function getOrCreatePesvFilesFolder_() {
  const parent = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const folders = parent.getFoldersByName(PESV_FILES_SUBFOLDER);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(PESV_FILES_SUBFOLDER);
}

function savePesvFileToDrive_(dataUrl, fileName) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (dataUrl.indexOf('data:') !== 0) return dataUrl;
  try {
    const parts = dataUrl.split(',');
    const meta = parts[0] || '';
    const base64Data = parts[1];
    if (!base64Data) return '';
    const mimeMatch = meta.match(/data:([^;]+);base64/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const folder = getOrCreatePesvFilesFolder_();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return file.getUrl();
  } catch (err) {
    return 'Archivo PESV adjunto (Drive)';
  }
}

function ensurePesvStructure_(ss) {
  const specs = [
    {
      name: 'Trabajadores',
      headers: ['ID', 'Cédula', 'Nombre', 'Sede', 'Área', 'Tipo_Usuario', 'Estado', 'Fecha_Registro', 'Última_Actualización']
    },
    {
      name: 'Vehículos',
      headers: ['ID', 'Sede', 'Tipo_Vehículo', 'Placa', 'Código_Interno', 'Tarjeta_Propiedad', 'ID_Trabajador', 'Cédula_Responsable', 'Nombre_Responsable', 'Área', 'Vencimiento_SOAT', 'Vencimiento_Tecnomecánica', 'Vencimiento_Licencia', 'URL_QR', 'Fecha_Registro']
    },
    {
      name: 'Comparendos_Educativos',
      headers: ['ID', 'Consecutivo', 'Fecha', 'Hora', 'Sede', 'ID_Trabajador', 'Cédula_Trabajador', 'Nombre_Trabajador', 'ID_Vehículo', 'Placa_o_Código', 'Tipo_Vehículo', 'Lugar_Novedad', 'Hallazgos_No_Cumple', 'Observaciones', 'Estado_Seguimiento', 'Respuestas_Checklist_JSON', 'Fecha_Registro']
    },
    {
      name: 'Documentos_Vehículos',
      headers: ['ID', 'Sede', 'ID_Vehículo', 'Placa_o_Código', 'Cédula_Responsable', 'Nombre_Responsable', 'Nombre_Documento', 'Número_Documento', 'Fecha_Expedición', 'Fecha_Vencimiento', 'Estado_Vigencia', 'Archivo_Drive_URL', 'Fecha_Registro']
    },
    {
      name: 'Áreas',
      headers: ['ID', 'Nombre_Área', 'Activo']
    }
  ];

  const created = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    let sh = findSheetByName_(ss, [spec.name]);
    if (!sh) {
      sh = ss.insertSheet(spec.name);
      created.push(spec.name);
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]);
      sh.getRange(1, 1, 1, spec.headers.length)
        .setBackground('#0A2958')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }

  const areaSh = findSheetByName_(ss, ['Áreas', 'Areas']);
  if (areaSh && areaSh.getLastRow() < 2) {
    const areaRows = PESV_DEFAULT_AREAS_LIST.map(function (nombre, idx) {
      return ['area-pesv-' + (idx + 1), nombre, 'SI'];
    });
    areaSh.getRange(2, 1, areaRows.length, 3).setValues(areaRows);
  }

  let resumenSh = findSheetByName_(ss, ['Resumen_PESV', 'Resumen']);
  if (!resumenSh) {
    resumenSh = ss.insertSheet('Resumen_PESV', 0);
    created.unshift('Resumen_PESV');
  }
  if (resumenSh.getLastRow() === 0) {
    const resumenRows = [
      ['MG CONSULTORES S.A.S. — BASE DE DATOS PESV (MOVILIDAD SEGURA)', '', '', '', '', '', '', '', ''],
      ['Sede', 'Trabajadores Activos', 'Carros', 'Motocicletas', 'Moto Eléctrica', 'Patineta Eléctrica', 'Bicicletas', 'Total Vehículos', 'Comparendos'],
      ['HA', '=COUNTIFS(Trabajadores!D:D,"HA",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"HA",Vehículos!C:C,"Bicicleta")', '=SUM(C3:G3)', '=COUNTIF(Comparendos_Educativos!E:E,"HA")'],
      ['SC', '=COUNTIFS(Trabajadores!D:D,"SC",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"SC",Vehículos!C:C,"Bicicleta")', '=SUM(C4:G4)', '=COUNTIF(Comparendos_Educativos!E:E,"SC")'],
      ['MG', '=COUNTIFS(Trabajadores!D:D,"MG",Trabajadores!G:G,"Activo")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Carro")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Motocicleta")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Motocicleta eléctrica")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Patineta eléctrica")', '=COUNTIFS(Vehículos!B:B,"MG",Vehículos!C:C,"Bicicleta")', '=SUM(C5:G5)', '=COUNTIF(Comparendos_Educativos!E:E,"MG")'],
      ['TOTAL MG', '=SUM(B3:B5)', '=SUM(C3:C5)', '=SUM(D3:D5)', '=SUM(E3:E5)', '=SUM(F3:F5)', '=SUM(G3:G5)', '=SUM(H3:H5)', '=SUM(I3:I5)']
    ];
    resumenSh.getRange(1, 1, resumenRows.length, 9).setValues(resumenRows);
    resumenSh.getRange(1, 1, 1, 9).merge().setBackground('#0A2958').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(12);
    resumenSh.getRange(2, 1, 1, 9).setBackground('#E60000').setFontColor('#FFFFFF').setFontWeight('bold');
    resumenSh.getRange(6, 1, 1, 9).setBackground('#EFF6FF').setFontWeight('bold');
  }

  const blankSheet = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (blankSheet && ss.getSheets().length > 1 && blankSheet.getLastRow() === 0) {
    ss.deleteSheet(blankSheet);
  }

  return created;
}

function readPesvWorkbook_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const wSh = findSheetByName_(ss, ['Trabajadores']);
  const vSh = findSheetByName_(ss, ['Vehículos', 'Vehiculos']);
  const tSh = findSheetByName_(ss, ['Comparendos_Educativos', 'Comparendos']);
  const dSh = findSheetByName_(ss, ['Documentos_Vehículos', 'Documentos']);
  const aSh = findSheetByName_(ss, ['Áreas', 'Areas']);

  const workers = [];
  if (wSh && wSh.getLastRow() >= 2) {
    const rows = wSh.getRange(2, 1, wSh.getLastRow() - 1, Math.max(wSh.getLastColumn(), 9)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[1] && !r[2]) return;
      workers.push({
        id: String(r[0] || '').trim(),
        cedula: String(r[1] || '').trim(),
        nombre: String(r[2] || '').trim(),
        sede: String(r[3] || 'HA').trim(),
        area: String(r[4] || '').trim(),
        tipo_usuario: String(r[5] || 'Trabajador').trim(),
        estado: String(r[6] || 'Activo').trim(),
        created_at: r[7] ? String(r[7]) : '',
        updated_at: r[8] ? String(r[8]) : '',
      });
    });
  }

  const vehicles = [];
  if (vSh && vSh.getLastRow() >= 2) {
    const rows = vSh.getRange(2, 1, vSh.getLastRow() - 1, Math.max(vSh.getLastColumn(), 15)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[2]) return;
      vehicles.push({
        id: String(r[0] || '').trim(),
        sede: String(r[1] || 'HA').trim(),
        tipo: String(r[2] || 'Carro').trim(),
        placa: r[3] ? String(r[3]).trim() : null,
        codigo_interno: r[4] ? String(r[4]).trim() : null,
        tarjeta_propiedad: r[5] ? String(r[5]).trim() : null,
        trabajador_id: String(r[6] || '').trim(),
        cedula_responsable: String(r[7] || '').trim(),
        area: String(r[9] || '').trim(),
        soat_vencimiento: r[10] ? formatDateISO_(r[10], tz) : null,
        tecnomecanica_vencimiento: r[11] ? formatDateISO_(r[11], tz) : null,
        licencia_vencimiento: r[12] ? formatDateISO_(r[12], tz) : null,
        created_at: r[14] ? String(r[14]) : '',
      });
    });
  }

  const tickets = [];
  if (tSh && tSh.getLastRow() >= 2) {
    const rows = tSh.getRange(2, 1, tSh.getLastRow() - 1, Math.max(tSh.getLastColumn(), 17)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[1]) return;
      let respuestas = {};
      try { if (r[15]) respuestas = JSON.parse(String(r[15])); } catch (err) { respuestas = {}; }
      const hallStr = String(r[12] || '').trim();
      tickets.push({
        id: String(r[0] || '').trim(),
        consecutivo: String(r[1] || '').trim(),
        fecha: formatDateISO_(r[2], tz),
        hora: r[3] ? String(r[3]).trim() : null,
        sede: String(r[4] || 'HA').trim(),
        trabajador_id: String(r[5] || '').trim(),
        vehiculo_id: String(r[8] || '').trim(),
        lugar: r[11] ? String(r[11]).trim() : null,
        hallazgos: hallStr ? hallStr.split(' | ').filter(Boolean) : [],
        observaciones: r[13] ? String(r[13]).trim() : null,
        estado_seguimiento: String(r[14] || 'Pendiente').trim(),
        respuestas: respuestas,
        created_at: r[16] ? String(r[16]) : '',
      });
    });
  }

  const docs = [];
  if (dSh && dSh.getLastRow() >= 2) {
    const rows = dSh.getRange(2, 1, dSh.getLastRow() - 1, Math.max(dSh.getLastColumn(), 13)).getValues();
    rows.forEach(function (r) {
      if (!r[0] && !r[6]) return;
      docs.push({
        id: String(r[0] || '').trim(),
        sede: String(r[1] || 'HA').trim(),
        vehiculo_id: String(r[2] || '').trim(),
        nombre_documento: String(r[6] || '').trim(),
        numero_documento: r[7] ? String(r[7]).trim() : null,
        fecha_expedicion: r[8] ? formatDateISO_(r[8], tz) : null,
        fecha_vencimiento: r[9] ? formatDateISO_(r[9], tz) : null,
        archivo_path: String(r[11] || '').trim(),
        created_at: r[12] ? String(r[12]) : '',
      });
    });
  }

  const areas = [];
  if (aSh && aSh.getLastRow() >= 2) {
    const rows = aSh.getRange(2, 1, aSh.getLastRow() - 1, Math.max(aSh.getLastColumn(), 3)).getValues();
    rows.forEach(function (r) {
      const nombre = String(r[1] || '').trim();
      const act = String(r[2] || 'SI').trim().toUpperCase();
      if (!nombre || act === 'NO' || act === 'FALSE') return;
      areas.push({
        id: String(r[0] || nombre).trim(),
        nombre: nombre,
        activo: true,
      });
    });
  }

  return {
    workers: workers,
    vehicles: vehicles.reverse(),
    tickets: tickets.reverse(),
    docs: docs,
    areas: areas,
  };
}

function upsertPesvRow_(sheet, idValue, rowValues) {
  const lastRow = sheet.getLastRow();
  let targetRow = -1;
  if (idValue && lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim() === String(idValue).trim()) {
        targetRow = i + 2;
        break;
      }
    }
  }
  if (targetRow !== -1) {
    sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
    targetRow = sheet.getLastRow();
  }
  return targetRow;
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getPesvData';
    const customId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
    const ss = getPesvSpreadsheet_(customId);
    const createdSheets = ensurePesvStructure_(ss);

    if (action === 'ping' || action === 'setupPesvSheets') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        app: 'MG MOVILIDAD SEGURA · PESV',
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        createdSheets: createdSheets,
        sheets: ss.getSheets().map(function (s) { return s.getName(); }),
        message: 'Base PESV creada y lista en "' + ss.getName() + '".',
        timestamp: new Date().toISOString(),
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const payload = readPesvWorkbook_(ss);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName(),
      workers: payload.workers,
      vehicles: payload.vehicles,
      tickets: payload.tickets,
      docs: payload.docs,
      areas: payload.areas,
      timestamp: new Date().toISOString(),
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = body.action || 'setupPesvSheets';
    const ss = getPesvSpreadsheet_(body.spreadsheetId || '');
    ensurePesvStructure_(ss);
    const nowIso = new Date().toISOString();

    if (action === 'setupPesvSheets') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        message: 'Base PESV creada y verificada en "' + ss.getName() + '".',
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'savePesvWorker') {
      const sh = findSheetByName_(ss, ['Trabajadores']);
      const w = body.worker || {};
      const row = [
        String(w.id || ''), String(w.cedula || ''), String(w.nombre || ''),
        String(w.sede || 'HA'), String(w.area || ''), String(w.tipo_usuario || 'Trabajador'),
        String(w.estado || 'Activo'), String(w.created_at || nowIso), nowIso,
      ];
      const r = upsertPesvRow_(sh, w.id, row);
      return ContentService.createTextOutput(JSON.stringify({ success: true, row: r, message: 'Trabajador guardado en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'togglePesvWorkerState') {
      const sh = findSheetByName_(ss, ['Trabajadores']);
      const lastRow = sh.getLastRow();
      if (lastRow >= 2) {
        const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === String(body.workerId || '').trim()) {
            sh.getRange(i + 2, 7).setValue(String(body.nextState || 'Activo'));
            sh.getRange(i + 2, 9).setValue(nowIso);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: 'Estado actualizado en Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'deletePesvWorker') {
      const sh = findSheetByName_(ss, ['Trabajadores']);
      const lastRow = sh.getLastRow();
      if (lastRow >= 2) {
        const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === String(body.workerId || '').trim()) {
            sh.deleteRow(i + 2);
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: 'Trabajador eliminado de Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'savePesvVehicle') {
      const sh = findSheetByName_(ss, ['Vehículos', 'Vehiculos']);
      const v = body.vehicle || {};
      const row = [
        String(v.id || ''), String(v.sede || 'HA'), String(v.tipo || ''),
        String(v.placa || ''), String(v.codigo_interno || ''), String(v.tarjeta_propiedad || ''),
        String(v.trabajador_id || ''), String(v.cedula_responsable || ''), String(body.workerName || ''),
        String(v.area || ''), formatDateSheets_(v.soat_vencimiento || ''),
        formatDateSheets_(v.tecnomecanica_vencimiento || ''), formatDateSheets_(v.licencia_vencimiento || ''),
        String(body.qrUrl || ''), String(v.created_at || nowIso),
      ];
      const r = upsertPesvRow_(sh, v.id, row);
      return ContentService.createTextOutput(JSON.stringify({ success: true, row: r, message: 'Vehículo guardado en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'savePesvTicket') {
      const sh = findSheetByName_(ss, ['Comparendos_Educativos', 'Comparendos']);
      const t = body.ticket || {};
      const hall = Array.isArray(t.hallazgos) ? t.hallazgos.join(' | ') : '';
      const row = [
        String(t.id || ''), String(t.consecutivo || ''), formatDateSheets_(t.fecha || ''),
        String(t.hora || ''), String(t.sede || 'HA'), String(t.trabajador_id || ''),
        String(body.workerCedula || ''), String(body.workerName || ''), String(t.vehiculo_id || ''),
        String(body.vehicleLabel || ''), String(body.vehicleType || ''), String(t.lugar || ''),
        hall, String(t.observaciones || ''), String(t.estado_seguimiento || 'Pendiente'),
        JSON.stringify(t.respuestas || {}), String(t.created_at || nowIso),
      ];
      const r = upsertPesvRow_(sh, t.id, row);
      return ContentService.createTextOutput(JSON.stringify({ success: true, row: r, message: 'Comparendo guardado en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'savePesvDocument') {
      const sh = findSheetByName_(ss, ['Documentos_Vehículos', 'Documentos']);
      const d = body.doc || {};
      let fileUrl = String(d.archivo_path || '');
      if (body.fileDataUrl && String(body.fileDataUrl).indexOf('data:') === 0) {
        fileUrl = savePesvFileToDrive_(body.fileDataUrl, String(body.fileName || ('PESV_' + Date.now())));
      }
      const row = [
        String(d.id || ''), String(d.sede || 'HA'), String(d.vehiculo_id || ''),
        String(body.vehicleLabel || ''), String(body.workerCedula || ''), String(body.workerName || ''),
        String(d.nombre_documento || ''), String(d.numero_documento || ''),
        formatDateSheets_(d.fecha_expedicion || ''), formatDateSheets_(d.fecha_vencimiento || ''),
        String(body.statusLabel || 'Vigente'), fileUrl, String(d.created_at || nowIso),
      ];
      const r = upsertPesvRow_(sh, d.id, row);
      return ContentService.createTextOutput(JSON.stringify({ success: true, row: r, fileUrl: fileUrl, message: 'Documento guardado en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'savePesvArea') {
      const sh = findSheetByName_(ss, ['Áreas', 'Areas']);
      const a = body.area || {};
      const r = upsertPesvRow_(sh, a.id, [String(a.id || ''), String(a.nombre || ''), 'SI']);
      return ContentService.createTextOutput(JSON.stringify({ success: true, row: r, message: 'Área guardada en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'disablePesvArea') {
      const sh = findSheetByName_(ss, ['Áreas', 'Areas']);
      const lastRow = sh.getLastRow();
      if (lastRow >= 2) {
        const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || '').trim() === String(body.areaId || '').trim()) {
            sh.getRange(i + 2, 3).setValue('NO');
            break;
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, message: 'Área desactivada en Google Drive.' })).setMimeType(ContentService.MimeType.JSON);
    }

    throw new Error('Acción no reconocida: ' + action);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
`;

export const ACCIDENTALIDAD_APPS_SCRIPT_CODE = `// ============================================================================
// GOOGLE APPS SCRIPT - CONEXIÓN AUTOMÁTICA ARCHIVO "ACCIDENTALIDAD"
// MG Consultores S.A.S. - Sistema SG-SST (Dashboard Accidentalidad)
// ============================================================================
// Lee TODAS las hojas del archivo "Accidentalidad" (una sede por hoja).
// Publicar como Aplicación web: Ejecutar como "Yo", Acceso "Cualquier usuario".
// ============================================================================

const DRIVE_FOLDER_ID = '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7';
const DEFAULT_ACCIDENTALIDAD_ID = ''; // Opcional: pega aquí el ID del archivo si está fuera de la carpeta

function normAcc_(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}

function getAccidentalidadSpreadsheet_(customId) {
  const id = String(customId || DEFAULT_ACCIDENTALIDAD_ID || '').trim();
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normAcc_(active.getName()).indexOf('accidentalidad') !== -1) {
    return active;
  }
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getMimeType() === MimeType.GOOGLE_SHEETS && normAcc_(f.getName()).indexOf('accidentalidad') !== -1) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (err) {}
  const search = DriveApp.searchFiles("title contains 'Accidentalidad' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  if (search.hasNext()) {
    return SpreadsheetApp.openById(search.next().getId());
  }
  throw new Error('No se encontró el archivo "Accidentalidad" en Google Drive. Indica su ID o URL en la configuración.');
}

function readAllAccidentalidadSheets_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];
  for (let i = 0; i < sheets.length; i++) {
    const sh = sheets[i];
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 2) continue;
    const raw = sh.getRange(1, 1, lastRow, lastCol).getValues();
    const rows = raw.map(function (row) {
      return row.map(function (cell) {
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, tz, 'dd/MM/yyyy');
        }
        return cell === null || cell === undefined ? '' : String(cell);
      });
    });
    result.push({
      sheetName: sh.getName(),
      rows: rows,
    });
  }
  return result;
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getAccidentalidad';
    const customId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
    const ss = getAccidentalidadSpreadsheet_(customId);
    if (action === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        sheetNames: ss.getSheets().map(function (s) { return s.getName(); }),
      })).setMimeType(ContentService.MimeType.JSON);
    }
    const sheets = readAllAccidentalidadSheets_(ss);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName(),
      sheets: sheets,
      timestamp: new Date().toISOString(),
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;

export const MIPE_APPS_SCRIPT_CODE = `// ============================================================================
// GOOGLE APPS SCRIPT - CONEXIÓN AUTOMÁTICA ARCHIVO "MIPE"
// MG Consultores S.A.S. - Sistema SG-SST (Seguimiento Exámenes MIPE)
// ============================================================================
// Lee TODAS las hojas del archivo "MIPE" (Asperjadores, Bomberos, Supervisores, Jefes).
// Publicar como Aplicación web: Ejecutar como "Yo", Acceso "Cualquier usuario".
// ============================================================================

const DRIVE_FOLDER_ID = '1LrtkMgzlxsTz9j_jX-bIATPK5CmF0DV7';
const DEFAULT_MIPE_ID = ''; // Opcional: pega aquí el ID del archivo MIPE si está fuera de la carpeta

function normMipe_(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .trim();
}

function getMipeSpreadsheet_(customId) {
  const id = String(customId || DEFAULT_MIPE_ID || '').trim();
  if (id) {
    return SpreadsheetApp.openById(id);
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && normMipe_(active.getName()).indexOf('mipe') !== -1) {
    return active;
  }
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (f.getMimeType() === MimeType.GOOGLE_SHEETS && normMipe_(f.getName()).indexOf('mipe') !== -1) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (err) {}
  const search = DriveApp.searchFiles("title contains 'MIPE' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  if (search.hasNext()) {
    return SpreadsheetApp.openById(search.next().getId());
  }
  throw new Error('No se encontró el archivo "MIPE" en Google Drive. Indica su ID o URL en la configuración.');
}

function readAllMipeSheets_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets();
  const result = [];
  for (let i = 0; i < sheets.length; i++) {
    const sh = sheets[i];
    const lastRow = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) continue;
    const raw = sh.getRange(1, 1, lastRow, lastCol).getValues();
    const rows = raw.map(function (row) {
      return row.map(function (cell) {
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, tz, 'dd/MM/yyyy');
        }
        return cell === null || cell === undefined ? '' : String(cell);
      });
    });
    result.push({
      sheetName: sh.getName(),
      rows: rows,
    });
  }
  return result;
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getMipe';
    const customId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : '';
    const ss = getMipeSpreadsheet_(customId);
    const sheetNames = ss.getSheets().map(function (s) { return s.getName(); });
    if (action === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        sheetNames: sheetNames,
      })).setMimeType(ContentService.MimeType.JSON);
    }
    const sheets = readAllMipeSheets_(ss);
    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName(),
      sheetNames: sheetNames,
      sheets: sheets,
      timestamp: new Date().toISOString(),
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      message: err.message || String(err),
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
