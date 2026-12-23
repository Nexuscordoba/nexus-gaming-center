import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

declare const process: { env: { [key: string]: string | undefined } };

const apiKey = process.env.RESEND_API_KEY || '';
const resend = new Resend(apiKey);

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeHttpUrl = (value: unknown, fallback = 'https://www.nexusgamingcenter.es/#guisos'): string => {
  const raw = String(value ?? '').trim();
  if (/^https?:\/\//i.test(raw)) {
    return escapeHtml(raw);
  }
  return fallback;
};

const registrarLogEmail = async (params: {
  destinatario: string;
  asunto_o_tipo: string;
  estado: 'enviado' | 'error';
  proveedor_id?: string | null;
  error_detalle?: string | null;
}) => {
  if (!supabase) return;
  try {
    const { error: logError } = await supabase.from('log_envios_email').insert({
      destinatario: params.destinatario,
      asunto_o_tipo: params.asunto_o_tipo,
      estado: params.estado,
      proveedor_id: params.proveedor_id || null,
      error_detalle: params.error_detalle || null
    });
    if (logError) {
      console.warn('No se pudo registrar log en log_envios_email:', logError.message);
    }
  } catch (logEx) {
    console.warn('Excepción registrando log en log_envios_email:', logEx);
  }
};

// Cache de idempotencia en memoria para evitar envíos duplicados de cancelaciones
const enviosCancelacionProcesados = new Set<string>();

export default async function handler(req: any, res: any) {
  // Configuración de CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  if (!apiKey) {
    console.warn('Falta configurar RESEND_API_KEY en variables de entorno de Vercel');
    return res.status(500).json({ error: 'Falta configurar RESEND_API_KEY en Vercel' });
  }

  const {
    tipo = 'reserva_en_cola', // 'reserva_en_cola' | 'plato_confirmado_pago' | 'plato_cancelado_plan_b' | 'reserva_cancelada' | 'plato_cambiado' | 'reserva_expirada'
    reservaId = '',
    email,
    nombre,
    telefono,
    plato,
    fecha,
    fechaHumana,
    horaServicio,
    modalidad = 'barra', // 'barra' | 'takeaway'
    raciones = 1,
    subtotalImporte = 0,
    descuentoImporte = 0,
    descuentoPorcentaje = 0,
    totalImporte = 0,
    zonaMesa = '',
    numeroBizum = '624 262 059',
    enlacePago = 'https://www.nexusgamingcenter.es/#guisos',
    instruccionesPago = '',
    fechaCorteHumana = '',
    horaLimiteHumana = '',
    enlaceGestion = '',
    telefonoWhatsAppBar = '34624262059',
    platosAlternativos = []
  } = req.body || {};

  const emailDestino = String(email || '').trim().toLowerCase();
  if (!emailDestino || !emailDestino.includes('@')) {
    return res.status(400).json({ error: 'Correo electrónico no válido o ausente' });
  }

  // Control estricto de idempotencia para tipos de cancelación/expiración
  const esAvisoCancelacionOExpiracion =
    tipo === 'reserva_cancelada' ||
    tipo === 'reserva_expirada' ||
    tipo === 'plato_cancelado_plan_b';

  if (esAvisoCancelacionOExpiracion && (reservaId || emailDestino)) {
    const claveIdempotencia = `${tipo}_${reservaId || emailDestino}_${fecha || ''}`;
    if (enviosCancelacionProcesados.has(claveIdempotencia)) {
      return res.status(200).json({
        ok: true,
        bloqueadoPorIdempotencia: true,
        mensaje: 'Aviso de cancelación/expiración ya enviado previamente. Omitiendo duplicado.'
      });
    }
    enviosCancelacionProcesados.add(claveIdempotencia);
  }

  const emailEmpresa = process.env.NEXUS_ALERT_EMAIL || 'cafeterianexus26@gmail.com';
  // Remitente verificado en Resend para máxima reputación y entregabilidad a bandeja de entrada
  const remitente =
    process.env.RESEND_FROM_EMAIL || 'Nexus Centro <reservas@nexusgamingcenter.es>';

  const modalidadTexto =
    modalidad === 'takeaway' ? 'Para llevar / Takeaway' : 'En el local (Sala/Terraza)';
  const fechaTexto = fechaHumana || fecha || 'próximamente';
  const importeFormateado = Number(totalImporte || 0).toFixed(2);
  const descuentoNum = Number(descuentoImporte || 0);
  const subtotalNum = Number(subtotalImporte || 0);
  const tieneDescuento = Number(descuentoPorcentaje || 0) > 0 && descuentoNum > 0;
  const textoDescuentoEmail = tieneDescuento
    ? ` (incluye 10% dto. 4+ raciones: -${descuentoNum.toFixed(2)} € sobre ${subtotalNum.toFixed(2)} €)`
    : '';
  const textoPromoLocal =
    modalidad !== 'takeaway' ? ' · Incluye 1 bebida y pan gratis por ración' : '';
  const waNumeroLimpio = String(telefonoWhatsAppBar || '').replace(/\D+/g, '') || '34624262059';

  let asunto = '';
  let htmlContent = '';
  let textContent = '';

  // 1. RESERVA EN COLA (BUSCANDO MÍNIMO)
  if (tipo === 'reserva_en_cola') {
    asunto = `Reserva registrada en Nexus: ${plato} (${fechaTexto})`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Hemos registrado tu reserva para el guiso casero: ${plato}.`,
      `Tu plaza ha quedado guardada en nuestra preventa.`,
      ``,
      `IMPORTANTE - FASE DE PREVENTA: NO DEBES PAGAR NADA TODAVÍA.`,
      `Este plato necesita alcanzar un mínimo de raciones para encender los fogones. En cuanto alcancemos el objetivo te enviaremos un segundo correo con el enlace a nuestro WhatsApp (624 26 20 59) para confirmar tu ración. El pago se realiza directamente en el local.`,
      ``,
      `Detalles de tu reserva:`,
      `- Plato: ${plato}`,
      `- Día de servicio: ${fechaTexto}`,
      horaServicio ? `- Hora prevista: ${horaServicio}` : '',
      `- Raciones: ${raciones}`,
      `- Modalidad: ${modalidadTexto}${textoPromoLocal}`,
      zonaMesa ? `- Ubicación: ${zonaMesa}` : '',
      `- Importe previsto al confirmar: ${importeFormateado} €${textoDescuentoEmail}`,
      ``,
      `Si necesitas consultar o modificar tu reserva, puedes escribirnos por WhatsApp al ${waNumeroLimpio}.`,
      ``,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`,
      `https://www.nexusgamingcenter.es/#guisos`
    ].filter(Boolean).join('\n');

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #1e293b;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #00f2fe; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: 0.5px;">CAFÉ BAR NEXUS</h1>
          <p style="color: #94a3b8; font-size: 12px; margin: 4px 0 0 0;">Polígono Chinales 45, Córdoba · Guisos Caseros Bajo Demanda</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 18px 0;">
            Hemos registrado tu reserva para el guiso del día. Tu plaza está guardada en nuestra preventa.
          </p>

          <!-- AVISO IMPORTANTE: NO PAGAR AÚN -->
          <div style="background-color: #1e1b4b; border: 1px solid #6366f1; border-radius: 14px; padding: 16px; margin: 18px 0;">
            <p style="color: #a5b4fc; font-size: 13px; font-weight: bold; margin: 0 0 4px 0;">
              Fase de Preventa: No debes pagar nada todavía
            </p>
            <p style="color: #e0e7ff; font-size: 13px; line-height: 1.5; margin: 0;">
              Este guiso necesita alcanzar un mínimo de raciones para encender los fogones. En cuanto alcancemos el objetivo te enviaremos un segundo correo con el enlace a nuestro WhatsApp (<strong>624 26 20 59</strong>) para confirmar tu ración. El pago se realizará directamente en el local.
            </p>
          </div>

          <!-- RESUMEN DE RESERVA -->
          <div style="background-color: #0b0e17; border: 1px solid #334155; border-radius: 14px; padding: 20px; margin: 20px 0;">
            <h3 style="color: #38bdf8; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; margin: 0 0 14px 0; border-bottom: 1px solid #1e293b; padding-bottom: 8px;">
              Detalles de tu Reserva
            </h3>
            <table style="width: 100%; font-size: 13px; color: #e2e8f0; line-height: 1.9;">
              <tr><td style="color: #94a3b8; width: 42%;">Plato:</td><td><strong style="color: #f8fafc;">${escapeHtml(plato)}</strong></td></tr>
              <tr><td style="color: #94a3b8;">Día de servicio:</td><td><strong>${escapeHtml(fechaTexto)}</strong></td></tr>
              ${horaServicio ? `<tr><td style="color: #94a3b8;">Hora prevista:</td><td><strong>${escapeHtml(horaServicio)}</strong></td></tr>` : ''}
              <tr><td style="color: #94a3b8;">Raciones:</td><td><strong>${escapeHtml(raciones)} ${raciones === 1 ? 'ración' : 'raciones'}</strong></td></tr>
              <tr><td style="color: #94a3b8;">Modalidad:</td><td><strong>${escapeHtml(modalidadTexto)}${escapeHtml(textoPromoLocal)}</strong></td></tr>
              ${zonaMesa ? `<tr><td style="color: #94a3b8;">Ubicación:</td><td><strong>${escapeHtml(zonaMesa)}</strong></td></tr>` : ''}
              <tr style="border-top: 1px solid #1e293b;">
                <td style="color: #00f2fe; padding-top: 10px; font-weight: bold;">Importe previsto:</td>
                <td style="color: #00f2fe; padding-top: 10px; font-size: 16px; font-weight: 900;">
                  ${tieneDescuento ? `<span style="color: #94a3b8; font-size: 12px; text-decoration: line-through; margin-right: 6px;">${subtotalNum.toFixed(2)} €</span>` : ''}
                  ${importeFormateado} €
                  ${tieneDescuento ? `<div style="color: #fbbf24; font-size: 11px; font-weight: 700; margin-top: 2px;">🎉 Descuento 10 % (4+ raciones): -${descuentoNum.toFixed(2)} €</div>` : ''}
                </td>
              </tr>
            </table>
          </div>

          <p style="font-size: 12px; color: #94a3b8; line-height: 1.6; margin: 20px 0 0 0;">
            Si necesitas modificar o cancelar tus raciones antes del corte, puedes gestionarlo directamente desde <a href="${safeHttpUrl(enlaceGestion)}" style="color: #38bdf8; text-decoration: underline;">tu enlace personal de reserva</a> o escribirnos por WhatsApp al <a href="https://wa.me/${waNumeroLimpio}" style="color: #38bdf8; text-decoration: underline;">${waNumeroLimpio}</a>.
          </p>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Polígono Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  // 2. PLATO CONFIRMADO (CONFIRMACIÓN POR WHATSAPP Y PAGO EN EL LOCAL)
  else if (tipo === 'plato_confirmado_pago') {
    asunto = `¡Plato confirmado! Confirma tu reserva por WhatsApp: ${plato} - Nexus`;

    const waMensajeConfirmacion = encodeURIComponent(
      `¡Hola equipo de Nexus! Confirmo mi reserva del guiso "${plato}" (${fechaTexto}) a nombre de ${nombre} (${raciones} ${raciones === 1 ? 'ración' : 'raciones'} · ${modalidadTexto} · ${importeFormateado} €${tieneDescuento ? ' con 10% dto. 4+ raciones' : ''}). El pago lo realizaré en el local. ¡Gracias!`
    );
    const linkWhatsAppConfirmacion = `https://wa.me/${waNumeroLimpio}?text=${waMensajeConfirmacion}`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Buenas noticias: el guiso "${plato}" para el ${fechaTexto} ya ha alcanzado el mínimo requerido y está oficialmente confirmado en nuestros fogones.`,
      ``,
      `CÓMO CONFIRMAR TU RACIÓN:`,
      `1. Pincha en el siguiente enlace para abrir nuestro WhatsApp (624 26 20 59) y confirmar definitivamente tu ración / recogida:`,
      `${linkWhatsAppConfirmacion}`,
      `2. El pago (${importeFormateado} €) se realizará directamente en el local al comer en sala o al recoger tu pedido (no tienes que pagar nada por adelantado).`,
      ``,
      `Resumen de tu reserva:`,
      `- Plato: ${plato}`,
      `- Día: ${fechaTexto}`,
      horaServicio ? `- Hora: ${horaServicio}` : '',
      `- Raciones: ${raciones} (${modalidadTexto}${textoPromoLocal})`,
      zonaMesa ? `- Mesa / Destino: ${zonaMesa}` : '',
      `- Importe a abonar en el local: ${importeFormateado} €${textoDescuentoEmail}`,
      enlaceGestion ? `\nPara gestionar, cambiar de guiso o cancelar tu reserva: ${enlaceGestion}` : '',
      ``,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`,
      `https://www.nexusgamingcenter.es/#guisos`
    ].filter(Boolean).join('\n');

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #10b981;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #10b981; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: 0.5px;">FOGONES CONFIRMADOS</h1>
          <p style="color: #cbd5e1; font-size: 13px; margin: 4px 0 0 0;">Café Bar Nexus · Chinales 45, Córdoba</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Buenas noticias, <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 18px 0;">
            El guiso <strong>${escapeHtml(plato)}</strong> para el <strong>${escapeHtml(fechaTexto)}</strong> ya ha alcanzado el mínimo de raciones requerido y está <strong>aprobado y confirmado en cocina</strong>.
          </p>

          <!-- CAJA DESTACADA DE CONFIRMACIÓN POR WHATSAPP Y PAGO EN EL LOCAL -->
          <div style="background: linear-gradient(145deg, #062817 0%, #081a12 100%); border: 1.5px solid #10b981; border-radius: 16px; padding: 22px; margin: 22px 0; box-shadow: 0 10px 25px rgba(16, 185, 129, 0.15);">
            <div style="text-align: center; margin-bottom: 16px;">
              <span style="color: #6ee7b7; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px;">Importe a abonar en el local</span>
              ${tieneDescuento ? `<div style="color: #94a3b8; font-size: 14px; text-decoration: line-through; margin-top: 4px;">${subtotalNum.toFixed(2)} €</div>` : ''}
              <div style="color: #ffffff; font-size: 32px; font-weight: 900; margin-top: 2px;">${importeFormateado} €</div>
              ${tieneDescuento ? `<p style="color: #fbbf24; font-size: 12px; font-weight: 800; margin: 4px 0 0 0;">🎉 10 % de descuento (4+ raciones): -${descuentoNum.toFixed(2)} €</p>` : ''}
              <p style="color: #a7f3d0; font-size: 12px; margin: 4px 0 0 0;">(${escapeHtml(raciones)} ${raciones === 1 ? 'ración' : 'raciones'} · ${escapeHtml(modalidadTexto)}${escapeHtml(textoPromoLocal)})</p>
            </div>

            <div style="background-color: rgba(0, 0, 0, 0.4); border-radius: 12px; padding: 14px; margin-bottom: 16px; font-size: 13px; line-height: 1.6;">
              <p style="margin: 0 0 8px 0; color: #f1f5f9;"><strong>Último paso para asegurar tu ración:</strong></p>
              <ul style="margin: 0; padding-left: 20px; color: #e2e8f0;">
                <li><strong>Confirma por WhatsApp (624 26 20 59):</strong> pulsa el botón inferior para enviarnos el mensaje ya preparado y confirmar tu asistencia o recogida.</li>
                <li><strong>Pago directo en el local:</strong> no pagas nada por adelantado; abonarás tu pedido directamente en el bar al comer en sala o al recogerlo.</li>
              </ul>
            </div>

            <!-- BOTÓN WHATSAPP CONFIRMACIÓN -->
            <div style="text-align: center; margin-top: 14px;">
              <a href="${linkWhatsAppConfirmacion}" style="display: inline-block; background-color: #25D366; color: #042f1a; font-weight: 900; font-size: 14px; padding: 14px 26px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 15px rgba(37, 211, 102, 0.4);">
                📲 Confirmar mi reserva por WhatsApp
              </a>
            </div>
          </div>

          <!-- RESUMEN DE LA RESERVA -->
          <div style="background-color: #0b0e17; border: 1px solid #334155; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <table style="width: 100%; font-size: 13px; color: #e2e8f0; line-height: 1.8;">
              <tr><td style="color: #94a3b8; width: 40%;">Plato:</td><td><strong>${escapeHtml(plato)}</strong></td></tr>
              <tr><td style="color: #94a3b8;">Día de servicio:</td><td><strong>${escapeHtml(fechaTexto)}</strong></td></tr>
              ${horaServicio ? `<tr><td style="color: #94a3b8;">Hora de servicio:</td><td><strong>${escapeHtml(horaServicio)}</strong></td></tr>` : ''}
              ${zonaMesa ? `<tr><td style="color: #94a3b8;">Mesa / Destino:</td><td><strong>${escapeHtml(zonaMesa)}</strong></td></tr>` : ''}
            </table>
          </div>

          ${enlaceGestion ? `
            <div style="text-align: center; margin-top: 18px; padding-top: 14px; border-top: 1px dashed #334155;">
              <a href="${safeHttpUrl(enlaceGestion)}" style="color: #38bdf8; font-size: 12px; font-weight: bold; text-decoration: underline;">
                🔍 Gestionar mi reserva o cambiar de plato
              </a>
            </div>
          ` : ''}
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  // 3. PLATO CANCELADO (PLAN B INTELIGENTE)
  else if (tipo === 'plato_cancelado_plan_b') {
    asunto = `Actualizacion sobre tu reserva de guiso: ${plato} - Nexus`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Te escribimos para avisarte de que el guiso "${plato}" previsto para el ${fechaTexto} no ha alcanzado el mínimo de raciones necesario para cocinarlo en esta ocasión, por lo que hemos tenido que suspender su preparación.`,
      ``,
      Array.isArray(platosAlternativos) && platosAlternativos.length > 0
        ? `Otros guisos confirmados para esa fecha:\n${platosAlternativos.map((p: any) => `- ${p.nombre_plato || p}`).join('\n')}\n`
        : '',
      `Te esperamos igualmente en Café Bar Nexus con nuestra carta habitual de raciones, bocadillos y tapas en sala y terraza:`,
      `https://www.nexusgamingcenter.es/#bar`,
      ``,
      `Muchas gracias por tu confianza y comprensión.`,
      ``,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`
    ].filter(Boolean).join('\n');

    const alternativosHtml = Array.isArray(platosAlternativos) && platosAlternativos.length > 0
      ? `
        <div style="background-color: #0b0e17; border: 1px solid #334155; border-radius: 14px; padding: 18px; margin: 18px 0;">
          <h4 style="color: #fbbf24; font-size: 13px; margin: 0 0 10px 0; text-transform: uppercase;">
            Otros guisos confirmados para el ${escapeHtml(fechaTexto)}:
          </h4>
          <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #e2e8f0; line-height: 1.8;">
            ${platosAlternativos.map((p: any) => `<li><strong>${escapeHtml(p?.nombre_plato || p)}</strong></li>`).join('')}
          </ul>
        </div>
      `
      : '';

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #f43f5e;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #fb7185; margin: 0; font-size: 20px; font-weight: 900;">CAFÉ BAR NEXUS</h1>
          <p style="color: #94a3b8; font-size: 12px; margin: 4px 0 0 0;">Actualización de Guisos Bajo Demanda</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 16px 0;">
            Te escribimos para avisarte de que el guiso <strong>${escapeHtml(plato)}</strong> previsto para el <strong>${escapeHtml(fechaTexto)}</strong> no ha alcanzado el mínimo de raciones necesario para cocinarlo en esta ocasión, por lo que hemos tenido que suspender su preparación.
          </p>

          ${alternativosHtml}

          <!-- BOTÓN A LA CARTA GENERAL -->
          <div style="background-color: #111827; border: 1px solid #374151; border-radius: 14px; padding: 20px; margin: 20px 0; text-align: center;">
            <p style="font-size: 14px; color: #f3f4f6; margin: 0 0 14px 0; font-weight: bold;">
              ¡Te esperamos igualmente con nuestra carta habitual!
            </p>
            <p style="font-size: 13px; color: #9ca3af; margin: 0 0 16px 0; line-height: 1.5;">
              Nuestras tapas caseras, bocadillos especiales, hamburguesas y raciones están listas para ti en sala y terraza.
            </p>
            <a href="https://www.nexusgamingcenter.es/#bar" style="display: inline-block; background-color: #00f2fe; color: #020617; font-weight: 900; font-size: 13px; padding: 12px 24px; border-radius: 12px; text-decoration: none;">
              Ver Carta Completa de Café Bar
            </a>
          </div>

          <p style="font-size: 13px; color: #94a3b8; line-height: 1.6; margin: 16px 0 0 0;">
            ¡Muchas gracias por tu confianza y esperamos verte pronto por Chinales 45!
          </p>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  // 4. RESERVA CANCELADA
  else if (tipo === 'reserva_cancelada') {
    asunto = `Confirmación de cancelación de reserva: ${plato} - Nexus`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Te confirmamos que tu reserva para el guiso "${plato}" (${fechaTexto}) de ${raciones} ${raciones === 1 ? 'ración' : 'raciones'} ha sido cancelada correctamente.`,
      ``,
      `Tanto tus raciones como tu mesa asignada han quedado liberadas en el sistema.`,
      ``,
      `Si deseas volver a reservar en cualquier momento u optar por otro plato de la semana, puedes hacerlo desde nuestra web:`,
      `https://www.nexusgamingcenter.es/#guisos`,
      ``,
      `O contactar directamente con nosotros por WhatsApp: ${waNumeroLimpio}.`,
      ``,
      `¡Esperamos recibirte pronto!`,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`
    ].filter(Boolean).join('\n');

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #475569;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #94a3b8; margin: 0; font-size: 20px; font-weight: 900;">CAFÉ BAR NEXUS</h1>
          <p style="color: #64748b; font-size: 12px; margin: 4px 0 0 0;">Gestión de Reservas de Guisos Caseros</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 16px 0;">
            Te confirmamos que tu reserva de <strong>${escapeHtml(raciones)} ${raciones === 1 ? 'ración' : 'raciones'}</strong> para el plato <strong>${escapeHtml(plato)}</strong> (${escapeHtml(fechaTexto)}) ha sido cancelada satisfactoriamente.
          </p>

          <div style="background-color: #0f172a; border: 1px solid #334155; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <p style="font-size: 13px; color: #94a3b8; margin: 0; line-height: 1.5;">
              Tus plazas y tu mesa han quedado liberadas. No tienes ningún compromiso ni cargo pendiente.
            </p>
          </div>

          <div style="text-align: center; margin: 24px 0;">
            <a href="https://www.nexusgamingcenter.es/#guisos" style="display: inline-block; background-color: #f59e0b; color: #020617; font-weight: 900; font-size: 13px; padding: 12px 24px; border-radius: 12px; text-decoration: none;">
              Ver Guisos Disponibles
            </a>
          </div>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  // 5. GUISO CAMBIADO POR EL CLIENTE
  else if (tipo === 'plato_cambiado') {
    asunto = `Actualización de reserva: Nuevo plato ${plato} - Nexus`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Hemos actualizado tu reserva. Tu nuevo plato asignado es: ${plato} (${fechaTexto}).`,
      ``,
      `- Raciones: ${raciones} (${modalidadTexto})`,
      horaServicio ? `- Hora prevista: ${horaServicio}` : '',
      zonaMesa ? `- Mesa / Ubicación: ${zonaMesa}` : '',
      `- Total importe: ${importeFormateado} €`,
      ``,
      horaLimiteHumana ? `Plazo para abonar: Hasta las ${horaLimiteHumana}\n` : '',
      `Puedes consultar y gestionar tu reserva siempre que quieras en:`,
      `${enlaceGestion || 'https://www.nexusgamingcenter.es/#guisos'}`,
      ``,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`
    ].filter(Boolean).join('\n');

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #0284c7;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #38bdf8; margin: 0; font-size: 20px; font-weight: 900;">CAFÉ BAR NEXUS</h1>
          <p style="color: #94a3b8; font-size: 12px; margin: 4px 0 0 0;">Tu reserva ha sido cambiada con éxito</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 16px 0;">
            Hemos registrado tu cambio de plato. Ahora disfrutarás de: <strong>${escapeHtml(plato)}</strong>.
          </p>

          <div style="background-color: #0b0e17; border: 1px solid #334155; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <table style="width: 100%; font-size: 13px; color: #e2e8f0; line-height: 1.9;">
              <tr><td style="color: #94a3b8; width: 42%;">Nuevo plato:</td><td><strong style="color: #38bdf8;">${escapeHtml(plato)}</strong></td></tr>
              <tr><td style="color: #94a3b8;">Día de servicio:</td><td><strong>${escapeHtml(fechaTexto)}</strong></td></tr>
              ${horaServicio ? `<tr><td style="color: #94a3b8;">Hora prevista:</td><td><strong>${escapeHtml(horaServicio)}</strong></td></tr>` : ''}
              <tr><td style="color: #94a3b8;">Raciones:</td><td><strong>${escapeHtml(raciones)}</strong></td></tr>
              <tr><td style="color: #94a3b8;">Modalidad:</td><td><strong>${escapeHtml(modalidadTexto)}</strong></td></tr>
              ${zonaMesa ? `<tr><td style="color: #94a3b8;">Ubicación:</td><td><strong>${escapeHtml(zonaMesa)}</strong></td></tr>` : ''}
              <tr style="border-top: 1px solid #1e293b;">
                <td style="color: #38bdf8; padding-top: 10px; font-weight: bold;">Importe total:</td>
                <td style="color: #38bdf8; padding-top: 10px; font-size: 16px; font-weight: 900;">${importeFormateado} €</td>
              </tr>
            </table>
          </div>

          ${horaLimiteHumana ? `
            <div style="background-color: #451a03; border: 1px solid #f59e0b; border-radius: 12px; padding: 14px; margin: 16px 0; text-align: center;">
              <p style="color: #fde68a; font-size: 13px; font-weight: bold; margin: 0;">
                ⏳ Plazo para abonar: Tienes hasta las ${escapeHtml(horaLimiteHumana)}
              </p>
            </div>
          ` : ''}

          <div style="text-align: center; margin: 22px 0;">
            <a href="${safeHttpUrl(enlaceGestion)}" style="display: inline-block; background-color: #0284c7; color: #ffffff; font-weight: 900; font-size: 13px; padding: 12px 24px; border-radius: 12px; text-decoration: none;">
              Gestionar mi Reserva
            </a>
          </div>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  // 6. RESERVA CANCELADA POR FALTA DE PAGO (EXPIRADA)
  else if (tipo === 'reserva_expirada') {
    asunto = `Reserva cancelada por falta de pago - Nexus Guisos`;

    textContent = [
      `Hola ${nombre},`,
      ``,
      `Te informamos de que tu reserva para el guiso "${plato}" (${fechaTexto}) de ${raciones} ${raciones === 1 ? 'ración' : 'raciones'} ha caducado al haber superado el tiempo límite de abono establecido tras la confirmación del plato.`,
      ``,
      `Por este motivo, tu ración y la mesa asignada han sido liberadas automáticamente para otros clientes.`,
      ``,
      `Si ha sido un error o deseas volver a realizar tu pedido, ponte en contacto con nosotros directamente por WhatsApp (${waNumeroLimpio}) o visita de nuevo nuestra web en https://www.nexusgamingcenter.es/#guisos`,
      ``,
      `Café Bar Nexus · Polígono Chinales 45, Córdoba`
    ].filter(Boolean).join('\n');

    htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #050609; color: #f1f5f9; padding: 32px 20px; max-width: 600px; margin: 0 auto; border-radius: 20px; border: 1px solid #e11d48;">
        <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
          <h1 style="color: #fb7185; margin: 0; font-size: 20px; font-weight: 900;">CAFÉ BAR NEXUS</h1>
          <p style="color: #64748b; font-size: 12px; margin: 4px 0 0 0;">Aviso de Caducidad de Reserva</p>
        </div>

        <div style="padding: 24px 0;">
          <p style="font-size: 16px; margin: 0 0 12px 0;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
          <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 16px 0;">
            Te informamos de que tu reserva para el plato <strong>${escapeHtml(plato)}</strong> (${escapeHtml(fechaTexto)}) de <strong>${escapeHtml(raciones)} ${raciones === 1 ? 'ración' : 'raciones'}</strong> ha caducado al haber superado el tiempo límite de abono establecido tras la confirmación del plato.
          </p>

          <div style="background-color: #1c0a10; border: 1px solid #881337; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <p style="font-size: 13px; color: #fca5a5; margin: 0; line-height: 1.6;">
              ⚠️ <strong>Por este motivo, tu ración y la mesa asignada han sido liberadas automáticamente para otros clientes.</strong>
            </p>
          </div>

          <p style="font-size: 13px; color: #94a3b8; line-height: 1.6; margin: 16px 0;">
            Si ha sido un error o deseas volver a realizar tu pedido, ponte en contacto con nosotros directamente por WhatsApp (<a href="https://wa.me/${waNumeroLimpio}" style="color: #25d366; text-decoration: none; font-weight: bold;">624 262 059</a>) o visita de nuevo nuestra web:
          </p>

          <div style="text-align: center; margin: 24px 0;">
            <a href="https://wa.me/${waNumeroLimpio}" style="display: inline-block; background-color: #25d366; color: #ffffff; font-weight: 900; font-size: 13px; padding: 12px 22px; border-radius: 12px; text-decoration: none; margin-right: 10px; margin-bottom: 8px;">
              Contactar por WhatsApp (624 262 059)
            </a>
            <a href="https://www.nexusgamingcenter.es/#guisos" style="display: inline-block; background-color: #f59e0b; color: #020617; font-weight: 900; font-size: 13px; padding: 12px 22px; border-radius: 12px; text-decoration: none; margin-bottom: 8px;">
              Volver a la Web de Guisos
            </a>
          </div>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 18px; text-align: center;">
          <p style="color: #64748b; font-size: 11px; margin: 0;">Café Bar Nexus · Polígono Chinales 45, Córdoba · <a href="https://www.nexusgamingcenter.es/#guisos" style="color: #38bdf8;">nexusgamingcenter.es/#guisos</a></p>
        </div>
      </div>
    `;
  }

  try {
    const data = await resend.emails.send({
      from: remitente,
      to: [emailDestino],
      replyTo: emailEmpresa,
      subject: asunto,
      html: htmlContent,
      text: textContent
    });

    if (data?.error) {
      const detalleError =
        typeof data.error === 'object' && 'message' in data.error
          ? String((data.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(data.error);
      await registrarLogEmail({
        destinatario: emailDestino,
        asunto_o_tipo: asunto,
        estado: 'error',
        error_detalle: detalleError
      });
      return res.status(500).json({
        error: 'Error al enviar el correo electrónico con Resend',
        detalle: detalleError
      });
    }

    const proveedorId =
      data && typeof data === 'object' && 'data' in data && data.data && typeof data.data === 'object' && 'id' in data.data
        ? String((data.data as { id?: string }).id || '')
        : (data as any)?.id || null;

    await registrarLogEmail({
      destinatario: emailDestino,
      asunto_o_tipo: asunto,
      estado: 'enviado',
      proveedor_id: proveedorId || null
    });

    return res.status(200).json({ ok: true, id: proveedorId, tipo, email: emailDestino });
  } catch (error: any) {
    console.error('Error enviando email de guiso con Resend:', error);
    await registrarLogEmail({
      destinatario: emailDestino,
      asunto_o_tipo: asunto,
      estado: 'error',
      error_detalle: error?.message || String(error)
    });
    return res.status(500).json({
      error: 'Error al enviar el correo electrónico con Resend',
      detalle: error?.message || String(error)
    });
  }
}
