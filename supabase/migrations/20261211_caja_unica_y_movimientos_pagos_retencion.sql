-- ============================================================================
-- MIGRACIÓN: Caja única compartida + Retención en gastos + Pagos parciales
-- ============================================================================

-- 1. Garantizar como máximo una caja abierta activa ("bolsa común")
-- Si hubiese más de una abierta por concurrencia previa, dejamos abierta solo la más reciente.
DO $$
DECLARE
  v_ultima_abierta bigint;
BEGIN
  SELECT id INTO v_ultima_abierta
  FROM public.caja_diaria
  WHERE estado = 'abierta'
  ORDER BY id DESC
  LIMIT 1;

  IF v_ultima_abierta IS NOT NULL THEN
    UPDATE public.caja_diaria
    SET estado = 'cerrada'
    WHERE estado = 'abierta' AND id <> v_ultima_abierta;
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_caja_diaria_unica_abierta
  ON public.caja_diaria ((1))
  WHERE estado = 'abierta';

-- 2. Retención (IRPF / otros) y Pagos Parciales en movimientos_generales
ALTER TABLE public.movimientos_generales
  ADD COLUMN IF NOT EXISTS retencion_porcentaje numeric(5, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS retencion_importe numeric(10, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS importe_pagado numeric(10, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS historial_pagos jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill: los apuntes ya marcados como pagados pasan a tener importe_pagado = total neto
UPDATE public.movimientos_generales
SET importe_pagado = GREATEST(0, COALESCE(total, 0) - COALESCE(retencion_importe, 0))
WHERE pagado = true
  AND (importe_pagado IS NULL OR importe_pagado = 0);
