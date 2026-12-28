import { Resend } from 'resend';
import { verificarAdminSupabase } from './_supabaseAuth.js';

declare const process: { env: { [key: string]: string | undefined } };

const formatearFechaMadrid = (fecha: Date | string): { dia: string; mes: string } | null => {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) {
    return null;
  }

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

const enviarJson = (res: any, status: number, payload: Record<string, unknown>) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(payload);
  }
  res.statusCode = status;
  return res.end(JSON.stringify(payload));
};

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    if (req.method !== 'GET') {
      return enviarJson(res, 405, {
        ok: false,
        code: 'method_not_allowed',
        error: 'Método no permitido'
      });
    }

    const auth = await verificarAdminSupabase(req);
    if (!auth.ok) {
      return enviarJson(res, auth.status, {
        ok: false,
        code: 'auth_error',
        error: auth.error
      });
    }

    const apiKey = ((globalThis as any).process?.env?.RESEND_API_KEY || '').trim();
    if (!apiKey) {
      return enviarJson(res, 503, {
        ok: false,
        code: 'missing_api_key',
        error: 'Falta configurar RESEND_API_KEY en las variables de entorno de Vercel.'
      });
    }

    const resend = new Resend(apiKey);

    // 1. Endpoint oficial de uso en Resend (GET /usage: envíos diarios y mensuales reales)
    let usageErrMsg = '';
    if (typeof resend?.usage?.get === 'function') {
      const usageRes = await resend.usage.get();

      if (usageRes?.data && !usageRes?.error) {
        const daily = usageRes.data.emails?.daily;
        const monthly = usageRes.data.emails?.monthly;

        return enviarJson(res, 200, {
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
      usageErrMsg = String(usageErr?.message || 'Error consultando resend.usage.get()');
      const usageStatus = Number(usageErr?.statusCode || 0);
      const esKeyRestringida =
        usageErr?.name === 'restricted_api_key' ||
        usageStatus === 401 ||
        usageStatus === 403 ||
        /restrict|sending|permission|unauthorized|forbidden/i.test(usageErrMsg);

      if (esKeyRestringida) {
        return enviarJson(res, 403, {
          ok: false,
          code: 'restricted_api_key',
          error: `La API key de Resend solo tiene permisos de envío (${usageErrMsg}).`
        });
      }
    }

    // 2. Respaldo: listar correos recientes en Resend (GET /emails) si /usage no estuviera disponible
    const ahoraMadrid = formatearFechaMadrid(new Date());
    if (!ahoraMadrid) {
      return enviarJson(res, 500, {
        ok: false,
        code: 'date_format_error',
        error: 'Error calculando la fecha actual en Europe/Madrid.'
      });
    }

    let enviadosHoy = 0;
    let enviadosMes = 0;
    let after: string | undefined = undefined;
    const maxPaginas = 10;

    for (let pagina = 0; pagina < maxPaginas; pagina++) {
      const listRes = await resend.emails.list(after ? { limit: 100, after } : { limit: 100 });
      if (listRes?.error || !listRes?.data) {
        const listErr: any = listRes?.error;
        const listStatus = Number(listErr?.statusCode || 0);
        return enviarJson(res, listStatus >= 400 && listStatus < 600 ? listStatus : 502, {
          ok: false,
          code: 'resend_api_error',
          error: String(listErr?.message || usageErrMsg || 'Error consultando la API de Resend.')
        });
      }

      const items = listRes.data.data || [];
      let hayMasDelMes = true;

      for (const item of items) {
        const fechaItem = formatearFechaMadrid(item.created_at);
        if (!fechaItem) continue;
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

    return enviarJson(res, 200, {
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
    return enviarJson(res, 500, {
      ok: false,
      code: 'network_or_runtime_error',
      error: err?.message || 'Error interno consultando la cuota de Resend.'
    });
  }
}
