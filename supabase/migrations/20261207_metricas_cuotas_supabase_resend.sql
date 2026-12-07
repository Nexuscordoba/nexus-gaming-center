-- ============================================================================
-- MIGRACIÓN SUPABASE: MEDIDORES DE CUOTAS GRATUITAS (SUPABASE 500 MB & RESEND)
-- - Función RPC segura obtener_metricas_bd_cuota()
-- - Tabla public.log_envios_email con políticas RLS coherentes con el proyecto
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. FUNCIÓN RPC: public.obtener_metricas_bd_cuota()
-- Devuelve el tamaño total de la BD en bytes y el conteo de filas de las
-- tablas principales del esquema public.
-- ============================================================================
DROP FUNCTION IF EXISTS public.obtener_metricas_bd_cuota();

CREATE OR REPLACE FUNCTION public.obtener_metricas_bd_cuota()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_db_bytes bigint;
  v_tablas text[] := ARRAY[
    'facturas_tickets',
    'comandas_cocina',
    'tickets_barra',
    'reservas_mesas',
    'fichajes',
    'movimientos_stock'
  ];
  v_tabla text;
  v_count bigint;
  v_desglose jsonb := '{}'::jsonb;
BEGIN
  v_db_bytes := pg_database_size(current_database());

  FOREACH v_tabla IN ARRAY v_tablas LOOP
    IF to_regclass('public.' || v_tabla) IS NOT NULL THEN
      EXECUTE format('SELECT count(*)::bigint FROM public.%I', v_tabla) INTO v_count;
      v_desglose := v_desglose || jsonb_build_object(v_tabla, COALESCE(v_count, 0));
    ELSE
      v_desglose := v_desglose || jsonb_build_object(v_tabla, 0);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'db_bytes', v_db_bytes,
    'tablas', v_desglose,
    'medido_en', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_metricas_bd_cuota() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_metricas_bd_cuota() TO anon, authenticated, service_role;

-- ============================================================================
-- 2. TABLA: public.log_envios_email (Seguimiento de cuota mensual Resend)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.log_envios_email (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  destinatario text,
  asunto_o_tipo text,
  estado text NOT NULL,
  proveedor_id text,
  error_detalle text
);

CREATE INDEX IF NOT EXISTS idx_log_envios_email_created_at
  ON public.log_envios_email (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_log_envios_email_estado_created_at
  ON public.log_envios_email (estado, created_at DESC);

ALTER TABLE public.log_envios_email ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura en log_envios_email" ON public.log_envios_email;
CREATE POLICY "Permitir lectura en log_envios_email"
  ON public.log_envios_email
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Permitir insercion en log_envios_email" ON public.log_envios_email;
CREATE POLICY "Permitir insercion en log_envios_email"
  ON public.log_envios_email
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);
