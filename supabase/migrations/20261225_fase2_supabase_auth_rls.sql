-- ============================================================================
-- FASE 2: MIGRACIÓN A SUPABASE AUTH (JWT app_metadata.role) Y RLS ESTRICTAS
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. ELIMINAR FUNCIONES DE CLAVE FIJA ANTERIORES
-- ============================================================================
DROP FUNCTION IF EXISTS public.es_clave_admin_proyectos_valida(text);
DROP FUNCTION IF EXISTS public.es_clave_escape_lab_valida(text);

-- ============================================================================
-- 2. RPCs DE PROYECTOS (SOLO ADMIN AUTENTICADO)
-- ============================================================================
DROP FUNCTION IF EXISTS public.proyectos_listar(text);
CREATE OR REPLACE FUNCTION public.proyectos_listar()
RETURNS SETOF public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.proyectos_seguimiento
  ORDER BY
    CASE estado
      WHEN 'en_marcha' THEN 1
      WHEN 'presupuestado' THEN 2
      WHEN 'en_analisis' THEN 3
      WHEN 'nuevo' THEN 4
      WHEN 'pausado' THEN 5
      WHEN 'finalizado' THEN 6
      ELSE 7
    END ASC,
    CASE prioridad
      WHEN 'alta' THEN 1
      WHEN 'media' THEN 2
      WHEN 'baja' THEN 3
      ELSE 4
    END ASC,
    fecha_limite ASC NULLS LAST,
    updated_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_listar() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_listar() TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_crear(text, text, text, text, text, date, numeric, text, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_crear(
  p_titulo text,
  p_categoria text DEFAULT 'Otros',
  p_estado text DEFAULT 'nuevo',
  p_prioridad text DEFAULT 'media',
  p_responsable text DEFAULT '',
  p_fecha_limite date DEFAULT NULL,
  p_presupuesto_estimado numeric DEFAULT NULL,
  p_siguiente_paso text DEFAULT '',
  p_notas text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF length(trim(COALESCE(p_titulo, ''))) = 0 THEN
    RAISE EXCEPTION 'El título del proyecto es obligatorio';
  END IF;

  INSERT INTO public.proyectos_seguimiento (
    titulo, categoria, estado, prioridad, responsable,
    fecha_limite, presupuesto_estimado, siguiente_paso, notas
  )
  VALUES (
    trim(p_titulo),
    COALESCE(NULLIF(trim(p_categoria), ''), 'Otros'),
    COALESCE(NULLIF(trim(p_estado), ''), 'nuevo'),
    COALESCE(NULLIF(trim(p_prioridad), ''), 'media'),
    trim(COALESCE(p_responsable, '')),
    p_fecha_limite,
    p_presupuesto_estimado,
    trim(COALESCE(p_siguiente_paso, '')),
    trim(COALESCE(p_notas, ''))
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_actualizar(
  p_id uuid,
  p_titulo text,
  p_categoria text DEFAULT 'Otros',
  p_estado text DEFAULT 'nuevo',
  p_prioridad text DEFAULT 'media',
  p_responsable text DEFAULT '',
  p_fecha_limite date DEFAULT NULL,
  p_presupuesto_estimado numeric DEFAULT NULL,
  p_siguiente_paso text DEFAULT '',
  p_notas text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF length(trim(COALESCE(p_titulo, ''))) = 0 THEN
    RAISE EXCEPTION 'El título del proyecto es obligatorio';
  END IF;

  UPDATE public.proyectos_seguimiento
  SET
    titulo = trim(p_titulo),
    categoria = COALESCE(NULLIF(trim(p_categoria), ''), 'Otros'),
    estado = COALESCE(NULLIF(trim(p_estado), ''), 'nuevo'),
    prioridad = COALESCE(NULLIF(trim(p_prioridad), ''), 'media'),
    responsable = trim(COALESCE(p_responsable, '')),
    fecha_limite = p_fecha_limite,
    presupuesto_estimado = p_presupuesto_estimado,
    siguiente_paso = trim(COALESCE(p_siguiente_paso, '')),
    notas = trim(COALESCE(p_notas, ''))
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_cambiar_estado(uuid, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_cambiar_estado(
  p_id uuid,
  p_estado text
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE public.proyectos_seguimiento
  SET estado = trim(p_estado)
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_cambiar_estado(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_cambiar_estado(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_eliminar(uuid, text);
CREATE OR REPLACE FUNCTION public.proyectos_eliminar(
  p_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  DELETE FROM public.proyectos_seguimiento WHERE id = p_id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_eliminar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_eliminar(uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_agregar_comentario(uuid, text, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_agregar_comentario(
  p_id uuid,
  p_texto text,
  p_autor text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
  v_texto text;
  v_autor text;
  v_comentario jsonb;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  v_texto := trim(COALESCE(p_texto, ''));
  IF length(v_texto) = 0 THEN
    RAISE EXCEPTION 'El texto del comentario no puede estar vacío';
  END IF;

  v_autor := trim(COALESCE(p_autor, ''));
  v_comentario := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'fecha', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'autor', v_autor,
    'texto', v_texto
  );

  UPDATE public.proyectos_seguimiento
  SET comentarios = jsonb_build_array(v_comentario) || COALESCE(comentarios, '[]'::jsonb)
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_agregar_comentario(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_agregar_comentario(uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_editar_comentario(uuid, text, text, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_editar_comentario(
  p_id uuid,
  p_comentario_id text,
  p_texto text,
  p_autor text DEFAULT NULL
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
  v_texto text;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  v_texto := trim(COALESCE(p_texto, ''));
  IF length(v_texto) = 0 THEN
    RAISE EXCEPTION 'El texto del comentario no puede estar vacío';
  END IF;

  UPDATE public.proyectos_seguimiento
  SET comentarios = COALESCE(
    (
      SELECT jsonb_agg(
        CASE
          WHEN elem->>'id' = p_comentario_id THEN
            elem || jsonb_build_object(
              'texto', v_texto,
              'autor', CASE WHEN p_autor IS NULL THEN COALESCE(elem->>'autor', '') ELSE trim(p_autor) END
            )
          ELSE elem
        END
      )
      FROM jsonb_array_elements(COALESCE(comentarios, '[]'::jsonb)) AS elem
    ),
    '[]'::jsonb
  )
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_editar_comentario(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_editar_comentario(uuid, text, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.proyectos_eliminar_comentario(uuid, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_eliminar_comentario(
  p_id uuid,
  p_comentario_id text
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE public.proyectos_seguimiento
  SET comentarios = COALESCE(
    (
      SELECT jsonb_agg(elem)
      FROM jsonb_array_elements(COALESCE(comentarios, '[]'::jsonb)) AS elem
      WHERE elem->>'id' <> p_comentario_id
    ),
    '[]'::jsonb
  )
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.proyectos_eliminar_comentario(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_eliminar_comentario(uuid, text) TO authenticated;

-- ============================================================================
-- 3. RPCs DE EVENTOS (SOLO ADMIN AUTENTICADO)
-- ============================================================================
DROP FUNCTION IF EXISTS public.listar_inscripciones_evento(text, text);
CREATE OR REPLACE FUNCTION public.listar_inscripciones_evento(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10'
)
RETURNS SETOF public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10')
  ORDER BY created_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.listar_inscripciones_evento(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_inscripciones_evento(text) TO authenticated;

DROP FUNCTION IF EXISTS public.eliminar_inscripcion_evento(uuid, text);
CREATE OR REPLACE FUNCTION public.eliminar_inscripcion_evento(
  p_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  DELETE FROM public.inscripciones_eventos WHERE id = p_id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.eliminar_inscripcion_evento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_inscripcion_evento(uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.asignar_personal_inscripcion_evento(uuid, uuid, text, text);
CREATE OR REPLACE FUNCTION public.asignar_personal_inscripcion_evento(
  p_id uuid,
  p_empleado_id uuid DEFAULT NULL,
  p_personal_asignado text DEFAULT NULL
)
RETURNS public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.inscripciones_eventos;
  v_nombre_emp text;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF p_empleado_id IS NOT NULL AND NULLIF(trim(COALESCE(p_personal_asignado, '')), '') IS NULL THEN
    SELECT trim(concat_ws(' ', nombre, apellidos))
      INTO v_nombre_emp
    FROM public.empleados
    WHERE id = p_empleado_id;
  ELSE
    v_nombre_emp := NULLIF(trim(COALESCE(p_personal_asignado, '')), '');
  END IF;

  UPDATE public.inscripciones_eventos
  SET
    empleado_asignado_id = p_empleado_id,
    personal_asignado = v_nombre_emp
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inscripción no encontrada';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.asignar_personal_inscripcion_evento(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.asignar_personal_inscripcion_evento(uuid, uuid, text) TO authenticated;

-- ============================================================================
-- 4. RPC MÉTRICAS BD Y EMISIÓN FISCAL (SOLO ADMIN AUTENTICADO)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.obtener_metricas_bd_cuota()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_db_bytes bigint;
  v_tablas text[] := ARRAY[
    'facturas_tickets',
    'comandas_cocina',
    'tickets_barra',
    'reservas_mesas',
    'fichajes',
    'movimientos_stock'
  ];
  v_tabla text;
  v_count bigint;
  v_desglose jsonb := '{}'::jsonb;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  v_db_bytes := pg_database_size(current_database());

  FOREACH v_tabla IN ARRAY v_tablas LOOP
    IF to_regclass('public.' || v_tabla) IS NOT NULL THEN
      EXECUTE format('SELECT count(*)::bigint FROM public.%I', v_tabla) INTO v_count;
      v_desglose := v_desglose || jsonb_build_object(v_tabla, COALESCE(v_count, 0));
    ELSE
      v_desglose := v_desglose || jsonb_build_object(v_tabla, 0);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'db_bytes', v_db_bytes,
    'tablas', v_desglose,
    'medido_en', now()
  );
END;
$$;
REVOKE ALL ON FUNCTION public.obtener_metricas_bd_cuota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_metricas_bd_cuota() TO authenticated, service_role;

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
SET search_path = public, extensions
AS $$
DECLARE
  v_serie text := upper(COALESCE(NULLIF(trim(p_serie), ''), 'T'));
  v_tipo_documento text := upper(COALESCE(NULLIF(trim(p_tipo_documento), ''), 'SIMPLIFICADA'));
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
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('facturas_tickets_verifactu_chain'));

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

  SELECT hash_actual
    INTO v_hash_anterior
    FROM public.facturas_tickets
   ORDER BY created_at DESC
   LIMIT 1;

  v_hash_anterior := COALESCE(NULLIF(trim(v_hash_anterior), ''), 'GENESIS_NEXUS_2026');

  v_fecha_iso := to_char(v_fecha_expedicion AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_cadena_hash := v_numero_completo || v_fecha_iso || to_char(v_total_obj, 'FM999999990.00') || v_hash_anterior;
  v_hash_actual := encode(digest(convert_to(v_cadena_hash, 'UTF8'), 'sha256'), 'hex');

  INSERT INTO public.facturas_tickets (
    id, serie, numero, numero_completo, tipo_documento, fecha_expedicion,
    mesa, vendedor_nombre, metodo_pago, importe_efectivo, importe_tarjeta,
    subtotal_bruto, descuento_general_porcentaje, descuento_total_importe,
    autorizado_por, base_imponible, cuota_iva, tipo_iva_aplicado, total_final,
    lineas, estado_fiscal, hash_anterior, hash_actual, ticket_origen_id,
    ticket_origen_numero, motivo_rectificacion, cliente_nombre_razon,
    cliente_nif, cliente_direccion
  ) VALUES (
    gen_random_uuid(), v_serie, v_siguiente_num, v_numero_completo, v_tipo_documento, v_fecha_expedicion,
    p_mesa, COALESCE(NULLIF(trim(p_vendedor), ''), 'TPV'),
    lower(COALESCE(NULLIF(trim(p_metodo_pago), ''), 'efectivo')),
    round(COALESCE(p_importe_efectivo, 0)::numeric, 2),
    round(COALESCE(p_importe_tarjeta, 0)::numeric, 2),
    round(COALESCE(p_subtotal_bruto, 0)::numeric, 2),
    COALESCE(p_descuento_general_porc, 0),
    round(COALESCE(p_descuento_total_imp, 0)::numeric, 2),
    p_autorizado_por, v_base_total, v_cuota_total, COALESCE(p_tipo_iva, 10), v_total_obj,
    COALESCE(p_lineas, '[]'::jsonb), 'EMITIDO', v_hash_anterior, v_hash_actual, p_ticket_origen_id,
    COALESCE(p_ticket_origen_numero, v_origen.numero_completo),
    p_motivo_rectificacion,
    NULLIF(trim(COALESCE(p_cliente_nombre, '')), ''),
    NULLIF(upper(trim(COALESCE(p_cliente_nif, ''))), ''),
    NULLIF(trim(COALESCE(p_cliente_direccion, '')), '')
  )
  RETURNING * INTO v_doc_emitido;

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
REVOKE ALL ON FUNCTION public.emitir_documento_fiscal(
  text, text, text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric, numeric, jsonb, uuid, text, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.emitir_documento_fiscal(
  text, text, text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric, numeric, jsonb, uuid, text, text, text, text, text
) TO authenticated, service_role;

-- ============================================================================
-- 5. RPCs DE ESCAPE LAB (ROLES 'escape_lab' o 'admin')
-- ============================================================================
DROP FUNCTION IF EXISTS public.escape_lab_listar_monitores(text);
CREATE OR REPLACE FUNCTION public.escape_lab_listar_monitores()
RETURNS TABLE (
  id uuid,
  nombre text,
  apellidos text,
  activo boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') NOT IN ('escape_lab', 'admin') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT e.id, e.nombre::text, e.apellidos::text, COALESCE(e.activo, true)
  FROM public.empleados e
  WHERE COALESCE(e.activo, true) = true
  ORDER BY e.nombre ASC, e.apellidos ASC;
END;
$$;
REVOKE ALL ON FUNCTION public.escape_lab_listar_monitores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_monitores() TO authenticated;

DROP FUNCTION IF EXISTS public.escape_lab_listar_reservas(text);
CREATE OR REPLACE FUNCTION public.escape_lab_listar_reservas()
RETURNS SETOF public.reservas_escape_room
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') NOT IN ('escape_lab', 'admin') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.reservas_escape_room
  ORDER BY fecha_evento ASC, hora_preferente ASC;
END;
$$;
REVOKE ALL ON FUNCTION public.escape_lab_listar_reservas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_reservas() TO authenticated;

DROP FUNCTION IF EXISTS public.escape_lab_actualizar_reserva(uuid, text, uuid, boolean, boolean, text);
CREATE OR REPLACE FUNCTION public.escape_lab_actualizar_reserva(
  p_id uuid,
  p_estado text DEFAULT NULL,
  p_empleado_id uuid DEFAULT NULL,
  p_actualizar_estado boolean DEFAULT false,
  p_actualizar_monitor boolean DEFAULT false
)
RETURNS public.reservas_escape_room
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservas_escape_room;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') NOT IN ('escape_lab', 'admin') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF p_actualizar_estado AND p_estado NOT IN ('confirmada', 'pendiente', 'pagada', 'cancelada') THEN
    RAISE EXCEPTION 'Estado no válido';
  END IF;

  UPDATE public.reservas_escape_room
  SET
    estado = CASE WHEN p_actualizar_estado THEN p_estado ELSE estado END,
    empleado_asignado_id = CASE WHEN p_actualizar_monitor THEN p_empleado_id ELSE empleado_asignado_id END
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reserva no encontrada';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.escape_lab_actualizar_reserva(uuid, text, uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escape_lab_actualizar_reserva(uuid, text, uuid, boolean, boolean) TO authenticated;

DROP FUNCTION IF EXISTS public.escape_lab_listar_evento_escape(text, text);
CREATE OR REPLACE FUNCTION public.escape_lab_listar_evento_escape(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10'
)
RETURNS SETOF public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') NOT IN ('escape_lab', 'admin') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10')
    AND quiere_escape_room = true
  ORDER BY escape_sesion ASC NULLS LAST, created_at ASC;
END;
$$;
REVOKE ALL ON FUNCTION public.escape_lab_listar_evento_escape(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_evento_escape(text) TO authenticated;

DROP FUNCTION IF EXISTS public.escape_lab_asignar_monitor_evento(uuid, uuid, text, text);
CREATE OR REPLACE FUNCTION public.escape_lab_asignar_monitor_evento(
  p_id uuid,
  p_empleado_id uuid DEFAULT NULL,
  p_personal_asignado text DEFAULT NULL
)
RETURNS public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.inscripciones_eventos;
  v_nombre_emp text;
BEGIN
  IF COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') NOT IN ('escape_lab', 'admin') THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  IF p_empleado_id IS NOT NULL AND NULLIF(trim(COALESCE(p_personal_asignado, '')), '') IS NULL THEN
    SELECT trim(concat_ws(' ', nombre, apellidos))
      INTO v_nombre_emp
    FROM public.empleados
    WHERE id = p_empleado_id;
  ELSE
    v_nombre_emp := NULLIF(trim(COALESCE(p_personal_asignado, '')), '');
  END IF;

  UPDATE public.inscripciones_eventos
  SET
    empleado_asignado_id = p_empleado_id,
    personal_asignado = v_nombre_emp
  WHERE id = p_id
    AND quiere_escape_room = true
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inscripción de Escape Room no encontrada';
  END IF;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.escape_lab_asignar_monitor_evento(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escape_lab_asignar_monitor_evento(uuid, uuid, text) TO authenticated;

-- ============================================================================
-- 6. POLÍTICAS RLS ESTRICTAS EN TABLAS INTERNAS Y STORAGE
-- ============================================================================

-- empleados
DROP POLICY IF EXISTS "Permitir todo en empleados" ON public.empleados;
CREATE POLICY "Solo admin gestiona empleados"
  ON public.empleados FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- turnos_semanales
DROP POLICY IF EXISTS "Permitir todo en turnos_semanales" ON public.turnos_semanales;
CREATE POLICY "Solo admin gestiona turnos_semanales"
  ON public.turnos_semanales FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- empleado_documentos
DROP POLICY IF EXISTS "Permitir todo en empleado_documentos" ON public.empleado_documentos;
CREATE POLICY "Solo admin gestiona empleado_documentos"
  ON public.empleado_documentos FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- fichajes
DROP POLICY IF EXISTS "Permitir todo en fichajes" ON public.fichajes;
CREATE POLICY "Solo admin gestiona fichajes"
  ON public.fichajes FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- movimientos_generales
DROP POLICY IF EXISTS "Permitir todo en movimientos_generales" ON public.movimientos_generales;
CREATE POLICY "Solo admin gestiona movimientos_generales"
  ON public.movimientos_generales FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- facturas_tickets
DROP POLICY IF EXISTS "Permitir todo en facturas_tickets" ON public.facturas_tickets;
CREATE POLICY "Solo admin gestiona facturas_tickets"
  ON public.facturas_tickets FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- log_envios_email (los endpoints api/ insertan con service_role que omite RLS)
DROP POLICY IF EXISTS "Permitir lectura en log_envios_email" ON public.log_envios_email;
DROP POLICY IF EXISTS "Permitir insercion en log_envios_email" ON public.log_envios_email;
CREATE POLICY "Solo admin lee log_envios_email"
  ON public.log_envios_email FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');
CREATE POLICY "Solo admin inserta log_envios_email"
  ON public.log_envios_email FOR INSERT
  TO authenticated
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- config_guisos (lectura pública para #guisos, modificación solo admin)
DROP POLICY IF EXISTS "Modificacion de config_guisos" ON public.config_guisos;
CREATE POLICY "Solo admin modifica config_guisos"
  ON public.config_guisos FOR ALL
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- reservas_navidad_empresa (inserción pública para #navidad, gestión solo admin)
DROP POLICY IF EXISTS "Lectura publica de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
DROP POLICY IF EXISTS "Gestion de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
DROP POLICY IF EXISTS "Borrado de reservas_navidad_empresa" ON public.reservas_navidad_empresa;
CREATE POLICY "Solo admin gestiona reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR SELECT
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');
CREATE POLICY "Solo admin actualiza reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR UPDATE
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');
CREATE POLICY "Solo admin borra reservas_navidad_empresa"
  ON public.reservas_navidad_empresa FOR DELETE
  TO authenticated
  USING (COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin');

-- storage.objects (bucket facturas_gastos)
DROP POLICY IF EXISTS "Permitir lectura en facturas_gastos" ON storage.objects;
DROP POLICY IF EXISTS "Permitir subida en facturas_gastos" ON storage.objects;
DROP POLICY IF EXISTS "Permitir borrado en facturas_gastos" ON storage.objects;

CREATE POLICY "Solo admin lee facturas_gastos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'facturas_gastos'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );

CREATE POLICY "Solo admin sube facturas_gastos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'facturas_gastos'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );

CREATE POLICY "Solo admin borra facturas_gastos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'facturas_gastos'
    AND COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
  );

COMMIT;
