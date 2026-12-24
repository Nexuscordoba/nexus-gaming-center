import { createClient } from '@supabase/supabase-js';
import { verificarAutorizacionTpv } from './_supabaseAuth';

declare const process: { env: { [key: string]: string | undefined } };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await verificarAutorizacionTpv(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idempotencyKeyRaw = String(
    body.idempotency_key || body.p_idempotency_key || body.id_cola || ''
  ).trim();
  const idempotencyKey = idempotencyKeyRaw ? idempotencyKeyRaw.slice(0, 180) : null;

  const p_lineas = Array.isArray(body.p_lineas) ? body.p_lineas : [];
  const totalFinalNum = Number(body.p_total_final ?? 0);
  if (!Number.isFinite(totalFinalNum)) {
    return res.status(400).json({ error: 'Parámetro p_total_final inválido.' });
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

  try {
    // 1. Control de idempotencia previo en servidor para evitar duplicados en reintentos
    if (idempotencyKey) {
      const { data: existente, error: errExistente } = await supabaseAdmin
        .from('facturas_tickets')
        .select('*')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();

      // Si la columna aún no existiera antes de aplicar la migración, ignorar el error de columna
      if (!errExistente && existente) {
        return res.status(200).json({ ok: true, doc: existente, deduplicated: true });
      }
    }

    const rpcPayloadBase: Record<string, any> = {
      p_serie: body.p_serie ?? 'T',
      p_tipo_documento: body.p_tipo_documento ?? 'SIMPLIFICADA',
      p_mesa: body.p_mesa ?? 'BARRA',
      p_vendedor: body.p_vendedor || auth.empleadoNombre || 'Camarero',
      p_metodo_pago: body.p_metodo_pago ?? 'efectivo',
      p_importe_efectivo: Number(body.p_importe_efectivo ?? 0),
      p_importe_tarjeta: Number(body.p_importe_tarjeta ?? 0),
      p_subtotal_bruto: Number(body.p_subtotal_bruto ?? totalFinalNum),
      p_descuento_general_porc: Number(body.p_descuento_general_porc ?? 0),
      p_descuento_total_imp: Number(body.p_descuento_total_imp ?? 0),
      p_autorizado_por: body.p_autorizado_por ?? null,
      p_tipo_iva: Number(body.p_tipo_iva ?? 10),
      p_total_final: totalFinalNum,
      p_lineas,
      p_ticket_origen_id: body.p_ticket_origen_id ?? null,
      p_ticket_origen_numero: body.p_ticket_origen_numero ?? null,
      p_motivo_rectificacion: body.p_motivo_rectificacion ?? null,
      p_cliente_nombre: body.p_cliente_nombre ?? null,
      p_cliente_nif: body.p_cliente_nif ?? null,
      p_cliente_direccion: body.p_cliente_direccion ?? null
    };

    const rpcPayloadConIdemp = idempotencyKey
      ? { ...rpcPayloadBase, p_idempotency_key: idempotencyKey }
      : rpcPayloadBase;

    const { data, error } = await supabaseAdmin.rpc('emitir_documento_fiscal', rpcPayloadConIdemp);

    if (error) {
      // Si la RPC devolvió violación de unicidad por carrera concurrente, recuperar el documento ya emitido
      if (idempotencyKey && (error.code === '23505' || String(error.message || '').includes('idempotency_key'))) {
        const { data: docExistente } = await supabaseAdmin
          .from('facturas_tickets')
          .select('*')
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();
        if (docExistente) {
          return res.status(200).json({ ok: true, doc: docExistente, deduplicated: true });
        }
      }

      const status = String(error.message || '').includes('No autorizado') ? 403 : 400;
      return res.status(status).json({
        error: error.message || 'Error emitiendo documento fiscal.',
        code: error.code || null
      });
    }

    return res.status(200).json({ ok: true, doc: data, deduplicated: false });
  } catch (err: any) {
    return res.status(500).json({
      error: err?.message || 'Error interno en /api/emitir-documento-fiscal'
    });
  }
}
