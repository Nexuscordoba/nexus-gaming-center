-- ============================================================================
-- MIGRACIÓN SUPABASE: SUGERENCIAS DE GUISOS DE CLIENTES (PRE-LANZAMIENTO)
-- Proyecto: Nexus Gaming Center & Café Bar
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.sugerencias_guisos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plato_sugerido text NOT NULL,
  nombre_cliente text,
  contacto text,
  comentarios text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sugerencias_guisos_created_at
  ON public.sugerencias_guisos (created_at DESC);

ALTER TABLE public.sugerencias_guisos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de sugerencias_guisos" ON public.sugerencias_guisos;
CREATE POLICY "Lectura publica de sugerencias_guisos"
  ON public.sugerencias_guisos
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Insercion publica de sugerencias_guisos" ON public.sugerencias_guisos;
CREATE POLICY "Insercion publica de sugerencias_guisos"
  ON public.sugerencias_guisos
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Eliminacion de sugerencias_guisos" ON public.sugerencias_guisos;
CREATE POLICY "Eliminacion de sugerencias_guisos"
  ON public.sugerencias_guisos
  FOR DELETE
  TO anon, authenticated
  USING (true);
