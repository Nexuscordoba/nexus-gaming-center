import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';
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

const TEMPLATE_PDF_URL = '/tarjeta-menu-nexus-doble-cara.pdf';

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
 * public/tarjeta-menu-nexus-doble-cara.pdf, colocando en la cara trasera (página 2)
 * el QR único (corrección de errores H) con margen blanco y el código legible NX-XXXX
 * sin tapar los círculos 1-9 ni el 10º GRATIS.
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

  for (const tarjeta of tarjetas) {
    const [frontPage, backPage] = await outDoc.copyPages(templateDoc, [0, 1]);

    // Generar QR con alta corrección de errores (nivel H)
    const qrDataUrl = await generarQrDataUrl(tarjeta.token_qr, 360);
    const qrBytes = dataUrlToUint8Array(qrDataUrl);
    const qrImage = await outDoc.embedPng(qrBytes);

    // Dimensiones de la página trasera: 259.65 x 170.08 pt
    // Zona inferior izquierda libre (debajo de círculo 6 y a la izquierda de "Café Bar Nexus · Polígono Chinales 45, Córdoba")
    const quietZoneX = 17;
    const quietZoneY = 15;
    const quietZoneSize = 32;
    const qrPadding = 2;

    // Fondo blanco para garantizar lectura del QR sobre el fondo oscuro de la tarjeta
    backPage.drawRectangle({
      x: quietZoneX,
      y: quietZoneY,
      width: quietZoneSize,
      height: quietZoneSize,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.96, 0.72, 0.2),
      borderWidth: 0.75
    });

    backPage.drawImage(qrImage, {
      x: quietZoneX + qrPadding,
      y: quietZoneY + qrPadding,
      width: quietZoneSize - qrPadding * 2,
      height: quietZoneSize - qrPadding * 2
    });

    // Código legible NX-XXXX en la zona inferior derecha libre (junto al pie, sin tapar 10º GRATIS)
    backPage.drawText(tarjeta.codigo_corto, {
      x: 208,
      y: 22,
      size: 7.5,
      font: fontBold,
      color: rgb(0.99, 0.83, 0.3)
    });

    outDoc.addPage(frontPage);
    outDoc.addPage(backPage);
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
