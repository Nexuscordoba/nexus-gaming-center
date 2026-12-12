-- ============================================================================
-- MIGRACIÓN: DIVISIÓN DE TERRAZA EN FUMADORES Y NO FUMADORES
-- Tablas afectadas: mesas_local, reservas_mesas, reservas_guisos
-- Segura para ejecutar en producción: conserva IDs de mesas y reservas previas.
-- ============================================================================

BEGIN;

-- 1. Ampliar CHECK constraint de zona en mesas_local
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'mesas_local'
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) ILIKE '%zona%'
  LOOP
    EXECUTE format('ALTER TABLE public.mesas_local DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.mesas_local
  ADD CONSTRAINT chk_mesas_local_zona
  CHECK (zona IN ('interior', 'terraza', 'terraza_fumadores', 'terraza_no_fumadores'));

-- 2. Ampliar CHECK constraint de zona_preferida (y zona si existe) en reservas_mesas
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'reservas_mesas'
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) ILIKE '%zona%'
  LOOP
    EXECUTE format('ALTER TABLE public.reservas_mesas DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'reservas_mesas' AND column_name = 'zona_preferida'
  ) THEN
    ALTER TABLE public.reservas_mesas
      ADD CONSTRAINT chk_reservas_mesas_zona_preferida
      CHECK (zona_preferida IN ('interior', 'terraza', 'terraza_fumadores', 'terraza_no_fumadores'));
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'reservas_mesas' AND column_name = 'zona'
  ) THEN
    ALTER TABLE public.reservas_mesas
      ADD CONSTRAINT chk_reservas_mesas_zona
      CHECK (zona IS NULL OR zona IN ('interior', 'terraza', 'terraza_fumadores', 'terraza_no_fumadores'));
  END IF;
END $$;

-- 3. Migrar registros existentes de 'terraza' -> 'terraza_no_fumadores' conservando IDs y FKs
UPDATE public.mesas_local
   SET zona = 'terraza_no_fumadores'
 WHERE zona = 'terraza';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'mesas_local' AND column_name = 'nombre'
  ) THEN
    UPDATE public.mesas_local
       SET nombre = regexp_replace(nombre, '^Terraza\s+', 'Terraza No Fumadores ', 'i')
     WHERE zona = 'terraza_no_fumadores'
       AND nombre ~* '^Terraza\s+\d+$';
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'reservas_mesas' AND column_name = 'zona_preferida'
  ) THEN
    UPDATE public.reservas_mesas
       SET zona_preferida = 'terraza_no_fumadores'
     WHERE zona_preferida = 'terraza';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'reservas_mesas' AND column_name = 'zona'
  ) THEN
    UPDATE public.reservas_mesas
       SET zona = 'terraza_no_fumadores'
     WHERE zona = 'terraza';
  END IF;
END $$;

UPDATE public.reservas_guisos
   SET zona_preferida = 'terraza_no_fumadores'
 WHERE zona_preferida = 'terraza';

-- 4. Insertar mesas por defecto para Terraza Fumadores si aún no existen
DO $$
DECLARE
  v_has_nombre boolean;
  v_has_numero boolean;
  v_has_orden boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.mesas_local WHERE zona = 'terraza_fumadores' LIMIT 1) THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'mesas_local' AND column_name = 'nombre'
    ) INTO v_has_nombre;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'mesas_local' AND column_name = 'numero'
    ) INTO v_has_numero;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'mesas_local' AND column_name = 'orden'
    ) INTO v_has_orden;

    IF v_has_nombre AND v_has_numero AND v_has_orden THEN
      INSERT INTO public.mesas_local (numero, nombre, zona, capacidad, activa, orden)
      VALUES
        (1, 'Terraza Fumadores 1', 'terraza_fumadores', 4, true, 1),
        (2, 'Terraza Fumadores 2', 'terraza_fumadores', 4, true, 2),
        (3, 'Terraza Fumadores 3', 'terraza_fumadores', 4, true, 3),
        (4, 'Terraza Fumadores 4', 'terraza_fumadores', 4, true, 4);
    ELSIF v_has_nombre THEN
      INSERT INTO public.mesas_local (nombre, zona, capacidad, activa)
      VALUES
        ('Terraza Fumadores 1', 'terraza_fumadores', 4, true),
        ('Terraza Fumadores 2', 'terraza_fumadores', 4, true),
        ('Terraza Fumadores 3', 'terraza_fumadores', 4, true),
        ('Terraza Fumadores 4', 'terraza_fumadores', 4, true);
    ELSIF v_has_numero AND v_has_orden THEN
      INSERT INTO public.mesas_local (numero, zona, capacidad, activa, orden)
      VALUES
        (1, 'terraza_fumadores', 4, true, 1),
        (2, 'terraza_fumadores', 4, true, 2),
        (3, 'terraza_fumadores', 4, true, 3),
        (4, 'terraza_fumadores', 4, true, 4);
    END IF;
  END IF;
END $$;

COMMIT;
