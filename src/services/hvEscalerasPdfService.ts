import jsPDF from 'jspdf';
import { EscaleraHojaVida } from '../types/alturas';
import { GeneratedPdfResult } from './brigadaPdfService';

const GREEN_HEADER: [number, number, number] = [0, 140, 86];
const BORDER_COLOR: [number, number, number] = [40, 40, 40];
const LABEL_COLOR: [number, number, number] = [20, 20, 20];
const VALUE_COLOR: [number, number, number] = [30, 41, 59];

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

function sanitizeEmpresaName(name?: string): string {
  const s = String(name || '').trim();
  if (/gesti[oó]n(?:es)?\s+y\s+representaciones\s+ch[ií]a/i.test(s)) return '';
  return s;
}

function formatDateDisplay(iso?: string): string {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s;
}

function fitImageInBox(
  doc: jsPDF,
  dataUrl: string | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  if (!dataUrl || !dataUrl.startsWith('data:image')) return;
  try {
    const format =
      dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg')
        ? 'JPEG'
        : 'PNG';
    const pad = 1.5;
    const props = doc.getImageProperties(dataUrl);
    const maxW = boxW - pad * 2;
    const maxH = boxH - pad * 2;
    const ratio = Math.min(maxW / props.width, maxH / props.height);
    const drawW = props.width * ratio;
    const drawH = props.height * ratio;
    const drawX = boxX + (boxW - drawW) / 2;
    const drawY = boxY + (boxH - drawH) / 2;
    doc.addImage(dataUrl, format, drawX, drawY, drawW, drawH);
  } catch {
    // Ignore corrupt image safely
  }
}

function drawSectionBar(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string
) {
  doc.setFillColor(...GREEN_HEADER);
  doc.rect(x, y, w, h, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(text, x + w / 2, y + h / 2 + 1.1, { align: 'center' });
  doc.setTextColor(...LABEL_COLOR);
}

function drawCellText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  options?: {
    bold?: boolean;
    fontSize?: number;
    align?: 'left' | 'center';
    color?: [number, number, number];
  }
) {
  const fontSize = options?.fontSize ?? 7.2;
  doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...(options?.color ?? LABEL_COLOR));

  const maxWidth = w - 2.6;
  const lines = doc.splitTextToSize(text || '', maxWidth) as string[];
  const visibleLines = lines.slice(0, Math.max(1, Math.floor(h / (fontSize * 0.45))));
  const lineHeight = fontSize * 0.42;
  const totalH = visibleLines.length * lineHeight;
  const startY = y + (h - totalH) / 2 + fontSize * 0.31;

  if (options?.align === 'center') {
    doc.text(visibleLines, x + w / 2, startY, { align: 'center', lineHeightFactor: 1.15 });
  } else {
    doc.text(visibleLines, x + 1.4, startY, { lineHeightFactor: 1.15 });
  }
}

export const hvEscalerasPdfService = {
  async generatePdf(hv: EscaleraHojaVida): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadMgLogoDataUrl();
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter',
    });

    const pageW = doc.internal.pageSize.getWidth(); // 215.9 mm
    const marginX = 16;
    const contentW = pageW - marginX * 2; // 183.9 mm
    let y = 12;

    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.28);

    // -------------------------------------------------------------
    // HEADER DOCUMENTAL (logo MG a la izquierda, sin GHT ni bloque de versión)
    // -------------------------------------------------------------
    const headerH = 19;
    const logoColW = 36;
    const titleColW = contentW - logoColW;

    doc.rect(marginX, y, logoColW, headerH);
    doc.rect(marginX + logoColW, y, titleColW, headerH);

    // MG Consultores logo preserving original style, color and aspect ratio
    fitImageInBox(doc, logoDataUrl || undefined, marginX, y, logoColW, headerH);

    // Title block
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(10, 41, 88);
    doc.text(
      'SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO',
      marginX + logoColW + titleColW / 2,
      y + 7.2,
      { align: 'center' }
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      'HOJA DE VIDA DE ESCALERAS DE EXTENSIÓN',
      marginX + logoColW + titleColW / 2,
      y + 13.5,
      { align: 'center' }
    );

    y += headerH + 4;

    // -------------------------------------------------------------
    // 1. REGISTRO FOTOGRÁFICO
    // -------------------------------------------------------------
    const sectionBarH = 5.5;
    drawSectionBar(doc, marginX, y, contentW, sectionBarH, '1    REGISTRO FOTOGRÁFICO');
    y += sectionBarH;

    const photoAreaH = 74;
    const leftPhotoW = contentW * 0.71;
    const rightPhotoW = contentW - leftPhotoW;
    const halfPhotoH = photoAreaH / 2;

    doc.rect(marginX, y, leftPhotoW, halfPhotoH);
    doc.rect(marginX, y + halfPhotoH, leftPhotoW, halfPhotoH);
    doc.rect(marginX + leftPhotoW, y, rightPhotoW, photoAreaH);

    fitImageInBox(doc, hv.foto1, marginX, y, leftPhotoW, halfPhotoH);
    fitImageInBox(doc, hv.foto2, marginX, y + halfPhotoH, leftPhotoW, halfPhotoH);
    fitImageInBox(doc, hv.foto3, marginX + leftPhotoW, y, rightPhotoW, photoAreaH);

    if (!hv.foto1) {
      drawCellText(doc, 'Fotografía 1 (vista general)', marginX, y, leftPhotoW, halfPhotoH, {
        fontSize: 7,
        align: 'center',
        color: [148, 163, 184],
      });
    }
    if (!hv.foto2) {
      drawCellText(doc, 'Fotografía 2 (etiqueta / serie)', marginX, y + halfPhotoH, leftPhotoW, halfPhotoH, {
        fontSize: 7,
        align: 'center',
        color: [148, 163, 184],
      });
    }
    if (!hv.foto3) {
      drawCellText(doc, 'Fotografía 3 (detalle)', marginX + leftPhotoW, y, rightPhotoW, photoAreaH, {
        fontSize: 7,
        align: 'center',
        color: [148, 163, 184],
      });
    }

    y += photoAreaH;

    // -------------------------------------------------------------
    // 2. UBICACIÓN
    // -------------------------------------------------------------
    drawSectionBar(doc, marginX, y, contentW, sectionBarH, '2    UBICACIÓN');
    y += sectionBarH;

    const uLabelW = 55;
    const uValW = contentW - uLabelW;
    const rowH = 6.2;

    const ubicacionRows: Array<[string, string]> = [
      ['NOMBRE EMPRESA', sanitizeEmpresaName(hv.nombreEmpresa)],
      ['CENTRO DE TRABAJO', hv.centroTrabajo],
      ['UBICACIÓN FÍSICA', hv.ubicacionFisica],
    ];

    ubicacionRows.forEach(([label, value]) => {
      doc.rect(marginX, y, uLabelW, rowH);
      doc.rect(marginX + uLabelW, y, uValW, rowH);
      drawCellText(doc, label, marginX, y, uLabelW, rowH, { fontSize: 7.2 });
      drawCellText(doc, value, marginX + uLabelW, y, uValW, rowH, {
        fontSize: 7.5,
        color: VALUE_COLOR,
      });
      y += rowH;
    });

    // -------------------------------------------------------------
    // 3. DATOS GENERALES DEL EQUIPO
    // -------------------------------------------------------------
    drawSectionBar(
      doc,
      marginX,
      y,
      contentW,
      sectionBarH,
      '3    DATOS GENERALES DEL EQUIPO'
    );
    y += sectionBarH;

    const c1W = 46;
    const c2W = 46;
    const c3W = 42;
    const c4W = contentW - c1W - c2W - c3W;

    const topPairs: Array<[string, string, string, string, number]> = [
      ['IDENTIFICADOR', hv.identificador, 'NORMATIVA QUE\nCUMPLE', hv.normativaCumple, 8.2],
      ['FAMILIA DE EQUIPO', hv.familiaEquipo, 'TAMAÑO DE LA\nESCALERA', hv.tamanoEscalera, 8.2],
      ['TIPO', hv.tipo, 'ALTURA MÁXIMO DE\nTRABAJO', hv.alturaMaximoTrabajo, 8.2],
    ];

    topPairs.forEach(([l1, v1, l2, v2, h]) => {
      doc.rect(marginX, y, c1W, h);
      doc.rect(marginX + c1W, y, c2W, h);
      doc.rect(marginX + c1W + c2W, y, c3W, h);
      doc.rect(marginX + c1W + c2W + c3W, y, c4W, h);
      drawCellText(doc, l1, marginX, y, c1W, h, { fontSize: 7 });
      drawCellText(doc, v1, marginX + c1W, y, c2W, h, { fontSize: 7.5, color: VALUE_COLOR });
      drawCellText(doc, l2, marginX + c1W + c2W, y, c3W, h, { fontSize: 6.8 });
      drawCellText(doc, v2, marginX + c1W + c2W + c3W, y, c4W, h, { fontSize: 7.5, color: VALUE_COLOR });
      y += h;
    });

    // Características (full width row)
    const carH = 8.5;
    doc.rect(marginX, y, c1W, carH);
    doc.rect(marginX + c1W, y, contentW - c1W, carH);
    drawCellText(doc, 'CARACTERÍSTICAS', marginX, y, c1W, carH, { fontSize: 7 });
    drawCellText(doc, hv.caracteristicas, marginX + c1W, y, contentW - c1W, carH, {
      fontSize: 7.2,
      color: VALUE_COLOR,
    });
    y += carH;

    const bottomPairs: Array<[string, string, string, string, number]> = [
      ['CAPACIDAD DE CARGA', hv.capacidadCarga, 'NIVEL MÁXIMO PARA\nPARARSE', hv.nivelMaximoPararse, 8],
      ['MARCA', hv.marca, 'LONGITUD TOTAL DE\nSECCIONES', hv.longitudTotalSecciones, 8],
      ['MODELO/REFERENCIA', hv.modeloReferencia, 'FECHA DE\nFABRICACIÓN', formatDateDisplay(hv.fechaFabricacion), 8],
      ['LOTE', hv.lote, 'FECHA DE COMPRA', formatDateDisplay(hv.fechaCompra), 6.2],
      ['SERIE', hv.serie, 'FECHA PRIMER USO', formatDateDisplay(hv.fechaPrimerUso), 6.2],
    ];

    bottomPairs.forEach(([l1, v1, l2, v2, h]) => {
      doc.rect(marginX, y, c1W, h);
      doc.rect(marginX + c1W, y, c2W, h);
      doc.rect(marginX + c1W + c2W, y, c3W, h);
      doc.rect(marginX + c1W + c2W + c3W, y, c4W, h);
      drawCellText(doc, l1, marginX, y, c1W, h, { fontSize: 7 });
      drawCellText(doc, v1, marginX + c1W, y, c2W, h, { fontSize: 7.4, color: VALUE_COLOR });
      drawCellText(doc, l2, marginX + c1W + c2W, y, c3W, h, { fontSize: 6.8 });
      drawCellText(doc, v2, marginX + c1W + c2W + c3W, y, c4W, h, { fontSize: 7.4, color: VALUE_COLOR });
      y += h;
    });

    // -------------------------------------------------------------
    // 4. PERSONAL ENCARGADO
    // -------------------------------------------------------------
    drawSectionBar(doc, marginX, y, contentW, sectionBarH, '4    PERSONAL ENCARGADO');
    y += sectionBarH;

    doc.rect(marginX, y, uLabelW, rowH);
    doc.rect(marginX + uLabelW, y, uValW, rowH);
    drawCellText(doc, 'RESPONSABLE DEL ELEMENTO', marginX, y, uLabelW, rowH, { fontSize: 7 });
    drawCellText(doc, hv.responsableElemento, marginX + uLabelW, y, uValW, rowH, {
      fontSize: 7.5,
      color: VALUE_COLOR,
    });
    y += rowH;

    const pAreaLabelW = 24;
    const pCargoValW = 46;
    const pAreaValW = contentW - uLabelW - pCargoValW - pAreaLabelW;

    doc.rect(marginX, y, uLabelW, rowH);
    doc.rect(marginX + uLabelW, y, pCargoValW, rowH);
    doc.rect(marginX + uLabelW + pCargoValW, y, pAreaLabelW, rowH);
    doc.rect(marginX + uLabelW + pCargoValW + pAreaLabelW, y, pAreaValW, rowH);
    drawCellText(doc, 'CARGO DE LA PERSONA', marginX, y, uLabelW, rowH, { fontSize: 7 });
    drawCellText(doc, hv.cargoPersona, marginX + uLabelW, y, pCargoValW, rowH, {
      fontSize: 7.3,
      color: VALUE_COLOR,
    });
    drawCellText(doc, 'ÁREA', marginX + uLabelW + pCargoValW, y, pAreaLabelW, rowH, { fontSize: 7 });
    drawCellText(doc, hv.area, marginX + uLabelW + pCargoValW + pAreaLabelW, y, pAreaValW, rowH, {
      fontSize: 7.3,
      color: VALUE_COLOR,
    });
    y += rowH + 4;

    // -------------------------------------------------------------
    // 5. FECHA ULTIMA INSPECCIÓN
    // -------------------------------------------------------------
    drawSectionBar(
      doc,
      marginX,
      y,
      contentW,
      sectionBarH,
      '5    FECHA ULTIMA INSPECCIÓN'
    );
    y += sectionBarH;

    const colFechaW = contentW * 0.31;
    const colEstadoW = contentW * 0.32;
    const colPersonaW = contentW - colFechaW - colEstadoW;
    const thH = 9.5;

    doc.rect(marginX, y, colFechaW, thH);
    doc.rect(marginX + colFechaW, y, colEstadoW, thH);
    doc.rect(marginX + colFechaW + colEstadoW, y, colPersonaW, thH);
    drawCellText(doc, 'FECHA', marginX, y, colFechaW, thH, {
      bold: true,
      fontSize: 8.5,
      align: 'center',
    });
    drawCellText(doc, 'ESTADO\n(APTO / NO APTO)', marginX + colFechaW, y, colEstadoW, thH, {
      bold: true,
      fontSize: 8.2,
      align: 'center',
    });
    drawCellText(doc, 'PERSONA COMPETENTE', marginX + colFechaW + colEstadoW, y, colPersonaW, thH, {
      bold: true,
      fontSize: 8.5,
      align: 'center',
    });
    y += thH;

    const inspections = (hv.inspecciones || []).filter(
      (i) => i.fecha || i.estado || i.personaCompetente
    );
    const rowsToDraw = inspections.length > 0 ? inspections.slice(0, 6) : [null];
    const inspRowH = 10;

    rowsToDraw.forEach((insp) => {
      if (y + inspRowH > doc.internal.pageSize.getHeight() - 12) {
        doc.addPage();
        y = 14;
      }
      doc.rect(marginX, y, colFechaW, inspRowH);
      doc.rect(marginX + colFechaW, y, colEstadoW, inspRowH);
      doc.rect(marginX + colFechaW + colEstadoW, y, colPersonaW, inspRowH);
      if (insp) {
        drawCellText(doc, formatDateDisplay(insp.fecha), marginX, y, colFechaW, inspRowH, {
          fontSize: 8,
          align: 'center',
          color: VALUE_COLOR,
        });
        const estadoLabel =
          insp.estado === 'APTO'
            ? 'APTO'
            : insp.estado === 'NO_APTO'
            ? 'NO APTO'
            : '';
        const estadoColor: [number, number, number] =
          insp.estado === 'APTO'
            ? [21, 128, 61]
            : insp.estado === 'NO_APTO'
            ? [185, 28, 28]
            : VALUE_COLOR;
        drawCellText(doc, estadoLabel, marginX + colFechaW, y, colEstadoW, inspRowH, {
          bold: Boolean(estadoLabel),
          fontSize: 8.2,
          align: 'center',
          color: estadoColor,
        });
        drawCellText(doc, insp.personaCompetente, marginX + colFechaW + colEstadoW, y, colPersonaW, inspRowH, {
          fontSize: 7.8,
          align: 'center',
          color: VALUE_COLOR,
        });
      }
      y += inspRowH;
    });

    const safeCode = (hv.identificador || 'ESCALERA')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const fileName = `HV_Escalera_${safeCode}.pdf`;
    const title = `Hoja de Vida de Escalera — ${hv.identificador || 'Sin identificador'}`;

    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    return {
      fileName,
      title,
      blob,
      blobUrl,
      save: () => doc.save(fileName),
    };
  },
};
