// src/CambiarMesaModal.tsx
import { useEffect, useMemo, useState } from 'react';
import { X, RefreshCw, AlertTriangle, Check, Home, Sun } from 'lucide-react';
import {
  type MesaLocal,
  type ZonaLocal,
  etiquetaZona,
  extraerNumeroMesa,
  normalizarZona
} from './reservasMenuTypes';
import {
  type MesaDisponibilidadTurno,
  type ResultadoCambioMesa,
  obtenerDisponibilidadMesasParaTurno
} from './reservasMesaService';

interface CambiarMesaModalProps {
  isOpen: boolean;
  onClose: () => void;
  tituloCliente: string;
  fecha: string;
  hora: string;
  mesaActualId?: string | null;
  mesaAdicionalActualId?: string | null;
  comensales?: number;
  permitirMesaAdicional?: boolean;
  mesasPreload?: MesaLocal[];
  excluirReservaMesaId?: string | null;
  excluirReservaGuisoId?: string | null;
  onConfirmar: (
    nuevaMesaId: string,
    nuevaMesaAdicionalId?: string | null
  ) => Promise<ResultadoCambioMesa>;
}

const ZONAS_ORDEN: Array<{ id: ZonaLocal; label: string }> = [
  { id: 'interior', label: 'Salón' },
  { id: 'terraza_no_fumadores', label: 'Terraza No Fum.' },
  { id: 'terraza_fumadores', label: 'Terraza Fum.' }
];

export default function CambiarMesaModal({
  isOpen,
  onClose,
  tituloCliente,
  fecha,
  hora,
  mesaActualId,
  mesaAdicionalActualId,
  comensales = 2,
  permitirMesaAdicional = false,
  mesasPreload,
  excluirReservaMesaId,
  excluirReservaGuisoId,
  onConfirmar
}: CambiarMesaModalProps) {
  const [cargando, setCargando] = useState(false);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [disponibilidad, setDisponibilidad] = useState<MesaDisponibilidadTurno[]>([]);
  const [zonaActiva, setZonaActiva] = useState<ZonaLocal>('interior');

  // Modo >4 comensales (permite elegir mesa principal + adicional opcional)
  const usaMesaAdicional = Boolean(permitirMesaAdicional && comensales > 4);
  const [seleccionPrincipalId, setSeleccionPrincipalId] = useState<string>(mesaActualId || '');
  const [seleccionAdicionalId, setSeleccionAdicionalId] = useState<string>(
    mesaAdicionalActualId || ''
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelado = false;

    const cargar = async () => {
      setCargando(true);
      setErrorMsg(null);
      setGuardandoId(null);
      setSeleccionPrincipalId(mesaActualId || '');
      setSeleccionAdicionalId(mesaAdicionalActualId || '');

      try {
        const lista = await obtenerDisponibilidadMesasParaTurno({
          fecha,
          hora,
          mesas: mesasPreload,
          excluirReservaMesaId,
          excluirReservaGuisoId
        });
        if (cancelado) return;

        // Ordenar por número / nombre dentro de cada zona
        lista.sort((a, b) => {
          const numA = a.mesa.numero ?? extraerNumeroMesa(a.mesa.nombre);
          const numB = b.mesa.numero ?? extraerNumeroMesa(b.mesa.nombre);
          if (numA !== numB) return numA - numB;
          return String(a.mesa.nombre || '').localeCompare(String(b.mesa.nombre || ''));
        });

        setDisponibilidad(lista);

        // Seleccionar pestaña inicial según la mesa actual o la primera zona con mesas libres
        const mesaActualObj = mesaActualId
          ? lista.find((d) => String(d.mesa.id) === String(mesaActualId))?.mesa
          : undefined;
        if (mesaActualObj) {
          setZonaActiva(normalizarZona(mesaActualObj.zona));
        } else {
          const primeraLibre = lista.find((d) => !d.ocupada);
          setZonaActiva(primeraLibre ? normalizarZona(primeraLibre.mesa.zona) : 'interior');
        }
      } catch (err: any) {
        if (!cancelado) {
          setErrorMsg(err?.message || 'Error al cargar la disponibilidad de mesas.');
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    cargar();
    return () => {
      cancelado = true;
    };
  }, [
    isOpen,
    fecha,
    hora,
    mesaActualId,
    mesaAdicionalActualId,
    mesasPreload,
    excluirReservaMesaId,
    excluirReservaGuisoId
  ]);

  const mesasPorZona = useMemo(() => {
    const mapa: Record<ZonaLocal, MesaDisponibilidadTurno[]> = {
      interior: [],
      terraza_no_fumadores: [],
      terraza_fumadores: []
    };
    disponibilidad.forEach((d) => {
      mapa[normalizarZona(d.mesa.zona)].push(d);
    });
    return mapa;
  }, [disponibilidad]);

  const mesasZonaActual = mesasPorZona[zonaActiva] || [];

  const libresParaAdicional = useMemo(
    () =>
      disponibilidad.filter(
        (d) => !d.ocupada && String(d.mesa.id) !== String(seleccionPrincipalId)
      ),
    [disponibilidad, seleccionPrincipalId]
  );

  if (!isOpen) return null;

  const ejecutarCambio = async (nuevaMesaId: string, nuevaAdicionalId?: string | null) => {
    setErrorMsg(null);
    setGuardandoId(nuevaMesaId);
    try {
      const res = await onConfirmar(nuevaMesaId, nuevaAdicionalId);
      if (!res.ok) {
        setErrorMsg(res.error || 'No se pudo cambiar la mesa.');
        return;
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al guardar el cambio de mesa.');
    } finally {
      setGuardandoId(null);
    }
  };

  const nombreMesa = (m: MesaLocal) =>
    m.nombre?.trim() || `${etiquetaZona(m.zona)} ${m.numero ?? ''}`.trim();

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden text-white"
      >
        {/* CABECERA COMPACTA */}
        <div className="px-4 py-3.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-black text-white truncate">
              Cambiar mesa · {tituloCliente}
            </h3>
            <p className="text-[11px] text-slate-400 font-medium">
              📅 {fecha} · 🕒 {String(hora || '14:00').slice(0, 5)} · 👥 {comensales} pers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* PESTAÑAS DE ZONA */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-2xl border border-slate-800">
            {ZONAS_ORDEN.map((z) => {
              const listaZ = mesasPorZona[z.id] || [];
              const libresCount = listaZ.filter((d) => !d.ocupada).length;
              const activa = zonaActiva === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setZonaActiva(z.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                    activa
                      ? 'bg-cyan-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-1 truncate">
                    {z.id === 'interior' ? (
                      <Home className="h-3 w-3 shrink-0" />
                    ) : (
                      <Sun className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate">{z.label}</span>
                  </span>
                  <span
                    className={`text-[9px] font-bold ${
                      activa ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    {libresCount}/{listaZ.length} libres
                  </span>
                </button>
              );
            })}
          </div>

          {/* GRID TÁCTIL DE MESAS */}
          {cargando ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <RefreshCw className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Comprobando mesas disponibles...</span>
            </div>
          ) : mesasZonaActual.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 bg-slate-950/60 rounded-2xl border border-slate-800">
              No hay mesas activas configuradas en {etiquetaZona(zonaActiva)}.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5">
              {mesasZonaActual.map(({ mesa, ocupada, motivoOcupacion }) => {
                const esActual = String(mesa.id) === String(mesaActualId || '');
                const esSeleccionada =
                  usaMesaAdicional && String(mesa.id) === String(seleccionPrincipalId);
                const estaGuardando = guardandoId === mesa.id;

                return (
                  <button
                    key={mesa.id}
                    type="button"
                    disabled={ocupada || guardandoId !== null}
                    onClick={() => {
                      if (usaMesaAdicional) {
                        setSeleccionPrincipalId(String(mesa.id));
                        if (String(seleccionAdicionalId) === String(mesa.id)) {
                          setSeleccionAdicionalId('');
                        }
                      } else {
                        ejecutarCambio(String(mesa.id), null);
                      }
                    }}
                    title={ocupada ? motivoOcupacion : `Asignar ${nombreMesa(mesa)}`}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[72px] ${
                      ocupada
                        ? 'bg-rose-950/25 border-rose-500/30 text-slate-500 cursor-not-allowed opacity-70'
                        : esSeleccionada
                        ? 'bg-cyan-500/25 border-cyan-400 text-white shadow-lg cursor-pointer'
                        : esActual
                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                        : 'bg-slate-950/80 border-slate-800 hover:border-cyan-400/70 hover:bg-cyan-950/30 text-white cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-xs truncate">{nombreMesa(mesa)}</span>
                      {estaGuardando ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-cyan-400 shrink-0" />
                      ) : esActual ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/30 text-amber-200 text-[9px] font-black uppercase shrink-0">
                          Actual
                        </span>
                      ) : esSeleccionada ? (
                        <Check className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                      ) : null}
                    </div>
                    <div className="mt-1 text-[10px]">
                      {ocupada ? (
                        <span className="text-rose-300 font-bold line-clamp-1">
                          Ocupada
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-bold">
                          Libre · {mesa.capacidad}p
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* MESA ADICIONAL PARA GRUPOS > 4 PERS. */}
          {usaMesaAdicional && !cargando && (
            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                  Mesa adicional (grupo &gt;4 pers., opcional)
                </label>
                <select
                  value={seleccionAdicionalId}
                  onChange={(e) => setSeleccionAdicionalId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="">Sin mesa adicional</option>
                  {libresParaAdicional.map(({ mesa }) => (
                    <option key={mesa.id} value={mesa.id}>
                      {nombreMesa(mesa)} ({etiquetaZona(mesa.zona)} · {mesa.capacidad}p)
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={!seleccionPrincipalId || guardandoId !== null}
                onClick={() =>
                  ejecutarCambio(seleccionPrincipalId, seleccionAdicionalId || null)
                }
                className="w-full py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase tracking-wide cursor-pointer disabled:opacity-50"
              >
                {guardandoId ? 'Guardando...' : 'Guardar cambio de mesa'}
              </button>
            </div>
          )}

          {!usaMesaAdicional && (
            <p className="text-[11px] text-slate-400 text-center">
              Toca cualquier mesa libre para cambiar y guardar al instante.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
