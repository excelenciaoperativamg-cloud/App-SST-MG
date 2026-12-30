import jsPDF from 'jspdf';
import {
  RESERVORIO_CATEGORIAS,
  RESERVORIO_CHECKLIST_ITEMS,
  RESERVORIO_NOTA_ENCABEZADO,
  RESERVORIO_TEXTO_AUTORIZACION,
  RESERVORIO_TEXTO_SOCIALIZACION,
  ReservorioPermisoRecord,
} from '../types/reservorio';
import { GeneratedPdfResult } from './brigadaPdfService';

const MG_LOGO_URL = '/assets/aistudio/logo_639f00ab.png';
let cachedMgLogoDataUrl: string | null = null;

const BORDER_COLOR: [number, number, number] = [30, 41, 59];
const SECTION_BG: [number, number, number] = [209, 213, 219];
const SUBHEADER_BG: [number, number, number] = [241, 245, 249];
const TEXT_DARK: [number, number, number] = [15, 23, 42];
const TEXT_MUTED: [number, number, number] = [71, 85, 105];
const NAVY_DARK: [number, number, number] = [10, 41, 88];
const GREEN_OK: [number, number, number] = [21, 128, 61];
const RED_NO: [number, number, number] = [185, 28, 28];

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
  dataUrl: string | null | undefined,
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
    doc.addImage(
      dataUrl,
      format,
      boxX + (boxW - w) / 2,
      boxY + (boxH - h) / 2,
      w,
      h
    );
  } catch {
    // ignore corrupt image
  }
}

function drawHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  versionDoc: string,
  fechaDoc: string,
  pageLabel: string,
  marginX: number,
  y: number,
  contentW: number
): number {
  const h = 19;
  const logoW = 36;
  const metaW = 30;
  const titleW = contentW - logoW - metaW;

  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.3);
  doc.rect(marginX, y, logoW, h);
  doc.rect(marginX + logoW, y, titleW, h);
  doc.rect(marginX + logoW + titleW, y, metaW, h);

  fitImage(doc, logoDataUrl, marginX, y, logoW, h, 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY_DARK);
  doc.text('MG CONSULTORES SAS', marginX + logoW + titleW / 2, y + 7.2, {
    align: 'center',
  });
  doc.setFontSize(9.5);
  doc.setTextColor(...TEXT_DARK);
  doc.text(
    'PERMISO PARA TRABAJO SEGURO EN RESERVORIO',
    marginX + logoW + titleW / 2,
    y + 13.2,
    { align: 'center' }
  );

  const metaX = marginX + logoW + titleW;
  const rowH = h / 3;
  doc.line(metaX, y + rowH, metaX + metaW, y + rowH);
  doc.line(metaX, y + rowH * 2, metaX + metaW, y + rowH * 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...TEXT_DARK);
  doc.text(versionDoc || 'versión 2', metaX + metaW / 2, y + 4.2, {
    align: 'center',
  });
  doc.text(fechaDoc || 'sep-25', metaX + metaW / 2, y + rowH + 4.2, {
    align: 'center',
  });
  doc.text(pageLabel, metaX + metaW / 2, y + rowH * 2 + 4.2, {
    align: 'center',
  });

  return y + h;
}

function drawSectionBar(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  w: number,
  h = 5.8
): number {
  doc.setFillColor(...SECTION_BG);
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.25);
  doc.rect(x, y, w, h, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...TEXT_DARK);
  doc.text(text, x + w / 2, y + h / 2 + 1, { align: 'center' });
  return y + h;
}

export const reservorioPdfService = {
  async generatePdf(record: ReservorioPermisoRecord): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadMgLogoDataUrl();
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter',
    });

    const pageW = doc.internal.pageSize.getWidth(); // 215.9
    const pageH = doc.internal.pageSize.getHeight(); // 279.4
    const marginX = 12;
    const contentW = pageW - marginX * 2; // 191.9

    // ==================== PÁGINA 1 ====================
    let y = drawHeader(
      doc,
      logoDataUrl,
      record.versionDocumento || 'versión 2',
      record.fechaDocumento || 'sep-25',
      'Pag 1 de 2',
      marginX,
      10,
      contentW
    );

    // Nota encabezado
    const noteLines = doc.splitTextToSize(
      RESERVORIO_NOTA_ENCABEZADO,
      contentW - 6
    ) as string[];
    const noteH = Math.max(9.5, noteLines.length * 3.8 + 3);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentW, noteH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...TEXT_DARK);
    doc.text(noteLines, marginX + contentW / 2, y + 4.5, { align: 'center' });
    y += noteH;

    // Consecutivo y estado strip
    doc.setFillColor(...SUBHEADER_BG);
    doc.rect(marginX, y, contentW, 5.6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...NAVY_DARK);
    doc.text(
      `PERMISO N°: ${record.consecutivo || '—'}`,
      marginX + 2.5,
      y + 3.8
    );
    doc.text(
      `ESTADO: ${record.estado || 'PENDIENTE'}`,
      marginX + contentW - 2.5,
      y + 3.8,
      { align: 'right' }
    );
    y += 5.6;

    // Datos generales (3 rows x 2 cols + descripción)
    const halfW = contentW / 2;
    const labelW = 38;
    const valW = halfW - labelW;

    const drawPairRow = (
      l1: string,
      v1: string,
      l2: string,
      v2: string,
      rowH = 8
    ) => {
      doc.setFillColor(...SUBHEADER_BG);
      doc.rect(marginX, y, labelW, rowH, 'FD');
      doc.rect(marginX + labelW, y, valW, rowH);
      doc.setFillColor(...SUBHEADER_BG);
      doc.rect(marginX + halfW, y, labelW, rowH, 'FD');
      doc.rect(marginX + halfW + labelW, y, valW, rowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...TEXT_DARK);
      doc.text(
        doc.splitTextToSize(l1, labelW - 2.5) as string[],
        marginX + 1.5,
        y + (l1.length > 18 ? 3.3 : rowH / 2 + 0.9)
      );
      doc.text(
        doc.splitTextToSize(l2, labelW - 2.5) as string[],
        marginX + halfW + 1.5,
        y + (l2.length > 18 ? 3.3 : rowH / 2 + 0.9)
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...TEXT_DARK);
      doc.text(v1 || '—', marginX + labelW + 2, y + rowH / 2 + 1);
      doc.text(v2 || '—', marginX + halfW + labelW + 2, y + rowH / 2 + 1);
      y += rowH;
    };

    drawPairRow(
      'FECHA INICIO DE LA LABOR:',
      formatDateDisplay(record.fechaInicio),
      'FECHA FIN DE LA LABOR:',
      formatDateDisplay(record.fechaFin)
    );
    drawPairRow(
      'UBICACIÓN:',
      record.ubicacion || record.sedeId || '',
      'SEDE:',
      record.sedeId || ''
    );
    drawPairRow(
      'HORA INICIO:',
      record.horaInicio || '',
      'HORA FINALIZACIÓN:',
      record.horaFinalizacion || ''
    );

    // Descripción del trabajo a realizar
    const descLabelW = 50;
    const descValW = contentW - descLabelW;
    const descLines = doc.splitTextToSize(
      record.descripcionTrabajo || '—',
      descValW - 4
    ) as string[];
    const descH = Math.max(10.5, descLines.length * 3.5 + 3.5);
    doc.setFillColor(...SUBHEADER_BG);
    doc.rect(marginX, y, descLabelW, descH, 'FD');
    doc.rect(marginX + descLabelW, y, descValW, descH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...TEXT_DARK);
    doc.text(
      'DESCRIPCIÓN DEL TRABAJO A REALIZAR:',
      marginX + 1.8,
      y + descH / 2 + 1
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.text(descLines, marginX + descLabelW + 2, y + 4.4);
    y += descH + 2.5;

    // Lista de chequeo por categorías
    const itemW = 104;
    const siW = 14;
    const noW = 14;
    const obsW = contentW - itemW - siW - noW;

    RESERVORIO_CATEGORIAS.forEach((categoria) => {
      y = drawSectionBar(doc, categoria, marginX, y, contentW, 5.8);

      // Subheader row
      doc.setFillColor(...SUBHEADER_BG);
      doc.rect(marginX, y, itemW, 5.4, 'FD');
      doc.rect(marginX + itemW, y, siW, 5.4, 'FD');
      doc.rect(marginX + itemW + siW, y, noW, 5.4, 'FD');
      doc.rect(marginX + itemW + siW + noW, y, obsW, 5.4, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...TEXT_DARK);
      doc.text('ITEM', marginX + itemW / 2, y + 3.7, { align: 'center' });
      doc.text('SI', marginX + itemW + siW / 2, y + 3.7, { align: 'center' });
      doc.text('NO', marginX + itemW + siW + noW / 2, y + 3.7, {
        align: 'center',
      });
      doc.text(
        'OBSERVACIONES',
        marginX + itemW + siW + noW + obsW / 2,
        y + 3.7,
        { align: 'center' }
      );
      y += 5.4;

      const items = RESERVORIO_CHECKLIST_ITEMS.filter(
        (i) => i.categoria === categoria
      );
      items.forEach((item) => {
        const resp = record.respuestas?.[item.id];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.9);
        const qLines = doc.splitTextToSize(item.pregunta, itemW - 3.2) as string[];
        const oLines = doc.splitTextToSize(
          resp?.observaciones || '',
          obsW - 3
        ) as string[];
        const rowH = Math.max(
          8.8,
          Math.max(qLines.length, oLines.length) * 3.1 + 3
        );

        doc.rect(marginX, y, itemW, rowH);
        doc.rect(marginX + itemW, y, siW, rowH);
        doc.rect(marginX + itemW + siW, y, noW, rowH);
        doc.rect(marginX + itemW + siW + noW, y, obsW, rowH);

        doc.setTextColor(...TEXT_DARK);
        const qY = y + rowH / 2 - ((qLines.length - 1) * 2.8) / 2 + 0.9;
        doc.text(qLines, marginX + 1.8, qY);

        if (resp?.respuesta === 'SI') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(...GREEN_OK);
          doc.text('X', marginX + itemW + siW / 2, y + rowH / 2 + 1.2, {
            align: 'center',
          });
        } else if (resp?.respuesta === 'NO') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(...RED_NO);
          doc.text('X', marginX + itemW + siW + noW / 2, y + rowH / 2 + 1.2, {
            align: 'center',
          });
        }

        if (resp?.observaciones) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(...TEXT_DARK);
          const oY = y + rowH / 2 - ((oLines.length - 1) * 2.7) / 2 + 0.9;
          doc.text(oLines, marginX + itemW + siW + noW + 1.6, oY);
        }

        y += rowH;
      });
    });

    // ==================== PÁGINA 2 ====================
    doc.addPage();
    y = drawHeader(
      doc,
      logoDataUrl,
      record.versionDocumento || 'versión 2',
      record.fechaDocumento || 'sep-25',
      'Pag 2 de 2',
      marginX,
      10,
      contentW
    );
    y += 2;

    // SOCIALIZACIÓN ANTES DE INICIAR LA LABOR
    y = drawSectionBar(
      doc,
      'SOCIALIZACIÓN ANTES DE INICIAR LA LABOR',
      marginX,
      y,
      contentW,
      6
    );
    const socTextLines = doc.splitTextToSize(
      RESERVORIO_TEXTO_SOCIALIZACION,
      contentW - 6
    ) as string[];
    const socBoxH = Math.max(13, socTextLines.length * 3.4 + 4);
    doc.rect(marginX, y, contentW, socBoxH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...TEXT_DARK);
    doc.text(socTextLines, marginX + contentW / 2, y + 4.5, {
      align: 'center',
    });
    y += socBoxH;

    // Tabla de socialización (NOMBRE / CEDULA / FIRMA)
    const sNomW = contentW * 0.44;
    const sCedW = contentW * 0.24;
    const sFirW = contentW - sNomW - sCedW;
    doc.setFillColor(...SUBHEADER_BG);
    doc.rect(marginX, y, sNomW, 6, 'FD');
    doc.rect(marginX + sNomW, y, sCedW, 6, 'FD');
    doc.rect(marginX + sNomW + sCedW, y, sFirW, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('NOMBRE', marginX + sNomW / 2, y + 4, { align: 'center' });
    doc.text('CÉDULA', marginX + sNomW + sCedW / 2, y + 4, { align: 'center' });
    doc.text('FIRMA', marginX + sNomW + sCedW + sFirW / 2, y + 4, {
      align: 'center',
    });
    y += 6;

    const socRows = [...(record.socializacion || [])];
    while (socRows.length < 6) {
      socRows.push({
        id: `empty-soc-${socRows.length}`,
        nombre: '',
        cedula: '',
        firma: '',
      });
    }
    const maxSocRows = Math.min(socRows.length, 10);
    socRows.slice(0, maxSocRows).forEach((row) => {
      const rh = 11.5;
      doc.rect(marginX, y, sNomW, rh);
      doc.rect(marginX + sNomW, y, sCedW, rh);
      doc.rect(marginX + sNomW + sCedW, y, sFirW, rh);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...TEXT_DARK);
      if (row.nombre) {
        doc.text(row.nombre, marginX + 2, y + rh / 2 + 1);
      }
      if (row.cedula) {
        doc.text(row.cedula, marginX + sNomW + sCedW / 2, y + rh / 2 + 1, {
          align: 'center',
        });
      }
      if (row.firma) {
        fitImage(doc, row.firma, marginX + sNomW + sCedW, y, sFirW, rh, 1);
      }
      y += rh;
    });

    y += 3;

    // AUTORIZACIÓN PARA LA REALIZACIÓN DE LA LABOR
    y = drawSectionBar(
      doc,
      'AUTORIZACIÓN PARA LA REALIZACIÓN DE LA LABOR',
      marginX,
      y,
      contentW,
      6
    );
    const autTextLines = doc.splitTextToSize(
      RESERVORIO_TEXTO_AUTORIZACION,
      contentW - 6
    ) as string[];
    const autBoxH = Math.max(15, autTextLines.length * 3.4 + 4);
    doc.rect(marginX, y, contentW, autBoxH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...TEXT_DARK);
    doc.text(autTextLines, marginX + contentW / 2, y + 4.5, {
      align: 'center',
    });
    y += autBoxH;

    // Trabajo autorizado SI / NO
    const autChoiceH = 12;
    doc.rect(marginX, y, contentW, autChoiceH);
    const centerBoxX = marginX + contentW / 2 - 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('Trabajo autorizado:', centerBoxX, y + 7);
    doc.text('SI', centerBoxX + 30, y + 4.6);
    doc.text('NO', centerBoxX + 30, y + 9.8);
    doc.rect(centerBoxX + 38, y + 1.2, 16, 4.8);
    doc.rect(centerBoxX + 38, y + 6.4, 16, 4.8);
    if (record.trabajoAutorizado === 'SI') {
      doc.setTextColor(...GREEN_OK);
      doc.setFontSize(8.5);
      doc.text('X', centerBoxX + 46, y + 4.7, { align: 'center' });
    } else if (record.trabajoAutorizado === 'NO') {
      doc.setTextColor(...RED_NO);
      doc.setFontSize(8.5);
      doc.text('X', centerBoxX + 46, y + 9.9, { align: 'center' });
    }
    doc.setTextColor(...TEXT_DARK);
    y += autChoiceH;

    // 4 Autorizaciones
    const autCols = [
      { label: 'JEFATURA DE MANTENIMIENTO', data: record.autorizadoMantenimiento },
      { label: 'JEFATURA MIRFE', data: record.autorizadoMirfe },
      { label: 'COORDINADOR TSA', data: record.autorizadoCoordinadorTsa },
      { label: 'JEFE SST', data: record.autorizadoJefeSst },
    ];
    const autW = contentW / 4;
    const autSigH = 26;
    autCols.forEach((col, i) => {
      const bx = marginX + i * autW;
      doc.rect(bx, y, autW, autSigH);
      if (col.data?.firma) {
        fitImage(doc, col.data.firma, bx + 2, y + 1.5, autW - 4, 13, 0.8);
      }
      doc.line(bx + 3, y + 15.5, bx + autW - 3, y + 15.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(col.data?.nombre || '', bx + autW / 2, y + 18.4, {
        align: 'center',
        maxWidth: autW - 4,
      });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...TEXT_DARK);
      doc.text('AUTORIZADO POR', bx + autW / 2, y + 21.5, { align: 'center' });
      doc.setFontSize(5.9);
      doc.text(col.label, bx + autW / 2, y + 24.3, {
        align: 'center',
        maxWidth: autW - 2,
      });
    });
    y += autSigH + 3;

    // INSPECCIÓN DE LA LABOR - FINALIZADA
    y = drawSectionBar(
      doc,
      'INSPECCIÓN DE LA LABOR - FINALIZADA',
      marginX,
      y,
      contentW,
      6
    );
    const revCols = [
      { label: 'JEFATURA MIRFE', data: record.revisadoMirfe },
      { label: 'JEFE SST', data: record.revisadoJefeSst },
    ];
    const revW = contentW / 2;
    const revSigH = 24;
    revCols.forEach((col, i) => {
      const bx = marginX + i * revW;
      doc.rect(bx, y, revW, revSigH);
      if (col.data?.firma) {
        fitImage(doc, col.data.firma, bx + 12, y + 1.5, revW - 24, 12.5, 0.8);
      }
      doc.line(bx + 12, y + 14.5, bx + revW - 12, y + 14.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(col.data?.nombre || '', bx + revW / 2, y + 17.5, {
        align: 'center',
      });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...TEXT_DARK);
      doc.text('REVISADO POR', bx + revW / 2, y + 20.4, { align: 'center' });
      doc.text(col.label, bx + revW / 2, y + 23, { align: 'center' });
    });
    y += revSigH + 3;

    // CANCELACIÓN DEL PERMISO
    y = drawSectionBar(doc, 'CANCELACIÓN DEL PERMISO', marginX, y, contentW, 6);
    const cLabelW = 38;
    const cValW = halfW - cLabelW;

    // Situación de riesgo (full width)
    const sitLines = doc.splitTextToSize(
      record.cancelacion?.situacionRiesgo || '',
      contentW - cLabelW - 4
    ) as string[];
    const sitH = Math.max(9.5, sitLines.length * 3.5 + 3);
    doc.setFillColor(...SUBHEADER_BG);
    doc.rect(marginX, y, cLabelW, sitH, 'FD');
    doc.rect(marginX + cLabelW, y, contentW - cLabelW, sitH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.text('Situación de riesgo:', marginX + 2, y + sitH / 2 + 1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    if (sitLines.length > 0 && record.cancelacion?.situacionRiesgo) {
      doc.text(sitLines, marginX + cLabelW + 2, y + 4.3);
    }
    y += sitH;

    const drawCancelPair = (l1: string, v1: string, l2: string, v2: string) => {
      const rh = 8.5;
      doc.setFillColor(...SUBHEADER_BG);
      doc.rect(marginX, y, cLabelW, rh, 'FD');
      doc.rect(marginX + cLabelW, y, cValW, rh);
      doc.setFillColor(...SUBHEADER_BG);
      doc.rect(marginX + halfW, y, cLabelW, rh, 'FD');
      doc.rect(marginX + halfW + cLabelW, y, cValW, rh);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...TEXT_DARK);
      doc.text(l1, marginX + 2, y + rh / 2 + 1);
      doc.text(l2, marginX + halfW + 2, y + rh / 2 + 1);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(v1 || '', marginX + cLabelW + 2, y + rh / 2 + 1);
      doc.text(v2 || '', marginX + halfW + cLabelW + 2, y + rh / 2 + 1);
      y += rh;
    };

    drawCancelPair(
      'Fecha de Cancelación:',
      record.cancelacion?.cancelado
        ? formatDateDisplay(record.cancelacion.fechaCancelacion)
        : '',
      'Hora:',
      record.cancelacion?.cancelado ? record.cancelacion.hora : ''
    );
    drawCancelPair(
      'Informada por:',
      record.cancelacion?.cancelado ? record.cancelacion.informadaPor : '',
      'Cargo:',
      record.cancelacion?.cancelado ? record.cancelacion.informadaCargo : ''
    );
    drawCancelPair(
      'Verificada por:',
      record.cancelacion?.cancelado ? record.cancelacion.verificadaPor : '',
      'Cargo:',
      record.cancelacion?.cancelado ? record.cancelacion.verificadaCargo : ''
    );

    // Subtle footer
    for (let p = 1; p <= 2; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `MG Consultores S.A.S. · Permiso Trabajo Seguro en Reservorio · ${
          record.consecutivo || ''
        } · Pag ${p} de 2`,
        pageW / 2,
        pageH - 5,
        { align: 'center' }
      );
    }

    const safeRef = (record.consecutivo || record.id).replace(
      /[^a-zA-Z0-9_-]/g,
      '_'
    );
    const fileName = `Permiso_Reservorio_${safeRef}.pdf`;
    const title = `Permiso Reservorio ${record.consecutivo || ''}`.trim();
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
