import jsPDF from 'jspdf';
import {
  EscaleraInspeccionFormato,
  INSPECCION_ESCALERA_ITEMS,
} from '../types/alturas';
import { GeneratedPdfResult } from './brigadaPdfService';

const GREEN_HEADER: [number, number, number] = [0, 158, 96];
const BORDER_COLOR: [number, number, number] = [30, 30, 30];
const TEXT_DARK: [number, number, number] = [15, 23, 42];
const TEXT_MUTED: [number, number, number] = [51, 65, 85];

const MG_LOGO_URL = '/assets/aistudio/logo_639f00ab.png';
const LADDER_EXT_URL = '/assets/alturas/escalera_extension.png';

const imgCache: Record<string, string> = {};

async function loadPublicImageAsDataUrl(url: string): Promise<string | null> {
  if (imgCache[url]) return imgCache[url];
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) imgCache[url] = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function formatDateDisplay(iso?: string): string {
  const s = String(iso || '').trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return s;
}

function fitImage(
  doc: jsPDF,
  dataUrl: string | null | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  pad = 1.2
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
    doc.addImage(
      dataUrl,
      format,
      boxX + (boxW - w) / 2,
      boxY + (boxH - h) / 2,
      w,
      h
    );
  } catch {
    // Ignore invalid image safely
  }
}

export const inspeccionEscaleraPdfService = {
  async generatePdf(
    record: EscaleraInspeccionFormato
  ): Promise<GeneratedPdfResult> {
    const [logoDataUrl, ladderDataUrl] = await Promise.all([
      loadPublicImageAsDataUrl(MG_LOGO_URL),
      loadPublicImageAsDataUrl(LADDER_EXT_URL),
    ]);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter',
    });

    const pageW = doc.internal.pageSize.getWidth(); // 215.9 mm
    const marginX = 11;
    const contentW = pageW - marginX * 2; // 193.9 mm
    let y = 10;

    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);

    // -------------------------------------------------------------
    // HEADER DOCUMENTAL
    // -------------------------------------------------------------
    const headerH = 18;
    const logoW = 34;
    const metaW = 32;
    const titleW = contentW - logoW - metaW;

    doc.rect(marginX, y, logoW, headerH);
    doc.rect(marginX + logoW, y, titleW, headerH);
    doc.rect(marginX + logoW + titleW, y, metaW, headerH);

    fitImage(doc, logoDataUrl, marginX, y, logoW, headerH, 2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      'SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO',
      marginX + logoW + 3,
      y + 7.2
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      'FORMATO DE INSPECCIÓN DE ESCALERA DE EXTENSIÓN DIELÉCTRICA',
      marginX + logoW + 3,
      y + 12.8
    );

    const metaRowH = headerH / 3;
    doc.line(marginX + logoW + titleW, y + metaRowH, marginX + contentW, y + metaRowH);
    doc.line(marginX + logoW + titleW, y + metaRowH * 2, marginX + contentW, y + metaRowH * 2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(record.versionDocumento || 'Versión 1', marginX + logoW + titleW + metaW / 2, y + 4.1, { align: 'center' });
    doc.text(record.fechaDocumento || 'jun-23', marginX + logoW + titleW + metaW / 2, y + metaRowH + 4.1, { align: 'center' });
    doc.text('Página 1 de 1', marginX + logoW + titleW + metaW / 2, y + metaRowH * 2 + 4.1, { align: 'center' });

    y += headerH + 2.5;

    // -------------------------------------------------------------
    // METADATOS DE INSPECCIÓN
    // -------------------------------------------------------------
    const colAreaW = 46;
    const colRespW = 72;
    const colCargoW = 36;
    const colFirmaW = contentW - colAreaW - colRespW - colCargoW;

    // Labels row
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, y, colAreaW, 5.2, 'FD');
    doc.rect(marginX + colAreaW, y, colRespW, 5.2, 'FD');
    doc.rect(marginX + colAreaW + colRespW, y, colCargoW, 5.2, 'FD');
    doc.rect(marginX + colAreaW + colRespW + colCargoW, y, colFirmaW, 5.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.text('ÁREA', marginX + colAreaW / 2, y + 3.6, { align: 'center' });
    doc.text('NOMBRE DEL RESPONSABLE DE LA INSPECCIÓN', marginX + colAreaW + colRespW / 2, y + 3.6, { align: 'center' });
    doc.text('CARGO', marginX + colAreaW + colRespW + colCargoW / 2, y + 3.6, { align: 'center' });
    doc.text('FIRMA', marginX + colAreaW + colRespW + colCargoW + colFirmaW / 2, y + 3.6, { align: 'center' });
    y += 5.2;

    // Values row
    const valRowH = 10.5;
    doc.rect(marginX, y, colAreaW, valRowH);
    doc.rect(marginX + colAreaW, y, colRespW, valRowH);
    doc.rect(marginX + colAreaW + colRespW, y, colCargoW, valRowH);
    doc.rect(marginX + colAreaW + colRespW + colCargoW, y, colFirmaW, valRowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(record.area || '', marginX + colAreaW / 2, y + 6.3, { align: 'center', maxWidth: colAreaW - 3 });
    doc.text(record.responsableNombre || '', marginX + colAreaW + colRespW / 2, y + 6.3, { align: 'center', maxWidth: colRespW - 3 });
    doc.text(record.cargo || '', marginX + colAreaW + colRespW + colCargoW / 2, y + 6.3, { align: 'center', maxWidth: colCargoW - 3 });
    fitImage(doc, record.firma, marginX + colAreaW + colRespW + colCargoW, y, colFirmaW, valRowH, 1.2);
    y += valRowH;

    // Fecha de inspección row
    doc.rect(marginX, y, colAreaW, 5.6);
    doc.rect(marginX + colAreaW, y, contentW - colAreaW, 5.6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('FECHA DE INSPECCIÓN', marginX + colAreaW / 2, y + 3.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.text(formatDateDisplay(record.fechaInspeccion), marginX + colAreaW + 3, y + 3.8);
    y += 5.6;

    // Reminder line
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('Recuerde: ', marginX + 1.5, y + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.text(
      'Verifique todos los componentes de la escalera, esto podría salvaguardar su vida; notifique al coordinador si identifica o tiene alguna duda durante la inspección.',
      marginX + 13.5,
      y + 3.8
    );
    y += 5.5;

    // -------------------------------------------------------------
    // TABLA PRINCIPAL DE INSPECCIÓN
    // -------------------------------------------------------------
    const colEquipoW = 31;
    const colPartesW = 8;
    const colAspectosW = 79;
    const colEvalUnitW = 7.8; // SI, NO, N/A
    const colEvalW = colEvalUnitW * 3;
    const colObsW = contentW - colEquipoW - colPartesW - colAspectosW - colEvalW;

    const headH1 = 4.6;
    const headH2 = 4.4;
    const headTotalH = headH1 + headH2;

    doc.setFillColor(...GREEN_HEADER);
    doc.rect(marginX, y, colEquipoW, headTotalH, 'FD');
    doc.rect(marginX + colEquipoW, y, colPartesW, headTotalH, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW, y, colAspectosW, headTotalH, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW + colAspectosW, y, colEvalW, headH1, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW + colAspectosW, y + headH1, colEvalUnitW, headH2, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW + colAspectosW + colEvalUnitW, y + headH1, colEvalUnitW, headH2, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW + colAspectosW + colEvalUnitW * 2, y + headH1, colEvalUnitW, headH2, 'FD');
    doc.rect(marginX + colEquipoW + colPartesW + colAspectosW + colEvalW, y, colObsW, headTotalH, 'FD');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('EQUIPO', marginX + colEquipoW / 2, y + headTotalH / 2 + 1, { align: 'center' });
    doc.text('PARTES', marginX + colEquipoW + colPartesW / 2, y + headTotalH / 2 + 1, { align: 'center' });
    doc.text('ASPECTOS A INSPECCIONAR', marginX + colEquipoW + colPartesW + colAspectosW / 2, y + headTotalH / 2 + 1, { align: 'center' });
    doc.text('EVALUACIÓN', marginX + colEquipoW + colPartesW + colAspectosW + colEvalW / 2, y + headH1 / 2 + 1, { align: 'center' });
    doc.text('SI', marginX + colEquipoW + colPartesW + colAspectosW + colEvalUnitW * 0.5, y + headH1 + headH2 / 2 + 1, { align: 'center' });
    doc.text('NO', marginX + colEquipoW + colPartesW + colAspectosW + colEvalUnitW * 1.5, y + headH1 + headH2 / 2 + 1, { align: 'center' });
    doc.text('N/A', marginX + colEquipoW + colPartesW + colAspectosW + colEvalUnitW * 2.5, y + headH1 + headH2 / 2 + 1, { align: 'center' });
    doc.text('ESPECIFIQUE, DESCRIBA OBSERVACIONES', marginX + colEquipoW + colPartesW + colAspectosW + colEvalW + colObsW / 2, y + headTotalH / 2 + 1, { align: 'center' });

    y += headTotalH;
    const tableStartY = y;
    doc.setTextColor(...TEXT_DARK);

    // Precompute row heights so table fits comfortably on 1 letter page
    const rowData = INSPECCION_ESCALERA_ITEMS.map((item) => {
      const fullText = item.detalle
        ? `${item.aspecto}\n${item.detalle}`
        : item.aspecto;
      const lines = doc.splitTextToSize(fullText, colAspectosW - 2.6) as string[];
      const resp = record.items?.[item.id] || { respuesta: '', observaciones: '' };
      const obsLines = doc.splitTextToSize(resp.observaciones || '', colObsW - 2.6) as string[];
      const lineCount = Math.max(lines.length, obsLines.length, 2);
      const h = Math.max(10.5, lineCount * 2.95 + 2.8);
      return { item, lines, obsLines, resp, h };
    });

    const totalRowsH = rowData.reduce((sum, r) => sum + r.h, 0);

    // Left merged EQUIPO column
    doc.rect(marginX, tableStartY, colEquipoW, totalRowsH);
    const metaBoxH = 34;
    const imgBoxH = Math.max(30, totalRowsH - metaBoxH);

    // Rotated label strip inside left column
    doc.saveGraphicsState?.();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text('ESCALERA DE EXTENSIÓN', marginX + 4.3, tableStartY + imgBoxH / 2 + 14, {
      angle: 90,
    });
    doc.restoreGraphicsState?.();

    // Ladder photo
    fitImage(doc, ladderDataUrl, marginX + 5.8, tableStartY + 1, colEquipoW - 6.8, imgBoxH - 2, 1.5);

    // MARCA / SERIAL / FECHA DE FABRICACIÓN boxes at bottom of EQUIPO column
    const metaYStart = tableStartY + imgBoxH;
    const mH = metaBoxH / 3;
    const metaFields: Array<[string, string]> = [
      ['MARCA:', record.marca || ''],
      ['SERIAL:', record.serial || ''],
      ['FECHA DE FABRICACIÓN:', formatDateDisplay(record.fechaFabricacion)],
    ];
    metaFields.forEach(([lbl, val], idx) => {
      const my = metaYStart + idx * mH;
      doc.line(marginX, my, marginX + colEquipoW, my);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.setTextColor(...TEXT_DARK);
      doc.text(lbl, marginX + 1.4, my + 3.4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(val, marginX + 1.4, my + 7.4, { maxWidth: colEquipoW - 2.6 });
    });

    // Left merged PARTES column ("COMPONENTES")
    doc.setTextColor(...TEXT_DARK);
    doc.rect(marginX + colEquipoW, tableStartY, colPartesW, totalRowsH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(
      'COMPONENTES',
      marginX + colEquipoW + colPartesW / 2 + 1.2,
      tableStartY + totalRowsH / 2 + 10,
      { angle: 90 }
    );

    // Draw each evaluation row
    let rowY = tableStartY;
    rowData.forEach(({ lines, obsLines, resp, h }) => {
      const xAsp = marginX + colEquipoW + colPartesW;
      const xEval = xAsp + colAspectosW;
      const xObs = xEval + colEvalW;

      doc.rect(xAsp, rowY, colAspectosW, h);
      doc.rect(xEval, rowY, colEvalUnitW, h);
      doc.rect(xEval + colEvalUnitW, rowY, colEvalUnitW, h);
      doc.rect(xEval + colEvalUnitW * 2, rowY, colEvalUnitW, h);
      doc.rect(xObs, rowY, colObsW, h);

      // Aspect text
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.15);
      doc.setTextColor(...TEXT_DARK);
      const tH = lines.length * 2.55;
      doc.text(lines, xAsp + 1.3, rowY + (h - tH) / 2 + 2.0, {
        lineHeightFactor: 1.15,
      });

      // X mark for SI / NO / N/A
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      if (resp.respuesta === 'SI') {
        doc.setTextColor(21, 128, 61);
        doc.text('X', xEval + colEvalUnitW * 0.5, rowY + h / 2 + 1.2, { align: 'center' });
      } else if (resp.respuesta === 'NO') {
        doc.setTextColor(185, 28, 28);
        doc.text('X', xEval + colEvalUnitW * 1.5, rowY + h / 2 + 1.2, { align: 'center' });
      } else if (resp.respuesta === 'NA') {
        doc.setTextColor(71, 85, 105);
        doc.text('X', xEval + colEvalUnitW * 2.5, rowY + h / 2 + 1.2, { align: 'center' });
      }

      // Observations
      if (obsLines.length > 0 && obsLines[0]) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(...TEXT_MUTED);
        const oH = obsLines.length * 2.55;
        doc.text(obsLines, xObs + 1.3, rowY + (h - oH) / 2 + 2.0, {
          lineHeightFactor: 1.15,
        });
      }

      rowY += h;
    });

    y = tableStartY + totalRowsH + 2.5;

    // -------------------------------------------------------------
    // RESULTADO FINAL (ÓPTIMAS CONDICIONES SI / NO)
    // -------------------------------------------------------------
    if (y + 30 > doc.internal.pageSize.getHeight() - 8) {
      doc.addPage();
      y = 14;
    }

    const qW = 122;
    const optW = 14;
    doc.rect(marginX + 6, y, qW, 7.2);
    doc.rect(marginX + 6 + qW, y, optW, 7.2);
    doc.rect(marginX + 6 + qW + optW, y, optW, 7.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      'MECANISMO DE ACCESO EN ÓPTIMAS CONDICIONES PARA CONTINUAR EN USO',
      marginX + 8.5,
      y + 4.7
    );

    if (record.enOptimasCondiciones === 'SI') {
      doc.setFillColor(220, 252, 231);
      doc.rect(marginX + 6 + qW, y, optW, 7.2, 'FD');
      doc.setTextColor(21, 128, 61);
    } else {
      doc.setTextColor(...TEXT_DARK);
    }
    doc.text('SI', marginX + 6 + qW + optW / 2, y + 4.7, { align: 'center' });

    if (record.enOptimasCondiciones === 'NO') {
      doc.setFillColor(254, 226, 226);
      doc.rect(marginX + 6 + qW + optW, y, optW, 7.2, 'FD');
      doc.setTextColor(185, 28, 28);
    } else {
      doc.setTextColor(...TEXT_DARK);
    }
    doc.text('NO', marginX + 6 + qW + optW * 1.5, y + 4.7, { align: 'center' });

    y += 10.5;

    // -------------------------------------------------------------
    // OBSERVACIONES GENERALES
    // -------------------------------------------------------------
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_DARK);
    doc.text('OBSERVACIONES GENERALES', marginX, y + 3);
    y += 4.5;

    doc.rect(marginX, y, contentW, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_MUTED);
    const genLines = doc.splitTextToSize(
      record.observacionesGenerales || '',
      contentW - 4
    ) as string[];
    doc.text(genLines.slice(0, 6), marginX + 2, y + 4.5, {
      lineHeightFactor: 1.25,
    });

    const safeTag = (record.escaleraIdentificador || record.serial || 'ESCALERA')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const fileName = `Inspeccion_Escalera_${safeTag}_${record.fechaInspeccion || 'sin_fecha'}.pdf`;
    const title = `Inspección de Escalera — ${record.escaleraIdentificador || record.serial || 'Sin identificador'}`;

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
