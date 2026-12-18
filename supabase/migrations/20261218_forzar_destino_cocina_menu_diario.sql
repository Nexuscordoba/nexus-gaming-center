-- ============================================================================
-- FORZAR DESTINO A COCINA (KDS) PARA ARTÍCULOS DE MENÚ DIARIO Y MENÚ NAVIDAD
-- Usa únicamente columnas reales de public.productos_carta (sin porcentaje_iva;
-- en productos_carta la columna de IVA es tipo_iva).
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

-- 3. Asegurar que "Menú Navidad" (29 €, en "Menú del Día") exista y esté activo con destino = 'cocina'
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
      'Menú del Día',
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
       SET categoria = 'Menú del Día',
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
       SET categoria = 'Menú del Día',
           destino = 'cocina',
           precio = 29.00,
           tipo_iva = 10,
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
      tipo_iva,
      unidad_medida,
      controla_stock,
      stock_actual,
      stock_minimo,
      es_compuesto,
      es_combo,
      opciones_combo,
      articulo_inventario_id
    )
    VALUES (
      'Menú Navidad',
      29.00,
      'Menú del Día',
      'cocina',
      true,
      10,
      'ud',
      false,
      0,
      0,
      false,
      false,
      '[]'::jsonb,
      v_art_id
    );
  END IF;
END $$;

COMMIT;
