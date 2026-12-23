-- ============================================================================
-- MIGRACIÓN SUPABASE: NORMALIZAR ALÉRGENO 'Huevos' (CLAVE OFICIAL)
-- Corrige 'Huevo' (singular) -> 'Huevos' (plural) y asegura 'Huevos' en
-- tortilla, salmorejo, ensaladilla, vegetal, flamenquín, san jacobo y serranito.
-- ============================================================================

-- 1. Reemplazar 'Huevo' por 'Huevos' en articulos_cafeteria, productos_carta y guisos_programados
UPDATE public.articulos_cafeteria
SET alergenos = array_replace(alergenos, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(alergenos);

UPDATE public.articulos_cafeteria
SET trazas = array_replace(trazas, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(trazas);

UPDATE public.productos_carta
SET alergenos = array_replace(alergenos, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(alergenos);

UPDATE public.productos_carta
SET trazas = array_replace(trazas, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(trazas);

UPDATE public.guisos_programados
SET alergenos = array_replace(alergenos, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(alergenos);

UPDATE public.guisos_programados
SET trazas = array_replace(trazas, 'Huevo', 'Huevos')
WHERE 'Huevo' = ANY(trazas);

-- 2. Asegurar que los 7 platos llevan 'Huevos' en articulos_cafeteria (sin borrar los existentes)
UPDATE public.articulos_cafeteria
SET alergenos = array_append(alergenos, 'Huevos')
WHERE (
  nombre ILIKE '%Tortilla de patatas%'
  OR nombre ILIKE '%Salmorejo%'
  OR nombre ILIKE '%Ensaladilla rusa%'
  OR nombre ILIKE '%Bocadillo de Vegetal%'
  OR nombre ILIKE '%Bocadillo Vegetal%'
  OR nombre ILIKE '%Flamenquín%'
  OR nombre ILIKE '%Flamenquin%'
  OR nombre ILIKE '%San Jacobo%'
  OR nombre ILIKE '%Serranito%'
)
AND NOT ('Huevos' = ANY(alergenos));

-- 3. Asegurar que los 7 platos llevan 'Huevos' en productos_carta (sin borrar los existentes)
UPDATE public.productos_carta
SET alergenos = array_append(alergenos, 'Huevos')
WHERE (
  nombre ILIKE '%Tortilla de patatas%'
  OR nombre ILIKE '%Salmorejo%'
  OR nombre ILIKE '%Ensaladilla rusa%'
  OR nombre ILIKE '%Bocadillo de Vegetal%'
  OR nombre ILIKE '%Bocadillo Vegetal%'
  OR nombre ILIKE '%Flamenquín%'
  OR nombre ILIKE '%Flamenquin%'
  OR nombre ILIKE '%San Jacobo%'
  OR nombre ILIKE '%Serranito%'
)
AND NOT ('Huevos' = ANY(alergenos));
