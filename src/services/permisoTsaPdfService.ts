import jsPDF from 'jspdf';
import {
  PermisoTSARecord,
  PERMISO_TSA_ELEMENTOS_ESTADO,
  PERMISO_TSA_EPCC_ITEMS,
  PERMISO_TSA_INSTRUCCIONES,
  PERMISO_TSA_PELIGROS_ITEMS,
  PERMISO_TSA_SISTEMAS_ACCESO_ITEMS,
  PERMISO_TSA_VERIFICACIONES,
  TrabajadorAutorizadoTSA,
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

const MG_LOGO_URL = '/assets/aistudio/logo_639f00ab.png';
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
  doc.text('SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO', margin + logoW + 3, y + 6.5);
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
  const h = 5.2;
  doc.setFillColor(...color);
  doc.rect(x, y, w, h, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(255, 255, 255);
  doc.text(text, x + 2.2, y + 3.6);
  return y + h;
}

export const permisoTsaPdfService = {
  async generatePermisoPdf(
    record: PermisoTSARecord,
    linked?: {
      sistemasAcceso?: InspeccionTSAChecklistRecord | null;
      invernaderos?: InspeccionTSAChecklistRecord | null;
    }
  ): Promise<GeneratedPdfResult> {
    const logoDataUrl = await loadPublicImageAsDataUrl(MG_LOGO_URL);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 8;
    const contentW = pageW - margin * 2;

    const ensureSpace = (currentY: number, needed: number): number => {
      if (currentY + needed > pageH - 10) {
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

    const drawGridRow = (
      cells: { label: string; value: string; w: number }[],
      curY: number,
      rowH = 8.2
    ): number => {
      const nextY = ensureSpace(curY, rowH);
      let cx = margin;
      cells.forEach((c) => {
        doc.setDrawColor(...BORDER_COLOR);
        doc.setLineWidth(0.2);
        doc.rect(cx, nextY, c.w, rowH);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(...TEXT_MUTED);
        doc.text(c.label, cx + 1.3, nextY + 2.6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(...TEXT_DARK);
        const valLines = doc.splitTextToSize(c.value || '—', c.w - 2.6);
        doc.text(valLines.slice(0, 2), cx + 1.3, nextY + 6.0);
        cx += c.w;
      });
      return nextY + rowH;
    };

    const drawGroupedCheckTable = (
      defs: { id: string; grupo?: string; label: string }[],
      map: Record<string, { respuesta: string; observaciones: string }> | undefined,
      curY: number
    ): number => {
      let cy = ensureSpace(curY, 10);
      const itemW = contentW * 0.62;
      const evalW = 7.5;
      const obsW = contentW - itemW - evalW * 3;

      doc.setFillColor(...LIGHT_BG);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(...TEXT_DARK);
      doc.rect(margin, cy, itemW, 4.8, 'FD');
      doc.rect(margin + itemW, cy, evalW, 4.8, 'FD');
      doc.rect(margin + itemW + evalW, cy, evalW, 4.8, 'FD');
      doc.rect(margin + itemW + evalW * 2, cy, evalW, 4.8, 'FD');
      doc.rect(margin + itemW + evalW * 3, cy, obsW, 4.8, 'FD');
      doc.text('CONDICIÓN / ÍTEM A EVALUAR', margin + 1.5, cy + 3.2);
      doc.text('SI', margin + itemW + evalW / 2, cy + 3.2, { align: 'center' });
      doc.text('NO', margin + itemW + evalW * 1.5, cy + 3.2, { align: 'center' });
      doc.text('N/A', margin + itemW + evalW * 2.5, cy + 3.2, { align: 'center' });
      doc.text('OBSERVACIONES', margin + itemW + evalW * 3 + 1.5, cy + 3.2);
      cy += 4.8;

      defs.forEach((it, idx) => {
        const prev = idx > 0 ? defs[idx - 1] : null;
        if (it.grupo && it.grupo !== prev?.grupo) {
          cy = ensureSpace(cy, 5);
          doc.setFillColor(...NAVY_DARK);
          doc.rect(margin, cy, contentW, 4.4, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.9);
          doc.setTextColor(255, 255, 255);
          doc.text(it.grupo, margin + 2, cy + 3.0);
          cy += 4.4;
        }
        const respObj = map?.[it.id] || { respuesta: '', observaciones: '' };
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.9);
        const textLines = doc.splitTextToSize(it.label, itemW - 2.6);
        const obsLines = doc.splitTextToSize(respObj.observaciones || '', obsW - 2.6);
        const rh = Math.max(5.2, Math.max(textLines.length, obsLines.length) * 2.45 + 1.8);
        cy = ensureSpace(cy, rh);

        doc.setDrawColor(...BORDER_COLOR);
        doc.rect(margin, cy, itemW, rh);
        doc.rect(margin + itemW, cy, evalW, rh);
        doc.rect(margin + itemW + evalW, cy, evalW, rh);
        doc.rect(margin + itemW + evalW * 2, cy, evalW, rh);
        doc.rect(margin + itemW + evalW * 3, cy, obsW, rh);
        doc.setTextColor(...TEXT_DARK);
        doc.text(textLines, margin + 1.3, cy + 2.8);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        if (respObj.respuesta === 'SI') {
          doc.setTextColor(0, 140, 86);
          doc.text('X', margin + itemW + evalW / 2, cy + rh / 2 + 0.9, { align: 'center' });
        } else if (respObj.respuesta === 'NO') {
          doc.setTextColor(220, 38, 38);
          doc.text('X', margin + itemW + evalW * 1.5, cy + rh / 2 + 0.9, { align: 'center' });
        } else if (respObj.respuesta === 'NA') {
          doc.setTextColor(71, 85, 105);
          doc.text('X', margin + itemW + evalW * 2.5, cy + rh / 2 + 0.9, { align: 'center' });
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.7);
        doc.setTextColor(...TEXT_DARK);
        if (obsLines.length) {
          doc.text(obsLines, margin + itemW + evalW * 3 + 1.3, cy + 2.8);
        }
        cy += rh;
      });
      return cy;
    };

    const drawPersonnelTable = (
      title: string,
      list: TrabajadorAutorizadoTSA[],
      curY: number
    ): number => {
      let cy = ensureSpace(curY, 16);
      cy = drawSectionBar(doc, title, margin, cy, contentW, NAVY_DARK);

      const docW = 19;
      const nameW = 33;
      const arlW = 15;
      const sstW = 8.5; // x4 = 34
      const eppW = 8.3; // x9 = 74.7
      const sigW = contentW - docW - nameW - arlW - sstW * 4 - eppW * 9;

      const headH = 12;
      doc.setFillColor(...LIGHT_BG);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.1);
      doc.setTextColor(...TEXT_DARK);

      let cx = margin;
      doc.rect(cx, cy, docW, headH, 'FD');
      doc.text('DOCUMENTO', cx + docW / 2, cy + 6.5, { align: 'center' });
      cx += docW;

      doc.rect(cx, cy, nameW, headH, 'FD');
      doc.text('NOMBRES Y APELLIDOS', cx + nameW / 2, cy + 6.5, { align: 'center' });
      cx += nameW;

      doc.rect(cx, cy, arlW, headH, 'FD');
      doc.text('ARL', cx + arlW / 2, cy + 6.5, { align: 'center' });
      cx += arlW;

      doc.rect(cx, cy, sstW * 4, 4, 'FD');
      doc.text('VERIFICACIÓN SST (SI/NO)', cx + sstW * 2, cy + 2.8, { align: 'center' });
      ['Salud', 'Apto', 'S.S.', 'Cert.'].forEach((lbl, i) => {
        doc.rect(cx + i * sstW, cy + 4, sstW, headH - 4, 'FD');
        doc.text(lbl, cx + i * sstW + sstW / 2, cy + 9, { align: 'center' });
      });
      cx += sstW * 4;

      doc.rect(cx, cy, eppW * 9, 4, 'FD');
      doc.text('ESTADO ELEMENTOS (B=Bueno / M=Malo)', cx + eppW * 4.5, cy + 2.8, { align: 'center' });
      const shortLabels = ['Arnés', 'Esl.1', 'Esl.2', 'Casco', 'Barb.', 'Lent.', 'Guant', 'Porta', 'Bota'];
      shortLabels.forEach((lbl, i) => {
        doc.rect(cx + i * eppW, cy + 4, eppW, headH - 4, 'FD');
        doc.text(lbl, cx + i * eppW + eppW / 2, cy + 9, { align: 'center' });
      });
      cx += eppW * 9;

      doc.rect(cx, cy, sigW, headH, 'FD');
      doc.text('FIRMA', cx + sigW / 2, cy + 6.5, { align: 'center' });
      cy += headH;

      const rows = list.length > 0 ? list : [];
      if (rows.length === 0) {
        doc.rect(margin, cy, contentW, 6.5);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6);
        doc.setTextColor(...TEXT_MUTED);
        doc.text('Sin registros', margin + 2, cy + 4.1);
        return cy + 6.5;
      }

      rows.forEach((w) => {
        const rh = 9.5;
        cy = ensureSpace(cy, rh);
        let rx = margin;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.7);
        doc.setTextColor(...TEXT_DARK);

        doc.rect(rx, cy, docW, rh);
        doc.text(doc.splitTextToSize(w.cedula || '—', docW - 1.5).slice(0, 2), rx + 1, cy + 4.8);
        rx += docW;

        doc.rect(rx, cy, nameW, rh);
        doc.text(doc.splitTextToSize(w.nombre || '—', nameW - 1.5).slice(0, 2), rx + 1, cy + 4.8);
        rx += nameW;

        doc.rect(rx, cy, arlW, rh);
        doc.text(doc.splitTextToSize(w.arl || '—', arlW - 1.5).slice(0, 2), rx + 1, cy + 4.8);
        rx += arlW;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        [w.saludOptima, w.aptoMedico, w.afiliadoSS, w.certificadoVigente].forEach((val) => {
          doc.rect(rx, cy, sstW, rh);
          if (val === 'SI') doc.setTextColor(0, 140, 86);
          else if (val === 'NO') doc.setTextColor(220, 38, 38);
          else doc.setTextColor(...TEXT_MUTED);
          doc.text(val || '—', rx + sstW / 2, cy + 5.6, { align: 'center' });
          rx += sstW;
        });

        PERMISO_TSA_ELEMENTOS_ESTADO.forEach((item) => {
          const val = w.elementos?.[item.key] || '';
          doc.rect(rx, cy, eppW, rh);
          if (val === 'B') doc.setTextColor(0, 140, 86);
          else if (val === 'M') doc.setTextColor(220, 38, 38);
          else doc.setTextColor(...TEXT_MUTED);
          doc.text(val || '—', rx + eppW / 2, cy + 5.6, { align: 'center' });
          rx += eppW;
        });

        doc.rect(rx, cy, sigW, rh);
        if (w.firma) fitImage(doc, w.firma, rx, cy, sigW, rh, 0.6);
        cy += rh;
      });
      return cy;
    };

    // ==================== PÁGINA 1 ====================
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

    y = drawSectionBar(
      doc,
      `1. INFORMACIÓN GENERAL · # DE PERMISO: ${record.consecutivo || '—'} · ESTADO: ${record.estado}`,
      margin,
      y,
      contentW
    );

    y = drawGridRow(
      [
        { label: 'SEDE', value: record.sedeId || '—', w: contentW * 0.16 },
        { label: 'FECHA INICIO', value: formatDateDisplay(record.fechaTrabajo), w: contentW * 0.18 },
        { label: 'HORARIO DE', value: record.horaInicio || '—', w: contentW * 0.13 },
        { label: 'HORARIO A', value: record.horaFin || '—', w: contentW * 0.13 },
        { label: 'FECHA FIN', value: formatDateDisplay(record.fechaFin || record.fechaTrabajo), w: contentW * 0.18 },
        { label: 'ALTURA APROX. (m)', value: record.alturaAproximada || '—', w: contentW * 0.22 },
      ],
      y
    );

    y = drawGridRow(
      [
        { label: 'ÁREA', value: record.area || '—', w: contentW * 0.3 },
        { label: 'LUGAR DONDE SE REALIZARÁ EL TRABAJO EN ALTURAS', value: record.lugarExacto || '—', w: contentW * 0.7 },
      ],
      y
    );

    y = drawGridRow(
      [{ label: 'DESCRIPCIÓN PUNTUAL DE LA LABOR', value: record.descripcionTarea || '—', w: contentW }],
      y,
      9.5
    );

    y = drawGridRow(
      [
        { label: '¿PAGO VIGENTE SEGURIDAD SOCIAL Y DOCUMENTO ID?', value: record.docsSeguridadSocialId || '—', w: contentW * 0.38 },
        { label: 'TIPO DE TRABAJO', value: record.tipoTrabajoRutinario || '—', w: contentW * 0.28 },
        { label: 'PERSONAL PROPIO / CONTRATISTA', value: record.tipoPersonal || '—', w: contentW * 0.34 },
      ],
      y
    );

    y = drawGridRow(
      [
        { label: 'ADMINISTRADOR PPPCC - EMPRESA', value: record.adminPPPCCEmpresa || '—', w: contentW * 0.5 },
        { label: 'ADMINISTRADOR PPPCC - CONTRATISTA (SI APLICA)', value: record.adminPPPCCContratista || '—', w: contentW * 0.5 },
      ],
      y
    );

    y = drawGridRow(
      [
        { label: 'COORDINADOR TSA - EMPRESA', value: record.coordinadorTSA || '—', w: contentW * 0.5 },
        { label: 'COORDINADOR TSA - CONTRATISTA (SI APLICA)', value: record.coordinadorTSAContratista || '—', w: contentW * 0.5 },
      ],
      y
    );

    if (linked?.sistemasAcceso || linked?.invernaderos) {
      const fmtStatus = (chk?: InspeccionTSAChecklistRecord | null) => {
        if (!chk) return 'Pendiente';
        const res =
          chk.enOptimasCondiciones === 'SI'
            ? 'Apto'
            : chk.enOptimasCondiciones === 'NO'
            ? 'No apto'
            : 'Registrada';
        return `${res} (${formatDateDisplay(chk.fechaInspeccion)})`;
      };
      y = drawGridRow(
        [
          {
            label: 'VERIFICACIÓN SISTEMAS DE ACCESO (ENLAZADA)',
            value: fmtStatus(linked.sistemasAcceso),
            w: contentW * 0.5,
          },
          {
            label: 'VERIFICACIÓN INVERNADEROS (ENLAZADA)',
            value: fmtStatus(linked.invernaderos),
            w: contentW * 0.5,
          },
        ],
        y,
        7.5
      );
    }

    // Instrucciones generales
    y += 1.5;
    y = drawSectionBar(doc, 'INSTRUCCIONES GENERALES DE TRABAJO PARA QUE EL PERMISO SE MANTENGA', margin, y, contentW, NAVY_DARK);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...TEXT_DARK);
    const instH = 16;
    doc.rect(margin, y, contentW, instH);
    const halfW = contentW / 2;
    PERMISO_TSA_INSTRUCCIONES.slice(0, 3).forEach((t, i) => {
      const ls = doc.splitTextToSize(`${i + 1}. ${t}`, halfW - 4);
      doc.text(ls.slice(0, 2), margin + 1.5, y + 3.2 + i * 4.5);
    });
    PERMISO_TSA_INSTRUCCIONES.slice(3, 6).forEach((t, i) => {
      const ls = doc.splitTextToSize(`${i + 4}. ${t}`, halfW - 4);
      doc.text(ls.slice(0, 2), margin + halfW + 1.5, y + 3.2 + i * 4.5);
    });
    y += instH + 1.5;

    // 2. Equipos de protección contra caídas
    y = drawSectionBar(doc, '2. EQUIPOS DE PROTECCIÓN CONTRA CAÍDAS', margin, y, contentW);
    y = drawGroupedCheckTable(PERMISO_TSA_EPCC_ITEMS, record.epccChecks, y);

    // 3. Sistemas de acceso
    y += 1.5;
    y = ensureSpace(y, 26);
    y = drawSectionBar(doc, '3. SISTEMAS DE ACCESO (APLIQUE LA LISTA DE CHEQUEO ANEXA)', margin, y, contentW);
    const saCols = [contentW * 0.25, contentW * 0.14, contentW * 0.17, contentW * 0.44];
    doc.setFillColor(...LIGHT_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...TEXT_DARK);
    ['SISTEMA DE ACCESO', '¿UTILIZARÁ? (SI/NO)', 'LISTA DE CHEQUEO', 'OBSERVACIONES'].forEach((h, i) => {
      const sx = margin + saCols.slice(0, i).reduce((a, b) => a + b, 0);
      doc.rect(sx, y, saCols[i], 4.8, 'FD');
      doc.text(h, sx + 1.5, y + 3.2);
    });
    y += 4.8;
    PERMISO_TSA_SISTEMAS_ACCESO_ITEMS.forEach((sa) => {
      const row = record.sistemasAccesoChecks?.[sa.id];
      const lbl = sa.isOther ? `Otro: ${row?.cual || '—'}` : sa.label;
      const vals = [lbl, row?.utilizara || '—', row?.cumple || '—', row?.observaciones || ''];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      vals.forEach((v, i) => {
        const sx = margin + saCols.slice(0, i).reduce((a, b) => a + b, 0);
        doc.rect(sx, y, saCols[i], 5.6);
        doc.text(doc.splitTextToSize(v, saCols[i] - 2.5).slice(0, 1), sx + 1.5, y + 3.7);
      });
      y += 5.6;
    });

    // 4. Verificación trabajadores y ayudantes
    y += 2;
    y = drawPersonnelTable(
      '4.1. PERSONAS AUTORIZADAS PARA TRABAJAR EN ALTURAS',
      record.trabajadores || [],
      y
    );
    y += 1.5;
    y = drawPersonnelTable(
      '4.2. AYUDANTE DE SEGURIDAD',
      record.ayudantesSeguridad || [],
      y
    );
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(5.5);
    doc.setTextColor(...NAVY_DARK);
    y = ensureSpace(y, 4.5);
    doc.text(
      'Nota: Al firmar este documento declaro que me fue divulgado, lo entiendo y cumpliré todos los procedimientos descritos.',
      margin + 1,
      y + 3
    );
    y += 5;

    // 5. ATS y Herramientas
    y = ensureSpace(y, 18);
    y = drawSectionBar(doc, '5. ANÁLISIS DE TRABAJO SEGURO — ATS', margin, y, contentW);
    const atsW = [8, (contentW - 8) / 3, (contentW - 8) / 3, (contentW - 8) / 3];
    doc.setFillColor(...LIGHT_BG);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...TEXT_DARK);
    ['#', 'PASOS DE LA TAREA', 'PELIGROS / RIESGOS', 'CONTROLES'].forEach((h, i) => {
      const ax = margin + atsW.slice(0, i).reduce((a, b) => a + b, 0);
      doc.rect(ax, y, atsW[i], 4.8, 'FD');
      doc.text(h, ax + 1.2, y + 3.2);
    });
    y += 4.8;
    const atsRows = record.atsPasos && record.atsPasos.length > 0 ? record.atsPasos : [];
    (atsRows.length ? atsRows : [{ id: 'empty', paso: '—', peligros: '—', controles: '—' }]).forEach(
      (r, idx) => {
        const rh = 6.2;
        y = ensureSpace(y, rh);
        [String(idx + 1), r.paso || '—', r.peligros || '—', r.controles || '—'].forEach((v, i) => {
          const ax = margin + atsW.slice(0, i).reduce((a, b) => a + b, 0);
          doc.rect(ax, y, atsW[i], rh);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(5.8);
          doc.text(doc.splitTextToSize(v, atsW[i] - 2).slice(0, 2), ax + 1.2, y + 3.2);
        });
        y += rh;
      }
    );

    y = drawGridRow(
      [{ label: 'HERRAMIENTAS DE TRABAJO A UTILIZAR', value: record.herramientasTrabajo || '—', w: contentW }],
      y,
      8.5
    );

    // 6. Verificación de condiciones
    y += 1.5;
    y = ensureSpace(y, 14);
    y = drawSectionBar(
      doc,
      `6. VERIFICACIÓN DE CONDICIONES · N° LÍNEAS DE VIDA (CUERDAS) REQUERIDAS: ${record.numLineasVida || '—'}`,
      margin,
      y,
      contentW
    );
    y = drawGroupedCheckTable(PERMISO_TSA_VERIFICACIONES, record.verificaciones, y);

    // 7. Riesgos asociados
    y += 1.5;
    y = ensureSpace(y, 18);
    y = drawSectionBar(doc, '7. RIESGOS ASOCIADOS', margin, y, contentW);
    const raCols = 3;
    const raW = contentW / raCols;
    const raH = 6;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < raCols; c++) {
        const item = PERMISO_TSA_PELIGROS_ITEMS[r * raCols + c];
        if (!item) continue;
        const checked = record.peligrosSeleccionados?.includes(item.id);
        const rx = margin + c * raW;
        const ry = y + r * raH;
        doc.rect(rx, ry, raW, raH);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.4);
        doc.setTextColor(...(checked ? NAVY_DARK : TEXT_MUTED));
        const labelTxt =
          item.id === 'ra-otro' && record.otroRiesgoTexto
            ? `OTRO: ${record.otroRiesgoTexto}`
            : item.label;
        const lines = doc.splitTextToSize(`${checked ? '[X]' : '[ ]'} ${labelTxt}`, raW - 2.5);
        doc.text(lines.slice(0, 2), rx + 1.3, ry + 2.9);
      }
    }
    y += raH * 3 + 1.5;

    // 8. Emergencia y Rescate
    y = ensureSpace(y, 30);
    y = drawSectionBar(doc, '8. MEDIDAS EN CASO DE EMERGENCIA Y RESCATE', margin, y, contentW);
    y = drawGridRow(
      [
        {
          label: '1. JEFE INMEDIATO / CONTRATANTE',
          value: `${record.emergenciaJefe || '—'} ${record.emergenciaJefeTel ? `· Tel: ${record.emergenciaJefeTel}` : ''}`,
          w: contentW * 0.36,
        },
        {
          label: '2. BRIGADISTA ENCARGADO',
          value: `${record.emergenciaBrigadista || '—'} ${record.emergenciaBrigadistaTel ? `· Tel: ${record.emergenciaBrigadistaTel}` : ''}`,
          w: contentW * 0.36,
        },
        { label: 'OTRO', value: record.emergenciaOtro || '—', w: contentW * 0.28 },
      ],
      y
    );

    const res = record.rescate;
    [
      ['Elementos para rescate por caída de altura', res?.elementosRescate, res?.elementosRescateNombres],
      ['Botiquín tipo B para atención de emergencia', res?.botiquinTipoB, res?.botiquinNombres],
      ['Personal designado y capacitado para el rescate en alturas', res?.personalRescate, res?.personalRescateNombres],
    ].forEach(([lbl, flag, names]) => {
      y = drawGridRow(
        [
          { label: 'RESCATE', value: String(lbl), w: contentW * 0.48 },
          { label: 'SI / NO', value: String(flag || '—'), w: contentW * 0.12 },
          { label: 'NOMBRE EQUIPOS / PERSONAS', value: String(names || '—'), w: contentW * 0.4 },
        ],
        y,
        6.8
      );
    });

    // 9. Observaciones adicionales
    y = drawGridRow(
      [{ label: '9. OBSERVACIONES ADICIONALES', value: record.observacionesAdicionales || record.controlesAdicionales || '—', w: contentW }],
      y,
      9
    );

    // 10. 4 Firmas oficiales
    y += 1.5;
    y = ensureSpace(y, 44);
    y = drawSectionBar(doc, '10. PERSONAS HABILITADAS PARA AUTORIZAR Y VALIDAR EL PERMISO', margin, y, contentW);
    const sigBoxW = contentW / 2;
    const sigBoxH = 19;
    const sigBlocks = [
      { title: 'JEFE DE ÁREA (AUTORIZA EL TRABAJO)', name: record.jefeAreaAutoriza || '—', img: record.firmaJefeArea },
      { title: 'RESPONSABLE PLAN EMERGENCIAS (AYUDANTE SEG.)', name: record.ayudanteSeguridad || '—', img: record.firmaAyudanteSeguridad },
      { title: 'EMISOR DEL PERMISO (COORDINADOR TSA - EMPRESA)', name: record.responsableEmision || record.coordinadorTSA || '—', img: record.firmaEmision || record.firmaCoordinador },
      { title: 'EMISOR DEL PERMISO (COORDINADOR TSA - CONTRATISTA)', name: record.coordinadorTSAContratista || '—', img: record.firmaCoordinadorContratista },
    ];
    sigBlocks.forEach((blk, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = margin + col * sigBoxW;
      const by = y + row * sigBoxH;
      doc.rect(bx, by, sigBoxW, sigBoxH);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.4);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(blk.title, bx + 2, by + 3);
      fitImage(doc, blk.img, bx + 4, by + 3.8, sigBoxW - 8, 10.5, 0.4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...TEXT_DARK);
      doc.text(blk.name, bx + sigBoxW / 2, by + 17, { align: 'center' });
    });
    y += sigBoxH * 2 + 1.5;

    // 11. Cierre y Suspensión
    y = ensureSpace(y, 20);
    y = drawSectionBar(doc, '11. CIERRE Y SUSPENSIÓN DEL TRABAJO', margin, y, contentW, NAVY_DARK);
    const halfF = contentW / 2;
    const ch = 15;
    doc.rect(margin, y, halfF, ch);
    doc.rect(margin + halfF, y, halfF, ch);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(`CIERRE (${record.estado})`, margin + 2, y + 3.1);
    fitImage(doc, record.firmaCierre, margin + 4, y + 3.8, halfF - 8, 7.2, 0.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...TEXT_DARK);
    doc.text(record.nombreCierre || '—', margin + halfF / 2, y + 13.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(...TEXT_MUTED);
    doc.text('SUSPENSIÓN (MOTIVO / FECHA / HORA / AUTORIDAD)', margin + halfF + 2, y + 3.1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...TEXT_DARK);
    const suspText = `${record.observacionesCierre || '—'}\nFecha: ${formatDateDisplay(record.fechaSuspension)}  Hora: ${record.horaCierre || '—'}  Autoridad: ${record.autoridadSuspension || '—'}`;
    doc.text(doc.splitTextToSize(suspText, halfF - 4).slice(0, 4), margin + halfF + 2, y + 6.5);

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `MG Consultores S.A.S. · SG-SST · Permiso TSA ${record.consecutivo || ''} · Página ${p} de ${totalPages}`,
        pageW / 2,
        pageH - 4,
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
    const logoDataUrl = await loadPublicImageAsDataUrl(MG_LOGO_URL);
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

    y = drawSectionBar(
      doc,
      `1. DATOS GENERALES DE LA INSPECCIÓN${
        record.permisoConsecutivo ? ` · PERMISO TSA: ${record.permisoConsecutivo}` : ''
      }`,
      margin,
      y,
      contentW
    );
    if (isInvernadero) {
      drawGridRow([
        { label: 'PERMISO TSA', value: record.permisoConsecutivo || '—', w: contentW * 0.2 },
        { label: 'SEDE', value: record.sedeId || '—', w: contentW * 0.19 },
        { label: 'ÁREA', value: record.area || '—', w: contentW * 0.25 },
        { label: 'FECHA INSPECCIÓN', value: formatDateDisplay(record.fechaInspeccion), w: contentW * 0.18 },
        { label: 'BLOQUE', value: record.bloqueInvernadero || '—', w: contentW * 0.18 },
      ]);
    } else {
      drawGridRow([
        { label: 'PERMISO TSA', value: record.permisoConsecutivo || '—', w: contentW * 0.24 },
        { label: 'SEDE', value: record.sedeId || '—', w: contentW * 0.24 },
        { label: 'ÁREA', value: record.area || '—', w: contentW * 0.3 },
        { label: 'FECHA DE INSPECCIÓN', value: formatDateDisplay(record.fechaInspeccion), w: contentW * 0.22 },
      ]);
    }

    y += 2;
    if (isInvernadero) {
      y = drawSectionBar(doc, '2. LISTA DE VERIFICACIÓN PARA INVERNADEROS', margin, y, contentW);

      const compW = 30;
      const evalSubW = 8.5; // 6 subcols = 51mm
      const postesTotalW = evalSubW * 6;
      const itemW = contentW - compW - postesTotalW;

      const hRow1 = 5;
      const hRow2 = 4.6;
      const hRow3 = 4.4;
      const totalHeadH = hRow1 + hRow2 + hRow3;

      doc.setFillColor(...GREEN_HEADER);
      doc.setDrawColor(...BORDER_COLOR);
      doc.setLineWidth(0.2);
      doc.rect(margin, y, compW, totalHeadH, 'FD');
      doc.rect(margin + compW, y, itemW, totalHeadH, 'FD');
      doc.rect(margin + compW + itemW, y, postesTotalW, hRow1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(255, 255, 255);
      doc.text('COMPONENTE', margin + compW / 2, y + totalHeadH / 2 + 1, { align: 'center' });
      doc.text('ÍTEM A EVALUAR', margin + compW + itemW / 2, y + totalHeadH / 2 + 1, { align: 'center' });
      doc.text(
        `BLOQUE: ${record.bloqueInvernadero || '____'}`,
        margin + compW + itemW + postesTotalW / 2,
        y + 3.4,
        { align: 'center' }
      );

      for (let p = 0; p < 3; p++) {
        const px = margin + compW + itemW + p * evalSubW * 2;
        doc.setFillColor(...GREEN_HEADER);
        doc.rect(px, y + hRow1, evalSubW * 2, hRow2, 'FD');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(6.1);
        doc.text(`POSTE ${p + 1}`, px + evalSubW, y + hRow1 + 3.2, { align: 'center' });

        doc.setFillColor(0, 115, 70);
        doc.rect(px, y + hRow1 + hRow2, evalSubW, hRow3, 'FD');
        doc.rect(px + evalSubW, y + hRow1 + hRow2, evalSubW, hRow3, 'FD');
        doc.setFontSize(5.8);
        doc.text('C', px + evalSubW / 2, y + hRow1 + hRow2 + 3, { align: 'center' });
        doc.text('NC', px + evalSubW * 1.5, y + hRow1 + hRow2 + 3, { align: 'center' });
      }
      y += totalHeadH;

      // Agrupar ítems por componente para dibujar la celda combinada COMPONENTE
      const groups: { grupo: string; items: typeof itemsDef }[] = [];
      itemsDef.forEach((it) => {
        const gName = it.grupo || 'GENERAL';
        const last = groups[groups.length - 1];
        if (!last || last.grupo !== gName) {
          groups.push({ grupo: gName, items: [it] });
        } else {
          last.items.push(it);
        }
      });

      groups.forEach((grp) => {
        const rowHeights = grp.items.map((it) => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.5);
          const lines = doc.splitTextToSize(it.aspecto, itemW - 3);
          return Math.max(6.8, lines.length * 2.95 + 2.2);
        });
        const totalGrpH = rowHeights.reduce((acc, h) => acc + h, 0);
        y = ensureSpace(y, totalGrpH);

        // Celda COMPONENTE combinada
        doc.setFillColor(...LIGHT_BG);
        doc.setDrawColor(...BORDER_COLOR);
        doc.rect(margin, y, compW, totalGrpH, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.3);
        doc.setTextColor(...NAVY_DARK);
        const compLines = doc.splitTextToSize(grp.grupo, compW - 3);
        const compStartY = y + totalGrpH / 2 - ((compLines.length - 1) * 2.8) / 2 + 1;
        doc.text(compLines, margin + compW / 2, compStartY, { align: 'center' });

        let ry = y;
        grp.items.forEach((it, idx) => {
          const rh = rowHeights[idx];
          const respObj = record.items?.[it.id] || {
            respuesta: '',
            observaciones: '',
            poste1: '',
            poste2: '',
            poste3: '',
          };

          doc.setDrawColor(...BORDER_COLOR);
          doc.rect(margin + compW, ry, itemW, rh);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.5);
          doc.setTextColor(...TEXT_DARK);
          const textLines = doc.splitTextToSize(it.aspecto, itemW - 3);
          doc.text(textLines, margin + compW + 1.5, ry + 3.4);

          (['poste1', 'poste2', 'poste3'] as const).forEach((poste, pIdx) => {
            const val = respObj[poste] || '';
            const px = margin + compW + itemW + pIdx * evalSubW * 2;
            doc.rect(px, ry, evalSubW, rh);
            doc.rect(px + evalSubW, ry, evalSubW, rh);

            if (val === 'C') {
              doc.setFillColor(220, 252, 231);
              doc.rect(px, ry, evalSubW, rh, 'FD');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(7.5);
              doc.setTextColor(0, 140, 86);
              doc.text('X', px + evalSubW / 2, ry + rh / 2 + 1, { align: 'center' });
            } else if (val === 'NC') {
              doc.setFillColor(254, 226, 226);
              doc.rect(px + evalSubW, ry, evalSubW, rh, 'FD');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(7.5);
              doc.setTextColor(220, 38, 38);
              doc.text('X', px + evalSubW * 1.5, ry + rh / 2 + 1, { align: 'center' });
            }
          });
          ry += rh;
        });
        y = ry;
      });
    } else {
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
        const prev = idx > 0 ? itemsDef[idx - 1] : null;
        if (it.grupo && it.grupo !== prev?.grupo) {
          y = ensureSpace(y, 6);
          doc.setFillColor(10, 41, 88);
          doc.rect(margin, y, contentW, 5.4, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(255, 255, 255);
          doc.text(it.grupo, margin + 2, y + 3.7);
          y += 5.4;
        }
        if (it.subgrupo && (it.subgrupo !== prev?.subgrupo || it.grupo !== prev?.grupo)) {
          y = ensureSpace(y, 5.2);
          doc.setFillColor(236, 245, 240);
          doc.rect(margin, y, contentW, 4.8, 'FD');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.6);
          doc.setTextColor(0, 140, 86);
          doc.text(it.subgrupo, margin + 2, y + 3.4);
          y += 4.8;
        }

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
    }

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
        `MG Consultores S.A.S. · SG-SST · ${isInvernadero ? 'Invernaderos' : 'Sistemas de Acceso'}${
          record.permisoConsecutivo ? ` · Permiso ${record.permisoConsecutivo}` : ''
        } · Página ${p} de ${totalPages}`,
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
