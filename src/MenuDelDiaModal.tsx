// src/MenuDelDiaModal.tsx
import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Soup,
  UtensilsCrossed,
  Coffee,
  CalendarDays,
  RefreshCw,
  Clock,
  Info
} from 'lucide-react';
import { supabase } from './supabase';
import {
  DIAS_SEMANA_LABORABLES,
  type MenuDiarioSemanal,
  normalizarListaPlatos,
  obtenerDiaSemanaDesdeFecha,
  obtenerFechaHoyISO
} from './reservasMenuTypes';
import { formatearPrecioEuro } from './cartaOficial';

interface MenuDelDiaPrecioInfo {
  nombre: string;
  precio?: number;
  precioTexto?: string;
  descripcion?: string;
}

interface MenuDelDiaModalProps {
  abierto: boolean;
  onCerrar: () => void;
  onReservar?: () => void;
  menuDiaInfo?: MenuDelDiaPrecioInfo | null;
  medioMenuInfo?: MenuDelDiaPrecioInfo | null;
}

export default function MenuDelDiaModal({
  abierto,
  onCerrar,
  onReservar,
  menuDiaInfo,
  medioMenuInfo
}: MenuDelDiaModalProps) {
  const [menusSemanales, setMenusSemanales] = useState<MenuDiarioSemanal[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const diaHoyNombre = useMemo(
    () => obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO()),
    []
  );
  const esFinDeSemana = useMemo(
    () => !DIAS_SEMANA_LABORABLES.some((d) => d.dia_semana.toLowerCase() === diaHoyNombre.toLowerCase()),
    [diaHoyNombre]
  );

  const [diaSeleccionado, setDiaSeleccionado] = useState<string>(() => {
    const hoy = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO());
    return DIAS_SEMANA_LABORABLES.some((d) => d.dia_semana.toLowerCase() === hoy.toLowerCase())
      ? hoy
      : 'Lunes';
  });

  const cargarMenuSemanal = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('menu_diario_semanal')
        .select('id, dia_semana, orden, primeros, segundos, postres, activo')
        .order('orden', { ascending: true });

      if (error) throw error;

      const existentes = data || [];
      const normalizados: MenuDiarioSemanal[] = DIAS_SEMANA_LABORABLES.map((def) => {
        const found = existentes.find(
          (row: any) =>
            String(row.dia_semana || '').trim().toLowerCase() === def.dia_semana.toLowerCase() ||
            Number(row.orden) === def.orden
        );
        if (found) {
          return {
            id: found.id,
            dia_semana: def.dia_semana,
            orden: Number(found.orden || def.orden),
            primeros: normalizarListaPlatos(found.primeros),
            segundos: normalizarListaPlatos(found.segundos),
            postres: normalizarListaPlatos(found.postres),
            activo: found.activo !== false
          };
        }
        return {
          dia_semana: def.dia_semana,
          orden: def.orden,
          primeros: [],
          segundos: [],
          postres: [],
          activo: true
        };
      });

      setMenusSemanales(normalizados);
    } catch (err: any) {
      console.error('Error cargando menú diario semanal:', err);
      setErrorMsg('No se pudo cargar el menú del día en este momento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!abierto) return;

    const hoy = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO());
    const diaPorDefecto = DIAS_SEMANA_LABORABLES.some(
      (d) => d.dia_semana.toLowerCase() === hoy.toLowerCase()
    )
      ? hoy
      : 'Lunes';
    setDiaSeleccionado(diaPorDefecto);

    cargarMenuSemanal();

    const channel = supabase
      .channel('public-menu-diario-semanal-modal')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_diario_semanal' },
        () => {
          cargarMenuSemanal();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [abierto, cargarMenuSemanal]);

  useEffect(() => {
    if (!abierto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [abierto, onCerrar]);

  const diasMenuActivos = useMemo(() => {
    return DIAS_SEMANA_LABORABLES.filter((def) => {
      const found = menusSemanales.find(
        (m) => m.dia_semana.toLowerCase() === def.dia_semana.toLowerCase()
      );
      return found ? found.activo !== false : true;
    });
  }, [menusSemanales]);

  useEffect(() => {
    if (loading || diasMenuActivos.length === 0) return;
    const sigueActivo = diasMenuActivos.some(
      (d) => d.dia_semana.toLowerCase() === diaSeleccionado.toLowerCase()
    );
    if (!sigueActivo) {
      setDiaSeleccionado(diasMenuActivos[0].dia_semana);
    }
  }, [loading, diasMenuActivos, diaSeleccionado]);

  const diaActualObj = useMemo(() => {
    return (
      menusSemanales.find((d) => d.dia_semana.toLowerCase() === diaSeleccionado.toLowerCase()) || {
        dia_semana: diaSeleccionado,
        orden: 1,
        primeros: [],
        segundos: [],
        postres: [],
        activo: true
      }
    );
  }, [menusSemanales, diaSeleccionado]);

  const tienePlatosConfigurados =
    diaActualObj.primeros.length > 0 ||
    diaActualObj.segundos.length > 0 ||
    diaActualObj.postres.length > 0;

  if (!abierto) return null;

  const precioMenuCompleto =
    menuDiaInfo?.precio !== undefined
      ? formatearPrecioEuro(menuDiaInfo.precio)
      : menuDiaInfo?.precioTexto || '12,00 €';
  const condicionesMenuCompleto =
    menuDiaInfo?.descripcion || '1º + 2º + pan + postre o café + bebida';

  const precioMedioMenu =
    medioMenuInfo?.precio !== undefined
      ? formatearPrecioEuro(medioMenuInfo.precio)
      : medioMenuInfo?.precioTexto || '8,00 €';
  const condicionesMedioMenu =
    medioMenuInfo?.descripcion || '1 plato + postre o café + bebida';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-menu-dia"
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl border border-amber-400/35 bg-[#0c111b] shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CABECERA */}
        <div className="px-5 sm:px-7 py-5 border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
              <Soup className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="titulo-modal-menu-dia"
                  className="font-display text-lg sm:text-2xl font-black uppercase tracking-wide text-white"
                >
                  Menú del Día
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  <Clock className="h-3 w-3" />
                  <span>Lunes a Viernes</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                Cocina casera diaria en Café Bar Nexus · Actualizado en tiempo real desde nuestra cocina.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCerrar}
            className="text-slate-400 hover:text-white hover:bg-white/10 p-2 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar menú del día"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* CONTENIDO CON SCROLL */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {/* PRECIOS Y CONDICIONES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-amber-400/30 bg-[#121824] px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                  {menuDiaInfo?.nombre || 'Menú del Día'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">{condicionesMenuCompleto}</p>
              </div>
              <span className="shrink-0 rounded-xl bg-amber-500/15 border border-amber-400/35 px-3 py-1.5 font-display font-black text-base sm:text-lg text-amber-300 tabular-nums">
                {precioMenuCompleto}
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121824] px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-cyan-300">
                  {medioMenuInfo?.nombre || 'Medio Menú'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">{condicionesMedioMenu}</p>
              </div>
              <span className="shrink-0 rounded-xl bg-cyan-500/10 border border-cyan-400/30 px-3 py-1.5 font-display font-black text-base sm:text-lg text-cyan-300 tabular-nums">
                {precioMedioMenu}
              </span>
            </div>
          </div>

          {esFinDeSemana && (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/25 px-4 py-3 flex items-start gap-2.5 text-xs text-cyan-200">
              <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Hoy es <strong>{diaHoyNombre}</strong>. Nuestro Menú del Día se sirve de{' '}
                <strong>lunes a viernes</strong>; puedes consultar a continuación la planificación semanal configurada.
              </span>
            </div>
          )}

          {/* SELECTOR DE DÍAS DE LA SEMANA */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {diasMenuActivos.map((def) => {
              const diaObj = menusSemanales.find(
                (m) => m.dia_semana.toLowerCase() === def.dia_semana.toLowerCase()
              );
              const esHoy = def.dia_semana.toLowerCase() === diaHoyNombre.toLowerCase();
              const seleccionado = def.dia_semana.toLowerCase() === diaSeleccionado.toLowerCase();
              const configurado =
                diaObj &&
                diaObj.activo &&
                (diaObj.primeros.length > 0 || diaObj.segundos.length > 0 || diaObj.postres.length > 0);

              return (
                <button
                  key={def.dia_semana}
                  type="button"
                  onClick={() => setDiaSeleccionado(def.dia_semana)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider border transition-all flex items-center gap-1.5 cursor-pointer ${
                    seleccionado
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/20'
                      : configurado
                        ? 'bg-[#121824] text-slate-200 border-slate-700/70 hover:border-amber-400/50 hover:text-white'
                        : 'bg-[#121824]/60 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span>{def.dia_semana}</span>
                  {esHoy && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                        seleccionado
                          ? 'bg-slate-950/20 text-slate-950'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      Hoy
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* CUERPO DE PLATOS */}
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-400">
              <RefreshCw className="h-5 w-5 animate-spin text-amber-400" />
              <span>Cargando menú de {diaSeleccionado}...</span>
            </div>
          ) : errorMsg ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-center space-y-3">
              <p className="text-sm text-rose-200 font-semibold">{errorMsg}</p>
              <button
                type="button"
                onClick={cargarMenuSemanal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : !diaActualObj.activo || !tienePlatosConfigurados ? (
            <div className="rounded-2xl border border-slate-800 bg-[#121824]/80 p-8 text-center space-y-2">
              <UtensilsCrossed className="h-7 w-7 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-200">
                {!diaActualObj.activo
                  ? `El menú del ${diaActualObj.dia_semana} no está activo actualmente.`
                  : `Aún no hay platos configurados para el ${diaActualObj.dia_semana}.`}
              </p>
              <p className="text-xs text-slate-400">
                Puedes seleccionar otro día de la semana arriba o consultar nuestra carta y guisos del día.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* PRIMEROS */}
              <div className="rounded-2xl border border-amber-500/25 bg-[#121824] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Soup className="h-4 w-4 text-amber-400" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                      Primeros
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {diaActualObj.primeros.length}
                  </span>
                </div>
                {diaActualObj.primeros.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Sin primeros configurados.</p>
                ) : (
                  <ul className="space-y-2">
                    {diaActualObj.primeros.map((plato, idx) => (
                      <li
                        key={`primero_${idx}`}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5 text-sm font-semibold text-slate-100 leading-snug"
                      >
                        {plato}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* SEGUNDOS */}
              <div className="rounded-2xl border border-cyan-500/25 bg-[#121824] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <UtensilsCrossed className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
                      Segundos
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {diaActualObj.segundos.length}
                  </span>
                </div>
                {diaActualObj.segundos.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Sin segundos configurados.</p>
                ) : (
                  <ul className="space-y-2">
                    {diaActualObj.segundos.map((plato, idx) => (
                      <li
                        key={`segundo_${idx}`}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5 text-sm font-semibold text-slate-100 leading-snug"
                      >
                        {plato}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* POSTRES */}
              <div className="rounded-2xl border border-emerald-500/25 bg-[#121824] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Coffee className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300">
                      Postres
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {diaActualObj.postres.length}
                  </span>
                </div>
                {diaActualObj.postres.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Postre o café incluido.</p>
                ) : (
                  <ul className="space-y-2">
                    {diaActualObj.postres.map((plato, idx) => (
                      <li
                        key={`postre_${idx}`}
                        className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-2.5 text-sm font-semibold text-slate-100 leading-snug"
                      >
                        {plato}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* PIE DEL MODAL */}
        <div className="px-5 sm:px-7 py-4 border-t border-white/10 bg-[#090d16] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <p className="text-[11px] text-slate-400">
            Incluye pan y bebida (agua, refresco, caña o copa de vino) · Sujeto a disponibilidad en cocina.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {onReservar && (
              <button
                type="button"
                onClick={() => {
                  onCerrar();
                  onReservar();
                }}
                className="rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-4 py-2.5 text-slate-950 text-xs font-black uppercase tracking-wider hover:brightness-105 transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Reservar Mesa / Menú</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
