-- ============================================================================
-- UNIFICACIÓN DE TOSTADAS EN CARTA ("Tostada")
-- Desactiva las variantes duplicadas antiguas sin borrar historial y garantiza
-- un único producto activo "Tostada" en "Desayunos y Cafés" (IVA 10%, cocina).
-- ============================================================================

BEGIN;

-- 1. Desactivar variantes antiguas de Tostada en articulos_cafeteria y productos_carta
UPDATE public.articulos_cafeteria
   SET activo = false,
       vendible_tpv = false
 WHERE lower(nombre) LIKE 'tostada %';

UPDATE public.productos_carta
   SET activo = false
 WHERE lower(nombre) LIKE 'tostada %';

-- 2. Asegurar artículo maestro único "Tostada" en articulos_cafeteria
DO $$
DECLARE
  v_tostada_id uuid;
BEGIN
  SELECT id
    INTO v_tostada_id
    FROM public.articulos_cafeteria
   WHERE lower(trim(nombre)) = 'tostada'
   LIMIT 1;

  IF v_tostada_id IS NULL THEN
    INSERT INTO public.articulos_cafeteria (
      nombre, categoria, destino, codigo_barras, precio_venta, coste_unitario,
      porcentaje_iva, tipo_iva, unidad_medida, controla_stock, stock_actual,
      stock_minimo, es_compuesto, vendible_tpv, es_combo, opciones_combo,
      alergenos, trazas, activo
    ) VALUES (
      'Tostada', 'Desayunos y Cafés', 'cocina', '', 1.50, 0.35,
      10, 10, 'uds', false, 0,
      0, false, true, false, '[]'::jsonb,
      ARRAY['Gluten'], ARRAY['Lácteos', 'Sésamo', 'Soja'], true
    )
    RETURNING id INTO v_tostada_id;
  ELSE
    UPDATE public.articulos_cafeteria
       SET categoria = 'Desayunos y Cafés',
           destino = 'cocina',
           precio_venta = 1.50,
           porcentaje_iva = 10,
           tipo_iva = 10,
           vendible_tpv = true,
           activo = true
     WHERE id = v_tostada_id;
  END IF;

  -- 3. Asegurar producto único "Tostada" en productos_carta
  IF EXISTS (SELECT 1 FROM public.productos_carta WHERE lower(trim(nombre)) = 'tostada') THEN
    UPDATE public.productos_carta
       SET precio = 1.50,
           categoria = 'Desayunos y Cafés',
           destino = 'cocina',
           porcentaje_iva = 10,
           tipo_iva = 10,
           activo = true,
           articulo_inventario_id = v_tostada_id
     WHERE lower(trim(nombre)) = 'tostada';
  ELSE
    INSERT INTO public.productos_carta (
      nombre, precio, categoria, destino, activo, imagen_url, codigo_barras,
      porcentaje_iva, tipo_iva, unidad_medida, controla_stock, stock_actual,
      stock_minimo, es_compuesto, es_combo, opciones_combo, escandallo_json,
      alergenos, trazas, articulo_inventario_id
    ) VALUES (
      'Tostada', 1.50, 'Desayunos y Cafés', 'cocina', true, '', '',
      10, 10, 'uds', false, 0,
      0, false, false, '[]'::jsonb, '[]'::jsonb,
      ARRAY['Gluten'], ARRAY['Lácteos', 'Sésamo', 'Soja'], v_tostada_id
    );
  END IF;
END $$;

COMMIT;
