-- ============================================================================
-- MIGRACIÓN: SISTEMA DE TARJETAS DE FIDELIZACIÓN DE MENÚ DEL DÍA (CAFÉ BAR NEXUS)
-- Tablas: public.tarjetas_fidelizacion, public.movimientos_fidelizacion
-- Seguridad: RLS + funciones RPC SECURITY DEFINER con verificación de personal/PIN
-- ============================================================================

-- 1. Tabla principal de tarjetas de fidelización
CREATE TABLE IF NOT EXISTS public.tarjetas_fidelizacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_corto text NOT NULL UNIQUE,
  token_qr text NOT NULL UNIQUE,
  sellos_actuales integer NOT NULL DEFAULT 0 CHECK (sellos_actuales >= 0 AND sellos_actuales <= 9),
  total_menus_historicos integer NOT NULL DEFAULT 0 CHECK (total_menus_historicos >= 0),
  gratis_canjeados integer NOT NULL DEFAULT 0 CHECK (gratis_canjeados >= 0),
  cliente_nombre text,
  cliente_email text,
  cliente_telefono text,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Índices para búsqueda rápida por email normalizado, código corto y teléfono
CREATE INDEX IF NOT EXISTS idx_tarjetas_fidelizacion_email_lower
  ON public.tarjetas_fidelizacion (lower(cliente_email))
  WHERE cliente_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tarjetas_fidelizacion_codigo_corto
  ON public.tarjetas_fidelizacion (upper(codigo_corto));

CREATE INDEX IF NOT EXISTS idx_tarjetas_fidelizacion_telefono
  ON public.tarjetas_fidelizacion (cliente_telefono)
  WHERE cliente_telefono IS NOT NULL;

-- Secuencia para numeración correlativa NX-0001, NX-0002...
CREATE SEQUENCE IF NOT EXISTS public.seq_tarjetas_fidelizacion_codigo START 1;

-- Trigger para normalizar email/código corto y mantener updated_at
CREATE OR REPLACE FUNCTION public.fn_tarjetas_fidelizacion_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.codigo_corto := upper(trim(NEW.codigo_corto));
  NEW.cliente_email := NULLIF(lower(trim(COALESCE(NEW.cliente_email, ''))), '');
  NEW.cliente_nombre := NULLIF(trim(COALESCE(NEW.cliente_nombre, '')), '');
  NEW.cliente_telefono := NULLIF(regexp_replace(trim(COALESCE(NEW.cliente_telefono, '')), '\s+', '', 'g'), '');
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tarjetas_fidelizacion_before_write ON public.tarjetas_fidelizacion;
CREATE TRIGGER trg_tarjetas_fidelizacion_before_write
  BEFORE INSERT OR UPDATE ON public.tarjetas_fidelizacion
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_tarjetas_fidelizacion_before_write();

-- 2. Tabla de movimientos (auditoría de sellos, canjes y reemisiones)
CREATE TABLE IF NOT EXISTS public.movimientos_fidelizacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tarjeta_id uuid NOT NULL REFERENCES public.tarjetas_fidelizacion(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('SELLO', 'CANJE_GRATIS', 'RECUPERACION_REEMISION')),
  sellos_antes integer NOT NULL,
  sellos_despues integer NOT NULL,
  empleado_nombre text NOT NULL,
  nota text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movimientos_fidelizacion_tarjeta_fecha
  ON public.movimientos_fidelizacion (tarjeta_id, created_at DESC);

-- 3. Row Level Security (RLS)
ALTER TABLE public.tarjetas_fidelizacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos_fidelizacion ENABLE ROW LEVEL SECURITY;

-- Personal autenticado con Supabase Auth tiene acceso completo
DROP POLICY IF EXISTS "Personal autenticado lectura tarjetas" ON public.tarjetas_fidelizacion;
CREATE POLICY "Personal autenticado lectura tarjetas"
  ON public.tarjetas_fidelizacion
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Personal autenticado gestion tarjetas" ON public.tarjetas_fidelizacion;
CREATE POLICY "Personal autenticado gestion tarjetas"
  ON public.tarjetas_fidelizacion
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Personal autenticado lectura movimientos" ON public.movimientos_fidelizacion;
CREATE POLICY "Personal autenticado lectura movimientos"
  ON public.movimientos_fidelizacion
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Personal autenticado gestion movimientos" ON public.movimientos_fidelizacion;
CREATE POLICY "Personal autenticado gestion movimientos"
  ON public.movimientos_fidelizacion
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Helper interno para validar sesión autenticada o PIN de empleado/admin activo
CREATE OR REPLACE FUNCTION public.fn_fidelidad_validar_personal(p_pin text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin text := trim(COALESCE(p_pin, ''));
  v_nombre text;
BEGIN
  IF v_pin <> '' THEN
    SELECT nombre
      INTO v_nombre
      FROM public.empleados
     WHERE pin_acceso = v_pin
       AND activo = true
     LIMIT 1;

    IF v_nombre IS NOT NULL THEN
      RETURN v_nombre;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.configuracion_fiscal
       WHERE pin_administrador = v_pin
    ) THEN
      RETURN 'Administrador';
    END IF;

    RAISE EXCEPTION 'PIN de personal inválido o empleado inactivo.';
  END IF;

  IF auth.role() = 'authenticated' THEN
    RETURN COALESCE(auth.jwt() ->> 'email', 'Personal');
  END IF;

  RAISE EXCEPTION 'Acceso restringido: se requiere sesión autenticada o PIN de personal.';
END;
$$;

-- Helper interno para generar el siguiente código corto NX-XXXX sin colisiones
CREATE OR REPLACE FUNCTION public.fn_fidelidad_siguiente_codigo()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_num bigint;
  v_next bigint;
  v_codigo text;
BEGIN
  SELECT COALESCE(
    MAX(
      CASE
        WHEN codigo_corto ~ '^NX-[0-9]+$' THEN substring(codigo_corto FROM 4)::bigint
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_num
  FROM public.tarjetas_fidelizacion;

  PERFORM setval(
    'public.seq_tarjetas_fidelizacion_codigo',
    GREATEST(v_max_num, 1),
    v_max_num > 0
  );

  LOOP
    v_next := nextval('public.seq_tarjetas_fidelizacion_codigo');
    v_codigo := 'NX-' || lpad(v_next::text, 4, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.tarjetas_fidelizacion WHERE codigo_corto = v_codigo
    );
  END LOOP;

  RETURN v_codigo;
END;
$$;

-- Helper interno para generar token QR no predecible (32 caracteres hex)
CREATE OR REPLACE FUNCTION public.fn_fidelidad_generar_token()
RETURNS text
LANGUAGE sql
VOLATILE
AS $$
  SELECT substr(
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    1,
    32
  );
$$;

-- 5. RPC PÚBLICA: Consultar una tarjeta por token_qr (para vista /fidelidad/:token)
CREATE OR REPLACE FUNCTION public.fidelidad_consultar_tarjeta(p_token_qr text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text := trim(COALESCE(p_token_qr, ''));
  v_tarjeta public.tarjetas_fidelizacion%ROWTYPE;
  v_movimientos jsonb;
BEGIN
  IF v_token = '' THEN
    RETURN NULL;
  END IF;

  SELECT *
    INTO v_tarjeta
    FROM public.tarjetas_fidelizacion
   WHERE token_qr = v_token
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'tipo', m.tipo,
        'sellos_antes', m.sellos_antes,
        'sellos_despues', m.sellos_despues,
        'empleado_nombre', m.empleado_nombre,
        'nota', m.nota,
        'created_at', m.created_at
      )
      ORDER BY m.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_movimientos
  FROM (
    SELECT *
      FROM public.movimientos_fidelizacion
     WHERE tarjeta_id = v_tarjeta.id
     ORDER BY created_at DESC
     LIMIT 15
  ) m;

  RETURN jsonb_build_object(
    'tarjeta', to_jsonb(v_tarjeta),
    'movimientos', v_movimientos
  );
END;
$$;

-- 6. RPC PÚBLICA (cliente en su /fidelidad/:token): guardar/actualizar respaldo email/nombre/teléfono
CREATE OR REPLACE FUNCTION public.fidelidad_cliente_actualizar_respaldo(
  p_token_qr text,
  p_email text,
  p_nombre text DEFAULT NULL,
  p_telefono text DEFAULT NULL
)
RETURNS public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text := trim(COALESCE(p_token_qr, ''));
  v_email text := lower(trim(COALESCE(p_email, '')));
  v_tarjeta public.tarjetas_fidelizacion%ROWTYPE;
BEGIN
  IF v_token = '' THEN
    RAISE EXCEPTION 'Token QR obligatorio.';
  END IF;

  IF v_email = '' OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Introduce un correo electrónico válido.';
  END IF;

  SELECT *
    INTO v_tarjeta
    FROM public.tarjetas_fidelizacion
   WHERE token_qr = v_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarjeta no encontrada.';
  END IF;

  IF NOT v_tarjeta.activa THEN
    RAISE EXCEPTION 'Esta tarjeta ha sido desactivada o reemitida.';
  END IF;

  UPDATE public.tarjetas_fidelizacion
     SET cliente_email = v_email,
         cliente_nombre = COALESCE(NULLIF(trim(COALESCE(p_nombre, '')), ''), cliente_nombre),
         cliente_telefono = COALESCE(NULLIF(regexp_replace(trim(COALESCE(p_telefono, '')), '\s+', '', 'g'), ''), cliente_telefono)
   WHERE id = v_tarjeta.id
   RETURNING * INTO v_tarjeta;

  RETURN v_tarjeta;
END;
$$;

-- 7. RPC PERSONAL: Registrar +1 Menú (sello) con bloqueo anti-doble clic de 10 segundos
CREATE OR REPLACE FUNCTION public.fidelidad_registrar_sello(
  p_token_qr text,
  p_pin text DEFAULT NULL,
  p_nota text DEFAULT NULL
)
RETURNS public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_token text := trim(COALESCE(p_token_qr, ''));
  v_tarjeta public.tarjetas_fidelizacion%ROWTYPE;
  v_ultimo_sello timestamptz;
  v_antes integer;
  v_despues integer;
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  SELECT *
    INTO v_tarjeta
    FROM public.tarjetas_fidelizacion
   WHERE token_qr = v_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarjeta no encontrada.';
  END IF;

  IF NOT v_tarjeta.activa THEN
    RAISE EXCEPTION 'Esta tarjeta está inactiva (posiblemente reemitida a un nuevo código).';
  END IF;

  IF v_tarjeta.sellos_actuales >= 9 THEN
    RAISE EXCEPTION 'La tarjeta ya tiene 9 sellos. Debe canjear el 10.º Menú GRATIS.';
  END IF;

  -- Bloqueo anti-doble clic de 10 segundos en BD
  SELECT MAX(created_at)
    INTO v_ultimo_sello
    FROM public.movimientos_fidelizacion
   WHERE tarjeta_id = v_tarjeta.id
     AND tipo = 'SELLO';

  IF v_ultimo_sello IS NOT NULL AND (now() - v_ultimo_sello) < interval '10 seconds' THEN
    RAISE EXCEPTION 'Bloqueo anti-doble clic: espera % segundos antes de sellar otra vez esta tarjeta.',
      CEIL(EXTRACT(EPOCH FROM (interval '10 seconds' - (now() - v_ultimo_sello))));
  END IF;

  v_antes := v_tarjeta.sellos_actuales;
  v_despues := v_antes + 1;

  UPDATE public.tarjetas_fidelizacion
     SET sellos_actuales = v_despues,
         total_menus_historicos = total_menus_historicos + 1
   WHERE id = v_tarjeta.id
   RETURNING * INTO v_tarjeta;

  INSERT INTO public.movimientos_fidelizacion (
    tarjeta_id, tipo, sellos_antes, sellos_despues, empleado_nombre, nota
  ) VALUES (
    v_tarjeta.id, 'SELLO', v_antes, v_despues, v_empleado, NULLIF(trim(COALESCE(p_nota, '')), '')
  );

  RETURN v_tarjeta;
END;
$$;

-- 8. RPC PERSONAL: Canjear 10.º Menú GRATIS (reinicia sellos_actuales a 0)
CREATE OR REPLACE FUNCTION public.fidelidad_canjear_gratis(
  p_token_qr text,
  p_pin text DEFAULT NULL,
  p_nota text DEFAULT NULL
)
RETURNS public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_token text := trim(COALESCE(p_token_qr, ''));
  v_tarjeta public.tarjetas_fidelizacion%ROWTYPE;
  v_antes integer;
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  SELECT *
    INTO v_tarjeta
    FROM public.tarjetas_fidelizacion
   WHERE token_qr = v_token
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarjeta no encontrada.';
  END IF;

  IF NOT v_tarjeta.activa THEN
    RAISE EXCEPTION 'Esta tarjeta está inactiva.';
  END IF;

  IF v_tarjeta.sellos_actuales < 9 THEN
    RAISE EXCEPTION 'Faltan sellos: la tarjeta tiene %/9 sellos para canjear el 10.º Menú GRATIS.', v_tarjeta.sellos_actuales;
  END IF;

  v_antes := v_tarjeta.sellos_actuales;

  UPDATE public.tarjetas_fidelizacion
     SET sellos_actuales = 0,
         total_menus_historicos = total_menus_historicos + 1,
         gratis_canjeados = gratis_canjeados + 1
   WHERE id = v_tarjeta.id
   RETURNING * INTO v_tarjeta;

  INSERT INTO public.movimientos_fidelizacion (
    tarjeta_id, tipo, sellos_antes, sellos_despues, empleado_nombre, nota
  ) VALUES (
    v_tarjeta.id, 'CANJE_GRATIS', v_antes, 0, v_empleado, COALESCE(NULLIF(trim(COALESCE(p_nota, '')), ''), 'Canje 10.º Menú GRATIS')
  );

  RETURN v_tarjeta;
END;
$$;

-- 9. RPC PERSONAL: Vincular / actualizar datos del cliente en una tarjeta
CREATE OR REPLACE FUNCTION public.fidelidad_vincular_datos(
  p_tarjeta_id uuid,
  p_email text DEFAULT NULL,
  p_nombre text DEFAULT NULL,
  p_telefono text DEFAULT NULL,
  p_pin text DEFAULT NULL
)
RETURNS public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_tarjeta public.tarjetas_fidelizacion%ROWTYPE;
  v_email text := NULLIF(lower(trim(COALESCE(p_email, ''))), '');
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  IF v_email IS NOT NULL AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'El correo electrónico no tiene un formato válido.';
  END IF;

  UPDATE public.tarjetas_fidelizacion
     SET cliente_email = v_email,
         cliente_nombre = NULLIF(trim(COALESCE(p_nombre, '')), ''),
         cliente_telefono = NULLIF(regexp_replace(trim(COALESCE(p_telefono, '')), '\s+', '', 'g'), '')
   WHERE id = p_tarjeta_id
   RETURNING * INTO v_tarjeta;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarjeta no encontrada.';
  END IF;

  RETURN v_tarjeta;
END;
$$;

-- 10. RPC PERSONAL: Buscar tarjetas por email, teléfono, nombre o código corto (NX-XXXX)
CREATE OR REPLACE FUNCTION public.fidelidad_buscar_tarjetas(
  p_query text DEFAULT '',
  p_solo_activas boolean DEFAULT false,
  p_pin text DEFAULT NULL
)
RETURNS SETOF public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_q text := trim(COALESCE(p_query, ''));
  v_q_lower text := lower(v_q);
  v_q_tel text := regexp_replace(v_q, '\s+', '', 'g');
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  IF v_q = '' THEN
    RETURN QUERY
    SELECT *
      FROM public.tarjetas_fidelizacion
     WHERE (NOT p_solo_activas OR activa = true)
     ORDER BY created_at DESC
     LIMIT 100;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT *
    FROM public.tarjetas_fidelizacion
   WHERE (NOT p_solo_activas OR activa = true)
     AND (
       upper(codigo_corto) LIKE '%' || upper(v_q) || '%'
       OR lower(COALESCE(cliente_email, '')) LIKE '%' || v_q_lower || '%'
       OR lower(COALESCE(cliente_nombre, '')) LIKE '%' || v_q_lower || '%'
       OR COALESCE(cliente_telefono, '') LIKE '%' || v_q_tel || '%'
       OR token_qr = v_q
     )
   ORDER BY activa DESC, updated_at DESC
   LIMIT 100;
END;
$$;

-- 11. RPC PERSONAL: Crear lote de tarjetas para imprimir
CREATE OR REPLACE FUNCTION public.fidelidad_crear_lote(
  p_cantidad integer,
  p_pin text DEFAULT NULL
)
RETURNS SETOF public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_i integer;
  v_codigo text;
  v_token text;
  v_nueva public.tarjetas_fidelizacion%ROWTYPE;
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  IF p_cantidad IS NULL OR p_cantidad < 1 OR p_cantidad > 100 THEN
    RAISE EXCEPTION 'La cantidad del lote debe estar entre 1 y 100 tarjetas.';
  END IF;

  FOR v_i IN 1..p_cantidad LOOP
    v_codigo := public.fn_fidelidad_siguiente_codigo();
    v_token := public.fn_fidelidad_generar_token();

    INSERT INTO public.tarjetas_fidelizacion (codigo_corto, token_qr)
    VALUES (v_codigo, v_token)
    RETURNING * INTO v_nueva;

    RETURN NEXT v_nueva;
  END LOOP;

  RETURN;
END;
$$;

-- 12. RPC PERSONAL: Reemitir / recuperar tarjeta perdida o deteriorada conservando sellos
CREATE OR REPLACE FUNCTION public.fidelidad_reemitir_tarjeta(
  p_tarjeta_id uuid,
  p_pin text DEFAULT NULL,
  p_nota text DEFAULT NULL
)
RETURNS public.tarjetas_fidelizacion
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empleado text;
  v_antigua public.tarjetas_fidelizacion%ROWTYPE;
  v_nueva public.tarjetas_fidelizacion%ROWTYPE;
  v_codigo text;
  v_token text;
  v_nota_final text;
BEGIN
  v_empleado := public.fn_fidelidad_validar_personal(p_pin);

  SELECT *
    INTO v_antigua
    FROM public.tarjetas_fidelizacion
   WHERE id = p_tarjeta_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tarjeta origen no encontrada.';
  END IF;

  IF NOT v_antigua.activa THEN
    RAISE EXCEPTION 'La tarjeta % ya está inactiva.', v_antigua.codigo_corto;
  END IF;

  v_codigo := public.fn_fidelidad_siguiente_codigo();
  v_token := public.fn_fidelidad_generar_token();

  -- Desactivar tarjeta antigua
  UPDATE public.tarjetas_fidelizacion
     SET activa = false
   WHERE id = v_antigua.id;

  -- Crear nueva tarjeta heredando exactamente los sellos e historial del cliente
  INSERT INTO public.tarjetas_fidelizacion (
    codigo_corto,
    token_qr,
    sellos_actuales,
    total_menus_historicos,
    gratis_canjeados,
    cliente_nombre,
    cliente_email,
    cliente_telefono,
    activa
  ) VALUES (
    v_codigo,
    v_token,
    v_antigua.sellos_actuales,
    v_antigua.total_menus_historicos,
    v_antigua.gratis_canjeados,
    v_antigua.cliente_nombre,
    v_antigua.cliente_email,
    v_antigua.cliente_telefono,
    true
  )
  RETURNING * INTO v_nueva;

  v_nota_final := COALESCE(
    NULLIF(trim(COALESCE(p_nota, '')), ''),
    'Reemisión desde ' || v_antigua.codigo_corto || ' -> ' || v_nueva.codigo_corto
  );

  -- Registrar movimiento en ambas tarjetas para trazabilidad completa
  INSERT INTO public.movimientos_fidelizacion (
    tarjeta_id, tipo, sellos_antes, sellos_despues, empleado_nombre, nota
  ) VALUES
    (v_antigua.id, 'RECUPERACION_REEMISION', v_antigua.sellos_actuales, v_antigua.sellos_actuales, v_empleado, v_nota_final),
    (v_nueva.id, 'RECUPERACION_REEMISION', v_antigua.sellos_actuales, v_nueva.sellos_actuales, v_empleado, v_nota_final);

  RETURN v_nueva;
END;
$$;

-- Permisos de ejecución para el cliente web (anon y authenticated)
GRANT EXECUTE ON FUNCTION public.fidelidad_consultar_tarjeta(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_cliente_actualizar_respaldo(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_registrar_sello(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_canjear_gratis(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_vincular_datos(uuid, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_buscar_tarjetas(text, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_crear_lote(integer, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidad_reemitir_tarjeta(uuid, text, text) TO anon, authenticated;
