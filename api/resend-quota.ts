import { Resend } from 'resend';
import { verificarAdminSupabase } from './_supabaseAuth';

declare const process: { env: { [key: string]: string | undefined } };

const apiKey = process.env.RESEND_API_KEY || '';

const formatearFechaMadrid = (fecha: Date | string): { dia: string; mes: string } => {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);

  const year = partes.find((p) => p.type === 'year')?.value || '1970';
  const month = partes.find((p) => p.type === 'month')?.value || '01';
  const day = partes.find((p) => p.type === 'day')?.value || '01';

  return {
    dia: `${year}-${month}-${day}`,
    mes: `${year}-${month}`
  };
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const auth = await verificarAdminSupabase(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, error: auth.error });
  }

  if (!apiKey) {
    return res.status(200).json({
      ok: false,
      code: 'missing_api_key',
      error: 'Falta configurar RESEND_API_KEY en las variables de entorno del servidor.'
    });
  }

  const resend = new Resend(apiKey);

  try {
    // 1. Endpoint oficial de uso en Resend (incluye envíos diarios y mensuales reales)
    const usageRes = await resend.usage.get();

    if (usageRes?.data && !usageRes?.error) {
      const daily = usageRes.data.emails?.daily;
      const monthly = usageRes.data.emails?.monthly;

      return res.status(200).json({
        ok: true,
        source: 'resend_usage',
        enviadosHoy: Number(daily?.sent ?? daily?.used ?? 0),
        enviadosMes: Number(monthly?.sent ?? monthly?.used ?? 0),
        limiteDiario: daily?.limit ?? null,
        limiteMensual: monthly?.limit ?? 3000,
        resetsAtDaily: daily?.resets_at ?? null,
        resetsAtMonthly: monthly?.resets_at ?? null,
        medido_en: new Date().toISOString()
      });
    }

    const usageErr: any = usageRes?.error;
    const usageErrMsg = String(usageErr?.message || 'Error consultando resend.usage.get()');
    const usageStatus = Number(usageErr?.statusCode || 0);
    const esKeyRestringida =
      usageErr?.name === 'restricted_api_key' ||
      usageStatus === 401 ||
      usageStatus === 403 ||
      /restrict|sending|permission|unauthorized|forbidden/i.test(usageErrMsg);

    if (esKeyRestringida) {
      return res.status(200).json({
        ok: false,
        code: 'restricted_api_key',
        error: `La API key de Resend solo tiene permisos de envío y no permite leer la cuota en vivo (${usageErrMsg}).`
      });
    }

    // 2. Respaldo: listar correos recientes en Resend si /usage no estuviera disponible
    const ahoraMadrid = formatearFechaMadrid(new Date());
    let enviadosHoy = 0;
    let enviadosMes = 0;
    let after: string | undefined = undefined;
    const maxPaginas = 10;

    for (let pagina = 0; pagina < maxPaginas; pagina++) {
      const listRes = await resend.emails.list(after ? { limit: 100, after } : { limit: 100 });
      if (listRes?.error || !listRes?.data) {
        return res.status(200).json({
          ok: false,
          code: 'resend_api_error',
          error: String((listRes?.error as any)?.message || usageErrMsg)
        });
      }

      const items = listRes.data.data || [];
      let hayMasDelMes = true;

      for (const item of items) {
        const fechaItem = formatearFechaMadrid(item.created_at);
        if (fechaItem.mes < ahoraMadrid.mes) {
          hayMasDelMes = false;
          break;
        }
        if (fechaItem.mes === ahoraMadrid.mes) {
          enviadosMes++;
          if (fechaItem.dia === ahoraMadrid.dia) {
            enviadosHoy++;
          }
        }
      }

      if (!hayMasDelMes || !listRes.data.has_more || items.length === 0) {
        break;
      }
      after = items[items.length - 1]?.id;
      if (!after) break;
    }

    return res.status(200).json({
      ok: true,
      source: 'resend_emails_list',
      enviadosHoy,
      enviadosMes,
      limiteDiario: null,
      limiteMensual: 3000,
      medido_en: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error consultando cuota en vivo de Resend:', err);
    return res.status(200).json({
      ok: false,
      code: 'network_or_runtime_error',
      error: err?.message || 'No se pudo conectar con la API de Resend.'
    });
  }
}
