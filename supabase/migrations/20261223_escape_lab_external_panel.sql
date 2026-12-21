-- ============================================================================
-- MIGRACIÓN SUPABASE: PANEL INDEPENDIENTE ESCAPE LAB (PERSONAL EXTERNO)
-- Aísla el acceso del personal externo de Escape Lab respecto al backoffice
-- general de la cafetería (Nexus2026Admin*, facturas_tickets, guisos, etc.).
-- ============================================================================

-- 1. Helper de validación de clave externa de Escape Lab
-- ⚠️ CAMBIA 'EscapeLab2026*' POR LA CONTRASEÑA QUE QUIERAS DAR AL PERSONAL EXTERNO
CREATE OR REPLACE FUNCTION public.es_clave_escape_lab_valida(p_key text DEFAULT '')
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_key, '') = 'EscapeLab2026*';
$$;

REVOKE ALL ON FUNCTION public.es_clave_escape_lab_valida(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_clave_escape_lab_valida(text) TO anon, authenticated;

-- 2. RPC mínima de monitores: SOLO devuelve id, nombre, apellidos y activo
--    (No expone DNI, PIN, teléfono, email, salario ni otros datos internos)
CREATE OR REPLACE FUNCTION public.escape_lab_listar_monitores(
  p_escape_key text DEFAULT ''
)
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
  IF NOT public.es_clave_escape_lab_valida(p_escape_key) THEN
    RAISE EXCEPTION 'Clave de Escape Lab incorrecta o no autorizada';
  END IF;

  RETURN QUERY
  SELECT e.id, e.nombre::text, e.apellidos::text, COALESCE(e.activo, true)
  FROM public.empleados e
  WHERE COALESCE(e.activo, true) = true
  ORDER BY e.nombre ASC, e.apellidos ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.escape_lab_listar_monitores(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_monitores(text) TO anon, authenticated;

-- 3. RPC aislada para listar reservas de Escape Room (reservas_escape_room)
CREATE OR REPLACE FUNCTION public.escape_lab_listar_reservas(
  p_escape_key text DEFAULT ''
)
RETURNS SETOF public.reservas_escape_room
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_clave_escape_lab_valida(p_escape_key) THEN
    RAISE EXCEPTION 'Clave de Escape Lab incorrecta o no autorizada';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.reservas_escape_room
  ORDER BY fecha_evento ASC, hora_preferente ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.escape_lab_listar_reservas(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_reservas(text) TO anon, authenticated;

-- 4. RPC aislada para actualizar estado y/o monitor asignado en reservas_escape_room
CREATE OR REPLACE FUNCTION public.escape_lab_actualizar_reserva(
  p_id uuid,
  p_estado text DEFAULT NULL,
  p_empleado_id uuid DEFAULT NULL,
  p_actualizar_estado boolean DEFAULT false,
  p_actualizar_monitor boolean DEFAULT false,
  p_escape_key text DEFAULT ''
)
RETURNS public.reservas_escape_room
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reservas_escape_room;
BEGIN
  IF NOT public.es_clave_escape_lab_valida(p_escape_key) THEN
    RAISE EXCEPTION 'Clave de Escape Lab incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.escape_lab_actualizar_reserva(uuid, text, uuid, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escape_lab_actualizar_reserva(uuid, text, uuid, boolean, boolean, text) TO anon, authenticated;

-- 5. RPC aislada para listar SOLO las inscripciones del evento con quiere_escape_room = true
CREATE OR REPLACE FUNCTION public.escape_lab_listar_evento_escape(
  p_slug text DEFAULT 'plan-de-juego-2027-01-10',
  p_escape_key text DEFAULT ''
)
RETURNS SETOF public.inscripciones_eventos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_clave_escape_lab_valida(p_escape_key) THEN
    RAISE EXCEPTION 'Clave de Escape Lab incorrecta o no autorizada';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.inscripciones_eventos
  WHERE evento_slug = COALESCE(NULLIF(trim(p_slug), ''), 'plan-de-juego-2027-01-10')
    AND quiere_escape_room = true
  ORDER BY escape_sesion ASC NULLS LAST, created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.escape_lab_listar_evento_escape(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escape_lab_listar_evento_escape(text, text) TO anon, authenticated;

-- 6. RPC aislada para asignar monitor a una inscripción de Escape Room del evento
--    (No permite modificar inscripciones que no sean de Escape Room)
CREATE OR REPLACE FUNCTION public.escape_lab_asignar_monitor_evento(
  p_id uuid,
  p_empleado_id uuid DEFAULT NULL,
  p_personal_asignado text DEFAULT NULL,
  p_escape_key text DEFAULT ''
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
  IF NOT public.es_clave_escape_lab_valida(p_escape_key) THEN
    RAISE EXCEPTION 'Clave de Escape Lab incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.escape_lab_asignar_monitor_evento(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.escape_lab_asignar_monitor_evento(uuid, uuid, text, text) TO anon, authenticated;
