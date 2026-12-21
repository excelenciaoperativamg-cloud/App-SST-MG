import jsPDF from 'jspdf';
import {
  PermisoTSARecord,
  PERMISO_TSA_EPP_ITEMS,
  PERMISO_TSA_PELIGROS_ITEMS,
  PERMISO_TSA_VERIFICACIONES,
  InspeccionTSAChecklistRecord,
  CHECKLIST_SISTEMAS_ACCESO_ITEMS,
  CHECKLIST_INVERNADEROS_ITEMS,
} from '../types/alturas';
import { GeneratedPdfResult } from './brigadaPdfService';

const GREEN_HEADER: [number, number, number] = [0, 140, 86];
const NAVY_DARK: [number, number, number] = [10, 41, 88];
const BORDER_COLOR: [number, number, number] = [51, 65, 85];
const TEXT_DARK: [number, number, number] = [15, 23, 42];
const TEXT_MUTED: [number, number, number] = [71, 85, 105];
const LIGHT_BG: [number, number, number] = [241, 245, 249];

const GHT_LOGO_URL = '/assets/alturas/ght_logo.png';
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
  return s || '—';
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
    // ignore invalid image
  }
}

function drawCorporateHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  title: string,
  version: string,
  fechaDoc: string,
  pageLabel: string,
  margin: number,
  contentW: number
): number {
  const y = margin;
  const h = 18;
  const logoW = 36;
  const metaW = 34;
  const titleW = contentW - logoW - metaW;

  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, logoW, h);
  doc.rect(margin + logoW, y, titleW, h);
  doc.rect(margin + logoW + titleW, y, metaW, h);

  fitImage(doc, logoDataUrl, margin, y, logoW, h, 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY_DARK);
  doc.text('GESTIONES Y REPRESENTACIONES CHÍA S.A.S.', margin + logoW + 3, y + 6.5);
  doc.setFontSize(9.5);
  doc.setTextColor(...GREEN_HEADER);
  const titleLines = doc.splitTextToSize(title, titleW - 6);
  doc.text(titleLines, margin + logoW + 3, y + 12);

  const metaX = margin + logoW + titleW;
  const rowH = h / 3;
  doc.line(metaX, y + rowH, metaX + metaW, y + rowH);
  doc.line(metaX, y + rowH * 2, metaX + metaW, y + rowH * 2);
  doc.setFontSize(7.2);
  doc.setTextColor(...TEXT_DARK);
  doc.setFont('helvetica', 'normal');
  doc.text(version || 'Versión 1', metaX + metaW / 2, y + 4.2, { align: 'center' });
  doc.text(fechaDoc || '2026', metaX + metaW / 2, y + rowH + 4.2, { align: 'center' });
  doc.text(pageLabel, metaX + metaW / 2, y + rowH * 2 + 4.2, { align: 'center' });

  return y + h + 3;
}

function drawSectionBar(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  w: number,
  color: [number, number, number] = GREEN_HEADER
): number {
  const h = 5.5;
  doc.setFillColor(...color);
  doc.rect(x, y, w, h, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text(text, x + 2.5, y + 3.9);
  return y + h;
}

export const permisoTsaPdfService = {
  async generatePermisoPdf(record: PermisoTSARecord): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadPublicImageAsDataUrl(GHT_LOGO_URL);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentW = pageW - margin * 2;

    const ensureSpace = (currentY: number, needed: number): number => {
      if (currentY + needed > pageH - 12) {
        doc.addPage();
        return drawCorporateHeader(
          doc,
          logoDataUrl,
          'PERMISO DE TRABAJO SEGURO EN ALTURAS (TSA)',
          record.versionDocumento,
          record.fechaDocumento,
          `Página ${doc.getNumberOfPages()}`,
          margin,
          contentW
        );
      }
      return currentY;
    };

    let y = drawCorporateHeader(
      doc,
      logoDataUrl,
      'PERMISO DE TRABAJO SEGURO EN ALTURAS (TSA)',
      record.versionDocumento,
      record.fechaDocumento,
      'Página 1',
      margin,
      contentW
    );

    // 1. Información general
    y = drawSectionBar(doc, `1. INFORMACIÓN GENERAL DEL PERMISO · CONSECUTIVO: ${record.consecutivo || '—'} · ESTADO: ${record.estado}`, margin, y, contentW);

    const drawGridRow = (cells: { label: string; value: string; w: number }[], rowH = 9) => {
      y = ensureSpace(y, rowH);
      let cx = margin;
      cells.forEach((c) => {
        doc.setDrawColor(...BORDER_COLOR);
        doc.setLineWidth(0.2);
        doc.rect(cx, y, c.w, rowH);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(...TEXT_MUTED);
        doc.text(c.label, cx + 1.5, y + 3.1);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...TEXT_DARK);
        const valLines = doc.splitTextToSize(c.value || '—', c.w - 3);
        doc.text(valLines.slice(0, 2), cx + 1.5, y + 6.9);
        cx += c.w;
      });
      y += rowH;
    };

    drawGridRow([
      { label: 'SEDE', value: record.sedeId || '—', w: contentW * 0.2 },
      { label: 'ÁREA', value: record.area || '—', w: contentW * 0.3 },
      { label: 'LUGAR EXACTO', value: record.lugarExacto || '—', w: contentW * 0.5 },
    ]);
    drawGridRow([
      { label: 'FECHA DEL TRABAJO', value: formatDateDisplay(record.fechaTrabajo), w: contentW * 0.25 },
      { label: 'HORA INICIO', value: record.horaInicio || '—', w: contentW * 0.2 },
      { label: 'HORA FINALIZACIÓN', value: record.horaFin || '—', w: contentW * 0.2 },
      { label: 'ALTURA APROXIMADA', value: record.alturaAproximada || '—', w: contentW * 0.35 },
    ]);
    drawGridRow([
      { label: 'TIPO DE ACTIVIDAD', value: record.tipoActividad || '—', w: contentW * 0.45 },
      { label: 'SISTEMA DE ACCESO', value: record.sistemaAcceso || '—', w: contentW * 0.55 },
    ]);
    drawGridRow([
      { label: 'DESCRIPCIÓN DE LA TAREA', value: record.descripcionTarea || '—', w: contentW },
    ], 11);

    y += 2;

    // 2. Trabajadores autorizados
    y = ensureSpace(y, 18);
    y = drawSectionBar(doc, '2. PERSONAL AUTORIZADO PARA EJECUTAR LA ACTIVIDAD', margin, y, contentW);
    const colsW = [contentW * 0.31, contentW * 0.16, contentW * 0.21, contentW * 0.14, contentW * 0.08, contentW * 0.1];
    const headers = ['Nombre completo', 'Cédula', 'Cargo', 'Vigencia curso', 'Apto', 'Firma'];
    let hx = margin;
    doc.setFillColor(...LIGHT_BG);
    doc.rect(margin, y, contentW, 5.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...TEXT_DARK);
    headers.forEach((h, i) => {
      doc.rect(hx, y, colsW[i], 5.5);
      doc.text(h, hx + 1.5, y + 3.8);
      hx += colsW[i];
    });
    y += 5.5;

    const workersList = record.trabajadores.length > 0 ? record.trabajadores : [];
    if (workersList.length === 0) {
      doc.rect(margin, y, contentW, 7);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(...TEXT_MUTED);
      doc.text('Sin trabajadores registrados', margin + 2, y + 4.5);
      y += 7;
    } else {
      workersList.forEach((w) => {
        y = ensureSpace(y, 10);
        const rh = 9.5;
        let wx = margin;
        const vals = [
          w.nombre || '—',
          w.cedula || '—',
          w.cargo || '—',
          formatDateDisplay(w.vigenciaCursoAlturas),
          w.aptoMedico || '—',
        ];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(...TEXT_DARK);
        vals.forEach((v, idx) => {
          doc.rect(wx, y, colsW[idx], rh);
          const lines = doc.splitTextToSize(v, colsW[idx] - 2);
          doc.text(lines.slice(0, 2), wx + 1.2, y + 4.8);
          wx += colsW[idx];
        });
        doc.rect(wx, y, colsW[5], rh);
        if (w.firma) {
          fitImage(doc, w.firma, wx, y, colsW[5], rh, 0.8);
        }
        y += rh;
      });
    }

    y += 2;

    // 3. EPP y peligros
    y = ensureSpace(y, 24);
    y = drawSectionBar(doc, '3. EQUIPOS DE PROTECCIÓN REQUERIDOS Y PELIGROS IDENTIFICADOS', margin, y, contentW);
    const halfW = contentW / 2;
    const eppLabels = PERMISO_TSA_EPP_ITEMS.filter((i) =>
      record.eppSeleccionados?.includes(i.id)
    ).map((i) => `• ${i.label}`);
    const pelLabels = PERMISO_TSA_PELIGROS_ITEMS.filter((i) =>
      record.peligrosSeleccionados?.includes(i.id)
    ).map((i) => `• ${i.label}`);
    const eppLines = doc.splitTextToSize(eppLabels.length ? eppLabels.join('\n') : 'Sin selección', halfW - 4);
    const pelLines = doc.splitTextToSize(pelLabels.length ? pelLabels.join('\n') : 'Sin selección', halfW - 4);
    const boxH = Math.max(14, Math.max(eppLines.length, pelLines.length) * 3.1 + 7);
    doc.rect(margin, y, halfW, boxH);
    doc.rect(margin + halfW, y, halfW, boxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...NAVY_DARK);
    doc.text('EPP y equipos contra caídas:', margin + 2, y + 4);
    doc.text('Peligros identificados:', margin + halfW + 2, y + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(eppLines, margin + 2, y + 7.5);
    doc.text(pelLines, margin + halfW + 2, y + 7.5);
    y += boxH;

    if (record.controlesAdicionales) {
      drawGridRow([
        { label: 'CONTROLES ADICIONALES / OBSERVACIONES DE SEGURIDAD', value: record.controlesAdicionales, w: contentW },
      ], 10);
    }

    y += 2;

    // 4. Lista de verificación previa
    y = ensureSpace(y, 20);
    y = drawSectionBar(doc, '4. VERIFICACIÓN DE CONDICIONES PREVIAS DE SEGURIDAD', margin, y, contentW);
    const vNoW = 8;
    const vItemW = contentW * 0.54;
    const vEvalW = 9;
    const vObsW = contentW - vNoW - vItemW - vEvalW * 3;
    doc.setFillColor(...LIGHT_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...TEXT_DARK);
    doc.rect(margin, y, vNoW, 5.5, 'FD');
    doc.rect(margin + vNoW, y, vItemW, 5.5, 'FD');
    doc.rect(margin + vNoW + vItemW, y, vEvalW, 5.5, 'FD');
    doc.rect(margin + vNoW + vItemW + vEvalW, y, vEvalW, 5.5, 'FD');
    doc.rect(margin + vNoW + vItemW + vEvalW * 2, y, vEvalW, 5.5, 'FD');
    doc.rect(margin + vNoW + vItemW + vEvalW * 3, y, vObsW, 5.5, 'FD');
    doc.text('#', margin + vNoW / 2, y + 3.8, { align: 'center' });
    doc.text('Condición de seguridad a verificar', margin + vNoW + 1.5, y + 3.8);
    doc.text('SI', margin + vNoW + vItemW + vEvalW / 2, y + 3.8, { align: 'center' });
    doc.text('NO', margin + vNoW + vItemW + vEvalW * 1.5, y + 3.8, { align: 'center' });
    doc.text('N/A', margin + vNoW + vItemW + vEvalW * 2.5, y + 3.8, { align: 'center' });
    doc.text('Observaciones', margin + vNoW + vItemW + vEvalW * 3 + 1.5, y + 3.8);
    y += 5.5;

    PERMISO_TSA_VERIFICACIONES.forEach((item, idx) => {
      const respObj = record.verificaciones?.[item.id] || { respuesta: '', observaciones: '' };
      const textLines = doc.splitTextToSize(item.label, vItemW - 3);
      const obsLines = doc.splitTextToSize(respObj.observaciones || '', vObsW - 3);
      const rh = Math.max(6.2, Math.max(textLines.length, obsLines.length) * 2.9 + 2.5);
      y = ensureSpace(y, rh);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_DARK);
      doc.rect(margin, y, vNoW, rh);
      doc.rect(margin + vNoW, y, vItemW, rh);
      doc.rect(margin + vNoW + vItemW, y, vEvalW, rh);
      doc.rect(margin + vNoW + vItemW + vEvalW, y, vEvalW, rh);
      doc.rect(margin + vNoW + vItemW + vEvalW * 2, y, vEvalW, rh);
      doc.rect(margin + vNoW + vItemW + vEvalW * 3, y, vObsW, rh);

      doc.text(String(idx + 1), margin + vNoW / 2, y + rh / 2 + 1, { align: 'center' });
      doc.text(textLines, margin + vNoW + 1.5, y + 3.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      if (respObj.respuesta === 'SI') {
        doc.setTextColor(0, 140, 86);
        doc.text('X', margin + vNoW + vItemW + vEvalW / 2, y + rh / 2 + 1, { align: 'center' });
      } else if (respObj.respuesta === 'NO') {
        doc.setTextColor(220, 38, 38);
        doc.text('X', margin + vNoW + vItemW + vEvalW * 1.5, y + rh / 2 + 1, { align: 'center' });
      } else if (respObj.respuesta === 'NA') {
        doc.setTextColor(71, 85, 105);
        doc.text('X', margin + vNoW + vItemW + vEvalW * 2.5, y + rh / 2 + 1, { align: 'center' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...TEXT_DARK);
      if (obsLines.length) doc.text(obsLines, margin + vNoW + vItemW + vEvalW * 3 + 1.5, y + 3.6);
      y += rh;
    });

    y += 2;

    // 5. Autorización y firmas
    y = ensureSpace(y, 34);
    y = drawSectionBar(doc, '5. AUTORIZACIÓN, RESPONSABLES Y FIRMAS', margin, y, contentW);
    drawGridRow([
      { label: 'AYUDANTE DE SEGURIDAD', value: record.ayudanteSeguridad || 'N/A', w: contentW },
    ], 8);
    const sigW = contentW / 2;
    const sigH = 22;
    doc.rect(margin, y, sigW, sigH);
    doc.rect(margin + sigW, y, sigW, sigH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(...TEXT_MUTED);
    doc.text('COORDINADOR DE TRABAJO EN ALTURAS', margin + 2, y + 3.5);
    doc.text('EMISOR / RESPONSABLE DE INSPECCIÓN', margin + sigW + 2, y + 3.5);
    fitImage(doc, record.firmaCoordinador, margin + 4, y + 4.5, sigW - 8, 11.5, 0.5);
    fitImage(doc, record.firmaEmision, margin + sigW + 4, y + 4.5, sigW - 8, 11.5, 0.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...TEXT_DARK);
    doc.text(record.coordinadorTSA || '—', margin + 2, y + 18.2);
    doc.text(
      `${record.responsableEmision || '—'}${record.cargoEmision ? ` · ${record.cargoEmision}` : ''}`,
      margin + sigW + 2,
      y + 18.2
    );
    y += sigH + 2;

    // 6. Cierre del permiso
    if (record.estado !== 'VIGENTE' || record.horaCierre || record.observacionesCierre) {
      y = ensureSpace(y, 16);
      y = drawSectionBar(doc, '6. CIERRE / SUSPENSIÓN DEL PERMISO', margin, y, contentW, NAVY_DARK);
      drawGridRow([
        { label: 'ESTADO FINAL', value: record.estado, w: contentW * 0.25 },
        { label: 'HORA DE CIERRE', value: record.horaCierre || '—', w: contentW * 0.2 },
        { label: 'OBSERVACIONES DE CIERRE', value: record.observacionesCierre || '—', w: contentW * 0.55 },
      ], 10);
    }

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `MG Consultores S.A.S. · SG-SST · Permiso TSA ${record.consecutivo || ''} · Página ${p} de ${totalPages}`,
        pageW / 2,
        pageH - 5,
        { align: 'center' }
      );
    }

    const fileName = `Permiso_TSA_${(record.consecutivo || record.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const title = `Permiso TSA ${record.consecutivo || ''}`.trim();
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

  async generateChecklistPdf(
    record: InspeccionTSAChecklistRecord
  ): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadPublicImageAsDataUrl(GHT_LOGO_URL);
    const isInvernadero = record.tipoLista === 'invernaderos';
    const itemsDef = isInvernadero
      ? CHECKLIST_INVERNADEROS_ITEMS
      : CHECKLIST_SISTEMAS_ACCESO_ITEMS;
    const title = isInvernadero
      ? 'LISTA DE VERIFICACIÓN — INVERNADEROS (TSA)'
      : 'LISTA DE VERIFICACIÓN — SISTEMAS DE ACCESO (TSA)';

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentW = pageW - margin * 2;

    const ensureSpace = (currentY: number, needed: number): number => {
      if (currentY + needed > pageH - 12) {
        doc.addPage();
        return drawCorporateHeader(
          doc,
          logoDataUrl,
          title,
          record.versionDocumento,
          record.fechaDocumento,
          `Página ${doc.getNumberOfPages()}`,
          margin,
          contentW
        );
      }
      return currentY;
    };

    let y = drawCorporateHeader(
      doc,
      logoDataUrl,
      title,
      record.versionDocumento,
      record.fechaDocumento,
      'Página 1',
      margin,
      contentW
    );

    const drawGridRow = (cells: { label: string; value: string; w: number }[], rowH = 9.5) => {
      let cx = margin;
      cells.forEach((c) => {
        doc.setDrawColor(...BORDER_COLOR);
        doc.setLineWidth(0.2);
        doc.rect(cx, y, c.w, rowH);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(...TEXT_MUTED);
        doc.text(c.label, cx + 1.5, y + 3.2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...TEXT_DARK);
        const lines = doc.splitTextToSize(c.value || '—', c.w - 3);
        doc.text(lines.slice(0, 2), cx + 1.5, y + 7.1);
        cx += c.w;
      });
      y += rowH;
    };

    y = drawSectionBar(doc, '1. DATOS GENERALES DE LA INSPECCIÓN', margin, y, contentW);
    drawGridRow([
      { label: 'SEDE', value: record.sedeId || '—', w: contentW * 0.2 },
      { label: 'ÁREA', value: record.area || '—', w: contentW * 0.3 },
      { label: 'FECHA DE INSPECCIÓN', value: formatDateDisplay(record.fechaInspeccion), w: contentW * 0.25 },
      { label: 'CARGO', value: record.cargo || '—', w: contentW * 0.25 },
    ]);

    if (isInvernadero) {
      drawGridRow([
        { label: 'BLOQUE / INVERNADERO', value: record.bloqueInvernadero || '—', w: contentW * 0.32 },
        { label: 'NAVE / SECTOR', value: record.naveSector || '—', w: contentW * 0.23 },
        { label: 'LABOR A REALIZAR', value: record.laborARealizar || '—', w: contentW * 0.45 },
      ]);
      drawGridRow([
        { label: 'CONDICIÓN CLIMÁTICA', value: record.condicionClimatica || '—', w: contentW * 0.3 },
        { label: 'VELOCIDAD / RÁFAGA DE VIENTO', value: record.velocidadViento || '—', w: contentW * 0.25 },
        { label: 'RESPONSABLE DE LA INSPECCIÓN', value: record.responsableNombre || '—', w: contentW * 0.45 },
      ]);
    } else {
      drawGridRow([
        { label: 'TIPO DE SISTEMA DE ACCESO', value: record.tipoSistemaAcceso || '—', w: contentW * 0.42 },
        { label: 'IDENTIFICADOR / CÓDIGO', value: record.identificadorEquipo || '—', w: contentW * 0.28 },
        { label: 'MARCA', value: record.marca || '—', w: contentW * 0.15 },
        { label: 'SERIAL', value: record.serial || '—', w: contentW * 0.15 },
      ]);
      drawGridRow([
        { label: 'UBICACIÓN ESPECÍFICA', value: record.ubicacionEspecifica || '—', w: contentW * 0.5 },
        { label: 'RESPONSABLE DE LA INSPECCIÓN', value: record.responsableNombre || '—', w: contentW * 0.5 },
      ]);
    }

    y += 2;
    y = drawSectionBar(doc, '2. ASPECTOS A VERIFICAR', margin, y, contentW);

    const noW = 8;
    const itemW = contentW * 0.54;
    const evalW = 9;
    const obsW = contentW - noW - itemW - evalW * 3;

    doc.setFillColor(...LIGHT_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...TEXT_DARK);
    doc.rect(margin, y, noW, 5.8, 'FD');
    doc.rect(margin + noW, y, itemW, 5.8, 'FD');
    doc.rect(margin + noW + itemW, y, evalW, 5.8, 'FD');
    doc.rect(margin + noW + itemW + evalW, y, evalW, 5.8, 'FD');
    doc.rect(margin + noW + itemW + evalW * 2, y, evalW, 5.8, 'FD');
    doc.rect(margin + noW + itemW + evalW * 3, y, obsW, 5.8, 'FD');
    doc.text('#', margin + noW / 2, y + 3.9, { align: 'center' });
    doc.text('Aspecto a inspeccionar', margin + noW + 1.5, y + 3.9);
    doc.text('SI', margin + noW + itemW + evalW / 2, y + 3.9, { align: 'center' });
    doc.text('NO', margin + noW + itemW + evalW * 1.5, y + 3.9, { align: 'center' });
    doc.text('N/A', margin + noW + itemW + evalW * 2.5, y + 3.9, { align: 'center' });
    doc.text('Observaciones', margin + noW + itemW + evalW * 3 + 1.5, y + 3.9);
    y += 5.8;

    itemsDef.forEach((it, idx) => {
      const respObj = record.items?.[it.id] || { respuesta: '', observaciones: '' };
      const textLines = doc.splitTextToSize(it.aspecto, itemW - 3);
      const obsLines = doc.splitTextToSize(respObj.observaciones || '', obsW - 3);
      const rh = Math.max(7.2, Math.max(textLines.length, obsLines.length) * 3.1 + 2.6);
      y = ensureSpace(y, rh);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...TEXT_DARK);
      doc.rect(margin, y, noW, rh);
      doc.rect(margin + noW, y, itemW, rh);
      doc.rect(margin + noW + itemW, y, evalW, rh);
      doc.rect(margin + noW + itemW + evalW, y, evalW, rh);
      doc.rect(margin + noW + itemW + evalW * 2, y, evalW, rh);
      doc.rect(margin + noW + itemW + evalW * 3, y, obsW, rh);

      doc.text(String(idx + 1), margin + noW / 2, y + rh / 2 + 1, { align: 'center' });
      doc.text(textLines, margin + noW + 1.5, y + 3.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      if (respObj.respuesta === 'SI') {
        doc.setTextColor(0, 140, 86);
        doc.text('X', margin + noW + itemW + evalW / 2, y + rh / 2 + 1, { align: 'center' });
      } else if (respObj.respuesta === 'NO') {
        doc.setTextColor(220, 38, 38);
        doc.text('X', margin + noW + itemW + evalW * 1.5, y + rh / 2 + 1, { align: 'center' });
      } else if (respObj.respuesta === 'NA') {
        doc.setTextColor(71, 85, 105);
        doc.text('X', margin + noW + itemW + evalW * 2.5, y + rh / 2 + 1, { align: 'center' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...TEXT_DARK);
      if (obsLines.length) {
        doc.text(obsLines, margin + noW + itemW + evalW * 3 + 1.5, y + 3.8);
      }
      y += rh;
    });

    y += 3;
    y = ensureSpace(y, 32);

    // Concepto final
    const labelResult = isInvernadero
      ? '¿EL INVERNADERO SE ENCUENTRA EN CONDICIONES SEGURAS PARA TRABAJO EN ALTURAS?'
      : '¿EL SISTEMA DE ACCESO SE ENCUENTRA EN ÓPTIMAS CONDICIONES PARA CONTINUAR EN USO?';
    const resW = contentW * 0.72;
    const optW = (contentW - resW) / 2;
    doc.rect(margin, y, resW, 8.5);
    doc.rect(margin + resW, y, optW, 8.5);
    doc.rect(margin + resW + optW, y, optW, 8.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...TEXT_DARK);
    doc.text(labelResult, margin + 2, y + 5.2);

    if (record.enOptimasCondiciones === 'SI') {
      doc.setFillColor(220, 252, 231);
      doc.rect(margin + resW, y, optW, 8.5, 'FD');
    } else if (record.enOptimasCondiciones === 'NO') {
      doc.setFillColor(254, 226, 226);
      doc.rect(margin + resW + optW, y, optW, 8.5, 'FD');
    }
    doc.setTextColor(0, 110, 68);
    doc.text(`SI${record.enOptimasCondiciones === 'SI' ? ' (X)' : ''}`, margin + resW + optW / 2, y + 5.2, { align: 'center' });
    doc.setTextColor(185, 28, 28);
    doc.text(`NO${record.enOptimasCondiciones === 'NO' ? ' (X)' : ''}`, margin + resW + optW * 1.5, y + 5.2, { align: 'center' });
    y += 10.5;

    // Observaciones generales y firma
    const obsBoxW = contentW * 0.62;
    const sigBoxW = contentW - obsBoxW;
    const footH = 22;
    doc.rect(margin, y, obsBoxW, footH);
    doc.rect(margin + obsBoxW, y, sigBoxW, footH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...TEXT_MUTED);
    doc.text('OBSERVACIONES GENERALES', margin + 2, y + 3.8);
    doc.text('FIRMA DEL RESPONSABLE DE LA INSPECCIÓN', margin + obsBoxW + 2, y + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...TEXT_DARK);
    const gObsLines = doc.splitTextToSize(record.observacionesGenerales || 'Sin observaciones adicionales.', obsBoxW - 4);
    doc.text(gObsLines.slice(0, 5), margin + 2, y + 8);
    fitImage(doc, record.firma, margin + obsBoxW + 4, y + 4.5, sigBoxW - 8, 12, 0.5);
    doc.setFontSize(6.8);
    doc.text(record.responsableNombre || '—', margin + obsBoxW + sigBoxW / 2, y + 19.2, { align: 'center' });

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `MG Consultores S.A.S. · SG-SST · ${isInvernadero ? 'Invernaderos' : 'Sistemas de Acceso'} · Página ${p} de ${totalPages}`,
        pageW / 2,
        pageH - 5,
        { align: 'center' }
      );
    }

    const prefix = isInvernadero ? 'Lista_Invernaderos_TSA' : 'Lista_Sistemas_Acceso_TSA';
    const fileName = `${prefix}_${(record.fechaInspeccion || record.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const pdfTitle = isInvernadero
      ? 'Lista de verificación — Invernaderos (TSA)'
      : 'Lista de verificación — Sistemas de acceso (TSA)';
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
