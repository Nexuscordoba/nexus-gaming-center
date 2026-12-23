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
    email, 
    nombre, 
    telefono,
    modalidad, 
    fechaEvento, 
    horaPreferente, 
    tematica, 
    numSesiones, 
    personas, 
    precioEstimado, 
    lugar,
    observaciones
  } = req.body || {};

  const emailDestino = String(email || '').trim().toLowerCase();
  if (!emailDestino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDestino)) {
    return res.status(400).json({ error: 'Correo electrónico no válido o ausente' });
  }

  const emailEmpresa = process.env.NEXUS_ALERT_EMAIL || 'cafeterianexus26@gmail.com';
  const remitente = process.env.RESEND_FROM_EMAIL || 'Nexus Escape Lab <reservas@nexusgamingcenter.es>';

  const asuntoCliente = 'Reserva Confirmada · Nexus Escape Lab';
  const asuntoAlerta = `🚨 NUEVA RESERVA ESCAPE ROOM: ${fechaEvento} (${nombre})`;

  try {
    // 1. Email al cliente (Confirmación)
    const clienteRes = await resend.emails.send({
      from: remitente,
      to: [emailDestino],
      replyTo: emailEmpresa,
      subject: asuntoCliente,
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #06070a; color: #f1f5f9; padding: 30px; border-radius: 16px; max-width: 600px; margin: 0 auto; border: 1px solid #1e293b;">
          <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 20px;">
            <h1 style="color: #00f2fe; margin: 0; font-size: 24px;">NEXUS ESCAPE LAB</h1>
            <p style="color: #94a3b8; font-size: 13px; margin: 5px 0 0 0;">Polígono Chinales 45, Córdoba</p>
          </div>

          <div style="padding: 25px 0;">
            <p style="font-size: 16px; line-height: 1.5;">Hola <strong>${escapeHtml(nombre)}</strong>,</p>
            <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6;">
              ¡Tu sesión de Escape Room ha quedado <strong>confirmada</strong>! Nuestro equipo ya tiene asignada la fecha y el monitor preparará el material.
            </p>

            <div style="background-color: #0d0f17; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin: 20px 0;">
              <h3 style="color: #38bdf8; font-size: 15px; margin-top: 0; margin-bottom: 12px; border-bottom: 1px solid #1e293b; padding-bottom: 8px;">
                Resumen de la Reserva
              </h3>
              <table style="width: 100%; font-size: 13px; color: #e2e8f0; line-height: 1.8;">
                <tr><td style="color: #94a3b8; width: 40%;">Modalidad:</td><td><strong>${escapeHtml(String(modalidad || '').toUpperCase())}</strong></td></tr>
                <tr><td style="color: #94a3b8;">Fecha:</td><td><strong>${escapeHtml(fechaEvento)}</strong></td></tr>
                <tr><td style="color: #94a3b8;">Hora de inicio:</td><td><strong>${escapeHtml(horaPreferente)}</strong></td></tr>
                ${tematica ? `<tr><td style="color: #94a3b8;">Temática:</td><td style="text-transform: capitalize;"><strong>${escapeHtml(String(tematica).replace('_', ' '))}</strong></td></tr>` : ''}
                <tr><td style="color: #94a3b8;">Jugadores / Duración:</td><td><strong>${escapeHtml(personas)} personas (${escapeHtml(numSesiones)} hora/s)</strong></td></tr>
                <tr><td style="color: #94a3b8;">Ubicación:</td><td><strong>${escapeHtml(lugar)}</strong></td></tr>
                <tr style="border-top: 1px solid #334155;">
                  <td style="color: #00f2fe; padding-top: 10px; font-weight: bold;">Precio total:</td>
                  <td style="color: #00f2fe; padding-top: 10px; font-size: 16px; font-weight: bold;">${escapeHtml(precioEstimado)} €</td>
                </tr>
              </table>
            </div>

            <p style="font-size: 13px; color: #94a3b8; line-height: 1.6;">
              El monitor llegará con 15 minutos de antelación para el montaje del atrezzo y las cajas. Si necesitas cualquier ajuste, puedes responder directamente a este correo o escribirnos al WhatsApp de Nexus.
            </p>
          </div>

          <div style="border-top: 1px solid #1e293b; padding-top: 20px; text-align: center; font-size: 12px; color: #64748b;">
            <p style="margin: 0;">NEXUS CÓRDOBA SL · Chinales 45, Córdoba</p>
          </div>
        </div>
      `,
    });

    if (clienteRes?.error) {
      const detalleError =
        typeof clienteRes.error === 'object' && 'message' in clienteRes.error
          ? String((clienteRes.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(clienteRes.error);
      await registrarLogEmail({
        destinatario: String(email || ''),
        asunto_o_tipo: asuntoCliente,
        estado: 'error',
        error_detalle: detalleError
      });
      return res.status(500).json({ error: detalleError });
    }

    await registrarLogEmail({
      destinatario: String(email || ''),
      asunto_o_tipo: asuntoCliente,
      estado: 'enviado',
      proveedor_id: clienteRes?.data?.id || null
    });

    // 2. Email de alerta a la empresa (Nexus)
    const empresaRes = await resend.emails.send({
      from: remitente,
      to: [emailEmpresa],
      subject: asuntoAlerta,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b;">
          <h2 style="color: #0284c7; margin-top: 0;">Nueva Reserva Confirmada de Escape Room</h2>
          <p>Se ha registrado y confirmado una nueva salida en el sistema:</p>
          <ul>
            <li><strong>Cliente:</strong> ${escapeHtml(nombre)}</li>
            <li><strong>Teléfono:</strong> <a href="tel:${escapeHtml(telefono)}">${escapeHtml(telefono)}</a></li>
            <li><strong>Email:</strong> ${escapeHtml(emailDestino)}</li>
            <li><strong>Modalidad:</strong> ${escapeHtml(modalidad)}</li>
            <li><strong>Fecha:</strong> ${escapeHtml(fechaEvento)} a las ${escapeHtml(horaPreferente)}</li>
            <li><strong>Lugar:</strong> ${escapeHtml(lugar)} (<a href="https://maps.google.com/?q=${encodeURIComponent(String(lugar || ''))}" target="_blank">Ver ruta en Google Maps</a>)</li>
            <li><strong>Temática:</strong> ${escapeHtml(tematica || 'No especificada')}</li>
            <li><strong>Sesiones / Jugadores:</strong> ${escapeHtml(numSesiones)} sesión/es · ${escapeHtml(personas)} jugadores</li>
            <li><strong>Precio fijado:</strong> ${escapeHtml(precioEstimado)} €</li>
            <li><strong>Observaciones:</strong> ${escapeHtml(observaciones || 'Ninguna')}</li>
          </ul>
          <p>Esta reserva ya está visible en el <a href="https://equipo.nexusgamingcenter.es">Portal de Personal / Salidas</a>.</p>
        </div>
      `,
    });

    if (empresaRes?.error) {
      const detalleAlerta =
        typeof empresaRes.error === 'object' && 'message' in empresaRes.error
          ? String((empresaRes.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(empresaRes.error);
      await registrarLogEmail({
        destinatario: emailEmpresa,
        asunto_o_tipo: asuntoAlerta,
        estado: 'error',
        error_detalle: detalleAlerta
      });
      return res.status(500).json({ error: detalleAlerta });
    }

    await registrarLogEmail({
      destinatario: emailEmpresa,
      asunto_o_tipo: asuntoAlerta,
      estado: 'enviado',
      proveedor_id: empresaRes?.data?.id || null
    });

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('Error al enviar emails con Resend:', error);
    await registrarLogEmail({
      destinatario: String(email || ''),
      asunto_o_tipo: asuntoCliente,
      estado: 'error',
      error_detalle: error?.message || String(error)
    });
    return res.status(500).json({ error: error.message || 'Error en Resend' });
  }
}