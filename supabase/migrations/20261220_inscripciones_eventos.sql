-- ============================================================================
-- MIGRACIÓN SUPABASE: INSCRIPCIONES A EVENTOS (PLAN DE JUEGO)
-- Tabla: public.inscripciones_eventos
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.inscripciones_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_slug text NOT NULL DEFAULT 'plan-de-juego-2027-01-10',
  nombre text NOT NULL CHECK (char_length(trim(nombre)) > 0),
  telefono text NOT NULL CHECK (char_length(trim(telefono)) > 0),
  email text NOT NULL CHECK (char_length(trim(email)) > 0),
  personas integer NOT NULL CHECK (personas >= 1),
  se_queda_perol boolean NOT NULL DEFAULT true,
  juegos_interes text,
  acepta_privacidad boolean NOT NULL CHECK (acepta_privacidad = true),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inscripciones_eventos_slug_created
  ON public.inscripciones_eventos (evento_slug, created_at DESC);

ALTER TABLE public.inscripciones_eventos ENABLE ROW LEVEL SECURITY;

-- Solo se permite INSERT público (validando privacidad y personas >= 1)
DROP POLICY IF EXISTS "Insercion publica de inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Insercion publica de inscripciones_eventos"
  ON public.inscripciones_eventos FOR INSERT
  TO anon, authenticated
  WITH CHECK (acepta_privacidad = true AND personas >= 1);

-- Lectura y borrado restringidos al área interna (authenticated)
DROP POLICY IF EXISTS "Lectura interna de inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Lectura interna de inscripciones_eventos"
  ON public.inscripciones_eventos FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Borrado interno de inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Borrado interno de inscripciones_eventos"
  ON public.inscripciones_eventos FOR DELETE
  TO authenticated
  USING (true);

-- Función RPC pública y ligera: devuelve únicamente totales agregados sin exponer PII
CREATE OR REPLACE FUNCTION public.obtener_resumen_evento(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10'
)
RETURNS TABLE (
  total_personas integer,
  total_perol integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(personas), 0)::integer AS total_personas,
    COALESCE(SUM(CASE WHEN se_queda_perol THEN personas ELSE 0 END), 0)::integer AS total_perol
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10');
$$;

REVOKE ALL ON FUNCTION public.obtener_resumen_evento(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_resumen_evento(text) TO anon, authenticated;

-- Funciones RPC para el backoffice interno (protegidas con clave interna)
CREATE OR REPLACE FUNCTION public.listar_inscripciones_evento(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10',
  p_admin_key text DEFAULT ''
)
RETURNS SETOF public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_admin_key <> 'Nexus2026Admin*' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10')
  ORDER BY created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_inscripciones_evento(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.listar_inscripciones_evento(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.eliminar_inscripcion_evento(
  p_id uuid,
  p_admin_key text DEFAULT ''
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_admin_key <> 'Nexus2026Admin*' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  DELETE FROM public.inscripciones_eventos WHERE id = p_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.eliminar_inscripcion_evento(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.eliminar_inscripcion_evento(uuid, text) TO anon, authenticated;
