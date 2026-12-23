-- ============================================================================
-- MIGRACIÓN SUPABASE: GANANCIA Y RENTABILIDAD EN PROYECTOS DE SEGUIMIENTO
-- Añade columna ganancia a public.proyectos_seguimiento y actualiza RPCs admin
-- respetando la validación de app_metadata.role = 'admin' (Fase 2).
-- ============================================================================

BEGIN;

-- 1. Añadir columna ganancia a public.proyectos_seguimiento
ALTER TABLE public.proyectos_seguimiento
  ADD COLUMN IF NOT EXISTS ganancia numeric(12, 2) NOT NULL DEFAULT 0;

-- 2. Actualizar proyectos_listar() (refresca definición con la nueva columna)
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

-- 3. Actualizar proyectos_crear(...) para aceptar y persistir p_ganancia
DROP FUNCTION IF EXISTS public.proyectos_crear(text, text, text, text, text, date, numeric, text, text);
CREATE OR REPLACE FUNCTION public.proyectos_crear(
  p_titulo text,
  p_categoria text DEFAULT 'Otros',
  p_estado text DEFAULT 'nuevo',
  p_prioridad text DEFAULT 'media',
  p_responsable text DEFAULT '',
  p_fecha_limite date DEFAULT NULL,
  p_presupuesto_estimado numeric DEFAULT NULL,
  p_siguiente_paso text DEFAULT '',
  p_notas text DEFAULT '',
  p_ganancia numeric DEFAULT 0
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
    titulo,
    categoria,
    estado,
    prioridad,
    responsable,
    fecha_limite,
    presupuesto_estimado,
    siguiente_paso,
    notas,
    ganancia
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
    trim(COALESCE(p_notas, '')),
    COALESCE(p_ganancia, 0)
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text, numeric) TO authenticated;

-- 4. Actualizar proyectos_actualizar(...) para aceptar y persistir p_ganancia
DROP FUNCTION IF EXISTS public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text);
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
  p_notas text DEFAULT '',
  p_ganancia numeric DEFAULT 0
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
    notas = trim(COALESCE(p_notas, '')),
    ganancia = COALESCE(p_ganancia, 0)
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto no encontrado';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text, numeric) TO authenticated;

COMMIT;
