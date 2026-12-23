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
