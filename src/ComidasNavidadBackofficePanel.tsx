// src/ComidasNavidadBackofficePanel.tsx
import { useState, useEffect, useMemo } from 'react';
import {
  RefreshCw,
  Search,
  MessageCircle,
  Phone,
  Mail,
  Building2,
  Users,
  CalendarDays,
  Clock,
  Save,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { supabase } from './supabase';

export type EstadoReservaNavidad = 'Pendiente' | 'Confirmada' | 'Rechazada' | 'Completada';

export interface ReservaNavidadEmpresa {
  id: string;
  created_at: string;
  updated_at: string;
  fecha_evento: string;
  hora_evento: string;
  num_personas: number;
  menu_elegido: 'menu_29' | 'menu_32';
  precio_por_persona: number;
  nombre_contacto: string;
  empresa: string;
  telefono: string;
  email: string;
  observaciones: string;
  requiere_ampliacion_aforo: boolean;
  estado: EstadoReservaNavidad;
  notas_internas: string;
}

interface ComidasNavidadBackofficePanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

const ESTADOS_DISPONIBLES: EstadoReservaNavidad[] = [
  'Pendiente',
  'Confirmada',
  'Rechazada',
  'Completada'
];

function badgeEstadoClasses(estado: EstadoReservaNavidad): string {
  switch (estado) {
    case 'Confirmada':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'Rechazada':
      return 'bg-red-500/20 text-red-300 border-red-500/40';
    case 'Completada':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    default:
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }
}

function formatWhatsAppHref(telefono: string, nombre: string, fecha: string, hora: string): string {
  const digits = String(telefono || '').replace(/\D/g, '');
  const full = digits.startsWith('34') ? digits : `34${digits}`;
  const msg = encodeURIComponent(
    `Hola ${nombre}, te escribimos desde Café Bar Nexus respecto a tu solicitud de Comida de Empresa / Navidad para el ${fecha} a las ${hora}.`
  );
  return `https://wa.me/${full}?text=${msg}`;
}

export default function ComidasNavidadBackofficePanel({
  notificar
}: ComidasNavidadBackofficePanelProps) {
  const [solicitudes, setSolicitudes] = useState<ReservaNavidadEmpresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroEstado, setFiltroEstado] = useState<'TODAS' | EstadoReservaNavidad>('TODAS');
  const [busqueda, setBusqueda] = useState('');
  const [notasEditadas, setNotasEditadas] = useState<Record<string, string>>({});
  const [guardandoId, setGuardandoId] = useState<string | null>(null);

  const cargarSolicitudes = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('reservas_navidad_empresa')
        .select('*')
        .order('fecha_evento', { ascending: true })
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      const lista = (data || []) as ReservaNavidadEmpresa[];
      setSolicitudes(lista);

      const mapaNotas: Record<string, string> = {};
      for (const item of lista) {
        mapaNotas[item.id] = item.notas_internas || '';
      }
      setNotasEditadas(mapaNotas);
    } catch (err: any) {
      notificar(
        `Error al cargar solicitudes de Comidas de Navidad: ${err?.message || 'Revisa la tabla en Supabase'}`,
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarSolicitudes();

    const channel = supabase
      .channel('backoffice-navidad-empresa')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservas_navidad_empresa' },
        () => {
          cargarSolicitudes();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const cambiarEstado = async (id: string, nuevoEstado: EstadoReservaNavidad) => {
    try {
      setGuardandoId(id);
      const { error } = await supabase
        .from('reservas_navidad_empresa')
        .update({ estado: nuevoEstado, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;

      setSolicitudes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, estado: nuevoEstado } : s))
      );
      notificar(`Estado actualizado a "${nuevoEstado}".`, 'ok');
    } catch (err: any) {
      notificar(`No se pudo actualizar el estado: ${err?.message || 'Error'}`, 'error');
    } finally {
      setGuardandoId(null);
    }
  };

  const guardarNotasInternas = async (id: string) => {
    try {
      setGuardandoId(id);
      const notas = notasEditadas[id] ?? '';
      const { error } = await supabase
        .from('reservas_navidad_empresa')
        .update({ notas_internas: notas, updated_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;

      setSolicitudes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, notas_internas: notas } : s))
      );
      notificar('Notas internas guardadas correctamente.', 'ok');
    } catch (err: any) {
      notificar(`Error al guardar notas internas: ${err?.message || 'Error'}`, 'error');
    } finally {
      setGuardandoId(null);
    }
  };

  const resumen = useMemo(() => {
    const pendientes = solicitudes.filter((s) => s.estado === 'Pendiente').length;
    const confirmadas = solicitudes.filter((s) => s.estado === 'Confirmada');
    const personasConfirmadas = confirmadas.reduce((acc, s) => acc + Number(s.num_personas || 0), 0);
    return {
      total: solicitudes.length,
      pendientes,
      confirmadas: confirmadas.length,
      personasConfirmadas
    };
  }, [solicitudes]);

  const solicitudesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return solicitudes.filter((s) => {
      if (filtroEstado !== 'TODAS' && s.estado !== filtroEstado) return false;
      if (!q) return true;
      return (
        s.nombre_contacto.toLowerCase().includes(q) ||
        (s.empresa || '').toLowerCase().includes(q) ||
        s.telefono.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.observaciones || '').toLowerCase().includes(q)
      );
    });
  }, [solicitudes, filtroEstado, busqueda]);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-xs font-black uppercase tracking-wider mb-1">
            <Sparkles className="h-4 w-4" />
            <span>Gestión de Eventos · Café Bar Nexus</span>
          </div>
          <h2 className="text-xl font-black text-white">Comidas de Empresa y Navidad</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Solicitudes recibidas desde la web. Todas entran en estado Pendiente hasta confirmación por WhatsApp o teléfono.
          </p>
        </div>

        <button
          type="button"
          onClick={cargarSolicitudes}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-2.5 text-xs font-bold text-white cursor-pointer transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total solicitudes</div>
          <div className="text-2xl font-black text-white mt-1">{resumen.total}</div>
        </div>
        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Pendientes</div>
          <div className="text-2xl font-black text-amber-300 mt-1">{resumen.pendientes}</div>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">Confirmadas</div>
          <div className="text-2xl font-black text-emerald-300 mt-1">{resumen.confirmadas}</div>
        </div>
        <div className="rounded-2xl border border-sky-500/30 bg-sky-950/20 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">Plazas confirmadas</div>
          <div className="text-2xl font-black text-sky-300 mt-1">{resumen.personasConfirmadas}</div>
        </div>
      </div>

      {/* Filtros y Búsqueda */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['TODAS', ...ESTADOS_DISPONIBLES] as const).map((est) => (
            <button
              key={est}
              type="button"
              onClick={() => setFiltroEstado(est)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === est
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {est === 'TODAS' ? 'Todas' : est}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar nombre, empresa, teléfono..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Listado de solicitudes */}
      {loading && solicitudes.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          Cargando solicitudes...
        </div>
      ) : solicitudesFiltradas.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          No hay solicitudes que coincidan con el filtro seleccionado.
        </div>
      ) : (
        <div className="space-y-4">
          {solicitudesFiltradas.map((s) => {
            const esMenu32 = s.menu_elegido === 'menu_32';
            const menuNombre = esMenu32 ? 'Menú Especial · 32 €' : 'Menú Especial · 29 €';
            const totalEstimado = Number(s.num_personas) * Number(s.precio_por_persona || (esMenu32 ? 32 : 29));
            const notasActuales = notasEditadas[s.id] ?? '';
            const notasCambiadas = notasActuales !== (s.notas_internas || '');

            return (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4 shadow-lg"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black border ${badgeEstadoClasses(
                          s.estado
                        )}`}
                      >
                        {s.estado}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                        {menuNombre} · Estimado {totalEstimado.toFixed(0)} €
                      </span>
                      {(s.requiere_ampliacion_aforo || s.num_personas > 50) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 border border-orange-500/40 px-2.5 py-0.5 text-[11px] font-bold text-orange-300">
                          <AlertTriangle className="h-3 w-3" />
                          Supera 50 plazas (consultar aforo)
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-black text-white flex flex-wrap items-center gap-2">
                      <span>{s.nombre_contacto}</span>
                      {s.empresa && (
                        <span className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1 bg-slate-800 px-2.5 py-0.5 rounded-lg">
                          <Building2 className="h-3 w-3 text-slate-400" />
                          {s.empresa}
                        </span>
                      )}
                    </h3>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 pt-1">
                      <span className="inline-flex items-center gap-1.5 font-bold text-white">
                        <CalendarDays className="h-3.5 w-3.5 text-amber-400" />
                        {s.fecha_evento}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-white">
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                        {s.hora_evento}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-white">
                        <Users className="h-3.5 w-3.5 text-amber-400" />
                        {s.num_personas} personas
                      </span>
                      <span className="text-slate-400">
                        Enviada: {new Date(s.created_at).toLocaleString('es-ES')}
                      </span>
                    </div>
                  </div>

                  {/* Controles de estado y contacto */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={formatWhatsAppHref(s.telefono, s.nombre_contacto, s.fecha_evento, s.hora_evento)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`tel:${s.telefono}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{s.telefono}</span>
                    </a>
                    <a
                      href={`mailto:${s.email}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{s.email}</span>
                    </a>
                  </div>
                </div>

                {/* Observaciones del cliente */}
                {s.observaciones && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
                    <span className="font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Observaciones del cliente:
                    </span>
                    <p className="whitespace-pre-wrap">{s.observaciones}</p>
                  </div>
                )}

                {/* Cambio de estado y Notas internas */}
                <div className="grid gap-4 lg:grid-cols-12 items-end">
                  <div className="lg:col-span-4">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Estado de la solicitud
                    </label>
                    <select
                      value={s.estado}
                      disabled={guardandoId === s.id}
                      onChange={(e) => cambiarEstado(s.id, e.target.value as EstadoReservaNavidad)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                    >
                      {ESTADOS_DISPONIBLES.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-6">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Notas internas (equipo Nexus)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Confirmado por WhatsApp el 12/12, piden 4 platos de pescado..."
                      value={notasActuales}
                      onChange={(e) =>
                        setNotasEditadas((prev) => ({ ...prev, [s.id]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <button
                      type="button"
                      disabled={guardandoId === s.id || !notasCambiadas}
                      onClick={() => guardarNotasInternas(s.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Guardar nota</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
