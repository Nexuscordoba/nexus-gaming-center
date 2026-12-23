import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import { supabase } from './supabase';

export interface TarjetaFidelizacion {
  id: string;
  codigo_corto: string;
  token_qr: string;
  sellos_actuales: number;
  total_menus_historicos: number;
  gratis_canjeados: number;
  cliente_nombre: string | null;
  cliente_email: string | null;
  cliente_telefono: string | null;
  activa: boolean;
  created_at: string;
  updated_at: string;
}

export interface MovimientoFidelizacion {
  id: string;
  tarjeta_id?: string;
  tipo: 'SELLO' | 'CANJE_GRATIS' | 'RECUPERACION_REEMISION';
  sellos_antes: number;
  sellos_despues: number;
  empleado_nombre: string;
  nota: string | null;
  created_at: string;
}

export interface ConsultaTarjetaResult {
  tarjeta: TarjetaFidelizacion;
  movimientos: MovimientoFidelizacion[];
}

const TEMPLATE_PDF_URL = '/tarjeta-menu-nexus-doble-cara.pdf?v=3';
const FRONT_BG_URL = '/tarjeta-menu-nexus-fondo-delantera.png?v=3';

// Dimensiones tarjeta de crédito estándar: 85,6 mm × 54 mm (ratio 1.585:1)
// Con sangrado de 3 mm por cada lado (91,6 × 60 mm) + margen exterior de 5 mm para marcas de corte (101,6 × 70 mm).
// A 15 px/mm (~381 DPI): 1524 × 1050 px.
const PT_PER_MM = 72 / 25.4;
const PX_PER_MM = 15;
const CARD_WIDTH_MM = 85.6;
const CARD_HEIGHT_MM = 54;
const BLEED_MM = 3;
const CROP_MARGIN_MM = 5;
const TRIM_OFFSET_MM = BLEED_MM + CROP_MARGIN_MM; // 8 mm desde el borde exterior hasta la línea de corte

const SHEET_WIDTH_MM = CARD_WIDTH_MM + TRIM_OFFSET_MM * 2; // 101.6 mm
const SHEET_HEIGHT_MM = CARD_HEIGHT_MM + TRIM_OFFSET_MM * 2; // 70.0 mm

const CARD_JPG_WIDTH = Math.round(SHEET_WIDTH_MM * PX_PER_MM); // 1524 px
const CARD_JPG_HEIGHT = Math.round(SHEET_HEIGHT_MM * PX_PER_MM); // 1050 px
const CARD_JPG_QUALITY = 0.98;

export function getFidelidadUrl(tokenQr: string): string {
  if (typeof window === 'undefined') return `/fidelidad/${tokenQr}`;
  return `${window.location.origin}/fidelidad/${encodeURIComponent(tokenQr)}`;
}

export function extraerTokenDeTextoQr(texto: string): string | null {
  const limpio = (texto || '').trim();
  if (!limpio) return null;

  // Coincidir con /fidelidad/<token> o #/fidelidad/<token> o #fidelidad/<token>
  const matchRuta = limpio.match(/fidelidad\/([a-zA-Z0-9_-]+)/i);
  if (matchRuta && matchRuta[1]) {
    return matchRuta[1];
  }

  // Si es un token hex directo de 16-64 chars
  if (/^[a-f0-9]{16,64}$/i.test(limpio)) {
    return limpio;
  }

  return null;
}

export async function generarQrDataUrl(tokenQr: string, size = 320): Promise<string> {
  const url = getFidelidadUrl(tokenQr);
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H',
    margin: 1,
    width: size,
    color: {
      dark: '#000000',
      light: '#FFFFFF'
    }
  });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Genera un PDF listo para imprimir usando EXACTAMENTE la plantilla
 * public/tarjeta-menu-nexus-doble-cara.pdf, colocando en la cara delantera (página 1)
 * el QR único de mayor tamaño (corrección de errores H) con margen blanco y el código legible NX-XXXX
 * sin tapar el logotipo, el título, el lema ni los datos de contacto.
 * La cara trasera (página 2) queda fiel al diseño original con las 10 casillas de sellos.
 */
export async function generarPdfTarjetas(
  tarjetas: TarjetaFidelizacion[],
  nombreArchivo?: string
): Promise<void> {
  if (!tarjetas || tarjetas.length === 0) {
    throw new Error('No hay tarjetas seleccionadas para generar el PDF.');
  }

  const response = await fetch(TEMPLATE_PDF_URL);
  if (!response.ok) {
    throw new Error('No se pudo cargar la plantilla PDF base (/tarjeta-menu-nexus-doble-cara.pdf).');
  }

  const templateBytes = await response.arrayBuffer();
  const templateDoc = await PDFDocument.load(templateBytes);

  if (templateDoc.getPageCount() < 2) {
    throw new Error('La plantilla PDF debe tener al menos 2 páginas (cara delantera y cara trasera).');
  }

  const outDoc = await PDFDocument.create();
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

  const sheetW = SHEET_WIDTH_MM * PT_PER_MM;
  const sheetH = SHEET_HEIGHT_MM * PT_PER_MM;
  const bleedOriginX = CROP_MARGIN_MM * PT_PER_MM;
  const bleedOriginY = CROP_MARGIN_MM * PT_PER_MM;
  const bleedW = (CARD_WIDTH_MM + BLEED_MM * 2) * PT_PER_MM;
  const bleedH = (CARD_HEIGHT_MM + BLEED_MM * 2) * PT_PER_MM;
  const trimX = TRIM_OFFSET_MM * PT_PER_MM;
  const trimY = TRIM_OFFSET_MM * PT_PER_MM;
  const trimW = CARD_WIDTH_MM * PT_PER_MM;
  const trimH = CARD_HEIGHT_MM * PT_PER_MM;
  const markGap = 1 * PT_PER_MM;
  const markLen = (CROP_MARGIN_MM - 1) * PT_PER_MM;

  const dibujarMarcasCortePdf = (page: any) => {
    page.setBleedBox(bleedOriginX, bleedOriginY, bleedW, bleedH);
    page.setTrimBox(trimX, trimY, trimW, trimH);

    const black = rgb(0, 0, 0);
    const thickness = 0.5;
    // Esquinas horizontales (arriba y abajo)
    const xs = [trimX, trimX + trimW];
    const ys = [trimY, trimY + trimH];
    for (const x of xs) {
      // Abajo
      page.drawLine({
        start: { x, y: bleedOriginY - markGap },
        end: { x, y: bleedOriginY - markGap - markLen },
        thickness,
        color: black
      });
      // Arriba
      page.drawLine({
        start: { x, y: bleedOriginY + bleedH + markGap },
        end: { x, y: bleedOriginY + bleedH + markGap + markLen },
        thickness,
        color: black
      });
    }
    for (const y of ys) {
      // Izquierda
      page.drawLine({
        start: { x: bleedOriginX - markGap, y },
        end: { x: bleedOriginX - markGap - markLen, y },
        thickness,
        color: black
      });
      // Derecha
      page.drawLine({
        start: { x: bleedOriginX + bleedW + markGap, y },
        end: { x: bleedOriginX + bleedW + markGap + markLen, y },
        thickness,
        color: black
      });
    }
  };

  const [tplFrontEmbedded, tplBackEmbedded] = await outDoc.embedPdf(templateDoc, [0, 1]);

  for (const tarjeta of tarjetas) {
    const frontPage = outDoc.addPage([sheetW, sheetH]);
    frontPage.drawPage(tplFrontEmbedded, {
      x: bleedOriginX,
      y: bleedOriginY,
      width: bleedW,
      height: bleedH
    });

    // Generar QR con alta corrección de errores (nivel H) en alta resolución
    const qrDataUrl = await generarQrDataUrl(tarjeta.token_qr, 600);
    const qrBytes = dataUrlToUint8Array(qrDataUrl);
    const qrImage = await outDoc.embedPng(qrBytes);

    // Posición dentro del área de corte (desplazada bleedOriginX, bleedOriginY)
    const quietZoneX = bleedOriginX + 10;
    const quietZoneY = bleedOriginY + 72;
    const quietZoneSize = 48;
    const qrPadding = 3.5;

    // Fondo blanco con borde dorado para garantizar alto contraste y zona de quietud
    frontPage.drawRectangle({
      x: quietZoneX,
      y: quietZoneY,
      width: quietZoneSize,
      height: quietZoneSize,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.96, 0.72, 0.2),
      borderWidth: 1
    });

    frontPage.drawImage(qrImage, {
      x: quietZoneX + qrPadding,
      y: quietZoneY + qrPadding,
      width: quietZoneSize - qrPadding * 2,
      height: quietZoneSize - qrPadding * 2
    });

    // Etiqueta legible NX-XXXX centrada debajo del QR sobre pastilla oscura
    const codeText = tarjeta.codigo_corto;
    const codeFontSize = 7.5;
    const codeWidth = fontBold.widthOfTextAtSize(codeText, codeFontSize);
    const pillPadX = 4;
    const pillW = codeWidth + pillPadX * 2;
    const pillH = 11;
    const pillX = quietZoneX + (quietZoneSize - pillW) / 2;
    const pillY = quietZoneY - pillH - 3;

    frontPage.drawRectangle({
      x: pillX,
      y: pillY,
      width: pillW,
      height: pillH,
      color: rgb(0.06, 0.08, 0.1),
      borderColor: rgb(0.96, 0.72, 0.2),
      borderWidth: 0.6
    });

    frontPage.drawText(codeText, {
      x: pillX + pillPadX,
      y: pillY + 3,
      size: codeFontSize,
      font: fontBold,
      color: rgb(0.99, 0.83, 0.3)
    });

    dibujarMarcasCortePdf(frontPage);

    const backPage = outDoc.addPage([sheetW, sheetH]);
    backPage.drawPage(tplBackEmbedded, {
      x: bleedOriginX,
      y: bleedOriginY,
      width: bleedW,
      height: bleedH
    });
    dibujarMarcasCortePdf(backPage);
  }

  const pdfBytes = await outDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download =
    nombreArchivo ||
    (tarjetas.length === 1
      ? `Tarjeta_Menu_Nexus_${tarjetas[0].codigo_corto}.pdf`
      : `Lote_Tarjetas_Menu_Nexus_${tarjetas.length}_uds.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
    img.src = src;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = CARD_JPG_QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo generar la imagen JPG de la tarjeta.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function descargarBlob(blob: Blob, nombreArchivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function mmToPxX(mmFromCenter: number): number {
  return (SHEET_WIDTH_MM / 2 + mmFromCenter) * PX_PER_MM;
}

function mmToPxY(mmFromCenterUp: number): number {
  return (SHEET_HEIGHT_MM / 2 - mmFromCenterUp) * PX_PER_MM;
}

function dibujarMarcasCorteCanvas(ctx: CanvasRenderingContext2D): void {
  const bleedLeft = CROP_MARGIN_MM * PX_PER_MM;
  const bleedTop = CROP_MARGIN_MM * PX_PER_MM;
  const bleedRight = (CROP_MARGIN_MM + CARD_WIDTH_MM + BLEED_MM * 2) * PX_PER_MM;
  const bleedBottom = (CROP_MARGIN_MM + CARD_HEIGHT_MM + BLEED_MM * 2) * PX_PER_MM;

  const trimLeft = TRIM_OFFSET_MM * PX_PER_MM;
  const trimTop = TRIM_OFFSET_MM * PX_PER_MM;
  const trimRight = (TRIM_OFFSET_MM + CARD_WIDTH_MM) * PX_PER_MM;
  const trimBottom = (TRIM_OFFSET_MM + CARD_HEIGHT_MM) * PX_PER_MM;

  const gap = 1 * PX_PER_MM;
  const len = (CROP_MARGIN_MM - 1) * PX_PER_MM;

  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;

  for (const x of [trimLeft, trimRight]) {
    ctx.beginPath();
    ctx.moveTo(x, bleedTop - gap);
    ctx.lineTo(x, bleedTop - gap - len);
    ctx.moveTo(x, bleedBottom + gap);
    ctx.lineTo(x, bleedBottom + gap + len);
    ctx.stroke();
  }

  for (const y of [trimTop, trimBottom]) {
    ctx.beginPath();
    ctx.moveTo(bleedLeft - gap, y);
    ctx.lineTo(bleedLeft - gap - len, y);
    ctx.moveTo(bleedRight + gap, y);
    ctx.lineTo(bleedRight + gap + len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function dibujarTextoDorado(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  font: string,
  fillColor = '#F7DAA0',
  glowColor = 'rgba(237, 173, 43, 0.55)'
): void {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(237, 173, 43, 0.35)';
  ctx.strokeText(texto, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = fillColor;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

function dibujarEstrella14Puntas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  const puntos = 14;
  ctx.beginPath();
  for (let i = 0; i < puntos * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / puntos;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

async function renderizarCaraDelanteraJpgBlob(tarjeta: TarjetaFidelizacion): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_JPG_WIDTH;
  canvas.height = CARD_JPG_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas 2D no disponible.');

  // Fondo blanco exterior para marcas de corte + sangrado de 3 mm
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_JPG_WIDTH, CARD_JPG_HEIGHT);

  const bleedPx = BLEED_MM * PX_PER_MM;
  const trimX = TRIM_OFFSET_MM * PX_PER_MM;
  const trimY = TRIM_OFFSET_MM * PX_PER_MM;
  const trimW = Math.round(CARD_WIDTH_MM * PX_PER_MM);
  const trimH = Math.round(CARD_HEIGHT_MM * PX_PER_MM);
  const bleedX = CROP_MARGIN_MM * PX_PER_MM;
  const bleedY = CROP_MARGIN_MM * PX_PER_MM;
  const bleedW = trimW + bleedPx * 2;
  const bleedH = trimH + bleedPx * 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(bleedX, bleedY, bleedW, bleedH);
  ctx.clip();

  ctx.fillStyle = '#121617';
  ctx.fillRect(bleedX, bleedY, bleedW, bleedH);

  const bgImg = await cargarImagen(FRONT_BG_URL);
  // Dibujar imagen en el área de corte y extender los bordes 3 mm hacia el sangrado
  ctx.drawImage(bgImg, trimX, trimY, trimW, trimH);
  // Borde superior e inferior extendidos 3 mm
  ctx.drawImage(bgImg, 0, 0, bgImg.width, 2, trimX, bleedY, trimW, bleedPx);
  ctx.drawImage(bgImg, 0, bgImg.height - 2, bgImg.width, 2, trimX, trimY + trimH, trimW, bleedPx);
  // Borde izquierdo y derecho extendidos 3 mm
  ctx.drawImage(bgImg, 0, 0, 2, bgImg.height, bleedX, bleedY, bleedPx, bleedH);
  ctx.drawImage(bgImg, bgImg.width - 2, 0, 2, bgImg.height, trimX + trimW, bleedY, bleedPx, bleedH);
  ctx.restore();

  // QR único de gran tamaño (16 × 16 mm = 240 × 240 px a 381 DPI) en zona lateral izquierda libre
  const qrDataUrl = await generarQrDataUrl(tarjeta.token_qr, 640);
  const qrImg = await cargarImagen(qrDataUrl);
  const qrBoxSize = 240;
  const qrBoxX = trimX + 48;
  const qrBoxY = trimY + 225;
  const qrPad = 14;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#F5B833';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.drawImage(qrImg, qrBoxX + qrPad, qrBoxY + qrPad, qrBoxSize - qrPad * 2, qrBoxSize - qrPad * 2);
  ctx.restore();

  // Código legible NX-XXXX debajo del QR sobre pastilla oscura de alto contraste
  ctx.save();
  ctx.font = '800 30px "Consolas", "Courier New", monospace';
  const codeText = tarjeta.codigo_corto;
  const textMetrics = ctx.measureText(codeText);
  const pillPadX = 16;
  const pillW = Math.max(150, textMetrics.width + pillPadX * 2);
  const pillH = 44;
  const pillX = qrBoxX + (qrBoxSize - pillW) / 2;
  const pillY = qrBoxY + qrBoxSize + 12;

  ctx.fillStyle = 'rgba(12, 16, 20, 0.92)';
  ctx.strokeStyle = '#F5B833';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.fillText(codeText, qrBoxX + qrBoxSize / 2, pillY + pillH / 2 + 1);
  ctx.restore();

  // Textos frontales en alta definición (mismas coordenadas en mm que la plantilla oficial)
  dibujarTextoDorado(
    ctx,
    'TARJETA DE MENÚS',
    mmToPxX(0),
    mmToPxY(-12.6),
    '900 84px "Montserrat", "Segoe UI", Arial, sans-serif'
  );

  ctx.save();
  ctx.font = 'italic 600 50px "Georgia", "Segoe UI", serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F5EDE0';
  ctx.fillText('¡Y el 10º va por la casa!', mmToPxX(0), mmToPxY(-18.6));
  ctx.restore();

  ctx.save();
  ctx.font = '500 33px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A8A899';
  ctx.fillText('Café Bar Nexus · Polígono Chinales 45, Córdoba', mmToPxX(0), mmToPxY(-23.0));
  ctx.restore();

  dibujarMarcasCorteCanvas(ctx);

  return canvasToJpegBlob(canvas, CARD_JPG_QUALITY);
}

async function renderizarCaraTraseraJpgBlob(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_JPG_WIDTH;
  canvas.height = CARD_JPG_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas 2D no disponible.');

  // Fondo blanco exterior para marcas de corte
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_JPG_WIDTH, CARD_JPG_HEIGHT);

  const bleedX = CROP_MARGIN_MM * PX_PER_MM;
  const bleedY = CROP_MARGIN_MM * PX_PER_MM;
  const bleedW = Math.round((CARD_WIDTH_MM + BLEED_MM * 2) * PX_PER_MM);
  const bleedH = Math.round((CARD_HEIGHT_MM + BLEED_MM * 2) * PX_PER_MM);

  // Fondo oscuro mate con viñeta sutil extendido al sangrado de 3 mm
  ctx.fillStyle = '#131718';
  ctx.fillRect(bleedX, bleedY, bleedW, bleedH);
  const grad = ctx.createRadialGradient(
    CARD_JPG_WIDTH / 2,
    CARD_JPG_HEIGHT / 2,
    120,
    CARD_JPG_WIDTH / 2,
    CARD_JPG_HEIGHT / 2,
    bleedW * 0.72
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(bleedX, bleedY, bleedW, bleedH);

  // Marco dorado con margen de seguridad de 2,6 mm (39 px) respecto al corte (85,6 × 54 mm)
  const borderX = mmToPxX(-40.2);
  const borderY = mmToPxY(24.4);
  const borderW = 80.4 * PX_PER_MM;
  const borderH = 48.8 * PX_PER_MM;
  const borderR = 3.0 * PX_PER_MM;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(borderX, borderY, borderW, borderH, borderR);
  ctx.shadowColor = 'rgba(237, 173, 43, 0.35)';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#EDAD2B';
  ctx.stroke();
  ctx.restore();

  // Cabecera
  dibujarTextoDorado(
    ctx,
    '10 MENÚS = 1 GRATIS',
    mmToPxX(0),
    mmToPxY(17.2),
    '900 62px "Montserrat", "Segoe UI", Arial, sans-serif'
  );

  ctx.save();
  ctx.font = '500 35px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A8A899';
  ctx.fillText('Un sello por cada Menú del Día', mmToPxX(0), mmToPxY(13.0));
  ctx.restore();

  // Círculos de sellos 1–9
  const cols = [-29, -14.5, 0, 14.5, 29];
  const circleRadius = 5.4 * PX_PER_MM;
  for (let i = 0; i < 9; i++) {
    const rowY = i < 5 ? 3.6 : -9.6;
    const colX = cols[i % 5];
    const cx = mmToPxX(colX);
    const cy = mmToPxY(rowY);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, circleRadius, 0, Math.PI * 2);
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#EDAD2B';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = 'italic 600 62px "Georgia", "Segoe UI", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#A8A899';
    ctx.fillText(String(i + 1), cx, cy + 2);
    ctx.restore();
  }

  // Sello estrella 10º GRATIS
  const starCx = mmToPxX(29);
  const starCy = mmToPxY(-9.6);
  ctx.save();
  ctx.shadowColor = 'rgba(237, 173, 43, 0.5)';
  ctx.shadowBlur = 16;
  dibujarEstrella14Puntas(ctx, starCx, starCy, 6.9 * 1.15 * PX_PER_MM, 5.8 * 1.15 * PX_PER_MM);
  ctx.fillStyle = '#EDAD2B';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#121414';
  ctx.font = '900 46px "Montserrat", "Segoe UI", Arial, sans-serif';
  ctx.fillText('10º', starCx, starCy - 18);
  ctx.font = '900 26px "Montserrat", "Segoe UI", Arial, sans-serif';
  ctx.fillText('GRATIS', starCx, starCy + 24);
  ctx.restore();

  // Pie de tarjeta centrado
  ctx.save();
  ctx.font = '500 34px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A8A899';
  ctx.fillText('Café Bar Nexus · Polígono Chinales 45, Córdoba', mmToPxX(0), mmToPxY(-21.6));
  ctx.restore();

  dibujarMarcasCorteCanvas(ctx);

  return canvasToJpegBlob(canvas, CARD_JPG_QUALITY);
}

/**
 * Exporta los cartones de fidelidad en JPG de alta calidad para imprenta
 * (85,6 × 54 mm / ratio 1.585:1 a 1284 × 810 px, ~381 DPI, calidad 0.98).
 * - Para 1 tarjeta: descarga directamente Delantera.jpg (con QR grande) y Trasera.jpg (10 sellos).
 * - Para lotes (>1): empaqueta Trasera.jpg (compartida) + todas las Delanteras.jpg (con QR único) en un ZIP.
 */
export async function generarJpgTarjetas(
  tarjetas: TarjetaFidelizacion[],
  nombreArchivo?: string
): Promise<void> {
  if (!tarjetas || tarjetas.length === 0) {
    throw new Error('No hay tarjetas seleccionadas para exportar en JPG.');
  }

  const backBlob = await renderizarCaraTraseraJpgBlob();

  if (tarjetas.length === 1) {
    const tarjeta = tarjetas[0];
    const frontBlob = await renderizarCaraDelanteraJpgBlob(tarjeta);
    const baseName = nombreArchivo
      ? nombreArchivo.replace(/\.jpg$/i, '')
      : `Tarjeta_Menu_Nexus_${tarjeta.codigo_corto}`;

    descargarBlob(frontBlob, `${baseName}_Delantera.jpg`);
    await new Promise((r) => setTimeout(r, 180));
    descargarBlob(backBlob, `${baseName}_Trasera.jpg`);
    return;
  }

  const zip = new JSZip();
  zip.file('Tarjeta_Menu_Nexus_Trasera.jpg', backBlob);

  for (const tarjeta of tarjetas) {
    const frontBlob = await renderizarCaraDelanteraJpgBlob(tarjeta);
    zip.file(`Tarjeta_Menu_Nexus_${tarjeta.codigo_corto}_Delantera.jpg`, frontBlob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipName =
    nombreArchivo || `Lote_Tarjetas_Menu_Nexus_${tarjetas.length}_uds_JPG_Imprenta.zip`;
  descargarBlob(zipBlob, zipName);
}

// ======================= LLAMADAS RPC SUPABASE =======================

export async function consultarTarjetaPorToken(tokenQr: string): Promise<ConsultaTarjetaResult | null> {
  const { data, error } = await supabase.rpc('fidelidad_consultar_tarjeta', {
    p_token_qr: tokenQr
  });
  if (error) throw error;
  if (!data || !data.tarjeta) return null;
  return {
    tarjeta: data.tarjeta as TarjetaFidelizacion,
    movimientos: Array.isArray(data.movimientos) ? (data.movimientos as MovimientoFidelizacion[]) : []
  };
}

export async function clienteActualizarRespaldo(
  tokenQr: string,
  email: string,
  nombre?: string,
  telefono?: string
): Promise<TarjetaFidelizacion> {
  const { data, error } = await supabase.rpc('fidelidad_cliente_actualizar_respaldo', {
    p_token_qr: tokenQr,
    p_email: email,
    p_nombre: nombre || null,
    p_telefono: telefono || null
  });
  if (error) throw error;
  return data as TarjetaFidelizacion;
}

export async function registrarSello(
  tokenQr: string,
  pin?: string,
  nota?: string
): Promise<TarjetaFidelizacion> {
  const { data, error } = await supabase.rpc('fidelidad_registrar_sello', {
    p_token_qr: tokenQr,
    p_pin: pin || null,
    p_nota: nota || null
  });
  if (error) throw error;
  return data as TarjetaFidelizacion;
}

export async function canjearMenuGratis(
  tokenQr: string,
  pin?: string,
  nota?: string
): Promise<TarjetaFidelizacion> {
  const { data, error } = await supabase.rpc('fidelidad_canjear_gratis', {
    p_token_qr: tokenQr,
    p_pin: pin || null,
    p_nota: nota || null
  });
  if (error) throw error;
  return data as TarjetaFidelizacion;
}

export async function vincularDatosCliente(
  tarjetaId: string,
  datos: { email?: string; nombre?: string; telefono?: string },
  pin?: string
): Promise<TarjetaFidelizacion> {
  const { data, error } = await supabase.rpc('fidelidad_vincular_datos', {
    p_tarjeta_id: tarjetaId,
    p_email: datos.email || null,
    p_nombre: datos.nombre || null,
    p_telefono: datos.telefono || null,
    p_pin: pin || null
  });
  if (error) throw error;
  return data as TarjetaFidelizacion;
}

export async function buscarTarjetas(
  query: string,
  soloActivas = false,
  pin?: string
): Promise<TarjetaFidelizacion[]> {
  const { data, error } = await supabase.rpc('fidelidad_buscar_tarjetas', {
    p_query: query,
    p_solo_activas: soloActivas,
    p_pin: pin || null
  });
  if (error) throw error;
  return (data || []) as TarjetaFidelizacion[];
}

export async function crearLoteTarjetas(
  cantidad: number,
  pin?: string
): Promise<TarjetaFidelizacion[]> {
  const { data, error } = await supabase.rpc('fidelidad_crear_lote', {
    p_cantidad: cantidad,
    p_pin: pin || null
  });
  if (error) throw error;
  return (data || []) as TarjetaFidelizacion[];
}

export async function reemitirTarjeta(
  tarjetaId: string,
  pin?: string,
  nota?: string
): Promise<TarjetaFidelizacion> {
  const { data, error } = await supabase.rpc('fidelidad_reemitir_tarjeta', {
    p_tarjeta_id: tarjetaId,
    p_pin: pin || null,
    p_nota: nota || null
  });
  if (error) throw error;
  return data as TarjetaFidelizacion;
}

export function guardarPinSesionStaff(pin: string): void {
  try {
    if (pin.trim()) {
      sessionStorage.setItem('nexus_staff_pin_fidelidad', pin.trim());
    }
  } catch {
    // ignore storage errors
  }
}

export function obtenerPinSesionStaff(): string {
  try {
    return sessionStorage.getItem('nexus_staff_pin_fidelidad') || '';
  } catch {
    return '';
  }
}
