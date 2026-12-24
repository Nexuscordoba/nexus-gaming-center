import { createClient } from '@supabase/supabase-js';

declare const process: { env: { [key: string]: string | undefined } };

export async function verificarAdminSupabase(req: any): Promise<
  | { ok: true; userId: string; email?: string }
  | { ok: false; status: number; error: string }
> {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      status: 500,
      error: 'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.'
    };
  }

  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'No autorizado: falta token Bearer de Supabase.'
    };
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);
    const { data, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !data?.user) {
      return {
        ok: false,
        status: 401,
        error: 'Sesión inválida o expirada.'
      };
    }

    const role = data.user.app_metadata?.role;
    if (role !== 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'Acceso denegado: se requiere rol de administrador.'
      };
    }

    return {
      ok: true,
      userId: data.user.id,
      email: data.user.email
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err?.message || 'Error verificando sesión en Supabase.'
    };
  }
}

function getHeader(req: any, name: string): string {
  const headers = req?.headers || {};
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      const val = headers[key];
      return Array.isArray(val) ? String(val[0] || '') : String(val || '');
    }
  }
  return '';
}

function esOrigenAppPermitido(req: any): boolean {
  const appHeader = getHeader(req, 'x-nexus-app').trim();
  if (appHeader !== 'nexus-tpv') {
    return false;
  }

  const origin = getHeader(req, 'origin').trim();
  const referer = getHeader(req, 'referer').trim();
  const host = getHeader(req, 'x-forwarded-host').trim() || getHeader(req, 'host').trim();

  const urlToCheck = origin || referer;
  if (!urlToCheck) {
    // Petición same-origin sin cabecera Origin/Referer explícita; protegida por cabecera personalizada
    return true;
  }

  try {
    const parsed = new URL(urlToCheck);
    const hostname = parsed.hostname.toLowerCase();
    const hostWithoutPort = host.split(':')[0].toLowerCase();

    if (hostWithoutPort && hostname === hostWithoutPort) {
      return true;
    }
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === 'nexusgamingcenter.es' ||
      hostname.endsWith('.nexusgamingcenter.es') ||
      hostname.endsWith('.vercel.app')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function verificarAutorizacionTpv(req: any): Promise<
  | {
      ok: true;
      mode: 'supabase_auth' | 'empleado_pin';
      role: string;
      userId?: string;
      email?: string;
      empleadoId?: string;
      empleadoNombre?: string;
    }
  | { ok: false; status: number; error: string }
> {
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      status: 500,
      error: 'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.'
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

  // 1. Intentar validación por sesión Supabase Auth (roles: admin, tpv, staff)
  const authHeader = getHeader(req, 'authorization');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (token) {
    try {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user) {
        return {
          ok: false,
          status: 401,
          error: 'Sesión Supabase inválida o expirada.'
        };
      }

      const role = String(data.user.app_metadata?.role || '').toLowerCase();
      if (!['admin', 'tpv', 'staff'].includes(role)) {
        return {
          ok: false,
          status: 403,
          error: 'Acceso denegado: se requiere rol admin, tpv o staff.'
        };
      }

      return {
        ok: true,
        mode: 'supabase_auth',
        role,
        userId: data.user.id,
        email: data.user.email
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 500,
        error: err?.message || 'Error verificando sesión en Supabase.'
      };
    }
  }

  // 2. Alternativa TPV sin login Supabase: cabecera/origen de app + PIN de empleado activo en public.empleados
  if (!esOrigenAppPermitido(req)) {
    return {
      ok: false,
      status: 403,
      error: 'Origen o cabecera de aplicación TPV no autorizada.'
    };
  }

  const pin = getHeader(req, 'x-nexus-staff-pin').trim();
  const empleadoId = getHeader(req, 'x-nexus-staff-id').trim();

  if (!pin) {
    return {
      ok: false,
      status: 401,
      error: 'No autorizado: inicia turno con PIN de empleado o sesión Supabase.'
    };
  }

  try {
    let query = supabaseAdmin
      .from('empleados')
      .select('id, nombre, apellidos, rol, activo')
      .eq('pin_acceso', pin)
      .eq('activo', true);

    if (empleadoId) {
      query = query.eq('id', empleadoId);
    }

    const { data: emp, error: empErr } = await query.limit(1).maybeSingle();
    if (empErr) {
      return {
        ok: false,
        status: 500,
        error: empErr.message || 'Error validando PIN de empleado.'
      };
    }

    if (!emp) {
      return {
        ok: false,
        status: 403,
        error: 'PIN de empleado inválido o empleado inactivo.'
      };
    }

    const nombreCompleto = [emp.nombre, emp.apellidos].filter(Boolean).join(' ').trim();

    return {
      ok: true,
      mode: 'empleado_pin',
      role: String(emp.rol || 'empleado').toLowerCase(),
      empleadoId: emp.id,
      empleadoNombre: nombreCompleto || emp.nombre
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 500,
      error: err?.message || 'Error validando autorización de turno TPV.'
    };
  }
}
