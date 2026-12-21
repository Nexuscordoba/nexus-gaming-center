-- ============================================================================
-- MIGRACIÓN SUPABASE: ESCAPE ROOM + CONSENTIMIENTO DE GRABACIÓN EN EVENTOS
-- Tabla: public.inscripciones_eventos
-- ============================================================================

ALTER TABLE public.inscripciones_eventos
  ADD COLUMN IF NOT EXISTS quiere_juegos_mesa boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quiere_escape_room boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS escape_participantes integer,
  ADD COLUMN IF NOT EXISTS escape_edad text,
  ADD COLUMN IF NOT EXISTS escape_sesion text,
  ADD COLUMN IF NOT EXISTS acepta_grabacion boolean NOT NULL DEFAULT false;

ALTER TABLE public.inscripciones_eventos
  DROP CONSTRAINT IF EXISTS chk_inscripciones_eventos_escape_datos;

ALTER TABLE public.inscripciones_eventos
  ADD CONSTRAINT chk_inscripciones_eventos_escape_datos CHECK (
    (
      quiere_escape_room = false
      AND escape_participantes IS NULL
      AND escape_edad IS NULL
      AND escape_sesion IS NULL
    )
    OR
    (
      quiere_escape_room = true
      AND escape_participantes BETWEEN 3 AND 8
      AND char_length(trim(COALESCE(escape_edad, ''))) > 0
      AND escape_sesion IN (
        '12:00–12:30', '12:30–13:00', '13:00–13:30', '13:30–14:00',
        '16:00–16:30', '16:30–17:00', '17:00–17:30', '17:30–18:00',
        '18:00–18:30', '18:30–19:00'
      )
    )
  );

-- Garantiza que cada franja de Escape Room solo pueda reservarse una vez por evento
CREATE UNIQUE INDEX IF NOT EXISTS idx_inscripciones_eventos_escape_sesion_unica
  ON public.inscripciones_eventos (evento_slug, escape_sesion)
  WHERE quiere_escape_room = true AND escape_sesion IS NOT NULL;

-- Política INSERT pública actualizada
DROP POLICY IF EXISTS "Insercion publica de inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Insercion publica de inscripciones_eventos"
  ON public.inscripciones_eventos FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    acepta_privacidad = true
    AND acepta_grabacion = true
    AND personas >= 1
    AND (quiere_juegos_mesa = true OR quiere_escape_room = true)
  );

-- RPC pública y ligera: devuelve totales agregados y ocupación de sesiones de Escape Room
DROP FUNCTION IF EXISTS public.obtener_resumen_evento(text);
CREATE OR REPLACE FUNCTION public.obtener_resumen_evento(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10'
)
RETURNS TABLE (
  total_personas integer,
  total_perol integer,
  sesiones_escape jsonb
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(personas), 0)::integer AS total_personas,
    COALESCE(SUM(CASE WHEN se_queda_perol THEN personas ELSE 0 END), 0)::integer AS total_perol,
    COALESCE(
      (
        SELECT jsonb_object_agg(
          s.escape_sesion,
          jsonb_build_object(
            'reservas', s.reservas,
            'participantes', s.participantes
          )
        )
        FROM (
          SELECT
            escape_sesion,
            COUNT(*)::integer AS reservas,
            COALESCE(SUM(escape_participantes), 0)::integer AS participantes
          FROM public.inscripciones_eventos
          WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10')
            AND quiere_escape_room = true
            AND escape_sesion IS NOT NULL
          GROUP BY escape_sesion
        ) s
      ),
      '{}'::jsonb
    ) AS sesiones_escape
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10');
$$;

REVOKE ALL ON FUNCTION public.obtener_resumen_evento(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_resumen_evento(text) TO anon, authenticated;
