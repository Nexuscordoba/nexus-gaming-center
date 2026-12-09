-- ============================================================================
-- UNIFICACIÓN DE TOSTADAS EN CARTA ("Tostada")
-- Desactiva las variantes duplicadas antiguas sin borrar historial y garantiza
-- un único producto activo "Tostada" en "Desayunos y Cafés" (IVA 10%, cocina).
-- Detecta dinámicamente las columnas reales de productos_carta.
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

-- 2. Asegurar artículo maestro único "Tostada" en articulos_cafeteria y productos_carta
DO $$
DECLARE
  v_tostada_id uuid;
  v_cols_dest text := '';
  v_cols_src text := '';
  v_set_upd text := '';
  v_mapa text[][] := ARRAY[
    ARRAY['nombre', 'nombre'],
    ARRAY['precio', 'precio_venta'],
    ARRAY['categoria', 'categoria'],
    ARRAY['destino', 'destino'],
    ARRAY['activo', 'true'],
    ARRAY['imagen_url', ''''''],
    ARRAY['codigo_barras', 'codigo_barras'],
    ARRAY['coste_unitario', 'coste_unitario'],
    ARRAY['porcentaje_iva', 'porcentaje_iva'],
    ARRAY['tipo_iva', 'tipo_iva'],
    ARRAY['unidad_medida', 'unidad_medida'],
    ARRAY['controla_stock', 'controla_stock'],
    ARRAY['stock_actual', 'stock_actual'],
    ARRAY['stock_minimo', 'stock_minimo'],
    ARRAY['es_compuesto', 'es_compuesto'],
    ARRAY['es_combo', 'es_combo'],
    ARRAY['opciones_combo', 'opciones_combo'],
    ARRAY['escandallo_json', '''[]''::jsonb'],
    ARRAY['alergenos', 'alergenos'],
    ARRAY['trazas', 'trazas'],
    ARRAY['articulo_inventario_id', 'id']
  ];
  i integer;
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

  -- Construir INSERT / UPDATE dinámico usando solo columnas reales de productos_carta
  FOR i IN 1 .. array_length(v_mapa, 1) LOOP
    IF EXISTS (
      SELECT 1
        FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'productos_carta'
         AND column_name = v_mapa[i][1]
    ) THEN
      IF v_cols_dest <> '' THEN
        v_cols_dest := v_cols_dest || ', ';
        v_cols_src := v_cols_src || ', ';
      END IF;
      v_cols_dest := v_cols_dest || quote_ident(v_mapa[i][1]);
      v_cols_src := v_cols_src || v_mapa[i][2];

      IF v_mapa[i][1] <> 'nombre' THEN
        IF v_set_upd <> '' THEN
          v_set_upd := v_set_upd || ', ';
        END IF;
        v_set_upd := v_set_upd || quote_ident(v_mapa[i][1]) || ' = a.' || v_mapa[i][2];
      END IF;
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.productos_carta WHERE lower(trim(nombre)) = 'tostada') THEN
    EXECUTE format(
      'UPDATE public.productos_carta p
          SET precio = 1.50,
              categoria = ''Desayunos y Cafés'',
              destino = ''cocina'',
              activo = true
        WHERE lower(trim(p.nombre)) = ''tostada'''
    );
  ELSE
    EXECUTE format(
      'INSERT INTO public.productos_carta (%s)
       SELECT %s
         FROM public.articulos_cafeteria
        WHERE id = %L',
      v_cols_dest,
      v_cols_src,
      v_tostada_id
    );
  END IF;
END $$;

COMMIT;
