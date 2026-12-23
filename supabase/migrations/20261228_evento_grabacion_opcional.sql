-- ============================================================================
-- MIGRACIÓN SUPABASE: CONSENTIMIENTO DE GRABACIÓN EN VÍDEO OPCIONAL (RGPD)
-- Tabla: public.inscripciones_eventos
-- ============================================================================

-- Actualiza la política INSERT pública para que acepta_grabacion sea opcional
-- (pudiendo ser true o false) mientras se mantiene acepta_privacidad = true.
DROP POLICY IF EXISTS "Insercion publica de inscripciones_eventos" ON public.inscripciones_eventos;
CREATE POLICY "Insercion publica de inscripciones_eventos"
  ON public.inscripciones_eventos FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    acepta_privacidad = true
    AND personas >= 1
    AND (quiere_juegos_mesa = true OR quiere_escape_room = true)
  );
