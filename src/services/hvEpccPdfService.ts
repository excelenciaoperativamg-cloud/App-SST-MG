import jsPDF from 'jspdf';
import {
  ARNES_CRITERIOS_INSPECCION,
  ARNES_NORMAS_FABRICACION,
  ESLINGA_CRITERIOS_INSPECCION,
  ESLINGA_NORMAS_FABRICACION,
  EpccHojaVidaRecord,
} from '../types/alturas';
import { GeneratedPdfResult } from './brigadaPdfService';

const GREEN_PRIMARY: [number, number, number] = [0, 140, 86];
const GREEN_DARK: [number, number, number] = [17, 94, 63];
const NAVY_DARK: [number, number, number] = [10, 41, 88];
const BORDER_COLOR: [number, number, number] = [100, 116, 139];
const LABEL_BG: [number, number, number] = [241, 245, 249];
const TEXT_DARK: [number, number, number] = [15, 23, 42];
const TEXT_MUTED: [number, number, number] = [71, 85, 105];

const MG_LOGO_URL = '/assets/aistudio/logo_639f00ab.png';
let cachedMgLogoDataUrl: string | null = null;

async function loadMgLogoDataUrl(): Promise<string | null> {
  if (cachedMgLogoDataUrl) return cachedMgLogoDataUrl;
  try {
    const resp = await fetch(MG_LOGO_URL);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) cachedMgLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function formatDateDisplay(iso?: string): string {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s || '';
}

function fitImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  pad = 1.4
) {
  if (!dataUrl || !dataUrl.startsWith('data:image')) return;
  try {
    const format =
      dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')
        ? 'JPEG'
        : 'PNG';
    const props = doc.getImageProperties(dataUrl);
    const maxW = Math.max(1, boxW - pad * 2);
    const maxH = Math.max(1, boxH - pad * 2);
    const ratio = Math.min(maxW / props.width, maxH / props.height);
    const w = props.width * ratio;
    const h = props.height * ratio;
    doc.addImage(dataUrl, format, boxX + (boxW - w) / 2, boxY + (boxH - h) / 2, w, h);
  } catch {
    // ignore corrupt image
  }
}

function drawHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  title: string,
  marginX: number,
  y: number,
  contentW: number
): number {
  const h = 19;
  const logoW = 34;
  const titleX = marginX + logoW;
  const titleW = contentW - logoW;

  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.28);
  doc.rect(marginX, y, logoW, h);
  doc.rect(titleX, y, titleW, h);

  // MG Consultores logo in top-left box preserving original color, style and aspect ratio
  fitImage(doc, logoDataUrl || undefined, marginX, y, logoW, h, 2);

  // Top subtitle strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY_DARK);
  doc.text(
    'SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO',
    titleX + titleW / 2,
    y + 5.2,
    { align: 'center' }
  );

  // Main title bar (no external company logo/name, no code/version/date block)
  doc.setFillColor(...GREEN_DARK);
  doc.rect(titleX, y + 7.2, titleW, 6.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(title, titleX + titleW / 2, y + 11.9, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.6);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(
    'Programa de Protección contra Caídas · Resolución 4272 de 2021 – Trabajo en Alturas',
    titleX + titleW / 2,
    y + 17.2,
    { align: 'center' }
  );

  return y + h + 3.5;
}

function drawSectionBar(
  doc: jsPDF,
  num: string,
  title: string,
  x: number,
  y: number,
  w: number
): number {
  const h = 6;
  doc.setFillColor(...GREEN_PRIMARY);
  doc.setDrawColor(...GREEN_DARK);
  doc.rect(x, y, w, h, 'FD');

  doc.setFillColor(...GREEN_DARK);
  doc.circle(x + 4, y + h / 2, 2.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  doc.text(num, x + 4, y + h / 2 + 0.9, { align: 'center' });

  doc.setFontSize(7.6);
  doc.text(title, x + 8.5, y + h / 2 + 1.1);
  return y + h;
}

function drawPairRow(
  doc: jsPDF,
  marginX: number,
  y: number,
  contentW: number,
  left: { label: string; value: string },
  right: { label: string; value: string },
  minH = 6.4
): number {
  const halfW = contentW / 2;
  const labelW = 34;
  const valW = halfW - labelW;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  const lLblLines = doc.splitTextToSize(left.label, labelW - 2.5) as string[];
  const rLblLines = doc.splitTextToSize(right.label, labelW - 2.5) as string[];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  const lValLines = doc.splitTextToSize(left.value || '—', valW - 2.5) as string[];
  const rValLines = doc.splitTextToSize(right.value || '—', valW - 2.5) as string[];

  const maxLines = Math.max(
    lLblLines.length,
    rLblLines.length,
    lValLines.length,
    rValLines.length
  );
  const h = Math.max(minH, maxLines * 2.9 + 2.2);

  const drawSide = (
    sx: number,
    lblLines: string[],
    valLines: string[]
  ) => {
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.2);
    doc.setFillColor(...LABEL_BG);
    doc.rect(sx, y, labelW, h, 'FD');
    doc.rect(sx + labelW, y, valW, h);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...TEXT_DARK);
    const lblY = y + h / 2 - ((lblLines.length - 1) * 2.5) / 2 + 0.9;
    doc.text(lblLines, sx + 1.4, lblY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...TEXT_DARK);
    const valY = y + h / 2 - ((valLines.length - 1) * 2.6) / 2 + 0.9;
    doc.text(valLines, sx + labelW + 1.5, valY);
  };

  drawSide(marginX, lLblLines, lValLines);
  drawSide(marginX + halfW, rLblLines, rValLines);
  return y + h;
}

function drawFullRow(
  doc: jsPDF,
  marginX: number,
  y: number,
  contentW: number,
  label: string,
  value: string,
  minH = 7.2
): number {
  const labelW = 34;
  const valW = contentW - labelW;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  const lblLines = doc.splitTextToSize(label, labelW - 2.5) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  const valLines = doc.splitTextToSize(value || '—', valW - 2.8) as string[];
  const h = Math.max(minH, Math.max(lblLines.length, valLines.length) * 2.9 + 2.4);

  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.2);
  doc.setFillColor(...LABEL_BG);
  doc.rect(marginX, y, labelW, h, 'FD');
  doc.rect(marginX + labelW, y, valW, h);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(...TEXT_DARK);
  const lblY = y + h / 2 - ((lblLines.length - 1) * 2.5) / 2 + 0.9;
  doc.text(lblLines, marginX + 1.4, lblY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  const valY = y + h / 2 - ((valLines.length - 1) * 2.6) / 2 + 0.9;
  doc.text(valLines, marginX + labelW + 1.5, valY);
  return y + h;
}

export const hvEpccPdfService = {
  async generatePdf(hv: EpccHojaVidaRecord): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadMgLogoDataUrl();
    const isArnes = hv.tipoEquipo === 'arnes';
    const docTitle = isArnes
      ? 'HOJA DE VIDA DE EPCC – ARNÉS DE CUERPO ENTERO'
      : 'HOJA DE VIDA DE EPCC – ESLINGA DE POSICIONAMIENTO';
    const normasList = isArnes
      ? ARNES_NORMAS_FABRICACION
      : ESLINGA_NORMAS_FABRICACION;
    const criteriosList = isArnes
      ? ARNES_CRITERIOS_INSPECCION
      : ESLINGA_CRITERIOS_INSPECCION;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 12;
    const contentW = pageW - marginX * 2;

    const addNewPage = () => {
      doc.addPage();
      return drawHeader(doc, logoDataUrl, docTitle, marginX, 10, contentW);
    };

    // ==================== PÁGINA 1 ====================
    let y = drawHeader(doc, logoDataUrl, docTitle, marginX, 10, contentW);

    // 1. IDENTIFICACIÓN DEL EQUIPO
    y = drawSectionBar(doc, '1', 'IDENTIFICACIÓN DEL EQUIPO', marginX, y, contentW);
    const certText = hv.certificadoConformidad
      ? `${hv.certificadoConformidad === 'SI' ? 'Sí' : 'No'}${
          hv.certificadoDetalle ? ` – ${hv.certificadoDetalle}` : ''
        }`
      : '—';
    const fichaText = hv.fichaTecnicaManual
      ? `${hv.fichaTecnicaManual === 'SI' ? 'Sí' : 'No'}${
          hv.fichaTecnicaDetalle ? ` (${hv.fichaTecnicaDetalle})` : ''
        }`
      : '—';

    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Empresa', value: hv.empresa },
      { label: 'Centro de trabajo', value: hv.centroTrabajo || hv.sedeId }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Tipo de EPCC', value: hv.tipoEpcc },
      { label: 'Código interno del equipo', value: hv.codigoInterno }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Marca / Fabricante', value: hv.marcaFabricante },
      { label: 'Referencia / Modelo', value: hv.referenciaModelo }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Descripción comercial', value: hv.descripcionComercial },
      { label: isArnes ? 'Talla' : 'Longitud (Size)', value: hv.tallaOLongitud }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Lote (Batch)', value: hv.lote },
      { label: 'No. de serie', value: hv.noSerie }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Fecha de fabricación', value: formatDateDisplay(hv.fechaFabricacion) },
      { label: 'Cantidad', value: hv.cantidad }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Proveedor', value: hv.proveedor },
      { label: 'Factura / Remisión No.', value: hv.facturaRemision }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Fecha de adquisición', value: formatDateDisplay(hv.fechaAdquisicion) },
      { label: 'Fecha de puesta en servicio', value: formatDateDisplay(hv.fechaPuestaServicio) }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Vida útil (según fabricante)', value: hv.vidaUtil },
      { label: 'Fecha estimada de retiro', value: formatDateDisplay(hv.fechaEstimadaRetiro) }
    );
    y = drawPairRow(
      doc,
      marginX,
      y,
      contentW,
      { label: 'Certificado de conformidad', value: certText },
      { label: 'Ficha técnica / manual', value: fichaText }
    );

    // 2. REGISTRO FOTOGRÁFICO
    y += 3.5;
    y = drawSectionBar(doc, '2', 'REGISTRO FOTOGRÁFICO', marginX, y, contentW);
    const photoBoxH = 54;
    const halfW = contentW / 2;
    doc.setDrawColor(...BORDER_COLOR);
    doc.rect(marginX, y, halfW, photoBoxH);
    doc.rect(marginX + halfW, y, halfW, photoBoxH);
    fitImage(doc, hv.fotoEquipo, marginX, y, halfW, photoBoxH - 7, 2);
    fitImage(doc, hv.fotoEtiqueta, marginX + halfW, y, halfW, photoBoxH - 7, 2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      isArnes
        ? 'Vista frontal y posterior del arnés'
        : 'Imagen de referencia de la eslinga',
      marginX + halfW / 2,
      y + photoBoxH - 2.5,
      { align: 'center' }
    );
    doc.text(
      'Etiqueta de identificación del fabricante',
      marginX + halfW + halfW / 2,
      y + photoBoxH - 2.5,
      { align: 'center' }
    );
    y += photoBoxH;

    // 3. CARACTERÍSTICAS TÉCNICAS
    y += 3.5;
    y = drawSectionBar(
      doc,
      '3',
      'CARACTERÍSTICAS TÉCNICAS (FICHA TÉCNICA DEL FABRICANTE)',
      marginX,
      y,
      contentW
    );
    if (isArnes) {
      y = drawFullRow(doc, marginX, y, contentW, 'Tipo de arnés', hv.tipoArnes || '');
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Argolla dorsal (1)', value: hv.argollaDorsal || '' },
        { label: 'Argolla esternal (1)', value: hv.argollaEsternal || '' }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Argollas de cadera (2)', value: hv.argollasCadera || '' },
        { label: 'Capacidad de carga', value: hv.capacidadCarga }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Reata', value: hv.reata },
        { label: 'Argollas en "D"', value: hv.argollasD || '' }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Hebillas de conexión y ajuste', value: hv.hebillasConexion || '' },
        { label: 'Costuras', value: hv.costuras }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Indicador de impacto', value: hv.indicadorImpacto || '' },
        { label: 'Talla / ajuste', value: hv.tallaAjuste || '' }
      );
    } else {
      y = drawFullRow(doc, marginX, y, contentW, 'Tipo de eslinga', hv.tipoEslinga || '');
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Función', value: hv.funcion || '' },
        { label: 'Conexión al arnés', value: hv.conexionArnes || '' }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Longitud', value: hv.longitudTecnica || hv.tallaOLongitud },
        { label: 'Capacidad de carga', value: hv.capacidadCarga }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Reata', value: hv.reata },
        { label: 'Ganchos (2)', value: hv.ganchos || '' }
      );
      y = drawPairRow(
        doc,
        marginX,
        y,
        contentW,
        { label: 'Hebilla de ajuste', value: hv.hebillaAjuste || '' },
        { label: 'Costuras', value: hv.costuras }
      );
    }

    const normasText = normasList
      .map((n) => `${(hv.normasFabricacion || []).includes(n) ? '[X]' : '[ ]'} ${n}`)
      .join('   ');
    y = drawFullRow(doc, marginX, y, contentW, 'Norma de fabricación', normasText, 7.2);
    y = drawFullRow(
      doc,
      marginX,
      y,
      contentW,
      isArnes ? 'Uso previsto' : 'Restricción de uso',
      (isArnes ? hv.usoPrevisto : hv.restriccionUso) || '',
      8
    );

    // ==================== PÁGINA 2 ====================
    y = addNewPage();
    y = drawSectionBar(doc, '4', 'COMPONENTES Y CRITERIOS DE INSPECCIÓN', marginX, y, contentW);

    const compW = 46;
    const aspW = contentW - compW;
    doc.setFillColor(...LABEL_BG);
    doc.setDrawColor(...BORDER_COLOR);
    doc.rect(marginX, y, compW, 6, 'FD');
    doc.rect(marginX + compW, y, aspW, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...TEXT_DARK);
    doc.text('Componente', marginX + compW / 2, y + 4, { align: 'center' });
    doc.text('Aspectos a verificar (rechazo si hay cualquier defecto)', marginX + compW + aspW / 2, y + 4, {
      align: 'center',
    });
    y += 6;

    criteriosList.forEach((c) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      const lines = doc.splitTextToSize(c.aspecto, aspW - 3.5) as string[];
      const rh = Math.max(6.8, lines.length * 3.1 + 2.5);
      doc.rect(marginX, y, compW, rh);
      doc.rect(marginX + compW, y, aspW, rh);
      doc.setFont('helvetica', 'bold');
      doc.text(c.componente, marginX + 2, y + rh / 2 + 1);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, marginX + compW + 2, y + 3.8);
      y += rh;
    });

    y += 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...TEXT_MUTED);
    const freqText = isArnes
      ? 'Frecuencia: inspección pre-uso por el trabajador antes de cada jornada e inspección periódica por persona competente y/o avalada por el fabricante como mínimo una vez al año, conforme al programa de protección contra caídas (Res. 4272 de 2021). Todo equipo con defecto o que haya detenido una caída se retira y no puede reutilizarse.'
      : 'Frecuencia: inspección pre-uso por el trabajador antes de cada jornada e inspección periódica por persona competente y/o avalada por el fabricante como mínimo una vez al año, conforme al programa de protección contra caídas (Res. 4272 de 2021). Toda eslinga con defecto o que haya soportado una caída se retira y no puede reutilizarse.';
    const freqLines = doc.splitTextToSize(freqText, contentW) as string[];
    doc.text(freqLines, marginX, y + 2.2);
    y += freqLines.length * 2.8 + 4;

    // 5. REGISTRO DE INSPECCIONES PERIÓDICAS
    y = drawSectionBar(doc, '5', 'REGISTRO DE INSPECCIONES PERIÓDICAS', marginX, y, contentW);
    const iCols = [22, 11, 9, 9, contentW - 115, 34, 30];
    const iHeaders = ['Fecha', 'Tipo', 'C', 'NC', 'Hallazgos / acciones', 'Inspector (nombre)', 'Firma'];
    doc.setFillColor(...LABEL_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...TEXT_DARK);
    let cx = marginX;
    iHeaders.forEach((hText, i) => {
      doc.rect(cx, y, iCols[i], 6, 'FD');
      doc.text(hText, cx + iCols[i] / 2, y + 4, { align: 'center' });
      cx += iCols[i];
    });
    y += 6;

    const inspRows = [...(hv.inspeccionesPeriodicas || [])];
    while (inspRows.length < 8) {
      inspRows.push({
        id: `empty-i-${inspRows.length}`,
        fecha: '',
        tipo: '',
        resultado: '',
        hallazgos: '',
        inspector: '',
        firma: '',
      });
    }
    inspRows.forEach((row) => {
      const rh = 11;
      if (y + rh > pageH - 18) {
        y = addNewPage();
      }
      cx = marginX;
      const vals = [
        formatDateDisplay(row.fecha),
        row.tipo,
        row.resultado === 'C' ? 'X' : '',
        row.resultado === 'NC' ? 'X' : '',
        row.hallazgos,
        row.inspector,
        '',
      ];
      vals.forEach((v, i) => {
        doc.rect(cx, y, iCols[i], rh);
        if (i === 6 && row.firma) {
          fitImage(doc, row.firma, cx, y, iCols[i], rh, 1);
        } else if (v) {
          doc.setFont('helvetica', i === 2 || i === 3 ? 'bold' : 'normal');
          doc.setFontSize(i === 2 || i === 3 ? 7.5 : 6.4);
          if (i === 2) doc.setTextColor(0, 140, 86);
          else if (i === 3) doc.setTextColor(220, 38, 38);
          else doc.setTextColor(...TEXT_DARK);
          const lines = doc.splitTextToSize(v, iCols[i] - 2.4) as string[];
          if (i <= 3) {
            doc.text(lines.slice(0, 2), cx + iCols[i] / 2, y + rh / 2 + 0.9, { align: 'center' });
          } else {
            doc.text(lines.slice(0, 3), cx + 1.3, y + 3.6);
          }
        }
        cx += iCols[i];
      });
      y += rh;
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      'Tipo: P = Periódica · E = Extraordinaria (después de un evento o sospecha de daño) | C = Cumple · NC = No cumple',
      marginX,
      y + 3.6
    );

    // ==================== PÁGINA 3 ====================
    y = addNewPage();

    // 6. LIMPIEZA, MANTENIMIENTO Y ALMACENAMIENTO
    y = drawSectionBar(doc, '6', 'LIMPIEZA, MANTENIMIENTO Y ALMACENAMIENTO', marginX, y, contentW);
    const lCols = [22, 30, contentW - 116, 34, 30];
    const lHeaders = ['Fecha', 'Actividad', 'Descripción / producto utilizado', 'Responsable', 'Firma'];
    doc.setFillColor(...LABEL_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...TEXT_DARK);
    cx = marginX;
    lHeaders.forEach((hText, i) => {
      doc.rect(cx, y, lCols[i], 6, 'FD');
      doc.text(hText, cx + lCols[i] / 2, y + 4, { align: 'center' });
      cx += lCols[i];
    });
    y += 6;

    const limpRows = [...(hv.limpiezaMantenimiento || [])];
    while (limpRows.length < 4) {
      limpRows.push({
        id: `empty-l-${limpRows.length}`,
        fecha: '',
        actividad: '',
        descripcion: '',
        responsable: '',
        firma: '',
      });
    }
    limpRows.forEach((row) => {
      const rh = 13;
      cx = marginX;
      [
        formatDateDisplay(row.fecha),
        row.actividad,
        row.descripcion,
        row.responsable,
        '',
      ].forEach((v, i) => {
        doc.rect(cx, y, lCols[i], rh);
        if (i === 4 && row.firma) {
          fitImage(doc, row.firma, cx, y, lCols[i], rh, 1);
        } else if (v) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.4);
          doc.setTextColor(...TEXT_DARK);
          const lines = doc.splitTextToSize(v, lCols[i] - 2.4) as string[];
          doc.text(lines.slice(0, 4), cx + 1.3, y + 3.8);
        }
        cx += lCols[i];
      });
      y += rh;
    });

    y += 2.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      'Limpiar con agua tibia y jabón neutro; secar a la sombra lejos de fuentes de calor. Almacenar colgado, en lugar seco, ventilado, protegido del sol, químicos y objetos cortantes.',
      marginX,
      y + 1.8
    );
    y += 6.5;

    // 7. NOVEDADES, EVENTOS Y RETIRO DE SERVICIO
    y = drawSectionBar(doc, '7', 'NOVEDADES, EVENTOS Y RETIRO DE SERVICIO', marginX, y, contentW);
    const nCols = [22, 58, contentW - 134, 24, 30];
    const nHeaders = ['Fecha', 'Novedad / evento (caída detenida, daño, pérdida)', 'Acción tomada', 'Acta de baja No.', 'Responsable'];
    doc.setFillColor(...LABEL_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...TEXT_DARK);
    cx = marginX;
    nHeaders.forEach((hText, i) => {
      doc.rect(cx, y, nCols[i], 7, 'FD');
      const lines = doc.splitTextToSize(hText, nCols[i] - 2) as string[];
      doc.text(lines, cx + nCols[i] / 2, y + 3.2, { align: 'center' });
      cx += nCols[i];
    });
    y += 7;

    const novRows = [...(hv.novedadesEventos || [])];
    while (novRows.length < 4) {
      novRows.push({
        id: `empty-n-${novRows.length}`,
        fecha: '',
        novedad: '',
        accionTomada: '',
        actaBajaNo: '',
        responsable: '',
      });
    }
    novRows.forEach((row) => {
      const rh = 8.5;
      cx = marginX;
      [
        formatDateDisplay(row.fecha),
        row.novedad,
        row.accionTomada,
        row.actaBajaNo,
        row.responsable,
      ].forEach((v, i) => {
        doc.rect(cx, y, nCols[i], rh);
        if (v) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.4);
          doc.setTextColor(...TEXT_DARK);
          const lines = doc.splitTextToSize(v, nCols[i] - 2.4) as string[];
          doc.text(lines.slice(0, 2), cx + 1.3, y + 3.6);
        }
        cx += nCols[i];
      });
      y += rh;
    });

    y += 2;
    const estadoText = [
      `${hv.estadoActual === 'EN_SERVICIO' ? '[X]' : '[ ]'} En servicio`,
      `${hv.estadoActual === 'EN_CUARENTENA' ? '[X]' : '[ ]'} En cuarentena`,
      `${hv.estadoActual === 'RETIRADO' ? '[X]' : '[ ]'} Retirado / dado de baja`,
    ].join('     ');
    y = drawFullRow(doc, marginX, y, contentW, 'Estado actual del equipo', estadoText, 7.2);
    y = drawFullRow(doc, marginX, y, contentW, 'Observaciones', hv.observacionesRetiro || '', 11);

    // 8. CONTROL DE ELABORACIÓN Y APROBACIÓN
    y += 4;
    y = drawSectionBar(doc, '8', 'CONTROL DE ELABORACIÓN Y APROBACIÓN', marginX, y, contentW);
    const sigW = contentW / 3;
    const sigLabels = [
      { title: 'ELABORÓ', name: hv.elaboroNombre || '', cargo: hv.elaboroCargo || '' },
      { title: 'REVISÓ', name: hv.revisoNombre || '', cargo: hv.revisoCargo || '' },
      { title: 'APROBÓ', name: hv.aproboNombre || '', cargo: hv.aproboCargo || '' },
    ];
    doc.setFillColor(...LABEL_BG);
    sigLabels.forEach((s, i) => {
      const sx = marginX + i * sigW;
      doc.rect(sx, y, sigW, 5.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...TEXT_DARK);
      doc.text(s.title, sx + sigW / 2, y + 3.9, { align: 'center' });
    });
    y += 5.8;
    sigLabels.forEach((s, i) => {
      const sx = marginX + i * sigW;
      doc.rect(sx, y, sigW, 18);
      doc.line(sx + 6, y + 11.5, sx + sigW - 6, y + 11.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_DARK);
      doc.text(s.name || '—', sx + sigW / 2, y + 14.3, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(s.cargo || '', sx + sigW / 2, y + 16.9, { align: 'center' });
    });
    y += 18;

    // Control de cambios (si existen)
    if (hv.controlCambios && hv.controlCambios.length > 0) {
      y += 2;
      const cCols = [18, 24, contentW - 42];
      doc.setFillColor(...LABEL_BG);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(...TEXT_DARK);
      ['Versión', 'Fecha', 'Descripción del cambio'].forEach((hText, i) => {
        const sx = marginX + cCols.slice(0, i).reduce((a, b) => a + b, 0);
        doc.rect(sx, y, cCols[i], 5.5, 'FD');
        doc.text(hText, sx + cCols[i] / 2, y + 3.7, { align: 'center' });
      });
      y += 5.5;
      hv.controlCambios.forEach((chg) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        const lines = doc.splitTextToSize(chg.descripcion || '', cCols[2] - 2.4) as string[];
        const rh = Math.max(6, lines.length * 2.8 + 2);
        doc.rect(marginX, y, cCols[0], rh);
        doc.rect(marginX + cCols[0], y, cCols[1], rh);
        doc.rect(marginX + cCols[0] + cCols[1], y, cCols[2], rh);
        doc.text(chg.version || '', marginX + cCols[0] / 2, y + rh / 2 + 0.8, { align: 'center' });
        doc.text(formatDateDisplay(chg.fecha), marginX + cCols[0] + cCols[1] / 2, y + rh / 2 + 0.8, {
          align: 'center',
        });
        doc.text(lines, marginX + cCols[0] + cCols[1] + 1.4, y + 3.5);
        y += rh;
      });
    }

    // Footers
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `Hoja de Vida ${isArnes ? 'Arnés' : 'Eslinga'}${
          hv.codigoInterno ? ` · ${hv.codigoInterno}` : ''
        } · Página ${p} de ${totalPages}`,
        pageW / 2,
        pageH - 5,
        { align: 'center' }
      );
    }

    const prefix = isArnes ? 'HV_Arnes' : 'HV_Eslinga';
    const ref = (hv.codigoInterno || hv.noSerie || hv.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${prefix}_${ref}.pdf`;
    const pdfTitle = `${isArnes ? 'HV Arnés' : 'HV Eslinga'} ${hv.codigoInterno || ''}`.trim();
    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    return {
      fileName,
      title: pdfTitle,
      blob,
      blobUrl,
      save: () => doc.save(fileName),
    };
  },
};
