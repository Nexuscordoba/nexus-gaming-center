-- ============================================================================
-- MIGRACIÓN SUPABASE: ASIGNACIÓN / TRAZABILIDAD DE PERSONAL EN ESCAPE LAB
-- Tabla: public.inscripciones_eventos
-- Añade empleado_asignado_id (FK opcional a empleados) y personal_asignado (texto)
-- + RPC segura para asignar monitor desde el backoffice.
-- ============================================================================

ALTER TABLE public.inscripciones_eventos
  ADD COLUMN IF NOT EXISTS empleado_asignado_id uuid REFERENCES public.empleados(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS personal_asignado text;

CREATE INDEX IF NOT EXISTS idx_inscripciones_eventos_empleado_asignado
  ON public.inscripciones_eventos (empleado_asignado_id)
  WHERE quiere_escape_room = true;

-- RPC para asignar monitor/personal a una inscripción de Escape Room del evento
CREATE OR REPLACE FUNCTION public.asignar_personal_inscripcion_evento(
  p_id uuid,
  p_empleado_id uuid DEFAULT NULL,
  p_personal_asignado text DEFAULT NULL,
  p_admin_key text DEFAULT ''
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
  IF p_admin_key <> 'Nexus2026Admin*' THEN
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

REVOKE ALL ON FUNCTION public.asignar_personal_inscripcion_evento(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.asignar_personal_inscripcion_evento(uuid, uuid, text, text) TO anon, authenticated;
