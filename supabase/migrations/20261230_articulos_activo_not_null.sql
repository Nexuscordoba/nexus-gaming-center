-- ============================================================================
-- GARANTIZAR COLUMNA `activo boolean NOT NULL DEFAULT true` EN ARTÍCULOS
-- Idempotente: reutiliza la columna `activo` existente en `articulos_cafeteria`
-- y `productos_carta`, normaliza posibles NULL a `true` y añade índice.
-- ============================================================================

BEGIN;

ALTER TABLE IF EXISTS public.articulos_cafeteria
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

UPDATE public.articulos_cafeteria
   SET activo = true
 WHERE activo IS NULL;

ALTER TABLE IF EXISTS public.articulos_cafeteria
  ALTER COLUMN activo SET DEFAULT true,
  ALTER COLUMN activo SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_articulos_cafeteria_activo
  ON public.articulos_cafeteria (activo);

ALTER TABLE IF EXISTS public.productos_carta
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

UPDATE public.productos_carta
   SET activo = true
 WHERE activo IS NULL;

ALTER TABLE IF EXISTS public.productos_carta
  ALTER COLUMN activo SET DEFAULT true,
  ALTER COLUMN activo SET NOT NULL;

COMMIT;
