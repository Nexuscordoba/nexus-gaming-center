import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

declare const process: { env: { [key: string]: string | undefined } };

const apiKey = process.env.RESEND_API_KEY || '';
const resend = new Resend(apiKey);

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://buwzeodmfhagcrvqjuim.supabase.co';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_d9gJ_BRrji-jxVy_BcyrhA_1uLTsyfg';
const supabase = createClient(supabaseUrl, supabaseKey);

const registrarLogEmail = async (params: {
  destinatario: string;
  asunto_o_tipo: string;
  estado: 'enviado' | 'error';
  proveedor_id?: string | null;
  error_detalle?: string | null;
}) => {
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
    console.warn('Falta configurar RESEND_API_KEY en variables de entorno de Vercel');
    return res.status(500).json({ error: 'Falta configurar RESEND_API_KEY en Vercel' });
  }

  const {
    id,
    nombre,
    telefono,
    email,
    personas = 1,
    seQuedaPerol = true,
    quiereJuegosMesa = false,
    juegosInteres = '',
    quiereEscapeRoom = false,
    escapeParticipantes = null,
    escapeEdad = null,
    escapeSesion = null,
    aceptaGrabacion = true,
    eventoNombre = '¡PLAN DE JUEGO!',
    fechaEvento = 'Domingo 10 de enero de 2027',
    horaEvento = 'Apertura especial desde las 12:00',
    direccion = 'Av. de Chinales 45, 14007 Córdoba'
  } = req.body || {};

  const emailDestino = String(email || '').trim().toLowerCase();
  const nombreLimpio = String(nombre || '').trim();
  const telefonoLimpio = String(telefono || '').trim();
  const numPersonas = Math.max(1, Number(personas) || 1);

  if (!nombreLimpio || !telefonoLimpio || !emailDestino || !emailDestino.includes('@')) {
    return res.status(400).json({ error: 'Faltan campos obligatorios o el correo no es válido.' });
  }

  const emailEmpresa = process.env.NEXUS_ALERT_EMAIL || 'cafeterianexus26@gmail.com';
  const remitente =
    process.env.RESEND_FROM_EMAIL || 'Café Bar Nexus <reservas@nexusgamingcenter.es>';
  const perolTexto = seQuedaPerol ? 'Sí, me quedo al perol gratis (bebida aparte)' : 'No';
  const actividadesLista = [
    quiereJuegosMesa ? 'Juegos de mesa' : '',
    quiereEscapeRoom ? 'Escape Room Gratis' : ''
  ].filter(Boolean);
  const actividadesTexto =
    actividadesLista.length > 0 ? actividadesLista.join(' + ') : 'Evento general';
  const escapeSesionLimpia = escapeSesion ? String(escapeSesion).trim() : '';
  const escapeEdadLimpia = escapeEdad ? String(escapeEdad).trim() : '';
  const escapeParticipantesNum = Number(escapeParticipantes) || 0;
  const tieneEscape = Boolean(quiereEscapeRoom && escapeSesionLimpia);
  const waTelefonoCliente = telefonoLimpio.replace(/\D+/g, '');
  const waLinkCliente = waTelefonoCliente.startsWith('34')
    ? `https://wa.me/${waTelefonoCliente}`
    : `https://wa.me/34${waTelefonoCliente}`;

  const asuntoCliente = `Confirmación de inscripción: ${eventoNombre} · Domingo 10 de enero · Café Bar Nexus`;
  const asuntoAlerta = `🎲 Nueva inscripción ${eventoNombre}: ${nombreLimpio} (${numPersonas} pers.${seQuedaPerol ? ' · Perol SÍ' : ' · Perol NO'}${tieneEscape ? ` · Escape ${escapeSesionLimpia}` : ''})`;

  try {
    // 1. Correo de confirmación al asistente
    const clienteRes = await resend.emails.send({
      from: remitente,
      to: [emailDestino],
      replyTo: emailEmpresa,
      subject: asuntoCliente,
      text: [
        `¡Hola ${nombreLimpio}!`,
        ``,
        `Tu inscripción al evento ${eventoNombre} en Café Bar Nexus está confirmada.`,
        ``,
        `Datos del evento:`,
        `- Evento: ${eventoNombre}`,
        `- Fecha: ${fechaEvento}`,
        `- Hora: ${horaEvento}`,
        `- Dirección: ${direccion}`,
        `- Personas apuntadas: ${numPersonas}`,
        `- ¿Se queda al perol?: ${perolTexto}`,
        `- Actividades: ${actividadesTexto}`,
        tieneEscape
          ? `- Sesión Escape Room (30 min): ${escapeSesionLimpia} (${escapeParticipantesNum} jugadores · Edad: ${escapeEdadLimpia || 'no indicada'})`
          : '',
        juegosInteres ? `- Qué quieres jugar / qué traes: ${juegosInteres}` : '',
        ``,
        `Trae tu juego o elige de los nuestros: cartas, juegos de mesa, consolas... ¡y estrena tus regalos de Reyes!`,
        `Si necesitas avisarnos de algún cambio, escríbenos por WhatsApp al 624 26 20 59.`,
        ``,
        `¡Te esperamos el domingo 10!`,
        `Café Bar Nexus · ${direccion}`
      ]
        .filter(Boolean)
        .join('\n'),
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b0f17; color: #f1f5f9; padding: 28px 20px; border-radius: 18px; max-width: 600px; margin: 0 auto; border: 1px solid #1e293b;">
          <div style="text-align: center; border-bottom: 1px solid #1e293b; padding-bottom: 18px;">
            <p style="color: #22d3ee; font-size: 11px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; margin: 0 0 6px 0;">
              CONFIRMACIÓN DE ASISTENCIA
            </p>
            <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 900;">${escapeHtml(eventoNombre)}</h1>
            <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">Café Bar Nexus · ${escapeHtml(direccion)}</p>
          </div>

          <div style="padding: 22px 0;">
            <p style="font-size: 16px; margin: 0 0 10px 0;">¡Hola <strong>${escapeHtml(nombreLimpio)}</strong>!</p>
            <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 18px 0;">
              ¡Apuntado! Te esperamos el domingo 10 de enero para pasar un día épico de cartas, juegos de mesa, consolas y buen ambiente.
            </p>

            <div style="background-color: #111827; border: 1px solid #334155; border-radius: 14px; padding: 18px; margin: 18px 0;">
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; color: #e2e8f0; line-height: 1.8;">
                <tr><td style="color: #94a3b8; width: 42%; padding: 3px 0;">Fecha:</td><td><strong>${escapeHtml(fechaEvento)}</strong></td></tr>
                <tr><td style="color: #94a3b8; padding: 3px 0;">Hora:</td><td><strong>${escapeHtml(horaEvento)}</strong></td></tr>
                <tr><td style="color: #94a3b8; padding: 3px 0;">Dirección:</td><td><strong>${escapeHtml(direccion)}</strong></td></tr>
                <tr><td style="color: #94a3b8; padding: 3px 0;">Nº de personas:</td><td><strong>${escapeHtml(numPersonas)}</strong></td></tr>
                <tr><td style="color: #94a3b8; padding: 3px 0;">¿Se queda al perol?:</td><td><strong>${escapeHtml(perolTexto)}</strong></td></tr>
                <tr><td style="color: #94a3b8; padding: 3px 0;">Actividades:</td><td><strong>${escapeHtml(actividadesTexto)}</strong></td></tr>
                ${
                  tieneEscape
                    ? `<tr><td style="color: #94a3b8; padding: 3px 0; vertical-align: top;">Escape Room (30 min):</td><td><strong style="color: #22d3ee;">Sesión ${escapeHtml(escapeSesionLimpia)}</strong><br /><span style="color: #cbd5e1; font-size: 12px;">${escapeHtml(escapeParticipantesNum)} jugadores · Edad: ${escapeHtml(escapeEdadLimpia || '—')}</span></td></tr>`
                    : ''
                }
                ${juegosInteres ? `<tr><td style="color: #94a3b8; padding: 3px 0; vertical-align: top;">Juegos / notas:</td><td>${escapeHtml(juegosInteres)}</td></tr>` : ''}
              </table>
            </div>

            ${
              tieneEscape
                ? `<div style="background-color: #083344; border: 1px solid #06b6d4; border-radius: 12px; padding: 14px 16px; margin: 16px 0; color: #cffafe; font-size: 13px; line-height: 1.5;">
                    <strong>🔐 Tu sesión de Escape Room:</strong> te esperamos puntual a las <strong>${escapeHtml(escapeSesionLimpia)}</strong> (intenta llegar 5–10 minutos antes para el briefing inicial).
                  </div>`
                : ''
            }

            <div style="background-color: #172554; border: 1px solid #3b82f6; border-radius: 12px; padding: 14px 16px; margin: 16px 0; color: #dbeafe; font-size: 13px; line-height: 1.5;">
              <strong>¡Solo por venir, comes gratis!</strong> Invitamos a un perol para todos (bebida aparte). Tendremos zonas de juego en el bar, la terraza y los salones.
            </div>

            <div style="text-align: center; margin-top: 22px;">
              <a href="https://wa.me/34624262059" style="display: inline-block; background-color: #25d366; color: #ffffff; font-weight: bold; font-size: 13px; padding: 12px 22px; border-radius: 10px; text-decoration: none;">
                WhatsApp Café Bar Nexus (624 26 20 59)
              </a>
            </div>
          </div>

          <div style="border-top: 1px solid #1e293b; padding-top: 14px; text-align: center; font-size: 11px; color: #64748b;">
            Durante el evento se harán fotos y vídeos para nuestras redes.<br />
            Café Bar Nexus · ${escapeHtml(direccion)}
          </div>
        </div>
      `
    });

    if (clienteRes?.error) {
      const detalleError =
        typeof clienteRes.error === 'object' && 'message' in clienteRes.error
          ? String((clienteRes.error as { message?: string }).message || 'Error devuelto por Resend')
          : String(clienteRes.error);
      await registrarLogEmail({
        destinatario: emailDestino,
        asunto_o_tipo: asuntoCliente,
        estado: 'error',
        error_detalle: detalleError
      });
      return res.status(500).json({ error: detalleError });
    }

    await registrarLogEmail({
      destinatario: emailDestino,
      asunto_o_tipo: asuntoCliente,
      estado: 'enviado',
      proveedor_id: clienteRes?.data?.id || null
    });

    // 2. Aviso interno al equipo de Nexus (best-effort)
    try {
      const alertRes = await resend.emails.send({
        from: remitente,
        to: [emailEmpresa],
        replyTo: emailDestino,
        subject: asuntoAlerta,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="color: #0f172a; margin: 0 0 12px 0;">Nueva inscripción · ${escapeHtml(eventoNombre)}</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.7;">
              <tr><td style="color: #64748b; width: 38%;">Nombre:</td><td><strong>${escapeHtml(nombreLimpio)}</strong></td></tr>
              <tr><td style="color: #64748b;">Teléfono:</td><td><a href="tel:${escapeHtml(telefonoLimpio)}"><strong>${escapeHtml(telefonoLimpio)}</strong></a></td></tr>
              <tr><td style="color: #64748b;">Email:</td><td><a href="mailto:${escapeHtml(emailDestino)}">${escapeHtml(emailDestino)}</a></td></tr>
              <tr><td style="color: #64748b;">Personas:</td><td><strong>${escapeHtml(numPersonas)}</strong></td></tr>
              <tr><td style="color: #64748b;">Se queda al perol:</td><td><strong>${seQuedaPerol ? 'Sí' : 'No'}</strong></td></tr>
              <tr><td style="color: #64748b;">Actividades:</td><td><strong>${escapeHtml(actividadesTexto)}</strong></td></tr>
              ${
                tieneEscape
                  ? `<tr><td style="color: #64748b;">Escape Room:</td><td><strong>${escapeHtml(escapeSesionLimpia)}</strong> (${escapeHtml(escapeParticipantesNum)} jug. · Edad: ${escapeHtml(escapeEdadLimpia || '—')})</td></tr>`
                  : ''
              }
              <tr><td style="color: #64748b;">Grabación redes:</td><td><strong>${aceptaGrabacion ? 'Autorizada' : 'No'}</strong></td></tr>
              ${juegosInteres ? `<tr><td style="color: #64748b; vertical-align: top;">Juegos / qué trae:</td><td>${escapeHtml(juegosInteres)}</td></tr>` : ''}
              ${id ? `<tr><td style="color: #64748b;">ID:</td><td style="font-family: monospace; font-size: 12px;">${escapeHtml(id)}</td></tr>` : ''}
            </table>
            <div style="margin-top: 16px;">
              <a href="${waLinkCliente}" style="display: inline-block; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 9px 16px; border-radius: 8px;">
                Escribir por WhatsApp
              </a>
            </div>
          </div>
        `
      });
      if (alertRes?.error) {
        const detalleAlerta =
          typeof alertRes.error === 'object' && 'message' in alertRes.error
            ? String((alertRes.error as { message?: string }).message || 'Error en alerta interna')
            : String(alertRes.error);
        console.warn('No se pudo enviar la alerta interna del evento:', detalleAlerta);
        await registrarLogEmail({
          destinatario: emailEmpresa,
          asunto_o_tipo: asuntoAlerta,
          estado: 'error',
          error_detalle: detalleAlerta
        });
      } else {
        await registrarLogEmail({
          destinatario: emailEmpresa,
          asunto_o_tipo: asuntoAlerta,
          estado: 'enviado',
          proveedor_id: alertRes?.data?.id || null
        });
      }
    } catch (alertErr: any) {
      console.warn('No se pudo enviar la alerta interna del evento:', alertErr);
      await registrarLogEmail({
        destinatario: emailEmpresa,
        asunto_o_tipo: asuntoAlerta,
        estado: 'error',
        error_detalle: alertErr?.message || String(alertErr)
      });
    }

    return res.status(200).json({ ok: true, data: clienteRes });
  } catch (err: any) {
    console.error('Error enviando correo de confirmación de evento:', err);
    await registrarLogEmail({
      destinatario: emailDestino,
      asunto_o_tipo: asuntoCliente,
      estado: 'error',
      error_detalle: err?.message || String(err)
    });
    return res.status(500).json({ error: err?.message || 'Error al enviar el correo de confirmación' });
  }
}
