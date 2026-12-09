-- ============================================================================
-- HOTFIX URGENTE: REPARACIÓN DE series_facturacion Y emitir_documento_fiscal
-- Seguro para ejecutar en producción: NO borra ni modifica carta, stock, caja
-- ni comandas existentes.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Asegurar que las series ('T', 'F', 'R') existen en series_facturacion
--    con anio = '2026', ultimo_numero >= 0 y hash génesis si la tabla tiene columna de hash.
DO $$
DECLARE
  v_has_anio boolean;
  v_hash_col text;
  v_s text;
  v_anio text := to_char(now() AT TIME ZONE 'Europe/Madrid', 'YYYY');
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'series_facturacion'
       AND column_name = 'anio'
  ) INTO v_has_anio;

  SELECT column_name
    INTO v_hash_col
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'series_facturacion'
     AND column_name IN ('ultimo_hash', 'hash_genesis', 'hash_anterior', 'hash_actual')
   ORDER BY CASE column_name
     WHEN 'ultimo_hash' THEN 1
     WHEN 'hash_genesis' THEN 2
     WHEN 'hash_anterior' THEN 3
     ELSE 4
   END
   LIMIT 1;

  FOREACH v_s IN ARRAY ARRAY['T', 'F', 'R']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.series_facturacion WHERE serie = v_s) THEN
      IF v_has_anio THEN
        INSERT INTO public.series_facturacion (serie, anio, ultimo_numero)
        VALUES (v_s, v_anio, 0);
      ELSE
        INSERT INTO public.series_facturacion (serie, ultimo_numero)
        VALUES (v_s, 0);
      END IF;
    END IF;
  END LOOP;

  -- Normalizar ultimo_numero NULL -> 0
  UPDATE public.series_facturacion
     SET ultimo_numero = COALESCE(ultimo_numero, 0)
   WHERE ultimo_numero IS NULL;

  -- Normalizar anio NULL/vacío si la columna existe
  IF v_has_anio THEN
    EXECUTE format(
      'UPDATE public.series_facturacion SET anio = %L WHERE anio IS NULL OR trim(anio::text) = ''''',
      v_anio
    );
  END IF;

  -- Restaurar GENESIS_NEXUS_2026 si existe columna de hash y quedó NULL/vacía (o facturas_tickets está vacía)
  IF v_hash_col IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.facturas_tickets LIMIT 1) THEN
      EXECUTE format(
        'UPDATE public.series_facturacion SET %I = %L WHERE %I IS NULL OR trim(%I) = '''' OR ultimo_numero = 0',
        v_hash_col, 'GENESIS_NEXUS_2026', v_hash_col, v_hash_col
      );
    ELSE
      EXECUTE format(
        'UPDATE public.series_facturacion SET %I = COALESCE(NULLIF(trim(%I), ''''), %L) WHERE %I IS NULL OR trim(%I) = ''''',
        v_hash_col, v_hash_col, 'GENESIS_NEXUS_2026', v_hash_col, v_hash_col
      );
    END IF;
  END IF;
END $$;

-- 2. Reemplazar emitir_documento_fiscal con respaldo génesis 'GENESIS_NEXUS_2026'
--    cuando facturas_tickets está vacía y compatibilidad con columnas opcionales.
DROP FUNCTION IF EXISTS public.emitir_documento_fiscal(
  text, text, text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric, numeric, jsonb, uuid, text, text, text, text, text
);

CREATE OR REPLACE FUNCTION public.emitir_documento_fiscal(
  p_serie text,
  p_tipo_documento text,
  p_mesa text,
  p_vendedor text,
  p_metodo_pago text,
  p_importe_efectivo numeric,
  p_importe_tarjeta numeric,
  p_subtotal_bruto numeric,
  p_descuento_general_porc numeric,
  p_descuento_total_imp numeric,
  p_autorizado_por text,
  p_tipo_iva numeric,
  p_total_final numeric,
  p_lineas jsonb,
  p_ticket_origen_id uuid DEFAULT NULL,
  p_ticket_origen_numero text DEFAULT NULL,
  p_motivo_rectificacion text DEFAULT NULL,
  p_cliente_nombre text DEFAULT NULL,
  p_cliente_nif text DEFAULT NULL,
  p_cliente_direccion text DEFAULT NULL
)
RETURNS public.facturas_tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_serie text := upper(COALESCE(NULLIF(trim(p_serie), ''), 'T'));
  v_tipo_documento text := upper(COALESCE(NULLIF(trim(p_tipo_documento), ''), 'SIMPLIFICADA'));
  v_tipo_factura text;
  v_origen record;
  v_ultimo_num integer;
  v_siguiente_num integer;
  v_fecha_expedicion timestamptz := now();
  v_anio text := to_char(v_fecha_expedicion AT TIME ZONE 'Europe/Madrid', 'YYYY');
  v_numero_completo text;
  v_elem jsonb;
  v_subtotal_linea numeric;
  v_porc_iva numeric;
  v_suma_10 numeric := 0;
  v_suma_21 numeric := 0;
  v_factor_dto numeric;
  v_total_10 numeric;
  v_total_21 numeric;
  v_total_obj numeric := round(COALESCE(p_total_final, 0)::numeric, 2);
  v_dif_centimos numeric;
  v_base_10 numeric;
  v_iva_10 numeric;
  v_base_21 numeric;
  v_iva_21 numeric;
  v_base_total numeric;
  v_cuota_total numeric;
  v_hash_anterior text := 'GENESIS_NEXUS_2026';
  v_fecha_iso text;
  v_cadena_hash text;
  v_hash_actual text;
  v_doc_emitido public.facturas_tickets%ROWTYPE;
  v_has_anio boolean;
  v_hash_col text;
BEGIN
  -- Serializar emisión fiscal para garantizar cadena lineal VeriFactu y numeración sin huecos
  PERFORM pg_advisory_xact_lock(hashtext('facturas_tickets_verifactu_chain'));

  -- 1. Validaciones sobre el documento origen cuando es Rectificativa ('R') o Canje Nominativa ('F')
  IF v_serie = 'R' AND p_ticket_origen_id IS NOT NULL THEN
    SELECT id, numero_completo, estado_fiscal
      INTO v_origen
      FROM public.facturas_tickets
     WHERE id = p_ticket_origen_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El documento origen (%) no existe y no puede ser rectificado.', p_ticket_origen_id;
    END IF;

    IF v_origen.estado_fiscal = 'RECTIFICADO' THEN
      RAISE EXCEPTION 'El documento % ya figura como RECTIFICADO. No se permiten rectificaciones duplicadas.', COALESCE(v_origen.numero_completo, p_ticket_origen_id::text);
    END IF;
  ELSIF v_serie = 'F' AND p_ticket_origen_id IS NOT NULL THEN
    SELECT id, numero_completo, estado_fiscal
      INTO v_origen
      FROM public.facturas_tickets
     WHERE id = p_ticket_origen_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El ticket origen (%) no existe para su canje a factura nominativa.', p_ticket_origen_id;
    END IF;

    IF v_origen.estado_fiscal = 'RECTIFICADO' THEN
      RAISE EXCEPTION 'El ticket % ya fue RECTIFICADO y no puede canjearse a factura nominativa.', COALESCE(v_origen.numero_completo, p_ticket_origen_id::text);
    END IF;

    IF v_origen.estado_fiscal = 'CANJEADO_FACTURA' THEN
      RAISE EXCEPTION 'El ticket % ya fue canjeado previamente a una factura nominativa.', COALESCE(v_origen.numero_completo, p_ticket_origen_id::text);
    END IF;
  END IF;

  -- 2. Obtener y avanzar correlativo atómicamente en series_facturacion
  SELECT ultimo_numero
    INTO v_ultimo_num
    FROM public.series_facturacion
   WHERE serie = v_serie
   FOR UPDATE;

  IF NOT FOUND THEN
    v_siguiente_num := 1;
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'series_facturacion'
         AND column_name = 'anio'
    ) INTO v_has_anio;

    IF v_has_anio THEN
      INSERT INTO public.series_facturacion (serie, anio, ultimo_numero)
      VALUES (v_serie, v_anio, v_siguiente_num)
      ON CONFLICT (serie) DO UPDATE
        SET ultimo_numero = COALESCE(public.series_facturacion.ultimo_numero, 0) + 1
      RETURNING ultimo_numero INTO v_siguiente_num;
    ELSE
      INSERT INTO public.series_facturacion (serie, ultimo_numero)
      VALUES (v_serie, v_siguiente_num)
      ON CONFLICT (serie) DO UPDATE
        SET ultimo_numero = COALESCE(public.series_facturacion.ultimo_numero, 0) + 1
      RETURNING ultimo_numero INTO v_siguiente_num;
    END IF;
  ELSE
    v_siguiente_num := COALESCE(v_ultimo_num, 0) + 1;
    UPDATE public.series_facturacion
       SET ultimo_numero = v_siguiente_num
     WHERE serie = v_serie;
  END IF;

  v_numero_completo := v_serie || '-' || v_anio || '-' || lpad(v_siguiente_num::text, 6, '0');

  -- 3. Desglose fiscal de IVA (10% y 21%)
  FOR v_elem IN SELECT value FROM jsonb_array_elements(COALESCE(p_lineas, '[]'::jsonb))
  LOOP
    v_subtotal_linea := COALESCE((v_elem->>'subtotal_linea')::numeric, 0);
    v_porc_iva := COALESCE((v_elem->>'porcentaje_iva')::numeric, (v_elem->>'tipo_iva')::numeric, p_tipo_iva, 10);
    IF v_porc_iva = 21 THEN
      v_suma_21 := round((v_suma_21 + v_subtotal_linea)::numeric, 2);
    ELSE
      v_suma_10 := round((v_suma_10 + v_subtotal_linea)::numeric, 2);
    END IF;
  END LOOP;

  v_factor_dto := 1 - LEAST(100, GREATEST(0, COALESCE(p_descuento_general_porc, 0))) / 100.0;
  v_total_10 := round((v_suma_10 * v_factor_dto)::numeric, 2);
  v_total_21 := round((v_suma_21 * v_factor_dto)::numeric, 2);

  IF jsonb_array_length(COALESCE(p_lineas, '[]'::jsonb)) = 0 THEN
    IF COALESCE(p_tipo_iva, 10) = 21 THEN
      v_total_21 := v_total_obj;
    ELSE
      v_total_10 := v_total_obj;
    END IF;
  ELSE
    v_dif_centimos := round((v_total_obj - (v_total_10 + v_total_21))::numeric, 2);
    IF abs(v_dif_centimos) > 0 AND abs(v_dif_centimos) <= 0.05 THEN
      IF abs(v_total_21) > abs(v_total_10) THEN
        v_total_21 := round((v_total_21 + v_dif_centimos)::numeric, 2);
      ELSIF abs(v_total_10) > 0 THEN
        v_total_10 := round((v_total_10 + v_dif_centimos)::numeric, 2);
      ELSIF abs(v_total_21) > 0 THEN
        v_total_21 := round((v_total_21 + v_dif_centimos)::numeric, 2);
      END IF;
    END IF;
  END IF;

  v_base_10 := round((v_total_10 / 1.10)::numeric, 2);
  v_iva_10 := round((v_total_10 - v_base_10)::numeric, 2);
  v_base_21 := round((v_total_21 / 1.21)::numeric, 2);
  v_iva_21 := round((v_total_21 - v_base_21)::numeric, 2);

  v_base_total := round((v_base_10 + v_base_21)::numeric, 2);
  v_cuota_total := round((v_iva_10 + v_iva_21)::numeric, 2);

  -- 4. Encadenamiento criptográfico VeriFactu (SHA-256)
  --    Si facturas_tickets está vacía tras un reseteo, usar 'GENESIS_NEXUS_2026'
  SELECT hash_actual
    INTO v_hash_anterior
    FROM public.facturas_tickets
   ORDER BY created_at DESC
   LIMIT 1;

  v_hash_anterior := COALESCE(NULLIF(trim(v_hash_anterior), ''), 'GENESIS_NEXUS_2026');
  v_tipo_factura := CASE
    WHEN v_serie = 'R' THEN 'R4'
    WHEN v_serie = 'F' THEN 'F1'
    ELSE 'F2'
  END;

  v_fecha_iso := to_char(v_fecha_expedicion AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_cadena_hash := v_numero_completo || v_fecha_iso || to_char(v_total_obj, 'FM999999990.00') || v_hash_anterior;
  v_hash_actual := encode(digest(convert_to(v_cadena_hash, 'UTF8'), 'sha256'), 'hex');

  -- 5. Insertar documento fiscal completo
  INSERT INTO public.facturas_tickets (
    serie,
    tipo_documento,
    tipo_factura,
    numero_completo,
    fecha_expedicion,
    mesa,
    vendedor_nombre,
    metodo_pago,
    importe_efectivo,
    importe_tarjeta,
    subtotal_bruto,
    descuento_general_porcentaje,
    descuento_total_importe,
    autorizado_por,
    base_imponible_10,
    iva_10,
    base_imponible_21,
    iva_21,
    base_imponible,
    cuota_iva,
    tipo_iva_aplicado,
    total_final,
    lineas,
    estado_fiscal,
    hash_anterior,
    hash_actual,
    ticket_origen_id,
    ticket_origen_numero,
    motivo_rectificacion,
    cliente_nombre_razon,
    cliente_nif,
    cliente_direccion
  ) VALUES (
    v_serie,
    v_tipo_documento,
    v_tipo_factura,
    v_numero_completo,
    v_fecha_expedicion,
    p_mesa,
    p_vendedor,
    lower(COALESCE(p_metodo_pago, 'efectivo')),
    round(COALESCE(p_importe_efectivo, 0)::numeric, 2),
    round(COALESCE(p_importe_tarjeta, 0)::numeric, 2),
    round(COALESCE(p_subtotal_bruto, 0)::numeric, 2),
    COALESCE(p_descuento_general_porc, 0),
    round(COALESCE(p_descuento_total_imp, 0)::numeric, 2),
    p_autorizado_por,
    v_base_10,
    v_iva_10,
    v_base_21,
    v_iva_21,
    v_base_total,
    v_cuota_total,
    COALESCE(p_tipo_iva, 10),
    v_total_obj,
    COALESCE(p_lineas, '[]'::jsonb),
    'EMITIDO',
    v_hash_anterior,
    v_hash_actual,
    p_ticket_origen_id,
    COALESCE(p_ticket_origen_numero, v_origen.numero_completo),
    p_motivo_rectificacion,
    NULLIF(trim(COALESCE(p_cliente_nombre, '')), ''),
    NULLIF(upper(trim(COALESCE(p_cliente_nif, ''))), ''),
    NULLIF(trim(COALESCE(p_cliente_direccion, '')), '')
  )
  RETURNING * INTO v_doc_emitido;

  -- Actualizar columna de último hash en series_facturacion si existe
  SELECT column_name
    INTO v_hash_col
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'series_facturacion'
     AND column_name IN ('ultimo_hash', 'hash_genesis', 'hash_anterior', 'hash_actual')
   ORDER BY CASE column_name
     WHEN 'ultimo_hash' THEN 1
     WHEN 'hash_genesis' THEN 2
     WHEN 'hash_anterior' THEN 3
     ELSE 4
   END
   LIMIT 1;

  IF v_hash_col IS NOT NULL THEN
    EXECUTE format(
      'UPDATE public.series_facturacion SET %I = %L WHERE serie = %L',
      v_hash_col, v_hash_actual, v_serie
    );
  END IF;

  -- 6. Actualizar estado del documento origen en la misma transacción
  IF v_serie = 'R' AND p_ticket_origen_id IS NOT NULL THEN
    UPDATE public.facturas_tickets
       SET estado_fiscal = 'RECTIFICADO'
     WHERE id = p_ticket_origen_id;
  ELSIF v_serie = 'F' AND p_ticket_origen_id IS NOT NULL THEN
    UPDATE public.facturas_tickets
       SET estado_fiscal = 'CANJEADO_FACTURA',
           factura_asociada_id = v_doc_emitido.id,
           factura_asociada_numero = v_doc_emitido.numero_completo
     WHERE id = p_ticket_origen_id;
  END IF;

  RETURN v_doc_emitido;
END;
$$;

GRANT EXECUTE ON FUNCTION public.emitir_documento_fiscal(
  text, text, text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric, numeric, jsonb, uuid, text, text, text, text, text
) TO anon, authenticated, service_role;

COMMIT;
