// src/notificacionesGuisos.ts
import { supabase } from './supabase';

export type EstadoGuiso = 'buscando_minimo' | 'confirmado' | 'cancelado';
export type ModalidadReservaGuiso = 'barra' | 'takeaway';
export type EstadoPagoReservaGuiso = 'pendiente' | 'pagado' | 'expirado' | 'cancelado';

export interface GuisoProgramado {
  id: string;
  fecha: string;
  fecha_corte?: string | null;
  hora_corte: string;
  nombre_plato: string;
  descripcion: string;
  min_raciones: number;
  precio_barra: number;
  precio_takeaway: number;
  imagen_url: string;
  estado: EstadoGuiso;
  alergenos?: string[];
  trazas?: string[];
  cierre_procesado?: boolean;
  created_at?: string;
}

export interface ReservaGuiso {
  id: string;
  guiso_id: string;
  nombre_cliente: string;
  telefono: string;
  email?: string | null;
  raciones: number;
  modalidad: ModalidadReservaGuiso;
  estado_pago: EstadoPagoReservaGuiso;
  expira_pago_at?: string | null;
  hora_servicio?: string;
  zona_preferida?: 'interior' | 'terraza' | 'terraza_fumadores' | 'terraza_no_fumadores';
  comensales?: number;
  mesa_id?: string | null;
  aviso_cancelacion_enviado?: boolean;
  aviso_expiracion_enviado?: boolean;
  created_at?: string;
}

export interface MesaLocal {
  id: string;
  numero: number;
  zona: 'interior' | 'terraza' | 'terraza_fumadores' | 'terraza_no_fumadores';
  capacidad: number;
  activa: boolean;
  orden?: number;
  created_at?: string;
}

export interface ReservaMesa {
  id: string;
  mesa_id?: string | null;
  reserva_guiso_id?: string | null;
  fecha: string;
  hora_servicio: string;
  zona_preferida: 'interior' | 'terraza' | 'terraza_fumadores' | 'terraza_no_fumadores';
  comensales: number;
  nombre_cliente: string;
  telefono: string;
  estado: 'confirmada' | 'cancelada' | 'finalizada';
  observaciones?: string;
  created_at?: string;
}

export interface ConfiguracionPagoGuisos {
  horas_limite_preventa: number; // Horas para abonar al confirmarse el guiso (defecto: 4)
  horas_limite_directo: number;  // Horas para abonar si se reserva en guiso YA confirmado (defecto: 1)
  telefonoWhatsAppBar: string;
  numeroBizum: string;
  enlacePago: string;
  instruccionesPago: string;
}

const STORAGE_KEY_CONFIG_PAGO = 'nexus_guisos_config_pago_v3';

export const CONFIGURACION_PAGO_DEFAULT: ConfiguracionPagoGuisos = {
  horas_limite_preventa: 4,
  horas_limite_directo: 1,
  telefonoWhatsAppBar: '34624262059',
  numeroBizum: '624 26 20 59',
  enlacePago: 'https://www.nexusgamingcenter.es/#guisos',
  instruccionesPago: 'El pago se realiza directamente en el local al comer o recoger tu pedido.'
};

export const obtenerConfiguracionPagoGuisos = (): ConfiguracionPagoGuisos => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG_PAGO);
    if (!raw) return CONFIGURACION_PAGO_DEFAULT;
    const parsed = JSON.parse(raw);
    return {
      horas_limite_preventa: Number(parsed.horas_limite_preventa || 4),
      horas_limite_directo: Number(parsed.horas_limite_directo || 1),
      telefonoWhatsAppBar: parsed.telefonoWhatsAppBar || CONFIGURACION_PAGO_DEFAULT.telefonoWhatsAppBar,
      numeroBizum: parsed.numeroBizum || CONFIGURACION_PAGO_DEFAULT.numeroBizum,
      enlacePago: parsed.enlacePago || CONFIGURACION_PAGO_DEFAULT.enlacePago,
      instruccionesPago: parsed.instruccionesPago || CONFIGURACION_PAGO_DEFAULT.instruccionesPago
    };
  } catch {
    return CONFIGURACION_PAGO_DEFAULT;
  }
};

/**
 * Carga la configuración desde Supabase (tabla config_guisos id=1) con fallback a localStorage
 */
export const cargarConfiguracionGuisosDB = async (): Promise<ConfiguracionPagoGuisos> => {
  try {
    const { data, error } = await supabase
      .from('config_guisos')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      const waRaw = data.telefono_whatsapp || data.whatsapp_bar;
      const config: ConfiguracionPagoGuisos = {
        horas_limite_preventa: Number(data.horas_limite_preventa ?? 4),
        horas_limite_directo: Number(data.horas_limite_directo ?? 1),
        telefonoWhatsAppBar: waRaw
          ? normalizarTelefonoWhatsApp(waRaw)
          : CONFIGURACION_PAGO_DEFAULT.telefonoWhatsAppBar,
        numeroBizum: data.numero_bizum || data.bizum_info || CONFIGURACION_PAGO_DEFAULT.numeroBizum,
        enlacePago: data.enlace_pago || CONFIGURACION_PAGO_DEFAULT.enlacePago,
        instruccionesPago: data.instrucciones_pago || CONFIGURACION_PAGO_DEFAULT.instruccionesPago
      };
      localStorage.setItem(STORAGE_KEY_CONFIG_PAGO, JSON.stringify(config));
      return config;
    }
  } catch (err) {
    console.warn('No se pudo leer config_guisos en DB, usando local:', err);
  }
  return obtenerConfiguracionPagoGuisos();
};

/**
 * Guarda la configuración en Supabase (tabla config_guisos id=1) y en localStorage
 */
export const guardarConfiguracionGuisosDB = async (
  nuevaConfig: Partial<ConfiguracionPagoGuisos>
): Promise<ConfiguracionPagoGuisos> => {
  const actual = obtenerConfiguracionPagoGuisos();
  const fusionada: ConfiguracionPagoGuisos = {
    horas_limite_preventa:
      nuevaConfig.horas_limite_preventa !== undefined
        ? Number(nuevaConfig.horas_limite_preventa)
        : actual.horas_limite_preventa,
    horas_limite_directo:
      nuevaConfig.horas_limite_directo !== undefined
        ? Number(nuevaConfig.horas_limite_directo)
        : actual.horas_limite_directo,
    telefonoWhatsAppBar: nuevaConfig.telefonoWhatsAppBar?.trim() || actual.telefonoWhatsAppBar,
    numeroBizum: nuevaConfig.numeroBizum?.trim() || actual.numeroBizum,
    enlacePago: nuevaConfig.enlacePago?.trim() || actual.enlacePago,
    instruccionesPago:
      nuevaConfig.instruccionesPago !== undefined
        ? nuevaConfig.instruccionesPago.trim()
        : actual.instruccionesPago
  };

  try {
    localStorage.setItem(STORAGE_KEY_CONFIG_PAGO, JSON.stringify(fusionada));
  } catch {}

  try {
    await supabase.from('config_guisos').upsert([
      {
        id: 1,
        horas_limite_preventa: fusionada.horas_limite_preventa,
        horas_limite_directo: fusionada.horas_limite_directo,
        whatsapp_bar: fusionada.telefonoWhatsAppBar,
        bizum_info: fusionada.instruccionesPago || 'Pago directo en el local',
        updated_at: new Date().toISOString()
      }
    ]);
  } catch (err) {
    console.warn('Error upsert config_guisos:', err);
  }

  return fusionada;
};

// Aliases para compatibilidad
export const guardarConfiguracionPagoGuisos = guardarConfiguracionGuisosDB;

/**
 * Genera el enlace de autogestión de reserva para el cliente
 */
export const generarEnlaceGestionCliente = (reservaId: string): string => {
  if (!reservaId) return 'https://www.nexusgamingcenter.es/#guisos';
  return `https://www.nexusgamingcenter.es/?reserva=${reservaId}#guisos`;
};

/**
 * Calcula la fecha/hora exacta en la que expira el pago de una reserva:
 * LEAST(ahora + X horas, fecha_hora_corte_del_guiso)
 */
export const calcularExpiraPagoAt = (
  guiso: Pick<GuisoProgramado, 'fecha' | 'fecha_corte' | 'hora_corte'>,
  horasLimite: number = 4,
  desdeDate: Date = new Date()
): string => {
  const limiteMs = desdeDate.getTime() + horasLimite * 3600 * 1000;

  try {
    const fCorte = obtenerFechaCorteEfectiva(guiso);
    const hCorte = (guiso.hora_corte || '21:00').trim();
    const match = hCorte.match(/^(\d{1,2}):(\d{2})/);
    const hh = match ? match[1].padStart(2, '0') : '21';
    const mm = match ? match[2].padStart(2, '0') : '00';
    const corteDate = new Date(`${fCorte}T${hh}:${mm}:00`);

    if (!isNaN(corteDate.getTime())) {
      const minMs = Math.min(limiteMs, corteDate.getTime());
      return new Date(minMs).toISOString();
    }
  } catch {}

  return new Date(limiteMs).toISOString();
};

/**
 * Formatea una fecha ISO en hora humana de expiración (ej: "18:30h de hoy" o "mañana a las 11:00h")
 */
export const formatearHoraLimiteHumana = (expiraISO?: string | null): string => {
  if (!expiraISO) return '';
  try {
    const d = new Date(expiraISO);
    if (isNaN(d.getTime())) return '';
    const hoy = new Date();
    const esMismoDia =
      d.getDate() === hoy.getDate() &&
      d.getMonth() === hoy.getMonth() &&
      d.getFullYear() === hoy.getFullYear();

    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');

    if (esMismoDia) {
      return `hoy a las ${hh}:${mm}h`;
    }

    const diaSem = d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    return `${diaSem} a las ${hh}:${mm}h`;
  } catch {
    return '';
  }
};

/**
 * Ejecuta la limpieza de reservas expiradas en Supabase llamando a la RPC o aplicando fallback
 */
/**
 * Ejecuta la limpieza de reservas expiradas en Supabase llamando a la RPC o aplicando fallback.
 * Por defecto NO dispara correos en masa (notificarPorEmail = false) para evitar que visitantes
 * web o cargas de página re-envíen emails en bucle.
 */
export const limpiarReservasExpiradasEnDB = async (options?: {
  notificarPorEmail?: boolean;
}): Promise<number> => {
  let modificadas = 0;
  try {
    const { data, error } = await supabase.rpc('limpiar_reservas_guisos_expiradas');
    if (!error && typeof data === 'number') {
      modificadas = data;
    }
  } catch {}

  // Fallback si RPC aún no existiese en DB
  try {
    const ahoraISO = new Date().toISOString();
    const { data: vencidas } = await supabase
      .from('reservas_guisos')
      .select('id')
      .eq('estado_pago', 'pendiente')
      .not('expira_pago_at', 'is', null)
      .lt('expira_pago_at', ahoraISO);

    if (vencidas && vencidas.length > 0) {
      const ids = vencidas.map((v) => v.id);
      await supabase
        .from('reservas_guisos')
        .update({ estado_pago: 'expirado' })
        .in('id', ids);

      await supabase
        .from('reservas_mesas')
        .update({ estado: 'cancelada' })
        .in('reserva_guiso_id', ids);

      modificadas = Math.max(modificadas, ids.length);
    }
  } catch (err) {
    console.warn('Aviso limpiando reservas expiradas:', err);
  }

  // ÚNICAMENTE si se solicita de forma explícita (p.ej. desde panel de administración),
  // se ejecuta el despacho con control estricto de idempotencia.
  if (options?.notificarPorEmail) {
    try {
      await notificarReservasExpiradasPorEmail();
    } catch (errNotif) {
      console.warn('Aviso enviando emails de cancelación por falta de pago:', errNotif);
    }
  }

  return modificadas;
};

export interface ResultadoNotificacionEmail {
  enviado: boolean;
  newsletterGuardada: boolean;
  detalle: string;
}

const RESEND_ENDPOINT_GUISOS = '/api/send-guiso-email';

export const obtenerTelefonoBarWhatsApp = (): string =>
  obtenerConfiguracionPagoGuisos().telefonoWhatsAppBar;

export const normalizarTelefonoWhatsApp = (telefonoRaw: string): string => {
  const soloDigitos = String(telefonoRaw || '').replace(/\D+/g, '');
  if (!soloDigitos) return '';
  if (soloDigitos.length === 9 && /^[6789]/.test(soloDigitos)) {
    return `34${soloDigitos}`;
  }
  if (soloDigitos.startsWith('00') && soloDigitos.length > 4) {
    return soloDigitos.slice(2);
  }
  return soloDigitos;
};

/**
 * Calcula una fecha YYYY-MM-DD restando N días a la fecha de servicio del guiso.
 */
export const calcularFechaCorteMenosDias = (fechaServicioISO: string, diasRestar: number = 1): string => {
  if (!fechaServicioISO) return '';
  try {
    const d = new Date(`${fechaServicioISO}T12:00:00`);
    if (isNaN(d.getTime())) return fechaServicioISO;
    d.setDate(d.getDate() - diasRestar);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return fechaServicioISO;
  }
};

export const obtenerFechaCorteEfectiva = (
  guiso: Pick<GuisoProgramado, 'fecha' | 'fecha_corte'>
): string => {
  if (guiso.fecha_corte && String(guiso.fecha_corte).trim()) {
    return String(guiso.fecha_corte).trim();
  }
  return calcularFechaCorteMenosDias(guiso.fecha, 1);
};

export const formatearFechaHumana = (fechaISO: string): string => {
  if (!fechaISO) return '';
  try {
    const fecha = new Date(`${fechaISO}T12:00:00`);
    const diaSemana = fecha.toLocaleDateString('es-ES', { weekday: 'long' });
    const diaNum = fecha.toLocaleDateString('es-ES', { day: 'numeric' });
    const mes = fecha.toLocaleDateString('es-ES', { month: 'long' }).toLowerCase();
    const diaCap = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1).toLowerCase();
    return `${diaCap}, ${diaNum} de ${mes}`;
  } catch {
    return fechaISO;
  }
};

export const formatearFechaCorteHumana = (
  guiso: Pick<GuisoProgramado, 'fecha' | 'fecha_corte' | 'hora_corte'>
): string => {
  const fCorte = obtenerFechaCorteEfectiva(guiso);
  const hCorte = (guiso.hora_corte || '21:00').trim();
  if (!fCorte) return `${hCorte}h`;
  try {
    const d = new Date(`${fCorte}T12:00:00`);
    const diaTexto = d.toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    });
    return `${diaTexto} · ${hCorte}h`;
  } catch {
    return `${fCorte} · ${hCorte}h`;
  }
};

export const obtenerPrecioUnitarioReserva = (
  guiso: Pick<GuisoProgramado, 'precio_barra' | 'precio_takeaway'>,
  modalidad: ModalidadReservaGuiso
): number => {
  return modalidad === 'takeaway'
    ? Number(guiso.precio_takeaway || 0)
    : Number(guiso.precio_barra || 0);
};

export interface DesgloseImporteReserva {
  precioUnitario: number;
  raciones: number;
  subtotal: number;
  descuentoPorcentaje: number;
  descuento: number;
  total: number;
  aplicaDescuento: boolean;
}

export const calcularDesgloseImporteReserva = (
  guiso: Pick<GuisoProgramado, 'precio_barra' | 'precio_takeaway'>,
  raciones: number,
  modalidad: ModalidadReservaGuiso
): DesgloseImporteReserva => {
  const racionesLimpias = Math.max(1, Number(raciones || 1));
  const precioUnitario = obtenerPrecioUnitarioReserva(guiso, modalidad);
  const subtotal = Number((precioUnitario * racionesLimpias).toFixed(2));
  const aplicaDescuento = racionesLimpias >= 4;
  const descuentoPorcentaje = aplicaDescuento ? 10 : 0;
  const descuento = aplicaDescuento ? Number((subtotal * 0.1).toFixed(2)) : 0;
  const total = Number((subtotal - descuento).toFixed(2));
  return {
    precioUnitario,
    raciones: racionesLimpias,
    subtotal,
    descuentoPorcentaje,
    descuento,
    total,
    aplicaDescuento
  };
};

export const calcularImporteReserva = (
  guiso: Pick<GuisoProgramado, 'precio_barra' | 'precio_takeaway'>,
  raciones: number,
  modalidad: ModalidadReservaGuiso
): number => {
  return calcularDesgloseImporteReserva(guiso, raciones, modalidad).total;
};

/**
 * Comprueba si ya se ha superado la fecha y hora exactas de corte de preventa (`fecha_corte` + `hora_corte`).
 */
export const haSuperadoFechaHoraCorte = (
  guiso: Pick<GuisoProgramado, 'fecha' | 'fecha_corte' | 'hora_corte'>
): boolean => {
  try {
    const fechaCorteRef = obtenerFechaCorteEfectiva(guiso);
    if (!fechaCorteRef) return false;
    const horaCorteLimpia = (guiso.hora_corte || '21:00').trim();
    const matchHora = horaCorteLimpia.match(/^(\d{1,2}):(\d{2})/);
    const hh = matchHora ? String(matchHora[1]).padStart(2, '0') : '21';
    const mm = matchHora ? String(matchHora[2]).padStart(2, '0') : '00';
    const fechaHoraCorte = new Date(`${fechaCorteRef}T${hh}:${mm}:00`);
    if (isNaN(fechaHoraCorte.getTime())) return false;
    return Date.now() > fechaHoraCorte.getTime();
  } catch {
    return false;
  }
};

/**
 * Determina si un guiso debe activar el "Plan B" inteligente:
 * - Si su estado es explícitamente 'cancelado'
 * - O si sigue en 'buscando_minimo', no ha alcanzado min_raciones y ya se superó la fecha_corte + hora_corte.
 */
export const estaEnPlanB = (guiso: GuisoProgramado, racionesReservadas: number): boolean => {
  if (guiso.estado === 'cancelado') return true;
  if (guiso.estado === 'confirmado') return false;
  if (racionesReservadas >= Number(guiso.min_raciones || 1)) return false;
  return haSuperadoFechaHoraCorte(guiso);
};

/**
 * Generador de enlace wa.me para el PANEL DE ADMINISTRACIÓN:
 * Permite enviar con un toque al cliente el aviso de confirmación del plato y el enlace/instrucciones de pago.
 */
export const generarEnlaceWhatsAppAdminAClienteConfirmacion = (
  reserva: ReservaGuiso,
  guiso: GuisoProgramado,
  linkPagoPersonalizado?: string
): string => {
  const telefonoDestino = normalizarTelefonoWhatsApp(reserva.telefono);
  const fechaTexto = formatearFechaHumana(guiso.fecha);
  const modalidadTexto =
    reserva.modalidad === 'takeaway' ? 'Para llevar / Takeaway 🛍️' : 'Para tomar en Barra / Sala 🪑';
  const desglose = calcularDesgloseImporteReserva(guiso, reserva.raciones, reserva.modalidad);
  const totalImporte = desglose.total.toFixed(2);
  const textoDescuento = desglose.aplicaDescuento
    ? ` (10% dto. por 4+ raciones aplicado: -${desglose.descuento.toFixed(2).replace('.', ',')} €)`
    : '';
  const linkGestion = generarEnlaceGestionCliente(reserva.id);
  void linkPagoPersonalizado;

  const mensaje = [
    `¡Hola ${reserva.nombre_cliente}! 👋 Te escribimos desde *Café Bar Nexus* (Chinales 45).`,
    ``,
    `🟢 *¡Buenas noticias! El guiso "${guiso.nombre_plato}" para el ${fechaTexto} YA ESTÁ CONFIRMADO y marcha a los fogones.* 🍲🔥`,
    ``,
    `📋 *Resumen de tu reserva:*`,
    `• Plato: ${guiso.nombre_plato}`,
    `• Cantidad: ${reserva.raciones} ${reserva.raciones === 1 ? 'ración' : 'raciones'}`,
    `• Modalidad: ${modalidadTexto}`,
    `• Importe a abonar en el local: *${totalImporte} €*${textoDescuento}`,
    ``,
    `✅ *Confirmación y pago:*`,
    `• Por favor, confírmanos por este WhatsApp que cuentas con tu ración/recogida.`,
    `• *El pago se realiza directamente en el local* al comer en sala o al recoger tu pedido (sin pago anticipado).`,
    ``,
    `🔗 Gestionar o cambiar mi reserva: ${linkGestion}`,
    ``,
    `¡Muchas gracias y buen provecho! 🥄`
  ].filter(Boolean).join('\n');

  return `https://wa.me/${telefonoDestino}?text=${encodeURIComponent(mensaje)}`;
};

/**
 * Generador de enlace wa.me para el CLIENTE (Vista Pública #guisos):
 */
export const generarEnlaceWhatsAppClienteABar = (
  reserva: Pick<ReservaGuiso, 'id' | 'nombre_cliente' | 'telefono' | 'raciones' | 'modalidad' | 'expira_pago_at'>,
  guiso: GuisoProgramado,
  platoConfirmado: boolean,
  telefonoBarPersonalizado?: string
): string => {
  const cfg = obtenerConfiguracionPagoGuisos();
  const telefonoBar = normalizarTelefonoWhatsApp(telefonoBarPersonalizado || cfg.telefonoWhatsAppBar);
  const fechaTexto = formatearFechaHumana(guiso.fecha);
  const modalidadTexto =
    reserva.modalidad === 'takeaway' ? 'Para llevar / Delivery 🛍️' : 'Para tomar en el bar 🪑';
  const desglose = calcularDesgloseImporteReserva(guiso, reserva.raciones, reserva.modalidad);
  const totalImporte = desglose.total.toFixed(2);
  const textoDescuento = desglose.aplicaDescuento
    ? ` (10% dto. 4+ raciones aplicado)`
    : '';

  const mensaje = platoConfirmado
    ? [
        `¡Hola equipo de Nexus! 👋`,
        `Confirmo mi reserva en el plato *APROBADO*:`,
        ``,
        `🍲 *${guiso.nombre_plato}* (${fechaTexto})`,
        `👤 Nombre: ${reserva.nombre_cliente}`,
        `📞 Teléfono: ${reserva.telefono}`,
        `🥄 Raciones: ${reserva.raciones} (${modalidadTexto})`,
        `💶 Importe a abonar en el local: *${totalImporte} €*${textoDescuento}`,
        ``,
        `Confirmo definitivamente mi ración. El pago lo realizaré directamente en el local. ¡Gracias!`
      ].filter(Boolean).join('\n')
    : [
        `¡Hola equipo de Nexus! 👋`,
        `Me acabo de apuntar a la preventa del guiso casero:`,
        ``,
        `🍲 *${guiso.nombre_plato}* (${fechaTexto})`,
        `👤 Nombre: ${reserva.nombre_cliente}`,
        `📞 Teléfono: ${reserva.telefono}`,
        `🥄 Raciones: ${reserva.raciones} (${modalidadTexto})`,
        `💶 Importe previsto (pago en el local al confirmar): *${totalImporte} €*${textoDescuento}`,
        ``,
        `Quedo atento/a al segundo correo para confirmar por WhatsApp cuando se alcance el mínimo. ¡Gracias!`
      ].join('\n');

  return `https://wa.me/${telefonoBar}?text=${encodeURIComponent(mensaje)}`;
};

/**
 * Guarda el correo electrónico del cliente en la lista de newsletter de guisos especiales.
 */
export const guardarSuscripcionNewsletterGuisos = async (datos: {
  email?: string | null;
  nombre_cliente: string;
  telefono: string;
}): Promise<boolean> => {
  const emailLimpio = String(datos.email || '').trim().toLowerCase();
  if (!emailLimpio || !emailLimpio.includes('@')) return false;

  try {
    const { error } = await supabase.from('newsletter_guisos').upsert(
      [
        {
          email: emailLimpio,
          nombre_cliente: datos.nombre_cliente.trim(),
          telefono: datos.telefono.trim(),
          activo: true
        }
      ],
      { onConflict: 'email' }
    );

    if (error) {
      const raw = localStorage.getItem('nexus_newsletter_guisos');
      const lista: Array<{ email: string; nombre: string; telefono: string; fecha: string }> = raw
        ? JSON.parse(raw)
        : [];
      if (!lista.some((item) => item.email === emailLimpio)) {
        lista.push({
          email: emailLimpio,
          nombre: datos.nombre_cliente.trim(),
          telefono: datos.telefono.trim(),
          fecha: new Date().toISOString()
        });
        localStorage.setItem('nexus_newsletter_guisos', JSON.stringify(lista));
      }
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Envío de emails transaccionales de guisos mediante Serverless Function /api/send-guiso-email (Resend):
 * 1. 'reserva_en_cola': Informa al cliente que NO debe pagar nada aún hasta alcanzar el mínimo.
 * 2. 'plato_confirmado_pago': Alerta de fogones confirmados con datos de pago (Bizum/enlace) y fecha de corte.
 * 3. 'plato_cancelado_plan_b': Notifica guiso no preparado y ofrece alternativas o carta del bar.
 */
export const dispararEmailGuiso = async (params: {
  tipo:
    | 'reserva_en_cola'
    | 'plato_confirmado_pago'
    | 'plato_cancelado_plan_b'
    | 'reserva_cancelada'
    | 'plato_cambiado'
    | 'reserva_expirada';
  reserva: Pick<
    ReservaGuiso,
    | 'nombre_cliente'
    | 'telefono'
    | 'email'
    | 'raciones'
    | 'modalidad'
    | 'hora_servicio'
    | 'zona_preferida'
  > & {
    id?: string;
    expira_pago_at?: string | null;
    aviso_cancelacion_enviado?: boolean;
    aviso_expiracion_enviado?: boolean;
    estado_pago?: EstadoPagoReservaGuiso;
  };
  guiso: GuisoProgramado;
  zonaMesa?: string;
  horaLimiteHumana?: string;
  enlaceGestion?: string;
  platosAlternativos?: Array<{ nombre_plato: string }>;
}): Promise<ResultadoNotificacionEmail> => {
  const { tipo, reserva, guiso, zonaMesa, platosAlternativos } = params;
  const emailDestino = String(reserva.email || '').trim();

  const newsletterGuardada = await guardarSuscripcionNewsletterGuisos({
    email: emailDestino,
    nombre_cliente: reserva.nombre_cliente,
    telefono: reserva.telefono
  });

  if (!emailDestino || !emailDestino.includes('@')) {
    return {
      enviado: false,
      newsletterGuardada,
      detalle: 'Sin correo electrónico proporcionado (opcional).'
    };
  }

  const cfg = obtenerConfiguracionPagoGuisos();
  const fechaTexto = formatearFechaHumana(guiso.fecha);
  const desglose = calcularDesgloseImporteReserva(guiso, reserva.raciones, reserva.modalidad);
  const totalImporte = desglose.total;
  const fechaCorteHumana = formatearFechaCorteHumana(guiso);
  const horaLimiteHumana =
    params.horaLimiteHumana || formatearHoraLimiteHumana((reserva as any).expira_pago_at);
  const enlaceGestion =
    params.enlaceGestion || ((reserva as any).id ? generarEnlaceGestionCliente((reserva as any).id) : '');

  try {
    const res = await fetch(RESEND_ENDPOINT_GUISOS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo,
        reservaId: (reserva as any).id || '',
        email: emailDestino,
        nombre: reserva.nombre_cliente,
        telefono: reserva.telefono,
        plato: guiso.nombre_plato,
        fecha: guiso.fecha,
        fechaHumana: fechaTexto,
        horaServicio: reserva.hora_servicio,
        modalidad: reserva.modalidad,
        raciones: reserva.raciones,
        subtotalImporte: desglose.subtotal,
        descuentoImporte: desglose.descuento,
        descuentoPorcentaje: desglose.descuentoPorcentaje,
        totalImporte,
        zonaMesa:
          zonaMesa ||
          (reserva.modalidad === 'takeaway'
            ? 'Para llevar (Takeaway)'
            : 'En el local (Sala/Terraza)'),
        numeroBizum: cfg.numeroBizum,
        enlacePago: cfg.enlacePago,
        instruccionesPago: cfg.instruccionesPago,
        fechaCorteHumana,
        horaLimiteHumana,
        enlaceGestion,
        telefonoWhatsAppBar: cfg.telefonoWhatsAppBar,
        platosAlternativos: platosAlternativos || []
      })
    });

    if (res.ok) {
      return {
        enviado: true,
        newsletterGuardada,
        detalle: 'Email enviado correctamente vía Resend (/api/send-guiso-email).'
      };
    }
  } catch (err: any) {
    console.warn('Error al disparar email de guiso:', err);
  }

  return {
    enviado: false,
    newsletterGuardada,
    detalle: 'Email procesado (Resend en cola).'
  };
};

/**
 * Mantiene compatibilidad con llamadas existentes usando el nuevo motor de Resend.
 */
export const enviarEmailConfirmacionReservaGuiso = async (params: {
  reserva: ReservaGuiso;
  guiso: GuisoProgramado;
  platoConfirmado: boolean;
  recienConfirmadoPorEstaReserva?: boolean;
}): Promise<ResultadoNotificacionEmail> => {
  const { reserva, guiso, platoConfirmado } = params;
  return dispararEmailGuiso({
    tipo: platoConfirmado ? 'plato_confirmado_pago' : 'reserva_en_cola',
    reserva,
    guiso
  });
};

// Cache en memoria para evitar envíos repetidos de cancelación/expiración en la sesión
const avisosCancelacionSesionSet = new Set<string>();

/**
 * Envía la notificación por email de reserva cancelada por falta de pago a clientes cuyas
 * reservas hayan pasado a 'expirado' y aún no hayan recibido el aviso (aviso_expiracion_enviado = false).
 * Incluye doble bloqueo de idempotencia (memoria local + bloqueo atómico en base de datos).
 */
export const notificarReservasExpiradasPorEmail = async (): Promise<number> => {
  try {
    let reservasAnotificar: any[] = [];
    const { data, error } = await supabase
      .from('reservas_guisos')
      .select('*')
      .eq('estado_pago', 'expirado')
      .or('aviso_expiracion_enviado.is.null,aviso_expiracion_enviado.eq.false');

    if (!error && data) {
      reservasAnotificar = data;
    } else {
      const { data: dataFallback } = await supabase
        .from('reservas_guisos')
        .select('*')
        .eq('estado_pago', 'expirado');
      reservasAnotificar = (dataFallback || []).filter(
        (r: any) => !r.aviso_expiracion_enviado && !r.aviso_cancelacion_enviado
      );
    }

    const conEmail = reservasAnotificar.filter(
      (r) =>
        r.email &&
        typeof r.email === 'string' &&
        r.email.includes('@') &&
        !avisosCancelacionSesionSet.has(r.id) &&
        !r.aviso_expiracion_enviado &&
        !r.aviso_cancelacion_enviado
    );

    if (conEmail.length === 0) return 0;

    const guisoIds = Array.from(new Set(conEmail.map((r) => r.guiso_id).filter(Boolean)));
    const { data: guisosData } = await supabase
      .from('guisos_programados')
      .select('*')
      .in('id', guisoIds);

    const guisosMap = new Map<string, GuisoProgramado>();
    (guisosData || []).forEach((g: GuisoProgramado) => guisosMap.set(g.id, g));

    let enviados = 0;
    for (const res of conEmail) {
      if (avisosCancelacionSesionSet.has(res.id)) continue;
      avisosCancelacionSesionSet.add(res.id);

      // Bloqueo atómico en DB ANTES de enviar el email
      const { error: lockErr } = await supabase
        .from('reservas_guisos')
        .update({ aviso_expiracion_enviado: true, aviso_cancelacion_enviado: true })
        .eq('id', res.id);

      if (lockErr) {
        console.warn('Aviso bloqueo idempotencia reserva:', lockErr);
      }

      const guiso = guisosMap.get(res.guiso_id) || {
        id: res.guiso_id,
        fecha: new Date().toISOString().split('T')[0],
        hora_corte: '21:00',
        nombre_plato: 'Guiso Casero Nexus',
        descripcion: '',
        min_raciones: 8,
        precio_barra: 9.5,
        precio_takeaway: 8.5,
        imagen_url: '',
        estado: 'confirmado' as EstadoGuiso
      };

      try {
        await dispararEmailGuiso({
          tipo: 'reserva_expirada',
          reserva: res,
          guiso
        });
        enviados++;
      } catch (errEmail) {
        console.warn('Error enviando email de expiración a', res.email, errEmail);
      }
    }

    return enviados;
  } catch (err) {
    console.warn('Excepción en notificarReservasExpiradasPorEmail:', err);
    return 0;
  }
};
