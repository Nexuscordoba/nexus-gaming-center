// src/concurrencyHelpers.ts
import { supabase } from './supabase';
import { redondearMoneda } from './fiscalService';

/**
 * Descuenta stock usando Optimistic Concurrency Control (Compare-And-Swap)
 * para evitar condiciones de carrera (lost updates) bajo pedidos simultáneos.
 */
export async function descontarStockConCAS(params: {
  tabla: 'productos_carta' | 'articulos_cafeteria';
  id: number | string;
  cantidad: number;
  permitirNegativo?: boolean;
  maxIntentos?: number;
}): Promise<{ ok: boolean; stockAnterior?: number; nuevoStock?: number; motivo?: string }> {
  const { tabla, id, cantidad, permitirNegativo = false, maxIntentos = 6 } = params;
  if (cantidad <= 0) return { ok: true };

  for (let intento = 0; intento < maxIntentos; intento++) {
    const { data: row, error: readErr } = await supabase
      .from(tabla)
      .select('id, stock_actual, controla_stock')
      .eq('id', id)
      .maybeSingle();

    if (readErr || !row) {
      return { ok: false, motivo: readErr?.message || 'ARTICULO_NO_ENCONTRADO' };
    }

    if (row.controla_stock === false) {
      return { ok: true, stockAnterior: Number(row.stock_actual ?? 0), nuevoStock: Number(row.stock_actual ?? 0) };
    }

    const stockActual = Number(row.stock_actual ?? 0);
    if (!permitirNegativo && stockActual < cantidad) {
      return {
        ok: false,
        stockAnterior: stockActual,
        nuevoStock: stockActual,
        motivo: 'STOCK_INSUFICIENTE'
      };
    }

    const nuevoStock = Number((stockActual - cantidad).toFixed(4));

    let query = supabase
      .from(tabla)
      .update({ stock_actual: nuevoStock })
      .eq('id', id);

    query = row.stock_actual === null ? query.is('stock_actual', null) : query.eq('stock_actual', row.stock_actual);

    const { data: updated, error: updErr } = await query.select('id, stock_actual').maybeSingle();

    if (updErr) {
      return { ok: false, stockAnterior: stockActual, nuevoStock: stockActual, motivo: updErr.message };
    }

    if (updated) {
      return { ok: true, stockAnterior: stockActual, nuevoStock: Number(updated.stock_actual) };
    }

    // Backoff corto con jitter antes de reintentar CAS
    await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 40)));
  }

  return { ok: false, motivo: 'CONCURRENCIA_EXCEDIDA' };
}

/**
 * Obtiene la única caja_diaria con estado 'abierta' (bolsa común compartida).
 */
export async function obtenerCajaAbiertaUnica(): Promise<any | null> {
  const { data, error } = await supabase
    .from('caja_diaria')
    .select('*')
    .eq('estado', 'abierta')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data;
}

/**
 * Actualiza caja_diaria de forma segura ante cobros concurrentes mediante CAS.
 * Si cajaId no se indica o esa caja ya está cerrada, resuelve automáticamente la
 * caja abierta activa (bolsa única compartida) para que ningún cobro quede fuera.
 */
export async function actualizarCajaDiariaAtomica(
  cajaId: number | undefined | null,
  deltaEfectivo: number,
  deltaTarjeta: number,
  maxIntentos = 6
): Promise<{ ok: boolean; caja_id?: number; total_efectivo?: number; total_tarjeta?: number }> {
  if (deltaEfectivo === 0 && deltaTarjeta === 0) return { ok: true, caja_id: cajaId || undefined };

  for (let intento = 0; intento < maxIntentos; intento++) {
    let cajaData: any = null;

    if (cajaId && cajaId > 0) {
      const { data: byId } = await supabase
        .from('caja_diaria')
        .select('id, estado, total_efectivo, total_tarjeta')
        .eq('id', cajaId)
        .maybeSingle();
      if (byId && byId.estado === 'abierta') {
        cajaData = byId;
      }
    }

    if (!cajaData) {
      const activa = await obtenerCajaAbiertaUnica();
      if (activa) {
        cajaData = activa;
      }
    }

    if (!cajaData) return { ok: false };

    const prevEf = Number(cajaData.total_efectivo ?? 0);
    const prevTar = Number(cajaData.total_tarjeta ?? 0);
    const nuevoEf = redondearMoneda(prevEf + deltaEfectivo);
    const nuevaTar = redondearMoneda(prevTar + deltaTarjeta);

    const { data: updated, error: updErr } = await supabase
      .from('caja_diaria')
      .update({ total_efectivo: nuevoEf, total_tarjeta: nuevaTar })
      .eq('id', cajaData.id)
      .eq('estado', 'abierta')
      .eq('total_efectivo', cajaData.total_efectivo)
      .eq('total_tarjeta', cajaData.total_tarjeta)
      .select('id, total_efectivo, total_tarjeta')
      .maybeSingle();

    if (!updErr && updated) {
      return {
        ok: true,
        caja_id: Number(updated.id),
        total_efectivo: Number(updated.total_efectivo),
        total_tarjeta: Number(updated.total_tarjeta)
      };
    }

    await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 45)));
  }

  return { ok: false };
}

/**
 * Obtiene el último hash_actual VeriFactu ordenado cronológicamente por created_at
 * (nunca por id, ya que id es UUID v4 aleatorio).
 */
export async function obtenerUltimoHashVeriFactu(): Promise<string> {
  try {
    const { data } = await supabase
      .from('facturas_tickets')
      .select('hash_actual')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.hash_actual || '';
  } catch {
    return '';
  }
}

/**
 * Formatea un error de Supabase / PostgreSQL / JS para mostrar el detalle real en pantalla y consola.
 */
export function formatearErrorSupabase(err: any): string {
  if (!err) return 'Error desconocido';
  if (typeof err === 'string') return err;
  const code = err.code ? `[${err.code}] ` : '';
  const msg = err.message || err.error_description || err.details || 'Error de base de datos';
  const hint = err.hint ? ` (${err.hint})` : '';
  return `${code}${msg}${hint}`.trim();
}

/**
 * Determina si un error corresponde a falta de conectividad/red (offline real)
 * frente a un error de base de datos, validación o RPC en Supabase.
 */
export function esErrorDeRed(err: any): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (!err) return false;
  // Códigos de PostgreSQL / PostgREST indican respuesta real del servidor
  if (err.code && typeof err.code === 'string') return false;
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('sin conexión') ||
    msg.includes('offline')
  );
}
