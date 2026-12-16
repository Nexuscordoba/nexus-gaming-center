-- Añadir columna importe_total en reservas_guisos para almacenar el importe final (con descuento del 10% en 4+ raciones)
ALTER TABLE public.reservas_guisos
  ADD COLUMN IF NOT EXISTS importe_total numeric(10, 2);
