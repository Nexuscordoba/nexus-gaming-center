-- ============================================================================
-- FORZAR DESTINO A COCINA (KDS) PARA ARTÍCULOS DE MENÚ DIARIO Y MENÚ NAVIDAD
-- Garantiza que cualquier artículo dentro de categorías de Menú ("Menú diario",
-- "Menú del Día", "Menús/Combos", etc.) o llamado "Menú Navidad" tenga
-- destino = 'cocina' tanto en articulos_cafeteria como en productos_carta.
-- ============================================================================

BEGIN;

-- 1. Corregir registros existentes en articulos_cafeteria
UPDATE public.articulos_cafeteria
   SET destino = 'cocina',
       updated_at = now()
 WHERE (
         lower(translate(coalesce(categoria, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu navidad%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu del dia%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%medio menu%'
       )
   AND coalesce(lower(trim(destino)), '') <> 'cocina';

-- 2. Corregir registros existentes en productos_carta
UPDATE public.productos_carta
   SET destino = 'cocina'
 WHERE (
         lower(translate(coalesce(categoria, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu navidad%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%menu del dia%'
         OR lower(translate(coalesce(nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%medio menu%'
       )
   AND coalesce(lower(trim(destino)), '') <> 'cocina';

-- 3. Asegurar que "Menú Navidad" (29 €, dentro de "Menú diario") exista y esté activo con destino = 'cocina'
DO $$
DECLARE
  v_art_id uuid;
BEGIN
  SELECT id
    INTO v_art_id
    FROM public.articulos_cafeteria
   WHERE lower(translate(trim(nombre), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = 'menu navidad'
   LIMIT 1;

  IF v_art_id IS NULL THEN
    INSERT INTO public.articulos_cafeteria (
      nombre,
      categoria,
      destino,
      precio_venta,
      coste_unitario,
      porcentaje_iva,
      tipo_iva,
      unidad_medida,
      controla_stock,
      stock_actual,
      stock_minimo,
      es_compuesto,
      vendible_tpv,
      es_combo,
      activo
    )
    VALUES (
      'Menú Navidad',
      'Menú diario',
      'cocina',
      29.00,
      0,
      10,
      10,
      'ud',
      false,
      0,
      0,
      false,
      true,
      false,
      true
    )
    RETURNING id INTO v_art_id;
  ELSE
    UPDATE public.articulos_cafeteria
       SET categoria = COALESCE(NULLIF(trim(categoria), ''), 'Menú diario'),
           destino = 'cocina',
           precio_venta = 29.00,
           vendible_tpv = true,
           activo = true,
           updated_at = now()
     WHERE id = v_art_id;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.productos_carta
     WHERE articulo_inventario_id = v_art_id
        OR lower(translate(trim(nombre), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = 'menu navidad'
  ) THEN
    UPDATE public.productos_carta
       SET categoria = COALESCE(NULLIF(trim(categoria), ''), 'Menú diario'),
           destino = 'cocina',
           precio = 29.00,
           activo = true,
           articulo_inventario_id = COALESCE(articulo_inventario_id, v_art_id)
     WHERE articulo_inventario_id = v_art_id
        OR lower(translate(trim(nombre), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = 'menu navidad';
  ELSE
    INSERT INTO public.productos_carta (
      nombre,
      precio,
      categoria,
      destino,
      activo,
      porcentaje_iva,
      tipo_iva,
      controla_stock,
      stock_actual,
      es_compuesto,
      es_combo,
      articulo_inventario_id
    )
    VALUES (
      'Menú Navidad',
      29.00,
      'Menú diario',
      'cocina',
      true,
      10,
      10,
      false,
      0,
      false,
      false,
      v_art_id
    );
  END IF;
END $$;

COMMIT;
