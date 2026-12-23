import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

declare const process: { env: { [key: string]: string | undefined } };

const apiKey = process.env.RESEND_API_KEY || '';
const resend = new Resend(apiKey);

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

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

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export default async function handler(req: any, res: any) {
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
    return res.status(500).json({ error: 'Falta configurar RESEND_API_KEY en Vercel' });
  }

  const {
    id,
    fechaEvento,
    horaEvento,
    numPersonas,
    menuElegido,
    nombreContacto,
    empresa,
    telefono,
    email,
    observaciones,
    requiereAmpliacionAforo
  } = req.body || {};

  if (!fechaEvento || !horaEvento || !numPersonas || !menuElegido || !nombreContacto || !telefono || !email) {
    return res.status(400).json({ error: 'Faltan campos obligatorios en la solicitud.' });
  }

  const emailDestino = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDestino)) {
    return res.status(400).json({ error: 'El formato de correo electrónico no es válido.' });
  }

  const emailEmpresa = process.env.NEXUS_ALERT_EMAIL || 'cafeterianexus26@gmail.com';
  const remitente = process.env.RESEND_FROM_EMAIL || 'Café Bar Nexus <reservas@nexusgamingcenter.es>';
  const menuLabel = menuElegido === 'menu_32' ? 'Menú Especial · 32 € / persona' : 'Menú Especial · 29 € / persona';
  const precioPersona = menuElegido === 'menu_32' ? 32 : 29;
  const totalEstimado = Number(numPersonas) * precioPersona;
  const waTelefonoCliente = String(telefono).replace(/\D/g, '');
  const waLinkCliente = waTelefonoCliente.startsWith('34')
    ? `https://wa.me/${waTelefonoCliente}`
    : `https://wa.me/34${waTelefonoCliente}`;

  const asuntoEmpresa = `🎄 Nueva Solicitud Comida Empresa/Navidad: ${fechaEvento} · ${numPersonas} pers. (${nombreContacto})`;
  const asuntoCliente = 'Solicitud recibida (Pendiente de confirmación) · Comidas de Empresa y Navidad · Café Bar Nexus';

  try {
    // 1. Notificación a cafeterianexus26@gmail.com
    const empresaRes = await resend.emails.send({
      from: remitente,
      to: [emailEmpresa],
      replyTo: String(email),
      subject: asuntoEmpresa,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 640px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px;">
          <div style="border-bottom: 2px solid #b91c1c; padding-bottom: 12px; margin-bottom: 18px;">
            <h2 style="color: #991b1b; margin: 0;">Nueva Solicitud · Comidas de Empresa y Navidad</h2>
            <p style="margin: 4px 0 0 0; font-size: 13px; color: #64748b;">Estado inicial: <strong>Pendiente de confirmación por WhatsApp o teléfono</strong></p>
          </div>

          ${
            requiereAmpliacionAforo || Number(numPersonas) > 50
              ? `<div style="background-color: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 12px 14px; border-radius: 10px; margin-bottom: 16px; font-size: 13px;">
                  <strong>Aviso de aforo:</strong> Solicita <strong>${escapeHtml(numPersonas)} plazas</strong> (supera el salón estándar de 50 personas, requiere consulta de disponibilidad).
                </div>`
              : ''
          }

          <table style="width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.7;">
            <tr><td style="color: #64748b; width: 38%; padding: 4px 0;">Menú elegido:</td><td><strong>${escapeHtml(menuLabel)}</strong></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Fecha y hora:</td><td><strong>${escapeHtml(fechaEvento)} a las ${escapeHtml(horaEvento)}</strong></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Personas:</td><td><strong>${escapeHtml(numPersonas)} personas</strong> (estimado ${totalEstimado.toFixed(2)} €)</td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Nombre:</td><td><strong>${escapeHtml(nombreContacto)}</strong></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Empresa:</td><td><strong>${escapeHtml(empresa || 'No especificada')}</strong></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Teléfono:</td><td><a href="tel:${escapeHtml(telefono)}"><strong>${escapeHtml(telefono)}</strong></a></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0;">Email:</td><td><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
            <tr><td style="color: #64748b; padding: 4px 0; vertical-align: top;">Observaciones:</td><td>${escapeHtml(observaciones || 'Ninguna')}</td></tr>
            ${id ? `<tr><td style="color: #64748b; padding: 4px 0;">ID Solicitud:</td><td style="font-family: monospace; font-size: 12px;">${escapeHtml(id)}</td></tr>` : ''}
          </table>

          <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #e2e8f0;">
            <a href="${waLinkCliente}" style="display: inline-block; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 10px 18px; border-radius: 10px; margin-right: 10px;">
              Escribir al cliente por WhatsApp
            </a>
            <a href="https://www.nexusgamingcenter.es/#backoffice" style="display: inline-block; background-color: #1e293b; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 10px 18px; border-radius: 10px;">
              Gestionar en Backoffice
            </a>
          </div>
        </div>
      `
    });

    if (empresaRes?.error) {
      const detalleError =
        typeof empresaRes.error === 'object' && 'message' in empresaRes.error
          ? String((empresaRes.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(empresaRes.error);
      await registrarLogEmail({
        destinatario: emailEmpresa,
        asunto_o_tipo: asuntoEmpresa,
        estado: 'error',
        error_detalle: detalleError
      });
      return res.status(500).json({
        error: 'Error al enviar el correo electrónico con Resend',
        detalle: detalleError
      });
    }

    await registrarLogEmail({
      destinatario: emailEmpresa,
      asunto_o_tipo: asuntoEmpresa,
      estado: 'enviado',
      proveedor_id: empresaRes?.data?.id || null
    });

    // 2. Copia informativa al cliente dejando claro que queda PENDIENTE
    const clienteRes = await resend.emails.send({
      from: remitente,
      to: [String(email)],
      replyTo: emailEmpresa,
      subject: asuntoCliente,
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #0b0f17; color: #f1f5f9; padding: 28px; border-radius: 16px; max-width: 600px; margin: 0 auto; border: 1px solid #334155;">
          <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 18px;">
            <h1 style="color: #fbbf24; margin: 0; font-size: 22px;">CAFÉ BAR NEXUS</h1>
            <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">Comidas de Empresa y Navidad · Polígono Chinales 45, Córdoba</p>
          </div>

          <div style="padding: 22px 0;">
            <p style="font-size: 15px; line-height: 1.5;">Hola <strong>${escapeHtml(nombreContacto)}</strong>,</p>
            <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
              Hemos recibido tu solicitud para celebrar vuestra comida de empresa / Navidad en Café Bar Nexus.
            </p>

            <div style="background-color: #451a03; border: 1px solid #f59e0b; border-radius: 12px; padding: 14px 16px; margin: 16px 0; color: #fef3c7; font-size: 13px; line-height: 1.5;">
              <strong>Importante:</strong> Tu reserva queda <strong>PENDIENTE</strong> hasta que nuestro equipo te la confirme por <strong>WhatsApp o teléfono</strong>.
            </div>

            <div style="background-color: #111827; border: 1px solid #334155; border-radius: 12px; padding: 18px; margin: 18px 0;">
              <table style="width: 100%; font-size: 13px; color: #e2e8f0; line-height: 1.8;">
                <tr><td style="color: #94a3b8; width: 40%;">Menú elegido:</td><td><strong>${escapeHtml(menuLabel)}</strong></td></tr>
                <tr><td style="color: #94a3b8;">Fecha y hora:</td><td><strong>${escapeHtml(fechaEvento)} · ${escapeHtml(horaEvento)}</strong></td></tr>
                <tr><td style="color: #94a3b8;">Comensales:</td><td><strong>${escapeHtml(numPersonas)} personas</strong></td></tr>
                ${empresa ? `<tr><td style="color: #94a3b8;">Empresa:</td><td><strong>${escapeHtml(empresa)}</strong></td></tr>` : ''}
                ${observaciones ? `<tr><td style="color: #94a3b8;">Observaciones:</td><td>${escapeHtml(observaciones)}</td></tr>` : ''}
              </table>
            </div>

            <div style="text-align: center; margin-top: 22px;">
              <a href="https://wa.me/34624262059" style="display: inline-block; background-color: #25d366; color: #ffffff; font-weight: bold; font-size: 13px; padding: 12px 22px; border-radius: 10px; text-decoration: none;">
                WhatsApp Café Bar Nexus (624 26 20 59)
              </a>
            </div>
          </div>

          <div style="border-top: 1px solid #1e293b; padding-top: 16px; text-align: center; font-size: 11px; color: #64748b;">
            <p style="margin: 0;">NEXUS CÓRDOBA SL · Polígono Chinales 45, Córdoba · cafeterianexus26@gmail.com</p>
          </div>
        </div>
      `
    });

    if (clienteRes?.error) {
      const detalleCliente =
        typeof clienteRes.error === 'object' && 'message' in clienteRes.error
          ? String((clienteRes.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(clienteRes.error);
      await registrarLogEmail({
        destinatario: String(email),
        asunto_o_tipo: asuntoCliente,
        estado: 'error',
        error_detalle: detalleCliente
      });
    } else {
      await registrarLogEmail({
        destinatario: String(email),
        asunto_o_tipo: asuntoCliente,
        estado: 'enviado',
        proveedor_id: clienteRes?.data?.id || null
      });
    }

    return res.status(200).json({ ok: true, id: (empresaRes as any)?.data?.id || (empresaRes as any)?.id || null });
  } catch (error: any) {
    console.error('Error enviando email de Comidas de Navidad con Resend:', error);
    await registrarLogEmail({
      destinatario: emailEmpresa,
      asunto_o_tipo: asuntoEmpresa,
      estado: 'error',
      error_detalle: error?.message || String(error)
    });
    return res.status(500).json({
      error: 'Error al enviar el correo electrónico con Resend',
      detalle: error?.message || String(error)
    });
  }
}
