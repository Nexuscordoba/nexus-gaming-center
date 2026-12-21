import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Gamepad2,
  KeyRound,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Utensils
} from 'lucide-react';
import { supabase } from './supabase';
import { EVENTO_ACTUAL_SLUG } from './EventosSection';

export interface InscripcionEvento {
  id: string;
  evento_slug: string;
  nombre: string;
  telefono: string;
  email: string;
  personas: number;
  se_queda_perol: boolean;
  quiere_juegos_mesa?: boolean;
  juegos_interes: string | null;
  quiere_escape_room?: boolean;
  escape_participantes?: number | null;
  escape_edad?: string | null;
  escape_sesion?: string | null;
  acepta_privacidad: boolean;
  acepta_grabacion?: boolean;
  created_at: string;
}

interface EventosBackofficePanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

export default function EventosBackofficePanel({ notificar }: EventosBackofficePanelProps) {
  const [inscripciones, setInscripciones] = useState<InscripcionEvento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const cargarInscripciones = async () => {
    setCargando(true);
    try {
      const { data, error } = await supabase.rpc('listar_inscripciones_evento', {
        p_slug: EVENTO_ACTUAL_SLUG,
        p_admin_key: 'Nexus2026Admin*'
      });

      if (error) {
        throw error;
      }

      setInscripciones(Array.isArray(data) ? data : []);
    } catch (err: any) {
      notificar(
        err?.message || 'No se pudieron cargar las inscripciones del evento. Revisa la migración SQL.',
        'error'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarInscripciones();
  }, []);

  const eliminarInscripcion = async (item: InscripcionEvento) => {
    if (!window.confirm(`¿Eliminar la inscripción de ${item.nombre} (${item.personas} pers.)?`)) {
      return;
    }

    setEliminandoId(item.id);
    try {
      const { error } = await supabase.rpc('eliminar_inscripcion_evento', {
        p_id: item.id,
        p_admin_key: 'Nexus2026Admin*'
      });

      if (error) {
        throw error;
      }

      setInscripciones((prev) => prev.filter((row) => row.id !== item.id));
      notificar(`Inscripción de ${item.nombre} eliminada.`, 'ok');
    } catch (err: any) {
      notificar(err?.message || 'No se pudo eliminar la inscripción.', 'error');
    } finally {
      setEliminandoId(null);
    }
  };

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return inscripciones;
    return inscripciones.filter((row) =>
      [
        row.nombre,
        row.telefono,
        row.email,
        row.juegos_interes || '',
        row.escape_sesion || '',
        row.escape_edad || '',
        row.quiere_escape_room ? 'escape room' : '',
        row.quiere_juegos_mesa ? 'juegos de mesa' : ''
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [inscripciones, busqueda]);

  const resumen = useMemo(() => {
    return inscripciones.reduce(
      (acc, row) => {
        const personas = Number(row.personas || 0);
        acc.totalPersonas += personas;
        if (row.se_queda_perol) {
          acc.totalPerol += personas;
        }
        if (row.quiere_escape_room) {
          acc.totalEscapeGrupos += 1;
          acc.totalEscapeJugadores += Number(row.escape_participantes || 0);
        }
        return acc;
      },
      { totalPersonas: 0, totalPerol: 0, totalEscapeGrupos: 0, totalEscapeJugadores: 0 }
    );
  }, [inscripciones]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-cyan-400" />
            <span>Eventos · ¡PLAN DE JUEGO! (Domingo 10 de enero)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Listado de inscritos y previsión de asistentes para el perol gratuito.
          </p>
        </div>

        <button
          type="button"
          onClick={cargarInscripciones}
          disabled={cargando}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-4 py-2 text-xs font-bold text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Tarjetas de resumen */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Users className="h-4 w-4" />
            <span>Total personas apuntadas</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{resumen.totalPersonas}</p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Utensils className="h-4 w-4" />
            <span>Se quedan al perol</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{resumen.totalPerol}</p>
        </div>

        <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-300">
            <KeyRound className="h-4 w-4" />
            <span>Escape Room</span>
          </div>
          <p className="mt-2 text-2xl font-black text-white">
            {resumen.totalEscapeGrupos}{' '}
            <span className="text-sm font-bold text-slate-300">/ 10 sesiones</span>
          </p>
          <p className="text-xs text-purple-200/80 mt-0.5">
            {resumen.totalEscapeJugadores} jugadores totales
          </p>
        </div>

        <div className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <CalendarDays className="h-4 w-4" />
            <span>Inscripciones / grupos</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{inscripciones.length}</p>
        </div>
      </div>

      {/* Buscador */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, teléfono, email o juegos..."
          className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      {/* Tabla / listado */}
      {cargando ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          Cargando inscripciones...
        </div>
      ) : filtradas.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          {inscripciones.length === 0
            ? 'Todavía no hay nadie apuntado a este evento.'
            : 'No hay resultados para esa búsqueda.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Asistente</th>
                <th className="px-4 py-3">Personas</th>
                <th className="px-4 py-3">Perol</th>
                <th className="px-4 py-3">Actividades / Escape Room</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Juegos / qué trae</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtradas.map((item) => {
                const telLimpio = item.telefono.replace(/\D+/g, '');
                const waUrl = telLimpio.startsWith('34')
                  ? `https://wa.me/${telLimpio}`
                  : `https://wa.me/34${telLimpio}`;

                return (
                  <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-bold text-white">{item.nombre}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 text-xs font-bold text-cyan-300">
                        {item.personas}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.se_queda_perol ? (
                        <span className="inline-flex items-center rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                          Sí
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-lg bg-slate-700/60 border border-slate-600 px-2.5 py-0.5 text-xs font-semibold text-slate-300">
                          No
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 space-y-1.5">
                      {item.quiere_juegos_mesa && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 text-[11px] font-bold text-purple-200 mr-1.5">
                          <Gamepad2 className="h-3 w-3" />
                          Juegos de mesa
                        </span>
                      )}
                      {item.quiere_escape_room && (
                        <div className="inline-flex flex-col rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-1 text-[11px] text-cyan-200">
                          <span className="font-bold flex items-center gap-1">
                            <KeyRound className="h-3 w-3 text-cyan-300" />
                            Escape · {item.escape_sesion || 'Sin sesión'}
                          </span>
                          <span className="text-[10px] text-cyan-300/80">
                            {item.escape_participantes ?? '?'} jug. · Edad: {item.escape_edad || '—'}
                          </span>
                        </div>
                      )}
                      {!item.quiere_juegos_mesa && !item.quiere_escape_room && (
                        <span className="text-slate-500 italic text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${item.telefono}`}
                          className="inline-flex items-center gap-1 text-slate-200 hover:text-cyan-300"
                        >
                          <Phone className="h-3 w-3" />
                          <span>{item.telefono}</span>
                        </a>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Escribir por WhatsApp"
                          className="inline-flex items-center text-emerald-400 hover:text-emerald-300"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      </div>
                      <a
                        href={`mailto:${item.email}`}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-300"
                      >
                        <Mail className="h-3 w-3" />
                        <span>{item.email}</span>
                      </a>
                    </td>
                    <td className="px-4 py-3 text-slate-300 max-w-xs">
                      {item.juegos_interes || <span className="text-slate-500 italic">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {new Date(item.created_at).toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => eliminarInscripcion(item)}
                        disabled={eliminandoId === item.id}
                        title="Eliminar inscripción"
                        className="inline-flex items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/25 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
