import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  Video
} from 'lucide-react';
import { supabase } from './supabase';
import { EVENTO_ACTUAL_SLUG } from './EventosSection';
import type { InscripcionEvento } from './EventosBackofficePanel';

interface EmpleadoSimple {
  id: string;
  nombre: string;
  apellidos?: string | null;
  activo?: boolean;
}

interface ReservaEscapeRow {
  id: string;
  modalidad: string;
  nombre_contacto: string;
  email_contacto: string;
  telefono_contacto: string;
  fecha_evento: string;
  hora_preferente: string;
  observaciones?: string | null;
  estado: string;
  lugar_celebracion?: string | null;
  tematica?: string | null;
  rango_edad?: string | null;
  personas_por_sesion?: number | null;
  num_sesiones?: number | null;
  nombre_centro_educativo?: string | null;
  curso_edad_alumnos?: string | null;
  total_alumnos_estimado?: number | null;
  empleado_asignado_id?: string | null;
  empleados?: { nombre: string; apellidos?: string | null } | null;
}

interface InscripcionEscapeEvento extends InscripcionEvento {
  empleado_asignado_id?: string | null;
  personal_asignado?: string | null;
}

interface EscapeLabBackofficePanelProps {
  empleados?: EmpleadoSimple[];
  escapeKey?: string;
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

const MODALIDAD_LABELS: Record<string, string> = {
  cafeteria: 'Cafetería',
  evento_privado: 'Evento Privado',
  colegio: 'Colegio / IES'
};

const TEMATICA_LABELS: Record<string, string> = {
  terror: 'Terror y Misterio',
  edad_antigua: 'Edad Antigua',
  contemporaneo: 'Contemporáneo'
};

const ESTADO_BADGES: Record<string, string> = {
  confirmada: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  pagada: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300',
  pendiente: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  cancelada: 'bg-rose-500/15 border-rose-500/40 text-rose-300'
};

const FECHA_EVENTO_PLAN_JUEGO = '2027-01-10';

export default function EscapeLabBackofficePanel({
  empleados = [],
  escapeKey,
  notificar
}: EscapeLabBackofficePanelProps) {
  const [vista, setVista] = useState<'todas' | 'reservas' | 'evento'>('todas');
  const [reservas, setReservas] = useState<ReservaEscapeRow[]>([]);
  const [inscripcionesEvento, setInscripcionesEvento] = useState<InscripcionEscapeEvento[]>([]);
  const [monitoresExternos, setMonitoresExternos] = useState<EmpleadoSimple[]>([]);
  const [cargando, setCargando] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [filtroMonitor, setFiltroMonitor] = useState<string>('todos');
  const [filtroFecha, setFiltroFecha] = useState<string>('');
  const [soloProximas, setSoloProximas] = useState<boolean>(true);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);

  const listaEmpleadosBase = escapeKey ? monitoresExternos : empleados;

  const empleadosActivos = useMemo(
    () => listaEmpleadosBase.filter((e) => e.activo !== false),
    [listaEmpleadosBase]
  );

  const nombreEmpleadoPorId = useMemo(() => {
    const map = new Map<string, string>();
    for (const emp of listaEmpleadosBase) {
      map.set(emp.id, `${emp.nombre} ${emp.apellidos || ''}`.trim());
    }
    return map;
  }, [listaEmpleadosBase]);

  const cargarTodo = async () => {
    setCargando(true);
    try {
      if (escapeKey) {
        const [resMonitores, resReservas, resEvento] = await Promise.all([
          supabase.rpc('escape_lab_listar_monitores', { p_escape_key: escapeKey }),
          supabase.rpc('escape_lab_listar_reservas', { p_escape_key: escapeKey }),
          supabase.rpc('escape_lab_listar_evento_escape', {
            p_slug: EVENTO_ACTUAL_SLUG,
            p_escape_key: escapeKey
          })
        ]);

        if (resMonitores.error) throw resMonitores.error;
        if (resReservas.error) throw resReservas.error;

        setMonitoresExternos((resMonitores.data as EmpleadoSimple[]) || []);
        setReservas((resReservas.data as ReservaEscapeRow[]) || []);

        if (resEvento.error) {
          console.warn('Error cargando inscripciones_eventos:', resEvento.error);
          setInscripcionesEvento([]);
        } else {
          setInscripcionesEvento((resEvento.data as InscripcionEscapeEvento[]) || []);
        }
      } else {
        const [resReservas, resEvento] = await Promise.all([
          supabase
            .from('reservas_escape_room')
            .select('*, empleados(nombre, apellidos)')
            .order('fecha_evento', { ascending: true })
            .order('hora_preferente', { ascending: true }),
          supabase.rpc('listar_inscripciones_evento', {
            p_slug: EVENTO_ACTUAL_SLUG,
            p_admin_key: 'Nexus2026Admin*'
          })
        ]);

        if (resReservas.error) throw resReservas.error;
        setReservas((resReservas.data as ReservaEscapeRow[]) || []);

        if (resEvento.error) {
          console.warn('Error cargando inscripciones_eventos:', resEvento.error);
          setInscripcionesEvento([]);
        } else {
          const soloEscape = ((resEvento.data as InscripcionEscapeEvento[]) || [])
            .filter((row) => row.quiere_escape_room === true)
            .sort((a, b) => (a.escape_sesion || '').localeCompare(b.escape_sesion || ''));
          setInscripcionesEvento(soloEscape);
        }
      }
    } catch (err: any) {
      notificar(err?.message || 'Error al cargar los datos de Escape Lab.', 'error');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, [escapeKey]);

  const asignarMonitorReserva = async (reservaId: string, empId: string) => {
    setGuardandoId(reservaId);
    try {
      if (escapeKey) {
        const { error } = await supabase.rpc('escape_lab_actualizar_reserva', {
          p_id: reservaId,
          p_empleado_id: empId || null,
          p_actualizar_monitor: true,
          p_escape_key: escapeKey
        });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('reservas_escape_room')
          .update({ empleado_asignado_id: empId || null })
          .eq('id', reservaId);
        if (error) throw error;
      }

      const empObj = listaEmpleadosBase.find((e) => e.id === empId);
      setReservas((prev) =>
        prev.map((r) =>
          r.id === reservaId
            ? {
                ...r,
                empleado_asignado_id: empId || null,
                empleados: empObj ? { nombre: empObj.nombre, apellidos: empObj.apellidos } : null
              }
            : r
        )
      );
      notificar(empId ? 'Monitor asignado a la reserva.' : 'Asignación de monitor eliminada.', 'ok');
    } catch (err: any) {
      notificar('No se pudo asignar el monitor: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setGuardandoId(null);
    }
  };

  const cambiarEstadoReserva = async (reservaId: string, nuevoEstado: string) => {
    setGuardandoId(reservaId);
    try {
      if (escapeKey) {
        const { error } = await supabase.rpc('escape_lab_actualizar_reserva', {
          p_id: reservaId,
          p_estado: nuevoEstado,
          p_actualizar_estado: true,
          p_escape_key: escapeKey
        });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('reservas_escape_room')
          .update({ estado: nuevoEstado })
          .eq('id', reservaId);
        if (error) throw error;
      }

      setReservas((prev) =>
        prev.map((r) => (r.id === reservaId ? { ...r, estado: nuevoEstado } : r))
      );
      notificar(`Estado actualizado a "${nuevoEstado}".`, 'ok');
    } catch (err: any) {
      notificar('No se pudo actualizar el estado: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setGuardandoId(null);
    }
  };

  const asignarMonitorEvento = async (inscripcionId: string, empId: string) => {
    setGuardandoId(inscripcionId);
    const nombreEmp = empId ? nombreEmpleadoPorId.get(empId) || null : null;
    try {
      if (escapeKey) {
        const { error } = await supabase.rpc('escape_lab_asignar_monitor_evento', {
          p_id: inscripcionId,
          p_empleado_id: empId || null,
          p_personal_asignado: nombreEmp,
          p_escape_key: escapeKey
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc('asignar_personal_inscripcion_evento', {
          p_id: inscripcionId,
          p_empleado_id: empId || null,
          p_personal_asignado: nombreEmp,
          p_admin_key: 'Nexus2026Admin*'
        });
        if (error) throw error;
      }

      setInscripcionesEvento((prev) =>
        prev.map((item) =>
          item.id === inscripcionId
            ? {
                ...item,
                empleado_asignado_id: empId || null,
                personal_asignado: nombreEmp
              }
            : item
        )
      );
      notificar(
        empId ? `Monitor asignado (${nombreEmp}).` : 'Asignación de monitor eliminada.',
        'ok'
      );
    } catch (err: any) {
      notificar(
        err?.message ||
          'No se pudo asignar el monitor. Ejecuta la migración SQL de Escape Lab en Supabase.',
        'error'
      );
    } finally {
      setGuardandoId(null);
    }
  };

  const hoyISO = new Date().toISOString().slice(0, 10);

  const reservasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return reservas.filter((r) => {
      if (soloProximas && !filtroFecha && r.fecha_evento < hoyISO) return false;
      if (filtroFecha && r.fecha_evento !== filtroFecha) return false;

      if (filtroMonitor === 'sin_asignar' && r.empleado_asignado_id) return false;
      if (filtroMonitor !== 'todos' && filtroMonitor !== 'sin_asignar' && r.empleado_asignado_id !== filtroMonitor) {
        return false;
      }

      if (!q) return true;
      const nombreMonitor = r.empleados
        ? `${r.empleados.nombre} ${r.empleados.apellidos || ''}`
        : '';
      return [
        r.nombre_contacto,
        r.nombre_centro_educativo || '',
        r.telefono_contacto,
        r.email_contacto,
        r.modalidad,
        r.tematica || '',
        r.lugar_celebracion || '',
        r.estado,
        nombreMonitor
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [reservas, busqueda, filtroMonitor, filtroFecha, soloProximas, hoyISO]);

  const eventoFiltrado = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return inscripcionesEvento.filter((item) => {
      if (filtroFecha && filtroFecha !== FECHA_EVENTO_PLAN_JUEGO) return false;

      if (filtroMonitor === 'sin_asignar' && (item.empleado_asignado_id || item.personal_asignado)) {
        return false;
      }
      if (
        filtroMonitor !== 'todos' &&
        filtroMonitor !== 'sin_asignar' &&
        item.empleado_asignado_id !== filtroMonitor
      ) {
        return false;
      }

      if (!q) return true;
      const monitorText =
        item.personal_asignado ||
        (item.empleado_asignado_id ? nombreEmpleadoPorId.get(item.empleado_asignado_id) || '' : '');
      return [
        item.nombre,
        item.telefono,
        item.email,
        item.escape_sesion || '',
        item.escape_edad || '',
        monitorText
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [inscripcionesEvento, busqueda, filtroMonitor, filtroFecha, nombreEmpleadoPorId]);

  const kpis = useMemo(() => {
    const reservasPendientesMonitor = reservasFiltradas.filter((r) => !r.empleado_asignado_id).length;
    const eventoPendientesMonitor = eventoFiltrado.filter(
      (i) => !i.empleado_asignado_id && !i.personal_asignado
    ).length;
    const totalJugadoresEvento = inscripcionesEvento.reduce(
      (acc, i) => acc + Number(i.escape_participantes || 0),
      0
    );
    return {
      totalReservas: reservasFiltradas.length,
      totalEventoGrupos: inscripcionesEvento.length,
      totalJugadoresEvento,
      sinMonitor: reservasPendientesMonitor + eventoPendientesMonitor
    };
  }, [reservasFiltradas, eventoFiltrado, inscripcionesEvento]);

  const formatWhatsApp = (tel: string) => {
    const limpio = String(tel || '').replace(/\D+/g, '');
    return limpio.startsWith('34') ? `https://wa.me/${limpio}` : `https://wa.me/34${limpio}`;
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-red-400" />
            <span>ESCAPE LAB · Gestión de Escape Rooms y Reservas</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Control centralizado de reservas directas, sesiones del evento 10 de enero y asignación de monitores.
          </p>
        </div>

        <button
          type="button"
          onClick={cargarTodo}
          disabled={cargando}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-4 py-2 text-xs font-bold text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Tarjetas KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-300">
            <CalendarDays className="h-4 w-4" />
            <span>Reservas Escape Room</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{kpis.totalReservas}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            {soloProximas && !filtroFecha ? 'Próximas fechas' : 'Según filtros'}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <KeyRound className="h-4 w-4" />
            <span>Evento 10 Ene (¡Plan de Juego!)</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">
            {kpis.totalEventoGrupos}{' '}
            <span className="text-sm font-bold text-slate-300">/ 10 sesiones</span>
          </p>
          <p className="text-xs text-amber-200/80 mt-0.5">
            {kpis.totalJugadoresEvento} participantes apuntados
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            kpis.sinMonitor > 0
              ? 'border-amber-500/40 bg-amber-500/15'
              : 'border-emerald-500/30 bg-emerald-500/10'
          }`}
        >
          <div
            className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
              kpis.sinMonitor > 0 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {kpis.sinMonitor > 0 ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>Sin monitor asignado</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{kpis.sinMonitor}</p>
          <p className="text-xs text-slate-400 mt-0.5">
            {kpis.sinMonitor > 0 ? 'Pendientes de cobertura' : 'Todas las sesiones cubiertas'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <UserCheck className="h-4 w-4" />
            <span>Monitores activos</span>
          </div>
          <p className="mt-2 text-3xl font-black text-white">{empleadosActivos.length}</p>
          <p className="text-xs text-slate-400 mt-0.5">Equipo disponible en plantilla</p>
        </div>
      </div>

      {/* Pestañas de vista + Filtros */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setVista('todas')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                vista === 'todas'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              Vista Completa
            </button>
            <button
              type="button"
              onClick={() => setVista('reservas')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                vista === 'reservas'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              Reservas Escape Room ({reservasFiltradas.length})
            </button>
            <button
              type="button"
              onClick={() => setVista('evento')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                vista === 'evento'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              Evento 10 Ene ({eventoFiltrado.length})
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={soloProximas}
              onChange={(e) => setSoloProximas(e.target.checked)}
              className="accent-indigo-500 h-4 w-4 rounded"
            />
            <span>Ocultar reservas pasadas</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente, centro, teléfono, sesión, monitor..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <select
            value={filtroMonitor}
            onChange={(e) => setFiltroMonitor(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-white focus:border-indigo-400 focus:outline-none cursor-pointer"
          >
            <option value="todos">Todos los monitores</option>
            <option value="sin_asignar">⚠️ Solo sin monitor asignado</option>
            {empleadosActivos.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.nombre} {emp.apellidos || ''}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={filtroFecha}
              onChange={(e) => setFiltroFecha(e.target.value)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white focus:border-indigo-400 focus:outline-none"
            />
            {filtroFecha && (
              <button
                type="button"
                onClick={() => setFiltroFecha('')}
                className="px-2.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* BLOQUE 1: RESERVAS DEL SISTEMA ESCAPE ROOM */}
      {(vista === 'todas' || vista === 'reservas') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-red-400" />
              <span>Reservas del Sistema Escape Room ({reservasFiltradas.length})</span>
            </h3>
          </div>

          {cargando ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              Cargando reservas de Escape Room...
            </div>
          ) : reservasFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No hay reservas que coincidan con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Fecha y Hora</th>
                    <th className="px-4 py-3">Cliente / Centro</th>
                    <th className="px-4 py-3">Modalidad / Temática</th>
                    <th className="px-4 py-3">Participantes</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Monitor Asignado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {reservasFiltradas.map((r) => {
                    const participantes =
                      r.modalidad === 'colegio'
                        ? r.total_alumnos_estimado || '—'
                        : r.personas_por_sesion || '—';

                    return (
                      <tr key={r.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-bold text-white">
                            {new Date(r.fecha_evento + 'T00:00:00').toLocaleDateString('es-ES', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric'
                            })}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span>
                              {r.hora_preferente} ({r.num_sesiones || 1} ses.)
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-bold text-white">
                            {r.nombre_contacto}
                          </div>
                          {r.nombre_centro_educativo && (
                            <div className="text-[11px] text-amber-300 font-semibold">
                              {r.nombre_centro_educativo}{' '}
                              {r.curso_edad_alumnos ? `(${r.curso_edad_alumnos})` : ''}
                            </div>
                          )}
                          {r.lugar_celebracion && (
                            <a
                              href={`https://maps.google.com/?q=${encodeURIComponent(r.lugar_celebracion)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300 mt-0.5"
                            >
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[200px]">{r.lugar_celebracion}</span>
                            </a>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-flex items-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[11px] font-bold text-indigo-300">
                            {MODALIDAD_LABELS[r.modalidad] || r.modalidad}
                          </span>
                          {r.tematica && (
                            <div className="text-[11px] text-slate-300 mt-1">
                              {TEMATICA_LABELS[r.tematica] || r.tematica}
                              {r.rango_edad ? ` · ${r.rango_edad === 'ninos' ? 'Infantil' : 'Adultos'}` : ''}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-0.5 font-bold text-white">
                            <Users className="h-3 w-3 text-slate-400" />
                            {participantes}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <select
                            value={r.estado || 'confirmada'}
                            disabled={guardandoId === r.id}
                            onChange={(e) => cambiarEstadoReserva(r.id, e.target.value)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold uppercase cursor-pointer focus:outline-none ${
                              ESTADO_BADGES[r.estado] ||
                              'bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            <option value="confirmada">Confirmada</option>
                            <option value="pendiente">Pendiente</option>
                            <option value="pagada">Pagada</option>
                            <option value="cancelada">Cancelada</option>
                          </select>
                        </td>

                        <td className="px-4 py-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:${r.telefono_contacto}`}
                              className="inline-flex items-center gap-1 text-slate-200 hover:text-cyan-300 font-semibold"
                            >
                              <Phone className="h-3 w-3" />
                              <span>{r.telefono_contacto}</span>
                            </a>
                            <a
                              href={formatWhatsApp(r.telefono_contacto)}
                              target="_blank"
                              rel="noreferrer"
                              title="WhatsApp"
                              className="text-emerald-400 hover:text-emerald-300"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          </div>
                          <a
                            href={`mailto:${r.email_contacto}`}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300"
                          >
                            <Mail className="h-3 w-3" />
                            <span>{r.email_contacto}</span>
                          </a>
                        </td>

                        <td className="px-4 py-3 min-w-[190px]">
                          <select
                            value={r.empleado_asignado_id || ''}
                            disabled={guardandoId === r.id}
                            onChange={(e) => asignarMonitorReserva(r.id, e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer focus:border-indigo-400 focus:outline-none"
                          >
                            <option value="">-- Sin asignar --</option>
                            {empleadosActivos.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.nombre} {emp.apellidos || ''}
                              </option>
                            ))}
                          </select>
                          {!r.empleado_asignado_id && (
                            <span className="text-[10px] text-amber-400 font-semibold block mt-1">
                              ⚠️ Pendiente de monitor
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* BLOQUE 2: APUNTADOS AL ESCAPE ROOM DEL EVENTO (¡PLAN DE JUEGO! - 10 ENE) */}
      {(vista === 'todas' || vista === 'evento') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-400" />
              <span>
                Evento 10 de Enero · ¡Plan de Juego! (Sesiones Escape Room: {eventoFiltrado.length})
              </span>
            </h3>
            <span className="text-xs text-slate-400">
              Inscripciones de <code className="text-amber-300">inscripciones_eventos</code> con Escape Room
            </span>
          </div>

          {cargando ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              Cargando sesiones del evento...
            </div>
          ) : eventoFiltrado.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
              No hay inscripciones de Escape Room para el evento 10 de enero con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Sesión Elegida</th>
                    <th className="px-4 py-3">Responsable / Grupo</th>
                    <th className="px-4 py-3">Participantes</th>
                    <th className="px-4 py-3">Edad</th>
                    <th className="px-4 py-3">Grabación</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Monitor Asignado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {eventoFiltrado.map((item) => {
                    const monitorActual =
                      item.personal_asignado ||
                      (item.empleado_asignado_id
                        ? nombreEmpleadoPorId.get(item.empleado_asignado_id) || ''
                        : '');

                    return (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 font-mono font-bold text-amber-300">
                            <Clock className="h-3.5 w-3.5" />
                            {item.escape_sesion || 'Sin sesión'}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-bold text-white">{item.nombre}</div>
                          <div className="text-[11px] text-slate-400">
                            Inscrito:{' '}
                            {new Date(item.created_at).toLocaleDateString('es-ES', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 font-bold text-cyan-300">
                            <Users className="h-3 w-3" />
                            {item.escape_participantes ?? '?'} jug.
                          </span>
                        </td>

                        <td className="px-4 py-3 font-semibold text-slate-200">
                          {item.escape_edad || '—'}
                        </td>

                        <td className="px-4 py-3">
                          {item.acepta_grabacion ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                              <Video className="h-3 w-3" />
                              Sí (Aceptado)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                              No
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 space-y-1">
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:${item.telefono}`}
                              className="inline-flex items-center gap-1 text-slate-200 hover:text-cyan-300 font-semibold"
                            >
                              <Phone className="h-3 w-3" />
                              <span>{item.telefono}</span>
                            </a>
                            <a
                              href={formatWhatsApp(item.telefono)}
                              target="_blank"
                              rel="noreferrer"
                              title="WhatsApp"
                              className="text-emerald-400 hover:text-emerald-300"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          </div>
                          <a
                            href={`mailto:${item.email}`}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300"
                          >
                            <Mail className="h-3 w-3" />
                            <span>{item.email}</span>
                          </a>
                        </td>

                        <td className="px-4 py-3 min-w-[190px]">
                          <select
                            value={item.empleado_asignado_id || ''}
                            disabled={guardandoId === item.id}
                            onChange={(e) => asignarMonitorEvento(item.id, e.target.value)}
                            className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer focus:border-indigo-400 focus:outline-none"
                          >
                            <option value="">-- Sin asignar --</option>
                            {empleadosActivos.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.nombre} {emp.apellidos || ''}
                              </option>
                            ))}
                          </select>
                          {!monitorActual ? (
                            <span className="text-[10px] text-amber-400 font-semibold block mt-1">
                              ⚠️ Pendiente de monitor
                            </span>
                          ) : (
                            <span className="text-[10px] text-emerald-400 font-semibold block mt-1">
                              ✓ Cubierto por {monitorActual}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
