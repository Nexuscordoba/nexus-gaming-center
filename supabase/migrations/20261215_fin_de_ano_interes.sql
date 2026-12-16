-- ============================================================================
-- MIGRACIÓN SUPABASE: REGISTRO DE INTERÉS FIESTA DE FIN DE AÑO
-- Tabla: public.interes_fin_de_ano
-- Reglas de aforo: Mínimo apertura 25 personas · Aforo máximo 80 personas
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.interes_fin_de_ano (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  nombre text NOT NULL CHECK (char_length(trim(nombre)) > 0),
  contacto text NOT NULL CHECK (char_length(trim(contacto)) > 0),
  num_asistentes integer NOT NULL DEFAULT 1 CHECK (num_asistentes >= 1 AND num_asistentes <= 80),
  nota text NOT NULL DEFAULT '',
  estado text NOT NULL DEFAULT 'Activo' CHECK (estado IN ('Activo', 'Cancelado'))
);

CREATE INDEX IF NOT EXISTS idx_interes_fin_de_ano_estado_fecha
  ON public.interes_fin_de_ano (estado, created_at DESC);

ALTER TABLE public.interes_fin_de_ano ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de interes_fin_de_ano" ON public.interes_fin_de_ano;
CREATE POLICY "Lectura publica de interes_fin_de_ano"
  ON public.interes_fin_de_ano FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Insercion publica de interes_fin_de_ano" ON public.interes_fin_de_ano;
CREATE POLICY "Insercion publica de interes_fin_de_ano"
  ON public.interes_fin_de_ano FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Actualizacion de interes_fin_de_ano" ON public.interes_fin_de_ano;
CREATE POLICY "Actualizacion de interes_fin_de_ano"
  ON public.interes_fin_de_ano FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Borrado de interes_fin_de_ano" ON public.interes_fin_de_ano;
CREATE POLICY "Borrado de interes_fin_de_ano"
  ON public.interes_fin_de_ano FOR DELETE
  TO anon, authenticated
  USING (true);

-- Vista rápida para consultar el total acumulado desde Supabase
CREATE OR REPLACE VIEW public.resumen_interes_fin_de_ano AS
SELECT
  COUNT(*) FILTER (WHERE estado = 'Activo')::integer AS total_registros,
  COALESCE(SUM(num_asistentes) FILTER (WHERE estado = 'Activo'), 0)::integer AS total_personas_interesadas,
  25::integer AS umbral_minimo,
  80::integer AS aforo_maximo,
  GREATEST(0, 80 - COALESCE(SUM(num_asistentes) FILTER (WHERE estado = 'Activo'), 0))::integer AS plazas_disponibles,
  (COALESCE(SUM(num_asistentes) FILTER (WHERE estado = 'Activo'), 0) >= 25) AS umbral_minimo_alcanzado,
  (COALESCE(SUM(num_asistentes) FILTER (WHERE estado = 'Activo'), 0) >= 80) AS aforo_completo
FROM public.interes_fin_de_ano;

GRANT SELECT ON public.resumen_interes_fin_de_ano TO anon, authenticated;

-- RPC para obtener el estado actual del aforo
CREATE OR REPLACE FUNCTION public.obtener_aforo_fin_de_ano()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total_registros', total_registros,
    'total_personas', total_personas_interesadas,
    'umbral_minimo', umbral_minimo,
    'aforo_maximo', aforo_maximo,
    'plazas_disponibles', plazas_disponibles,
    'umbral_minimo_alcanzado', umbral_minimo_alcanzado,
    'aforo_completo', aforo_completo
  )
  FROM public.resumen_interes_fin_de_ano;
$$;

GRANT EXECUTE ON FUNCTION public.obtener_aforo_fin_de_ano() TO anon, authenticated;

-- RPC atómica para registrar interés sin superar el aforo máximo de 80 plazas
CREATE OR REPLACE FUNCTION public.registrar_interes_fin_de_ano(
  p_nombre text,
  p_contacto text,
  p_num_asistentes integer DEFAULT 1,
  p_nota text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_aforo_maximo CONSTANT integer := 80;
  v_umbral_minimo CONSTANT integer := 25;
  v_total_actual integer;
  v_nuevo_total integer;
  v_plazas_disponibles integer;
  v_nuevo_id uuid;
  v_nombre text := trim(COALESCE(p_nombre, ''));
  v_contacto text := trim(COALESCE(p_contacto, ''));
  v_nota text := trim(COALESCE(p_nota, ''));
BEGIN
  IF char_length(v_nombre) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'El nombre es obligatorio.');
  END IF;

  IF char_length(v_contacto) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'El teléfono o email de contacto es obligatorio.');
  END IF;

  IF p_num_asistentes IS NULL OR p_num_asistentes < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'El número de asistentes debe ser al menos 1.');
  END IF;

  -- Bloqueo transaccional para evitar condiciones de carrera sobre el aforo de 80 plazas
  PERFORM pg_advisory_xact_lock(hashtext('interes_fin_de_ano_aforo'));

  SELECT COALESCE(SUM(num_asistentes), 0)::integer
  INTO v_total_actual
  FROM public.interes_fin_de_ano
  WHERE estado = 'Activo';

  v_plazas_disponibles := GREATEST(0, v_aforo_maximo - v_total_actual);

  IF v_total_actual >= v_aforo_maximo THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'AFORO_COMPLETO',
      'error', 'Aforo completo: se han alcanzado las 80 plazas máximas.',
      'total_personas', v_total_actual,
      'plazas_disponibles', 0
    );
  END IF;

  IF v_total_actual + p_num_asistentes > v_aforo_maximo THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SUPERA_AFORO',
      'error', format('Solo quedan %s plazas disponibles (máximo %s personas).', v_plazas_disponibles, v_aforo_maximo),
      'total_personas', v_total_actual,
      'plazas_disponibles', v_plazas_disponibles
    );
  END IF;

  INSERT INTO public.interes_fin_de_ano (nombre, contacto, num_asistentes, nota, estado)
  VALUES (v_nombre, v_contacto, p_num_asistentes, v_nota, 'Activo')
  RETURNING id INTO v_nuevo_id;

  v_nuevo_total := v_total_actual + p_num_asistentes;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_nuevo_id,
    'total_personas', v_nuevo_total,
    'plazas_disponibles', GREATEST(0, v_aforo_maximo - v_nuevo_total),
    'umbral_minimo_alcanzado', (v_nuevo_total >= v_umbral_minimo),
    'aforo_completo', (v_nuevo_total >= v_aforo_maximo)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.registrar_interes_fin_de_ano(text, text, integer, text) TO anon, authenticated;

-- Realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.interes_fin_de_ano;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
