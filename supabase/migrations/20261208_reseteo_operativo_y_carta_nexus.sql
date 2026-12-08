-- ============================================================================
-- RESETEO OPERATIVO Y CARGA INICIAL DE CARTA, STOCK Y SERIES (MIÉRCOLES NEXUS)
-- Proyecto: Café Bar Nexus (Supabase SQL Editor)
-- ============================================================================

BEGIN;

-- Desactivar triggers de usuario en facturas_tickets (inmutabilidad VeriFactu)
-- durante el reseteo operativo; nunca usar TRIGGER ALL en Supabase.
ALTER TABLE public.facturas_tickets DISABLE TRIGGER USER;

-- Asegurar columnas de alérgenos y trazas (idempotente)
ALTER TABLE IF EXISTS public.productos_carta
  ADD COLUMN IF NOT EXISTS alergenos text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS trazas text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE IF EXISTS public.articulos_cafeteria
  ADD COLUMN IF NOT EXISTS alergenos text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS trazas text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE IF EXISTS public.guisos_programados
  ADD COLUMN IF NOT EXISTS alergenos text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS trazas text[] NOT NULL DEFAULT '{}'::text[];

-- ----------------------------------------------------------------------------
-- 1. LIMPIEZA DE DATOS OPERATIVOS Y DE PRUEBA (Conservando estructura,
--    empleados, turnos, mesas_local, configuracion_local, configuracion_fiscal)
-- ----------------------------------------------------------------------------
DELETE FROM public.facturas_tickets;
DELETE FROM public.cierres_caja;
DELETE FROM public.movimientos_caja_manual;
DELETE FROM public.caja_diaria;
DELETE FROM public.movimientos_generales;
DELETE FROM public.comandas_cocina;
DELETE FROM public.tickets_barra;
DELETE FROM public.cuentas_abiertas;
DELETE FROM public.reservas_guisos;
DELETE FROM public.reservas_mesas;
DELETE FROM public.fichajes;
DELETE FROM public.log_envios_email;
DELETE FROM public.movimientos_stock;

-- Reiniciar contadores de series de facturación a 0 para empezar limpios
UPDATE public.series_facturacion
   SET ultimo_numero = 0;

INSERT INTO public.series_facturacion (serie, anio, ultimo_numero)
SELECT s.serie, '2026', 0
FROM (VALUES ('T'), ('F'), ('R')) AS s(serie)
WHERE NOT EXISTS (
  SELECT 1
    FROM public.series_facturacion sf
   WHERE sf.serie = s.serie
);

-- ----------------------------------------------------------------------------
-- 2. ELIMINACIÓN DE CARTA, ARTÍCULOS Y CATEGORÍAS ANTERIORES
-- ----------------------------------------------------------------------------
DELETE FROM public.escandallos_cafeteria;
DELETE FROM public.productos_carta;
DELETE FROM public.articulos_cafeteria;
DELETE FROM public.categorias_cafeteria;

-- ----------------------------------------------------------------------------
-- 3. CREACIÓN DE CATEGORÍAS OFICIALES (carta-cafe-bar-nexus.pdf)
-- ----------------------------------------------------------------------------
INSERT INTO public.categorias_cafeteria (nombre, orden, activo)
VALUES
  ('Menú del Día', 1, true),
  ('Desayunos y Cafés', 2, true),
  ('Bocadillos', 3, true),
  ('Pizzas', 4, true),
  ('Tapas y Raciones', 5, true),
  ('Bebidas', 6, true),
  ('Libre', 7, true),
  ('Materia Prima (Interno)', 99, true);

-- ----------------------------------------------------------------------------
-- 4. CARGA DE ARTÍCULOS VENDIBLES EN CARTA + STOCK INICIAL DESDE FACTURAS
--    (Precios con IVA incluido · IVA 10% hostelería)
-- ----------------------------------------------------------------------------
INSERT INTO public.articulos_cafeteria (
  nombre, categoria, destino, codigo_barras, precio_venta, coste_unitario,
  porcentaje_iva, tipo_iva, unidad_medida, controla_stock, stock_actual,
  stock_minimo, es_compuesto, vendible_tpv, es_combo, opciones_combo,
  alergenos, trazas, activo
)
VALUES
  -- 1. MENÚ DEL DÍA
  ('Menú del Día', 'Menú del Día', 'cocina', '', 13.00, 0, 10, 10, 'uds', false, 0, 0, false, true, true, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Lácteos', 'Huevo'], true),
  ('Medio Menú', 'Menú del Día', 'cocina', '', 9.00, 0, 10, 10, 'uds', false, 0, 0, false, true, true, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Lácteos', 'Huevo'], true),

  -- 2. DESAYUNOS Y CAFÉS
  ('Café solo / Cortado / Con leche', 'Desayunos y Cafés', 'barra', '', 1.50, 0.25, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
  ('Café doble / Manchado largo / Bombón', 'Desayunos y Cafés', 'barra', '', 1.80, 0.35, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
  ('Cola Cao / Chocolate caliente', 'Desayunos y Cafés', 'barra', '', 2.00, 0.40, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Lácteos', 'Gluten'], ARRAY['Soja', 'Frutos de cáscara'], true),
  ('Infusiones (manzanilla, tila, poleo, té)', 'Desayunos y Cafés', 'barra', '', 1.50, 0.15, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Zumo de naranja natural', 'Desayunos y Cafés', 'barra', '', 2.50, 0.60, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Tostada Aceite y tomate / Mantequilla y mermelada / Paté (Media)', 'Desayunos y Cafés', 'cocina', '', 1.50, 0.35, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Sésamo', 'Soja'], true),
  ('Tostada Aceite y tomate / Mantequilla y mermelada / Paté (Entera)', 'Desayunos y Cafés', 'cocina', '', 2.30, 0.55, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Sésamo', 'Soja'], true),
  ('Tostada Jamón serrano (Media)', 'Desayunos y Cafés', 'cocina', '', 2.30, 0.70, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Sésamo'], true),
  ('Tostada Jamón serrano (Entera)', 'Desayunos y Cafés', 'cocina', '', 3.50, 1.15, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Sésamo'], true),
  ('Tostada Bacon con queso (Media)', 'Desayunos y Cafés', 'cocina', '', 2.50, 0.75, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Sésamo'], true),
  ('Tostada Bacon con queso (Entera)', 'Desayunos y Cafés', 'cocina', '', 3.80, 1.25, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Sésamo'], true),

  -- 3. BOCADILLOS
  ('Bocadillo de Vegetal', 'Bocadillos', 'cocina', '', 5.00, 1.30, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Pescado', 'Lácteos', 'Huevo'], ARRAY['Sésamo', 'Soja'], true),
  ('Bocadillo de Jamón serrano con tomate y aceite', 'Bocadillos', 'cocina', '', 5.00, 1.40, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Sésamo'], true),
  ('Bocadillo de Tortilla de patatas', 'Bocadillos', 'cocina', '', 4.50, 1.10, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo'], ARRAY['Sésamo'], true),
  ('Bocadillo de Lomo a la plancha', 'Bocadillos', 'cocina', '', 5.00, 1.35, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY['Lácteos', 'Sésamo'], true),
  ('Serranito', 'Bocadillos', 'cocina', '', 5.50, 1.65, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo'], ARRAY['Lácteos', 'Sésamo'], true),
  ('Bocadillo de Bacon con queso', 'Bocadillos', 'cocina', '', 4.50, 1.20, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Sésamo'], true),

  -- 4. PIZZAS
  ('Pizza York y queso', 'Pizzas', 'cocina', '', 6.00, 2.92, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Soja'], true),
  ('Pizza 4 quesos', 'Pizzas', 'cocina', '', 6.00, 2.90, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Soja'], true),
  ('Pizza Barbacoa', 'Pizzas', 'cocina', '', 6.00, 3.00, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos', 'Mostaza'], ARRAY['Soja'], true),
  ('Pizza Bacon y queso', 'Pizzas', 'cocina', '', 6.00, 2.95, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Soja'], true),
  ('Pizza Kebab', 'Pizzas', 'cocina', '', 6.00, 3.10, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY['Soja'], true),

  -- 5. TAPAS Y RACIONES
  ('Salmorejo cordobés (Media)', 'Tapas y Raciones', 'cocina', '', 4.50, 1.10, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo'], ARRAY[]::text[], true),
  ('Salmorejo cordobés (Ración)', 'Tapas y Raciones', 'cocina', '', 7.00, 1.80, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo'], ARRAY[]::text[], true),
  ('Ensaladilla rusa (Media)', 'Tapas y Raciones', 'cocina', '', 4.00, 1.00, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Huevo', 'Pescado'], ARRAY['Mostaza'], true),
  ('Ensaladilla rusa (Ración)', 'Tapas y Raciones', 'cocina', '', 6.50, 1.70, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Huevo', 'Pescado'], ARRAY['Mostaza'], true),
  ('Flamenquín con patatas (Ración)', 'Tapas y Raciones', 'cocina', '', 7.00, 2.10, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo', 'Lácteos'], ARRAY[]::text[], true),
  ('San Jacobo con patatas (Ración)', 'Tapas y Raciones', 'cocina', '', 7.50, 2.20, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten', 'Huevo', 'Lácteos'], ARRAY[]::text[], true),

  -- 6. BEBIDAS (SIN ALCOHOL)
  ('Agua mineral (50 cl)', 'Bebidas', 'barra', '', 1.00, 0.15, 10, 10, 'uds', true, 36, 12, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Agua mineral (1,5 L)', 'Bebidas', 'barra', '', 2.50, 0.42, 10, 10, 'uds', true, 24, 6, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Refrescos (Coca-Cola, Fanta, Nestea, Tónica)', 'Bebidas', 'barra', '', 2.00, 0.42, 10, 10, 'uds', true, 72, 24, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Aquarius', 'Bebidas', 'barra', '', 2.30, 0.55, 10, 10, 'uds', true, 0, 6, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Monster', 'Bebidas', 'barra', '', 2.50, 1.02, 10, 10, 'uds', true, 288, 24, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Zumos en botella (melocotón, piña) / Batidos', 'Bebidas', 'barra', '', 2.20, 0.45, 10, 10, 'uds', true, 73, 12, false, true, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
  ('Cerveza sin alcohol (lata)', 'Bebidas', 'barra', '', 2.00, 0.36, 10, 10, 'uds', true, 24, 6, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),

  -- 6. BEBIDAS (CERVEZAS Y VINOS)
  ('Caña de cerveza', 'Bebidas', 'barra', '', 1.60, 0.35, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
  ('Tubo / Copa de cerveza / Tercio', 'Bebidas', 'barra', '', 2.20, 0.50, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
  ('Maceta de cerveza', 'Bebidas', 'barra', '', 3.00, 0.70, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
  ('Botellín de cerveza 1925', 'Bebidas', 'barra', '', 3.20, 0.90, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
  ('Botellín de cerveza Especial', 'Bebidas', 'barra', '', 2.80, 0.75, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
  ('Copa de vino (Montilla-Moriles, Rioja, Ribera, Verdejo)', 'Bebidas', 'barra', '', 2.80, 0.70, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Sulfitos'], ARRAY[]::text[], true),
  ('Medio de vino', 'Bebidas', 'barra', '', 2.00, 0.45, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Sulfitos'], ARRAY[]::text[], true),
  ('Sangría', 'Bebidas', 'barra', '', 2.00, 0.46, 10, 10, 'uds', true, 24, 6, false, true, false, '[]'::jsonb, ARRAY['Sulfitos'], ARRAY[]::text[], true),

  -- 6. BEBIDAS (COPAS Y LICORES)
  ('Carajillo', 'Bebidas', 'barra', '', 2.20, 0.50, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
  ('Copa de anís', 'Bebidas', 'barra', '', 3.00, 0.60, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Combinado con refresco', 'Bebidas', 'barra', '', 6.00, 1.40, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Combinado con bebida energética', 'Bebidas', 'barra', '', 7.00, 1.80, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
  ('Chupitos', 'Bebidas', 'barra', '', 2.00, 0.40, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),

  -- 7. LIBRE (VENTAS PUNTUALES FUERA DE CARTA)
  ('Artículo Libre', 'Libre', 'barra', '', 0.00, 0.00, 10, 10, 'uds', false, 0, 0, false, true, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true);

-- Insertar en productos_carta usando solo las columnas reales existentes en esa tabla
DO $$
DECLARE
  v_cols_dest text := '';
  v_cols_src text := '';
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
    END IF;
  END LOOP;

  EXECUTE format(
    'INSERT INTO public.productos_carta (%s) SELECT %s FROM public.articulos_cafeteria WHERE vendible_tpv = true',
    v_cols_dest,
    v_cols_src
  );
END $$;

-- ----------------------------------------------------------------------------
-- 5. SABORES DE MONSTER (CONTROL DE STOCK INDIVIDUAL POR SABOR)
--    + MATERIAS PRIMAS E INGREDIENTES DESDE FACTURAS DE COMPRA
-- ----------------------------------------------------------------------------
INSERT INTO public.articulos_cafeteria (
  nombre, categoria, destino, codigo_barras, precio_venta, coste_unitario,
  porcentaje_iva, tipo_iva, unidad_medida, controla_stock, stock_actual,
  stock_minimo, es_compuesto, vendible_tpv, es_combo, opciones_combo,
  alergenos, trazas, activo
)
VALUES
    -- SABORES MONSTER (Total 288 latas: Bebicor + Confisur)
    ('Monster Zero Oscar Piastri', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.00, 21, 21, 'uds', true, 48, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Lando Norris', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.00, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ultra Fiesta Mango', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.00, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ultra Paradise', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.00, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ultra Vice Guava', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.00, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ripper', 'Materia Prima (Interno)', 'barra', '', 2.50, 0.95, 21, 21, 'uds', true, 36, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ultra White', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.05, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Zero Sugar (Abs. Zero)', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.05, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Mango Loco', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.05, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Ultra Strawberry', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.05, 21, 21, 'uds', true, 12, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monster Original (Green)', 'Materia Prima (Interno)', 'barra', '', 2.50, 1.05, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),

    -- BEBICOR (Refrescos, Red Bull, Licores y Destilados)
    ('Coca-Cola Normal Lata 33cl', 'Materia Prima (Interno)', 'barra', '', 2.00, 0.43, 10, 10, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Coca-Cola Zero Lata 33cl', 'Materia Prima (Interno)', 'barra', '', 2.00, 0.43, 10, 10, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Nestea Lata 33cl', 'Materia Prima (Interno)', 'barra', '', 2.00, 0.41, 10, 10, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Red Bull 473ml', 'Materia Prima (Interno)', 'barra', '', 0, 1.31, 21, 21, 'uds', true, 12, 4, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Jägermeister 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 9.91, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Whisky Johnnie Walker Red 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 12.31, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Ginebra Beefeater 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 14.22, 21, 21, 'uds', true, 1, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Whisky J&B 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 11.56, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Licor Baileys 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 9.63, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Ginebra Seagram''s 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 12.55, 21, 21, 'uds', true, 1, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Vodka Absolut 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 12.47, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Ron Barceló 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 11.74, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Anís del Mono Seco 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 7.31, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Ginebra Larios 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 9.41, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Anís Dulce Cordobesa 1L (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 7.60, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Licor Sabery S/Alc Manzana Verde 70cl', 'Materia Prima (Interno)', 'barra', '', 0, 1.71, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Gin Puerto de Indias 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 11.56, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Gin Puerto de Indias Sweet Melon 75cl', 'Materia Prima (Interno)', 'barra', '', 0, 11.48, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Ron Legendario Elixir 70cl (botellas)', 'Materia Prima (Interno)', 'barra', '', 0, 11.40, 21, 21, 'uds', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),

    -- CONFISUR (Leches, Zumos, Batidos)
    ('Leche Semidesnatada (Litros)', 'Materia Prima (Interno)', 'barra', '', 0, 0.99, 10, 10, 'litros', true, 9, 3, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Leche Entera (Litros)', 'Materia Prima (Interno)', 'barra', '', 0, 0.96, 10, 10, 'litros', true, 15, 3, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Leche Desnatada Sin Lactosa (Litros)', 'Materia Prima (Interno)', 'barra', '', 0, 0.96, 10, 10, 'litros', true, 3, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Leche Proteína Puleva Vainilla 230ml', 'Materia Prima (Interno)', 'barra', '', 0, 0.85, 10, 10, 'uds', true, 6, 2, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Zumo Piña Cristal 200cc', 'Materia Prima (Interno)', 'barra', '', 0, 0.39, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Zumo Melocotón Cristal 200cc', 'Materia Prima (Interno)', 'barra', '', 0, 0.39, 21, 21, 'uds', true, 24, 6, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Batido Vainilla Covap 250ml', 'Materia Prima (Interno)', 'barra', '', 0, 0.54, 10, 10, 'uds', true, 12, 4, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Batido Fresa Covap 250ml', 'Materia Prima (Interno)', 'barra', '', 0, 0.54, 10, 10, 'uds', true, 5, 2, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Batido Chocolate Covap 250ml', 'Materia Prima (Interno)', 'barra', '', 0, 0.54, 10, 10, 'uds', true, 8, 4, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),

    -- SAMOA ALIMENTACIÓN (Carnes frescas)
    ('Magro Picado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.95, 10, 10, 'kg', true, 6.15, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Magro Troceado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.95, 10, 10, 'kg', true, 7.25, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Pechuga de Pollo (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 6.02, 10, 10, 'kg', true, 2.56, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),

    -- SERCODI + RAMÍREZ SANTOS (Cocina, Despensa, Congelados, Embutidos, Quesos)
    ('Aceite de Girasol (Litros)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.62, 10, 10, 'litros', true, 35, 5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Aceite de Oliva Virgen Extra (Litros)', 'Materia Prima (Interno)', 'cocina', '', 0, 4.04, 10, 10, 'litros', true, 10, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Vinagre (Litros)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.54, 10, 10, 'litros', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY['Sulfitos'], ARRAY[]::text[], true),
    ('Vino Montilla-Moriles Box (Litros)', 'Materia Prima (Interno)', 'barra', '', 0, 1.37, 21, 21, 'litros', true, 5, 2, false, false, false, '[]'::jsonb, ARRAY['Sulfitos'], ARRAY[]::text[], true),
    ('Harina de Trigo (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.51, 10, 10, 'kg', true, 10, 2, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Sal Fina Yodada (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.27, 10, 10, 'kg', true, 10, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Arroz Extra (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.00, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Lenteja Parda (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.24, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Alubias Blancas (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.08, 10, 10, 'kg', true, 2.40, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Garbanzos (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.00, 10, 10, 'kg', true, 2.40, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Espaguetti (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.38, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Macarrón (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.37, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Fideos Nº 0 (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.00, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Atún en Girasol (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 4.61, 10, 10, 'kg', true, 3, 1, false, false, false, '[]'::jsonb, ARRAY['Pescado'], ARRAY[]::text[], true),
    ('Tomate Frito (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.01, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Mayonesa (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.07, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY['Huevo', 'Mostaza'], ARRAY[]::text[], true),
    ('Ketchup (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.12, 10, 10, 'kg', true, 1.85, 0.5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Pan Rallado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.00, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Pan de Molde Familiar (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.98, 10, 10, 'uds', true, 1, 1, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Champiñón Laminado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.65, 10, 10, 'kg', true, 2.55, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Zanahoria Rallada (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.67, 10, 10, 'kg', true, 2.50, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Aceitunas Chupadedos (kg)', 'Materia Prima (Interno)', 'barra', '', 0, 2.52, 10, 10, 'kg', true, 1.70, 0.5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Huevo Entero Líquido Pasteurizado (Litros)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.91, 10, 10, 'litros', true, 10, 2, false, false, false, '[]'::jsonb, ARRAY['Huevo'], ARRAY[]::text[], true),
    ('Cinta de Lomo Fresca (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.32, 10, 10, 'kg', true, 9.46, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Bacon Ahumado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 5.93, 10, 10, 'kg', true, 2.50, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Chorizo Herradura (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 5.01, 10, 10, 'kg', true, 2.22, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Lomo Adobado Fiambre (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.76, 10, 10, 'kg', true, 2.61, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Lomo Sajonia (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 5.61, 10, 10, 'kg', true, 2.06, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Jamón Curado Loncheado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 8.56, 10, 10, 'kg', true, 0.50, 0.5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Longaniza de Pollo Fresca (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 7.18, 10, 10, 'kg', true, 3.60, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Cuartos Traseros de Pollo (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.81, 10, 10, 'kg', true, 11.99, 2, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Espinazo Salado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.16, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Hueso Canillas (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.49, 10, 10, 'kg', true, 5, 1, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Queso Barra Sándwich (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.69, 10, 10, 'kg', true, 9, 2, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Queso Rallado Pizza (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 4.03, 10, 10, 'kg', true, 1.50, 0.5, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Queso Crema Untar (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 7.78, 10, 10, 'kg', true, 2, 0.5, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Mini Flamenquín York (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 4.93, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos', 'Huevo'], ARRAY[]::text[], true),
    ('Tortillón de Patatas 800g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.56, 10, 10, 'uds', true, 1, 1, false, false, false, '[]'::jsonb, ARRAY['Huevo'], ARRAY[]::text[], true),
    ('Pizza Base/York Queso 500g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.92, 10, 10, 'uds', true, 1, 1, false, false, false, '[]'::jsonb, ARRAY['Gluten', 'Lácteos'], ARRAY[]::text[], true),
    ('Medallones Merluza Rebozados (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.19, 10, 10, 'kg', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY['Pescado', 'Gluten'], ARRAY[]::text[], true),
    ('Boquerón Congelado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.75, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Pescado'], ARRAY[]::text[], true),
    ('Sabroso de Pollo Empanado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 4.13, 10, 10, 'kg', true, 2, 1, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Verduras Congeladas Variadas (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.60, 10, 10, 'kg', true, 14.50, 3, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Maíz Dulce (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 1.58, 10, 10, 'kg', true, 2.40, 0.5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Tarrinas Mantequilla 15g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.15, 10, 10, 'uds', true, 160, 20, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Tarrinas Paté Ibérico 25g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.20, 10, 10, 'uds', true, 60, 15, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Tarrinas Zurrapa Lomo 23g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.23, 10, 10, 'uds', true, 18, 10, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Tarrinas Sobrasada 24g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.21, 10, 10, 'uds', true, 40, 10, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Tarrinas Crema York 25g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.21, 10, 10, 'uds', true, 60, 15, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monodosis Mermelada Fresa 25g (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.07, 10, 10, 'uds', true, 48, 15, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Monodosis Sal Flor (uds)', 'Materia Prima (Interno)', 'cocina', '', 0, 0.01, 10, 10, 'uds', true, 1000, 100, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Piquitos Jamón Curado (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 8.27, 10, 10, 'kg', true, 1.50, 0.5, false, false, false, '[]'::jsonb, ARRAY['Gluten'], ARRAY[]::text[], true),
    ('Mantequilla Bloque 1kg (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 9.97, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Caldo de Pollo Calnort (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 2.48, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true),
    ('Natillas Vainilla Doypack (kg)', 'Materia Prima (Interno)', 'cocina', '', 0, 3.16, 10, 10, 'kg', true, 1, 0.5, false, false, false, '[]'::jsonb, ARRAY['Lácteos'], ARRAY[]::text[], true),
    ('Servilletas Bar 200 uds (paquetes)', 'Materia Prima (Interno)', 'barra', '', 0, 0.45, 21, 21, 'uds', true, 17, 4, false, false, false, '[]'::jsonb, ARRAY[]::text[], ARRAY[]::text[], true);

INSERT INTO public.movimientos_stock (
  articulo_id, tipo_movimiento, cantidad, coste_compra_unitario, usuario_nombre, observaciones
)
SELECT
  id,
  'AJUSTE_INICIAL',
  stock_actual,
  coste_unitario,
  'Sistema (Facturas Dic 2026)',
  'Carga inicial desde facturas: Bebicor, Confisur, Samoa, Sercodi y Ramírez Santos'
FROM public.articulos_cafeteria
WHERE stock_actual > 0;

-- ----------------------------------------------------------------------------
-- 6. SINCRONIZAR MENÚ DEL DÍA / MEDIO MENÚ SI YA EXISTE MENÚ SEMANAL PARA HOY
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_dia_hoy text;
  v_menu record;
  v_pasos_completo jsonb := '[]'::jsonb;
  v_pasos_medio jsonb := '[]'::jsonb;
  v_primeros jsonb;
  v_segundos jsonb;
  v_postres jsonb;
  v_principales jsonb;
BEGIN
  v_dia_hoy := CASE EXTRACT(DOW FROM (now() AT TIME ZONE 'Europe/Madrid'))
    WHEN 1 THEN 'Lunes'
    WHEN 2 THEN 'Martes'
    WHEN 3 THEN 'Miércoles'
    WHEN 4 THEN 'Jueves'
    WHEN 5 THEN 'Viernes'
    ELSE 'Miércoles'
  END;

  SELECT * INTO v_menu
    FROM public.menu_diario_semanal
   WHERE lower(dia_semana) = lower(v_dia_hoy) AND activo = true
   LIMIT 1;

  IF NOT FOUND THEN
    SELECT * INTO v_menu
      FROM public.menu_diario_semanal
     WHERE activo = true
     ORDER BY orden ASC
     LIMIT 1;
  END IF;

  IF FOUND THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('nombre', val, 'destino', 'cocina')), '[]'::jsonb)
      INTO v_primeros
      FROM jsonb_array_elements_text(to_jsonb(v_menu.primeros)) AS val
     WHERE trim(val) <> '';

    SELECT COALESCE(jsonb_agg(jsonb_build_object('nombre', val, 'destino', 'cocina')), '[]'::jsonb)
      INTO v_segundos
      FROM jsonb_array_elements_text(to_jsonb(v_menu.segundos)) AS val
     WHERE trim(val) <> '';

    SELECT COALESCE(jsonb_agg(jsonb_build_object('nombre', val, 'destino', 'cocina')), '[]'::jsonb)
      INTO v_postres
      FROM jsonb_array_elements_text(to_jsonb(v_menu.postres)) AS val
     WHERE trim(val) <> '';

    v_principales := v_primeros || v_segundos;

    IF jsonb_array_length(v_primeros) > 0 THEN
      v_pasos_completo := v_pasos_completo || jsonb_build_array(jsonb_build_object('titulo', 'Primer Plato', 'opciones', v_primeros));
    END IF;
    IF jsonb_array_length(v_segundos) > 0 THEN
      v_pasos_completo := v_pasos_completo || jsonb_build_array(jsonb_build_object('titulo', 'Segundo Plato', 'opciones', v_segundos));
    END IF;
    v_pasos_completo := v_pasos_completo || jsonb_build_array(
      jsonb_build_object('titulo', 'Postre o Café', 'opciones', v_postres || jsonb_build_array(jsonb_build_object('nombre', 'Café / Infusión', 'destino', 'barra')))
    );

    IF jsonb_array_length(v_principales) > 0 THEN
      v_pasos_medio := v_pasos_medio || jsonb_build_array(jsonb_build_object('titulo', 'Plato Principal (1º o 2º)', 'opciones', v_principales));
    END IF;
    v_pasos_medio := v_pasos_medio || jsonb_build_array(
      jsonb_build_object('titulo', 'Postre o Café', 'opciones', v_postres || jsonb_build_array(jsonb_build_object('nombre', 'Café / Infusión', 'destino', 'barra')))
    );

    UPDATE public.articulos_cafeteria SET opciones_combo = v_pasos_completo WHERE nombre = 'Menú del Día';
    UPDATE public.productos_carta SET opciones_combo = v_pasos_completo WHERE nombre = 'Menú del Día';

    UPDATE public.articulos_cafeteria SET opciones_combo = v_pasos_medio WHERE nombre = 'Medio Menú';
    UPDATE public.productos_carta SET opciones_combo = v_pasos_medio WHERE nombre = 'Medio Menú';
  END IF;
END $$;

-- Reactivar triggers de usuario en facturas_tickets antes de confirmar
ALTER TABLE public.facturas_tickets ENABLE TRIGGER USER;

COMMIT;
