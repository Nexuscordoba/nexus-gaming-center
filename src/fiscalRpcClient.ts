import { supabase } from './supabase';
import { obtenerPinSesionStaff } from './fidelidadService';

export interface EmitirDocumentoFiscalParams {
  p_serie: string;
  p_tipo_documento: string;
  p_mesa: string;
  p_vendedor: string;
  p_metodo_pago: string;
  p_importe_efectivo: number;
  p_importe_tarjeta: number;
  p_subtotal_bruto: number;
  p_descuento_general_porc: number;
  p_descuento_total_imp: number;
  p_autorizado_por: string | null;
  p_tipo_iva: number;
  p_total_final: number;
  p_lineas: any[];
  p_ticket_origen_id?: string | null;
  p_ticket_origen_numero?: string | null;
  p_motivo_rectificacion?: string | null;
  p_cliente_nombre?: string | null;
  p_cliente_nif?: string | null;
  p_cliente_direccion?: string | null;
  p_idempotency_key?: string | null;
}

export interface EmitirDocumentoFiscalOptions {
  idempotencyKey?: string;
  staffPin?: string;
  staffId?: string;
}

function obtenerCamareroIdSesion(): string {
  try {
    const raw = sessionStorage.getItem('nexus_camarero_sesion');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed?.id ? String(parsed.id) : '';
  } catch {
    return '';
  }
}

export async function tieneCredencialesEmisionFiscal(staffPinOverride?: string): Promise<boolean> {
  const pin = (staffPinOverride ?? obtenerPinSesionStaff()).trim();
  if (pin) return true;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
}

export function esErrorSesionOPermisos(err: any): boolean {
  const code = String(err?.code || '').toUpperCase();
  const status = Number(err?.status || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42501' ||
    code === 'AUTH_ERROR' ||
    status === 401 ||
    status === 403 ||
    msg.includes('42501') ||
    msg.includes('401') ||
    msg.includes('permission denied') ||
    msg.includes('no autorizado') ||
    msg.includes('sesión') ||
    msg.includes('jwt') ||
    msg.includes('inicia turno')
  );
}

function esErrorPermisoRpc(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42501' || msg.includes('permission denied') || msg.includes('no autorizado');
}

/**
 * Emite un documento fiscal:
 * - Si hay sesión Supabase Auth con rol `admin`, utiliza directamente `supabase.rpc('emitir_documento_fiscal')`.
 * - En caso contrario (camarero/TPV por PIN o rol `tpv`/`staff`), delega en el endpoint interno `/api/emitir-documento-fiscal`.
 */
export async function emitirDocumentoFiscalConRespaldo(
  params: EmitirDocumentoFiscalParams,
  options?: EmitirDocumentoFiscalOptions
): Promise<{ data: any; error: any }> {
  const idempotencyKey = (options?.idempotencyKey ?? params.p_idempotency_key ?? '').trim() || undefined;

  let accessToken = '';
  let authRole = '';
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    accessToken = sessionData?.session?.access_token || '';
    authRole = String(sessionData?.session?.user?.app_metadata?.role || '').toLowerCase();
  } catch {
    // Continuar con respaldo por endpoint si falla la lectura de sesión local
  }

  // Camino directo si hay sesión Supabase Auth con rol admin
  if (accessToken && authRole === 'admin') {
    const rpcPayload = idempotencyKey
      ? { ...params, p_idempotency_key: idempotencyKey }
      : params;
    const { data, error } = await supabase.rpc('emitir_documento_fiscal', rpcPayload);
    if (!error) {
      return { data, error: null };
    }
    if (!esErrorPermisoRpc(error)) {
      return { data: null, error };
    }
  }

  const staffPin = (options?.staffPin ?? obtenerPinSesionStaff()).trim();
  const staffId = (options?.staffId ?? obtenerCamareroIdSesion()).trim();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Nexus-App': 'nexus-tpv'
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }
  if (staffPin) {
    headers['X-Nexus-Staff-Pin'] = staffPin;
  }
  if (staffId) {
    headers['X-Nexus-Staff-Id'] = staffId;
  }

  try {
    const res = await fetch('/api/emitir-documento-fiscal', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params,
        ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {})
      })
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        data: null,
        error: {
          message: json?.error || `Error HTTP ${res.status} al emitir documento fiscal`,
          code: json?.code || (res.status === 401 || res.status === 403 ? 'AUTH_ERROR' : 'SERVER_ERROR'),
          status: res.status
        }
      };
    }

    return { data: json?.doc ?? null, error: null };
  } catch (networkErr: any) {
    return {
      data: null,
      error: {
        message: networkErr?.message || 'Failed to fetch /api/emitir-documento-fiscal',
        code: 'NETWORK_ERROR'
      }
    };
  }
}
