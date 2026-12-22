-- ============================================================================
-- MIGRACIÓN SUPABASE: SEGUIMIENTO DE PROYECTOS (BACKOFFICE + MÓVIL)
-- Tabla public.proyectos_seguimiento con comentarios JSONB, RLS y RPCs admin.
-- ============================================================================

-- 1. Tabla principal
CREATE TABLE IF NOT EXISTS public.proyectos_seguimiento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(trim(titulo)) > 0),
  categoria text NOT NULL DEFAULT 'Otros' CHECK (
    categoria IN ('Cafetería', 'Escape Lab', 'Eventos', 'Web / TPV', 'Otros')
  ),
  estado text NOT NULL DEFAULT 'nuevo' CHECK (
    estado IN ('nuevo', 'en_analisis', 'presupuestado', 'en_marcha', 'finalizado', 'pausado')
  ),
  prioridad text NOT NULL DEFAULT 'media' CHECK (
    prioridad IN ('alta', 'media', 'baja')
  ),
  responsable text NOT NULL DEFAULT '',
  fecha_limite date,
  presupuesto_estimado numeric(12, 2),
  siguiente_paso text NOT NULL DEFAULT '',
  notas text NOT NULL DEFAULT '',
  comentarios jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(comentarios) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proyectos_seguimiento_estado
  ON public.proyectos_seguimiento (estado);

CREATE INDEX IF NOT EXISTS idx_proyectos_seguimiento_prioridad
  ON public.proyectos_seguimiento (prioridad);

CREATE INDEX IF NOT EXISTS idx_proyectos_seguimiento_fecha_limite
  ON public.proyectos_seguimiento (fecha_limite);

-- 2. Trigger de actualización automática de updated_at
CREATE OR REPLACE FUNCTION public.proyectos_seguimiento_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proyectos_seguimiento_updated_at ON public.proyectos_seguimiento;
CREATE TRIGGER trg_proyectos_seguimiento_updated_at
  BEFORE UPDATE ON public.proyectos_seguimiento
  FOR EACH ROW
  EXECUTE FUNCTION public.proyectos_seguimiento_set_updated_at();

-- 3. Seguridad RLS: bloquear acceso directo desde anon/authenticated
ALTER TABLE public.proyectos_seguimiento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.proyectos_seguimiento FROM PUBLIC, anon, authenticated;

-- 4. Helper de validación de clave admin
CREATE OR REPLACE FUNCTION public.es_clave_admin_proyectos_valida(p_admin_key text DEFAULT '')
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_admin_key, '') = 'Nexus2026Admin*';
$$;

REVOKE ALL ON FUNCTION public.es_clave_admin_proyectos_valida(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.es_clave_admin_proyectos_valida(text) TO anon, authenticated;

-- 5. RPC: Listar proyectos
CREATE OR REPLACE FUNCTION public.proyectos_listar(
  p_admin_key text DEFAULT ''
)
RETURNS SETOF public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_listar(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_listar(text) TO anon, authenticated;

-- 6. RPC: Crear proyecto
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
  p_admin_key text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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
    notas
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

REVOKE ALL ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_crear(text, text, text, text, text, date, numeric, text, text, text) TO anon, authenticated;

-- 7. RPC: Actualizar proyecto completo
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
  p_admin_key text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_actualizar(uuid, text, text, text, text, text, date, numeric, text, text, text) TO anon, authenticated;

-- 8. RPC: Cambio rápido de estado
CREATE OR REPLACE FUNCTION public.proyectos_cambiar_estado(
  p_id uuid,
  p_estado text,
  p_admin_key text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_cambiar_estado(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_cambiar_estado(uuid, text, text) TO anon, authenticated;

-- 9. RPC: Eliminar proyecto
CREATE OR REPLACE FUNCTION public.proyectos_eliminar(
  p_id uuid,
  p_admin_key text DEFAULT ''
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
  END IF;

  DELETE FROM public.proyectos_seguimiento
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.proyectos_eliminar(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_eliminar(uuid, text) TO anon, authenticated;

-- 10. RPC: Añadir comentario con fecha
CREATE OR REPLACE FUNCTION public.proyectos_agregar_comentario(
  p_id uuid,
  p_texto text,
  p_autor text DEFAULT '',
  p_admin_key text DEFAULT ''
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
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_agregar_comentario(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_agregar_comentario(uuid, text, text, text) TO anon, authenticated;

-- 11. RPC: Editar comentario existente
CREATE OR REPLACE FUNCTION public.proyectos_editar_comentario(
  p_id uuid,
  p_comentario_id text,
  p_texto text,
  p_autor text DEFAULT NULL,
  p_admin_key text DEFAULT ''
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
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_editar_comentario(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_editar_comentario(uuid, text, text, text, text) TO anon, authenticated;

-- 12. RPC: Eliminar comentario por id
CREATE OR REPLACE FUNCTION public.proyectos_eliminar_comentario(
  p_id uuid,
  p_comentario_id text,
  p_admin_key text DEFAULT ''
)
RETURNS public.proyectos_seguimiento
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.proyectos_seguimiento;
BEGIN
  IF NOT public.es_clave_admin_proyectos_valida(p_admin_key) THEN
    RAISE EXCEPTION 'Clave de administrador incorrecta o no autorizada';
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

REVOKE ALL ON FUNCTION public.proyectos_eliminar_comentario(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proyectos_eliminar_comentario(uuid, text, text) TO anon, authenticated;
