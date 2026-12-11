-- ============================================================================
-- MIGRACIÓN SUPABASE: COMIDAS DE EMPRESA Y NAVIDAD
-- Tabla: public.reservas_navidad_empresa
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.reservas_navidad_empresa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  fecha_evento date NOT NULL,
  hora_evento text NOT NULL,
  num_personas integer NOT NULL CHECK (num_personas > 0),
  menu_elegido text NOT NULL CHECK (menu_elegido IN ('menu_29', 'menu_32')),
  precio_por_persona numeric(10, 2) NOT NULL DEFAULT 29.00,
  nombre_contacto text NOT NULL,
  empresa text NOT NULL DEFAULT '',
  telefono text NOT NULL,
  email text NOT NULL,
  observaciones text NOT NULL DEFAULT '',
  requiere_ampliacion_aforo boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente', 'Confirmada', 'Rechazada', 'Completada')),
  notas_internas text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_reservas_navidad_fecha
  ON public.reservas_navidad_empresa (fecha_evento ASC, hora_evento ASC);

CREATE INDEX IF NOT EXISTS idx_reservas_navidad_estado
  ON public.reservas_navidad_empresa (estado, created_at DESC);

ALTER TABLE public.reservas_navidad_empresa ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
CREATE POLICY "Lectura publica de reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Insercion publica de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
CREATE POLICY "Insercion publica de reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Gestion de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
CREATE POLICY "Gestion de reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Borrado de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
CREATE POLICY "Borrado de reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR DELETE
  TO anon, authenticated
  USING (true);

-- Realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.reservas_navidad_empresa;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
