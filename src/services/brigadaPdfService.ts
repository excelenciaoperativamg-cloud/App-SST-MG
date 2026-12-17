import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  BrigadaInscripcion,
  BrigadaHojaVida,
  BrigadaConceptoAptitud,
  BrigadistaConsolidado,
  BrigadaBotiquinIncentivo,
} from '../types/brigada';

const LOGO_URL = '/assets/aistudio/logo_639f00ab.png';
let cachedLogoDataUrl: string | null = null;

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (url === LOGO_URL && cachedLogoDataUrl) return cachedLogoDataUrl;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (url === LOGO_URL && dataUrl) cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function splitDateParts(isoOrStr?: string): { dd: string; mm: string; aaaa: string } {
  const s = String(isoOrStr || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { dd: iso[3], mm: iso[2], aaaa: iso[1] };
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) return { dd: dmy[1].padStart(2, '0'), mm: dmy[2].padStart(2, '0'), aaaa: dmy[3] };
  return { dd: '', mm: '', aaaa: '' };
}

function safeAddImage(
  doc: jsPDF,
  dataUrl: string | undefined | null,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!dataUrl || !dataUrl.startsWith('data:image')) return;
  try {
    const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    doc.addImage(dataUrl, format, x, y, w, h);
  } catch {
    // Ignore invalid/corrupt image formats cleanly
  }
}

export interface GeneratedPdfResult {
  fileName: string;
  title: string;
  blob: Blob;
  blobUrl: string;
  save: () => void;
}

function finalizePdfResult(doc: jsPDF, fileName: string, title: string): GeneratedPdfResult {
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return {
    fileName,
    title,
    blob,
    blobUrl,
    save: () => doc.save(fileName),
  };
}

export const brigadaPdfService = {
  /**
   * Genera el PDF oficial del "FORMATO DE INSCRIPCIÓN BRIGADAS DE EMERGENCIA"
   * replicando fielmente la plantilla corporativa de MG Consultores S.A.S.
   */
  async generateInscripcionPdf(data: BrigadaInscripcion): Promise<GeneratedPdfResult> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const logoDataUrl = await loadImageAsDataUrl(LOGO_URL);

    // Marco exterior estilo formato oficial
    doc.setDrawColor(10, 41, 88);
    doc.setLineWidth(0.6);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    // Header: Logo + Título
    if (logoDataUrl) {
      safeAddImage(doc, logoDataUrl, 12, 11, 36, 17);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(210, 20, 20);
      doc.text('MG', 18, 20);
      doc.setFontSize(8);
      doc.text('MG Consultores S.A.S', 13, 25);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('FORMATO DE INSCRIPCIÓN BRIGADAS DE EMERGENCIA', 54, 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Acta N°: ${data.numeroActa}   |   Sede: ${data.sedeId}${data.rolBrigada ? `   |   Rol: ${data.rolBrigada}` : ''}`,
      54,
      24
    );

    // Sub-banner "DATOS PERSONALES BRIGADISTA"
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.line(8, 30, pageW - 8, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('DATOS PERSONALES BRIGADISTA', pageW / 2, 35.5, { align: 'center' });
    doc.line(8, 38, pageW - 8, 38);

    // Párrafo introductorio oficial
    let y = 44;
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    const introPrefix = 'Brigada de Emergencias: ';
    doc.setFont('helvetica', 'bold');
    doc.text(introPrefix, 13, y);
    const prefixW = doc.getTextWidth(introPrefix);
    doc.setFont('helvetica', 'normal');
    const restIntro =
      'grupo de personas voluntarias, motivadas debidamente organizadas, capacitadas, entrenadas y dotadas para: prevenir, controlar y reaccionar en situaciones peligrosas con el objetivo de reducir pérdidas humanas y/o materiales.';
    const firstLineMax = pageW - 26 - prefixW;
    const words = restIntro.split(' ');
    let firstLine = '';
    let remainderWords: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const test = firstLine ? `${firstLine} ${words[i]}` : words[i];
      if (doc.getTextWidth(test) <= firstLineMax) {
        firstLine = test;
      } else {
        remainderWords = words.slice(i);
        break;
      }
    }
    doc.text(firstLine, 13 + prefixW, y);
    if (remainderWords.length > 0) {
      const remLines = doc.splitTextToSize(remainderWords.join(' '), pageW - 26);
      doc.text(remLines, 13, y + 4.8);
      y += 4.8 * remLines.length;
    }

    y += 9;

    const drawField = (
      label: string,
      value: string,
      x: number,
      lineY: number,
      endX: number
    ) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 23, 42);
      doc.text(label, x, lineY);
      const labelW = doc.getTextWidth(label);
      const lineStart = x + labelW + 2;
      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.25);
      doc.line(lineStart, lineY + 0.8, endX, lineY + 0.8);
      if (value) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(10, 41, 88);
        const maxW = Math.max(10, endX - lineStart - 2);
        const clipped = doc.splitTextToSize(String(value).trim(), maxW)[0] || '';
        doc.text(clipped, lineStart + 1.5, lineY - 0.3);
      }
    };

    const rowGap = 7.4;

    // 1. NOMBRE Y APELLIDOS + SEXO
    drawField('NOMBRE Y APELLIDOS:', data.nombreApellidos, 13, y, 146);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('SEXO:', 150, y);
    doc.text('F', 162, y);
    doc.line(165, y + 0.8, 175, y + 0.8);
    doc.text('M', 178, y);
    doc.line(182, y + 0.8, 194, y + 0.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(10, 41, 88);
    if (data.sexo === 'F') doc.text('X', 169, y - 0.3);
    if (data.sexo === 'M') doc.text('X', 187, y - 0.3);
    y += rowGap;

    // 2. LUGAR, FECHA DE NACIMIENTO + EDAD
    const lugarFecha = [data.lugarNacimiento, data.fechaNacimiento].filter(Boolean).join(', ');
    drawField('LUGAR, FECHA DE NACIMIENTO:', lugarFecha, 13, y, 152);
    drawField('EDAD:', data.edad ? `${data.edad} años` : '', 156, y, 194);
    y += rowGap;

    // 3. CEDULA N° + DE
    drawField('CEDULA N°', data.cedula, 13, y, 92);
    drawField('DE:', data.cedulaDe, 98, y, 194);
    y += rowGap;

    // 4. GRUPO SANGUINEO Y RH
    drawField('GRUPO SANGUÍNEO Y RH:', data.grupoSanguineoRH, 13, y, 194);
    y += rowGap;

    // 5. ESTATURA + PESO
    drawField('ESTATURA:', data.estatura, 13, y, 98);
    drawField('PESO:', data.peso, 105, y, 194);
    y += rowGap;

    // 6. EPS
    drawField('EMPRESA PROMOTORA DE SALUD:', data.eps, 13, y, 194);
    y += rowGap;

    // 7. ARL
    drawField('ARL:', data.arl, 13, y, 194);
    y += rowGap;

    // 8. LIMITACIONES FISICAS NO __ SI __ CÚAL?
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('LIMITACIONES FISICAS', 13, y);
    doc.text('NO', 57, y);
    doc.line(63, y + 0.8, 72, y + 0.8);
    doc.text('SI', 75, y);
    doc.line(80, y + 0.8, 90, y + 0.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(10, 41, 88);
    if (data.limitacionesFisicas === 'NO') doc.text('X', 66.5, y - 0.3);
    if (data.limitacionesFisicas === 'SI') doc.text('X', 84, y - 0.3);
    drawField('CÚAL?', data.limitacionesFisicas === 'SI' ? data.limitacionesCual : 'N/A', 95, y, 194);
    y += rowGap;

    // 9. ESTADO CIVIL + N° DE HIJOS
    drawField('ESTADO CIVIL:', data.estadoCivil, 13, y, 102);
    drawField('N° DE HIJOS:', data.numeroHijos, 107, y, 194);
    y += rowGap;

    // 10. USA ANTEOJOS?
    drawField('USA ANTEOJOS?:', data.usaAnteojos, 13, y, 194);
    y += rowGap;

    // 11. DIRECCIÓN DE LA RESIDENCIA
    drawField('DIRECCIÓN DE LA RESIDENCIA:', data.direccionResidencia, 13, y, 194);
    y += rowGap;

    // 12. BARRIO + TELÉFONO
    drawField('BARRIO:', data.barrio, 13, y, 102);
    drawField('TELÉFONO:', data.telefono, 107, y, 194);
    y += rowGap;

    // 13. N° CELULAR + E-MAIL
    drawField('N° CELULAR:', data.celular, 13, y, 95);
    drawField('E-MAIL:', data.email, 100, y, 194);
    y += rowGap;

    // 14. NIVEL DE ESTUDIOS
    drawField('NIVEL DE ESTUDIOS:', data.nivelEstudios, 13, y, 194);
    y += rowGap + 2;

    // 15. FECHA DE INGRESO A LA BRIGADA
    drawField('FECHA DE INGRESO A LA BRIGADA:', data.fechaIngresoBrigada, 13, y, 194);
    y += 10;

    // Declaración de aceptación
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('En caso de ser aceptado en la BRIGADA DE EMERGENCIA el suscrito hace constar:', 13, y);
    y += 6.5;

    const compromisos = [
      '- MI PARTICIPACION en la Brigada de Emergencias es VOLUNTARIA.',
      '- Esta participación no constituye un trabajo adicional, o suplementario al que me ha asignado la empresa.',
      '- La empresa no está obligada al pago de remuneración alguna por mi participación en la Brigada.',
      '- Me comprometo a cumplir con las normas que regulan el funcionamiento de la Brigada.',
      '- Cuando termine mi participación en la brigada de emergencia, me comprometo a devolver los elementos entregados como parte del equipo de un brigadista.',
    ];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    compromisos.forEach((line) => {
      const wrapped = doc.splitTextToSize(line, pageW - 26);
      doc.text(wrapped, 13, y);
      y += wrapped.length * 4.6 + 0.8;
    });

    y += 9;

    // Firmas y Celular final
    const sigLineX1 = 62;
    const sigLineX2 = 152;

    // FIRMA DEL SOLICITANTE
    if (data.firmaSolicitante) {
      safeAddImage(doc, data.firmaSolicitante, sigLineX1 + 10, y - 13, 44, 12.5);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text('FIRMA DEL SOLICITANTE', 13, y);
    doc.line(sigLineX1, y + 0.8, sigLineX2, y + 0.8);
    y += 11;

    // NUMERO CELULAR
    doc.text('NUMERO CELULAR', 13, y);
    doc.line(sigLineX1, y + 0.8, sigLineX2, y + 0.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(10, 41, 88);
    doc.text(data.numeroCelularFirma || data.celular || '', sigLineX1 + 2, y - 0.3);
    y += 13;

    // VoBo ANALISTA SST
    if (data.voboAnalistaSSTFirma) {
      safeAddImage(doc, data.voboAnalistaSSTFirma, sigLineX1 + 10, y - 13, 44, 12.5);
    }
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text('VoBo ANALISTA SST', 13, y);
    doc.line(sigLineX1, y + 0.8, sigLineX2, y + 0.8);
    if (data.voboAnalistaSSTNombre) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(data.voboAnalistaSSTNombre, sigLineX1 + 2, y + 4.5);
    }

    // Footer discreto
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `MG Consultores S.A.S. | Brigada de Emergencias | ${data.numeroActa}`,
      pageW / 2,
      pageH - 10,
      { align: 'center' }
    );

    const safeName = (data.nombreApellidos || data.cedula || 'Brigadista')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    return finalizePdfResult(
      doc,
      `Acta_Inscripcion_Brigada_${safeName}.pdf`,
      `Acta de Inscripción — ${data.nombreApellidos}`
    );
  },

  /**
   * Genera el PDF oficial de la "HOJA DE VIDA DEL BRIGADISTA Y/O LIDER EVACUACIÓN"
   * replicando exactamente las secciones 1 a 7 de la plantilla de MG Consultores S.A.S.
   */
  async generateHojaVidaPdf(data: BrigadaHojaVida): Promise<GeneratedPdfResult> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;
    const innerW = pageW - margin * 2;
    const logoDataUrl = await loadImageAsDataUrl(LOGO_URL);

    // Outer frame
    doc.setDrawColor(10, 41, 88);
    doc.setLineWidth(0.5);
    doc.rect(margin, margin, innerW, pageH - margin * 2);

    // Top Header Table: Logo box (42mm) + 3 stacked title boxes
    const logoBoxW = 42;
    const hdrH = 22;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.rect(margin, margin, logoBoxW, hdrH);
    if (logoDataUrl) {
      safeAddImage(doc, logoDataUrl, margin + 3, margin + 2.5, 36, 17);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(210, 20, 20);
      doc.text('MG Consultores', margin + 5, margin + 12);
    }

    const titleX = margin + logoBoxW;
    const titleW = innerW - logoBoxW;
    const rowH = hdrH / 3;
    doc.rect(titleX, margin, titleW, rowH);
    doc.rect(titleX, margin + rowH, titleW, rowH);
    doc.rect(titleX, margin + rowH * 2, titleW, rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('MG CONSULTORES S.A.S', titleX + titleW / 2, margin + 5, { align: 'center' });
    doc.text('HOJA DE VIDA DEL BRIGADISTA Y/O LÍDER EVACUACIÓN', titleX + titleW / 2, margin + rowH + 5, { align: 'center' });
    doc.text('SEGURIDAD Y SALUD EN EL TRABAJO', titleX + titleW / 2, margin + rowH * 2 + 5, { align: 'center' });

    let y = margin + hdrH;

    // Fecha de Solicitud de ingreso row
    const solParts = splitDateParts(data.fechaSolicitud);
    doc.rect(margin, y, innerW, 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Fecha de Solicitud de ingreso', margin + 6, y + 4.2);
    doc.text(`DD: ${solParts.dd || '__'}`, margin + 62, y + 4.2);
    doc.text(`MM: ${solParts.mm || '__'}`, margin + 82, y + 4.2);
    doc.text(`AAAA: ${solParts.aaaa || '____'}`, margin + 102, y + 4.2);
    doc.setFont('helvetica', 'normal');
    doc.text(`Sede: ${data.sedeId}   |   Rol: ${data.rolBrigada || 'Brigadista'}`, pageW - margin - 4, y + 4.2, { align: 'right' });
    y += 6;

    // Banner helper
    const drawSectionBanner = (title: string, curY: number): number => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, curY, innerW, 5.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(10, 41, 88);
      doc.text(title, pageW / 2, curY + 3.9, { align: 'center' });
      return curY + 5.5;
    };

    // 1. Datos laborales + Foto
    y = drawSectionBanner('1. Datos laborales del Candidato a Brigadista', y);
    const sec1H = 33;
    const photoW = 36;
    const leftSec1W = innerW - photoW;

    doc.rect(margin, y, leftSec1W, sec1H);
    doc.rect(margin + leftSec1W, y, photoW, sec1H);

    const laboralFields: Array<[string, string]> = [
      ['Apellidos y Nombres', data.apellidosNombres],
      ['Área de Trabajo', data.areaTrabajo],
      ['Cargo desempeñado', data.cargoDesempenado],
      ['Antigüedad en la compañía (meses)', data.antiguedadMeses ? `${data.antiguedadMeses} meses` : ''],
      ['Nombre del Jefe Inmediato', data.nombreJefeInmediato],
      ['Celular', data.celularLaboral],
    ];

    const itemH = sec1H / laboralFields.length;
    laboralFields.forEach(([label, val], i) => {
      const ly = y + i * itemH;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 23, 42);
      doc.text(label, margin + 2, ly + 4);
      doc.setDrawColor(100, 116, 139);
      doc.line(margin + 56, ly + 4.5, margin + leftSec1W - 3, ly + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(10, 41, 88);
      const clipped = doc.splitTextToSize(String(val || ''), leftSec1W - 62)[0] || '';
      doc.text(clipped, margin + 57, ly + 3.9);
    });

    if (data.fotoBrigadista && data.fotoBrigadista.startsWith('data:image')) {
      safeAddImage(doc, data.fotoBrigadista, margin + leftSec1W + 2, y + 1.5, photoW - 4, sec1H - 3);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text('ESPACIO PARA LA\nFOTO DEL\nBRIGADISTA', margin + leftSec1W + photoW / 2, y + 13, {
        align: 'center',
      });
    }
    y += sec1H;

    // 2. Datos Personales del Brigadista
    y = drawSectionBanner('2. Datos Personales del Brigadista', y);
    const sec2H = 34;
    doc.setDrawColor(15, 23, 42);
    doc.rect(margin, y, innerW, sec2H);

    const drawInlineField = (label: string, val: string, fx: number, fy: number, fEndX: number) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(label, fx, fy);
      const lw = doc.getTextWidth(label) + 1.5;
      doc.setDrawColor(100, 116, 139);
      doc.line(fx + lw, fy + 0.6, fEndX, fy + 0.6);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(10, 41, 88);
      const maxW = Math.max(8, fEndX - (fx + lw) - 1);
      const clipped = doc.splitTextToSize(String(val || ''), maxW)[0] || '';
      doc.text(clipped, fx + lw + 1, fy);
    };

    const s2y = y + 4.8;
    drawInlineField('No. De Cedula:', data.cedula, margin + 2, s2y, margin + 66);
    drawInlineField('Edad:', data.edad, margin + 68, s2y, margin + 96);
    drawInlineField('No. Celular:', data.celularPersonal, margin + 98, s2y, margin + 150);
    drawInlineField('GR. Sang y RH:', data.grupoSanguineoRH, margin + 152, s2y, pageW - margin - 2);

    drawInlineField('Estatura (mts):', data.estaturaMts, margin + 2, s2y + 5.6, margin + 60);
    drawInlineField('Peso (Kg):', data.pesoKg, margin + 64, s2y + 5.6, margin + 115);
    drawInlineField('Estado Civil:', data.estadoCivil, margin + 119, s2y + 5.6, pageW - margin - 2);

    const nacParts = splitDateParts(data.fechaNacimiento);
    drawInlineField(
      'Fecha de Nacimiento:',
      nacParts.dd ? `${nacParts.dd} / ${nacParts.mm} / ${nacParts.aaaa}` : data.fechaNacimiento,
      margin + 2,
      s2y + 11.2,
      margin + 106
    );
    drawInlineField('Lugar de Nacimiento:', data.lugarNacimiento, margin + 110, s2y + 11.2, pageW - margin - 2);

    drawInlineField('Dirección de domicilio brigadista:', data.direccionDomicilio, margin + 2, s2y + 16.8, margin + 130);
    drawInlineField('Teléfonos:', data.telefonos, margin + 133, s2y + 16.8, pageW - margin - 2);

    drawInlineField('En caso de emergencia avisar a:', data.contactoEmergenciaNombre, margin + 2, s2y + 22.4, margin + 130);
    drawInlineField('Parentesco:', data.contactoEmergenciaParentesco, margin + 133, s2y + 22.4, pageW - margin - 2);

    drawInlineField('Teléfonos fijos del acudiente:', data.contactoEmergenciaTelefonosFijos, margin + 2, s2y + 28, margin + 130);
    drawInlineField('Celular acud:', data.contactoEmergenciaCelular, margin + 133, s2y + 28, pageW - margin - 2);

    y += sec2H;

    // 3. Experiencia previa en Brigadas o Grupos de Socorro
    y = drawSectionBanner('3. Experiencia previa en Brigadas o Grupos de Socorro', y);
    const expRows = (data.experienciasPrevias || []).map((e) => [
      e.nombreGrupo || '',
      e.empresa || '',
      e.cargoGrupo || '',
      e.tiempoMeses ? `${e.tiempoMeses} meses` : '',
    ]);
    while (expRows.length < 3) expRows.push(['', '', '', '']);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Nombre del grupo o Brigada', 'Empresa', 'Cargo en el Grupo', 'Tiempo en meses']],
      body: expRows,
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 1.5, lineColor: [15, 23, 42], lineWidth: 0.25, textColor: [15, 23, 42] },
      headStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center' },
      columnStyles: {
        0: { cellWidth: 60 },
        1: { cellWidth: 52 },
        2: { cellWidth: 50 },
        3: { cellWidth: innerW - 162, halign: 'center' },
      },
    });
    y = (doc as any).lastAutoTable.finalY;

    // 4. Capacitaciones recibidas en brigadas o temas relacionados
    y = drawSectionBanner('4. Capacitaciones recibidas en brigadas o temas relacionados', y);
    const capRows = (data.capacitaciones || []).map((c) => [
      c.nombreCurso || '',
      c.duracionHoras ? `${c.duracionHoras} horas` : '',
      c.institucion || '',
    ]);
    while (capRows.length < 3) capRows.push(['', '', '']);

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Nombre del Curso', 'Tiempo de duración en horas', 'Institución']],
      body: capRows,
      theme: 'grid',
      styles: { fontSize: 7.4, cellPadding: 1.5, lineColor: [15, 23, 42], lineWidth: 0.25, textColor: [15, 23, 42] },
      headStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center' },
      columnStyles: {
        0: { cellWidth: 94 },
        1: { cellWidth: 44, halign: 'center' },
        2: { cellWidth: innerW - 138 },
      },
    });
    y = (doc as any).lastAutoTable.finalY;

    // Check remaining height; add page if tight for sections 6 & 7
    if (pageH - y < 78) {
      doc.addPage();
      doc.setDrawColor(10, 41, 88);
      doc.setLineWidth(0.5);
      doc.rect(margin, margin, innerW, pageH - margin * 2);
      y = margin + 4;
    }

    // 6. Estado de Salud
    y = drawSectionBanner('6. Estado de Salud', y);
    const sec6H = 34;
    doc.setDrawColor(15, 23, 42);
    doc.rect(margin, y, innerW, sec6H);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      '¿Hay razones médicas que limiten su desempeño en la brigada? (Si su respuesta es SI, especifique cuáles)',
      pageW / 2,
      y + 4.2,
      { align: 'center' }
    );
    doc.line(margin, y + 5.8, pageW - margin, y + 5.8);

    const saludTexto =
      data.tieneLimitacionesMedicas === 'SI'
        ? `SI: ${data.razonesMedicasDetalle || 'Presenta condición médica reportada.'}`
        : 'NO: Sin limitaciones médicas reportadas por el candidato.';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(10, 41, 88);
    const saludWrapped = doc.splitTextToSize(saludTexto, innerW - 8);
    doc.text(saludWrapped.slice(0, 3), margin + 4, y + 10);

    // Firma Candidato
    if (data.firmaCandidato) {
      safeAddImage(doc, data.firmaCandidato, pageW / 2 - 20, y + 15, 40, 12);
    }
    doc.setDrawColor(15, 23, 42);
    doc.line(pageW / 2 - 34, y + 28, pageW / 2 + 34, y + 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    doc.text('Firma del Candidato a Brigadista', pageW / 2, y + 32, { align: 'center' });
    y += sec6H;

    // Espacio para uso exclusivo del Médico — 7. Concepto del Médico
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, innerW, 5.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Espacio para uso exclusivo del Médico', pageW / 2, y + 3.9, { align: 'center' });
    y += 5.5;

    const remainingH = Math.max(40, pageH - margin - y);
    doc.rect(margin, y, innerW, remainingH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(10, 41, 88);
    doc.text('7. Concepto del Médico', pageW / 2, y + 4.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('¿Se acepta al candidato en la Brigada?', margin + 22, y + 10.5);

    // Checkboxes Sí / No
    doc.rect(margin + 90, y + 7.5, 3.5, 3.5);
    doc.text('Sí', margin + 96, y + 10.5);
    if (data.aceptaCandidato === 'SI') {
      doc.setTextColor(16, 120, 60);
      doc.text('X', margin + 90.8, y + 10.3);
    }
    doc.setTextColor(15, 23, 42);
    doc.rect(margin + 114, y + 7.5, 3.5, 3.5);
    doc.text('No', margin + 120, y + 10.5);
    if (data.aceptaCandidato === 'NO') {
      doc.setTextColor(210, 20, 20);
      doc.text('X', margin + 114.8, y + 10.3);
    }

    doc.setTextColor(15, 23, 42);
    doc.text('Justificación del concepto:', margin + 3, y + 15.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(10, 41, 88);
    const justLines = doc.splitTextToSize(
      data.justificacionConcepto || 'Pendiente de valoración médica ocupacional.',
      innerW - 8
    );
    doc.text(justLines.slice(0, 3), margin + 4, y + 20);

    const conParts = splitDateParts(data.fechaConcepto);
    const bottomY = y + remainingH - 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Fecha del Concepto:  DD ${conParts.dd || '___'}   MM ${conParts.mm || '___'}   AAAA ${conParts.aaaa || '_____'}`,
      margin + 4,
      bottomY
    );

    if (data.firmaMedico) {
      safeAddImage(doc, data.firmaMedico, pageW / 2 - 4, bottomY - 12, 38, 11);
    }
    doc.line(pageW / 2 - 12, bottomY, pageW - margin - 6, bottomY);
    doc.text(
      data.nombreMedico ? `Firma del Médico — ${data.nombreMedico}` : 'Firma del Médico',
      pageW / 2 + 28,
      bottomY + 3.8,
      { align: 'center' }
    );

    const safeName = (data.apellidosNombres || data.cedula || 'Brigadista')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    return finalizePdfResult(
      doc,
      `Hoja_Vida_Brigadista_${safeName}.pdf`,
      `Hoja de Vida — ${data.apellidosNombres}`
    );
  },

  /**
   * Genera PDF oficial del Concepto de Aptitud Médica del Brigadista
   */
  async generateConceptoAptitudPdf(data: BrigadaConceptoAptitud): Promise<GeneratedPdfResult> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const logoDataUrl = await loadImageAsDataUrl(LOGO_URL);

    doc.setFillColor(10, 41, 88);
    doc.rect(0, 0, pageW, 28, 'F');
    doc.setFillColor(230, 0, 0);
    doc.rect(0, 28, pageW, 3, 'F');

    if (logoDataUrl) {
      safeAddImage(doc, logoDataUrl, 12, 5, 28, 16);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('MG CONSULTORES S.A.S.', 46, 13);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('CONCEPTO DE APTITUD MÉDICA — BRIGADA DE EMERGENCIAS', 46, 20);

    doc.setTextColor(10, 41, 88);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('CERTIFICADO DE APTITUD PARA INTEGRANTE DE BRIGADA', 14, 42);

    const aptitudTexto =
      data.aceptaCandidato === 'SI'
        ? 'APTO — ACEPTADO EN LA BRIGADA DE EMERGENCIAS'
        : data.aceptaCandidato === 'NO'
        ? 'NO APTO — NO ACEPTADO EN LA BRIGADA DE EMERGENCIAS'
        : 'PENDIENTE DE EVALUACIÓN MÉDICA';

    autoTable(doc, {
      startY: 47,
      body: [
        ['Nombre Brigadista:', data.nombreBrigadista, 'Cédula:', `C.C. ${data.cedula}`],
        ['Sede Operativa:', data.sedeId, 'Área / Cargo:', `${data.area || 'N/A'} / ${data.cargo || 'N/A'}`],
        ['Rol en Brigada:', data.rolBrigada || 'Brigadista Integral', 'Fecha Concepto:', data.fechaConcepto || 'Pendiente'],
        ['Vigencia Hasta:', data.fechaVigenciaHasta || 'Según profesiograma', 'IPS / Entidad:', data.ipsEntidad || 'Medicina Ocupacional'],
      ],
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [10, 41, 88], cellWidth: 38 },
        1: { cellWidth: 58 },
        2: { fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [10, 41, 88], cellWidth: 34 },
        3: { cellWidth: 58 },
      },
    });

    let y = (doc as any).lastAutoTable.finalY + 8;

    autoTable(doc, {
      startY: y,
      head: [['RESULTADO DE APTITUD MÉDICA']],
      body: [[aptitudTexto]],
      theme: 'grid',
      headStyles: { fillColor: [10, 41, 88], textColor: [255, 255, 255], halign: 'center' },
      styles: {
        fontSize: 11,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 4,
        textColor:
          data.aceptaCandidato === 'SI'
            ? [16, 120, 60]
            : data.aceptaCandidato === 'NO'
            ? [200, 20, 20]
            : [146, 64, 14],
      },
    });

    y = (doc as any).lastAutoTable.finalY + 8;

    autoTable(doc, {
      startY: y,
      body: [
        ['Justificación del Concepto Médico:', data.justificacionConcepto || 'Sin observaciones registradas.'],
        ['Restricciones / Recomendaciones:', data.restriccionesRecomendaciones || 'Ninguna registrada.'],
      ],
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3.5 },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], textColor: [10, 41, 88], cellWidth: 56 },
        1: { cellWidth: 132 },
      },
    });

    y = (doc as any).lastAutoTable.finalY + 26;
    if (data.firmaMedico) {
      safeAddImage(doc, data.firmaMedico, pageW / 2 - 25, y - 20, 50, 18);
    }
    doc.setDrawColor(148, 163, 184);
    doc.line(pageW / 2 - 42, y, pageW / 2 + 42, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(data.nombreMedico || 'Médico Evaluador SST', pageW / 2, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      data.registroMedico ? `Registro Médico: ${data.registroMedico}` : 'Firma del Médico Ocupacional',
      pageW / 2,
      y + 9.5,
      { align: 'center' }
    );

    const safeName = (data.nombreBrigadista || data.cedula || 'Brigadista')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    return finalizePdfResult(
      doc,
      `Concepto_Aptitud_${safeName}.pdf`,
      `Concepto de Aptitud — ${data.nombreBrigadista}`
    );
  },

  /**
   * Exporta el listado consolidado de brigadistas a Excel (.xlsx)
   */
  exportListadoToExcel(rows: BrigadistaConsolidado[], fileName = 'Listado_Brigadistas_MG_SST') {
    const formatted = rows.map((r, idx) => ({
      'Item': idx + 1,
      'Cédula': r.cedula,
      'Nombre Completo': r.nombre,
      'Sede': r.sedeId,
      'Área': r.area,
      'Cargo': r.cargo,
      'Rol en Brigada': r.rolBrigada,
      'Celular': r.celular || 'N/A',
      'RH': r.grupoSanguineoRH || 'N/A',
      'EPS': r.eps || 'N/A',
      'ARL': r.arl || 'N/A',
      'Fecha Ingreso Brigada': r.fechaIngresoBrigada || 'N/A',
      'Acta Inscripción': r.inscripcion ? `Diligenciada (${r.inscripcion.numeroActa})` : 'Pendiente',
      'Hoja de Vida': r.hojaVida ? `Diligenciada (${r.hojaVida.codigoDocumento})` : 'Pendiente',
      'Concepto Aptitud':
        r.estadoAptitud === 'APTO'
          ? 'APTO (Aceptado)'
          : r.estadoAptitud === 'NO_APTO'
          ? 'NO APTO'
          : 'PENDIENTE',
      'Estado Brigadista': r.estadoBrigadista,
    }));

    const ws = XLSX.utils.json_to_sheet(formatted);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Brigadistas');
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 30 },
      { wch: 10 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
      { wch: 14 },
      { wch: 8 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 22 },
      { wch: 18 },
      { wch: 16 },
    ];
    XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().split('T')[0]}.xlsx`);
  },

  /**
   * Genera el PDF oficial de ENTREGA DE BOTIQUIN E INCENTIVO (formato horizontal)
   */
  async generateBotiquinIncentivoPdf(
    records: BrigadaBotiquinIncentivo[],
    sedeLabel = 'Todas las Sedes'
  ): Promise<GeneratedPdfResult> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const logoDataUrl = await loadImageAsDataUrl(LOGO_URL);

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.3);
    doc.rect(10, 8, pageW - 20, 20);
    doc.line(52, 8, 52, 28);
    if (logoDataUrl) {
      safeAddImage(doc, logoDataUrl, 13, 10, 36, 15);
    }

    doc.setFillColor(0, 112, 192);
    doc.rect(52, 8, pageW - 62, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('ENTREGA DE BOTIQUIN E INCENTIVO', 52 + (pageW - 62) / 2, 17, {
      align: 'center',
    });
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `MG CONSULTORES S.A.S. — SG-SST · Sede: ${sedeLabel} · Fecha: ${new Date().toLocaleDateString('es-CO')}`,
      52 + (pageW - 62) / 2,
      23.5,
      { align: 'center' }
    );

    const bodyRows = records.map((r, idx) => [
      String(r.numeroItem || idx + 1),
      r.nombresApellidos,
      r.area,
      r.estadoBotiquin,
      r.tapabocas,
      r.monogafas,
      r.guantesVaqueta,
      r.guanteQuirurgico,
      r.silbato,
      r.libreta,
    ]);

    autoTable(doc, {
      startY: 31,
      margin: { left: 10, right: 10 },
      head: [
        [
          'N°',
          'NOMBRES Y APELLIDOS',
          'AREA',
          'ESTADO DEL BOTIQUIN',
          'TAPABOCAS',
          'MONOGAFAS',
          'GUANTES DE VAQUETA',
          'GUANTE QUIRURGICO',
          'SILBATO',
          'LIBRETA',
        ],
      ],
      body:
        bodyRows.length > 0
          ? bodyRows
          : [['-', 'Sin registros en esta selección', '-', '-', '-', '-', '-', '-', '-', '-']],
      theme: 'grid',
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 7.5,
        halign: 'center',
        valign: 'middle',
        lineColor: [30, 41, 59],
        lineWidth: 0.25,
      },
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
        halign: 'center',
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 11, fontStyle: 'bold' },
        1: { cellWidth: 50, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 28, halign: 'left' },
        3: { cellWidth: 32 },
        4: { cellWidth: 24 },
        5: { cellWidth: 24 },
        6: { cellWidth: 32 },
        7: { cellWidth: 32 },
        8: { cellWidth: 22 },
        9: { cellWidth: 22 },
      },
    });

    return finalizePdfResult(
      doc,
      `Entrega_Botiquin_Incentivo_${new Date().toISOString().split('T')[0]}.pdf`,
      'Entrega de Botiquín e Incentivo'
    );
  },

  /**
   * Exporta registros de Entrega de Botiquín e Incentivo a Excel (.xlsx)
   */
  exportBotiquinIncentivoToExcel(
    records: BrigadaBotiquinIncentivo[],
    fileName = 'Entrega_Botiquin_Incentivo_MG_SST'
  ) {
    const formatted = records.map((r, idx) => ({
      'N°': r.numeroItem || idx + 1,
      'NOMBRES Y APELLIDOS': r.nombresApellidos,
      'AREA': r.area,
      'ESTADO DEL BOTIQUIN': r.estadoBotiquin,
      'TAPABOCAS': r.tapabocas,
      'MONOGAFAS': r.monogafas,
      'GUANTES DE VAQUETA': r.guantesVaqueta,
      'GUANTE QUIRURGICO': r.guanteQuirurgico,
      'SILBATO': r.silbato,
      'LIBRETA': r.libreta,
      'Sede': r.sedeId,
      'Fecha Entrega': r.fechaEntrega || '',
      'Observaciones': r.observaciones || '',
    }));

    const ws = XLSX.utils.json_to_sheet(formatted);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Botiquin_Incentivo');
    ws['!cols'] = [
      { wch: 6 },
      { wch: 30 },
      { wch: 20 },
      { wch: 22 },
      { wch: 15 },
      { wch: 15 },
      { wch: 20 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
      { wch: 10 },
      { wch: 14 },
      { wch: 28 },
    ];
    XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().split('T')[0]}.xlsx`);
  },
};
