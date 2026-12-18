// src/MesasReservasPanel.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';
import {
  Sun,
  Home,
  Plus,
  Minus,
  Trash2,
  Edit2,
  RefreshCw,
  X,
  Globe,
  Clock,
  Save,
  CheckCircle2,
  UserCheck,
  LogOut,
  XCircle,
  UtensilsCrossed,
  ArrowLeftRight
} from 'lucide-react';
import CambiarMesaModal from './CambiarMesaModal';
import { cambiarMesaReservaMesa } from './reservasMesaService';
import {
  type MesaLocal,
  type ReservaMesa,
  type ConfiguracionLocal,
  etiquetaZona,
  extraerNumeroMesa,
  normalizarZona,
  obtenerFechaHoyISO,
  obtenerHoraActualHHMM,
  generarUuidV4
} from './reservasMenuTypes';

interface MesasReservasPanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
  onVolver?: () => void;
}

const TRAMOS_HORARIOS = [
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00'
];

export default function MesasReservasPanel({ notificar, onVolver }: MesasReservasPanelProps) {
  const [mesas, setMesas] = useState<MesaLocal[]>([]);
  const [reservas, setReservas] = useState<ReservaMesa[]>([]);
  const [configLocal, setConfigLocal] = useState<ConfiguracionLocal>({
    id: 1,
    cocina_abierta: true,
    reservas_web_activas: true,
    hora_corte_reservas_hoy: '13:30',
    hora_apertura_reservas: '09:00'
  });
  const [loading, setLoading] = useState(true);
  const [guardandoConfig, setGuardandoConfig] = useState(false);

  const hoyISO = useMemo(() => obtenerFechaHoyISO(), []);
  const [fechaFiltro, setFechaFiltro] = useState<string>(hoyISO);
  const [zonaFiltro, setZonaFiltro] = useState<'todas' | 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores'>('todas');
  const [busquedaCliente, setBusquedaCliente] = useState<string>('');

  // Formulario rápido para camarero/backoffice
  const [camareroFecha, setCamareroFecha] = useState<string>(hoyISO);
  const [camareroHora, setCamareroHora] = useState<string>('14:00');
  const [camareroZona, setCamareroZona] = useState<'interior' | 'terraza_fumadores' | 'terraza_no_fumadores'>('interior');
  const [camareroMesaId, setCamareroMesaId] = useState<string>('');
  const [camareroMesaAdicionalId, setCamareroMesaAdicionalId] = useState<string>('');
  const [camareroComensales, setCamareroComensales] = useState<number>(2);
  const [camareroNombre, setCamareroNombre] = useState<string>('');
  const [camareroTelefono, setCamareroTelefono] = useState<string>('');
  const [camareroNotas, setCamareroNotas] = useState<string>('');
  const [guardandoReserva, setGuardandoReserva] = useState<boolean>(false);

  // Modal para editar mesa individual
  const [mesaAEditar, setMesaAEditar] = useState<MesaLocal | null>(null);
  // Modal para cambiar mesa de una reserva
  const [reservaACambiarMesa, setReservaACambiarMesa] = useState<ReservaMesa | null>(null);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [resMesas, resReservas, resConfig] = await Promise.all([
        supabase
          .from('mesas_local')
          .select('id, nombre, capacidad, activa, zona')
          .order('zona', { ascending: true })
          .order('id', { ascending: true }),
        supabase
          .from('reservas_mesas')
          .select('id, fecha, hora, mesa_id, mesa_adicional_id, nombre_cliente, telefono, comensales, origen, tipo_servicio, menus_reservados, grupo_reserva_id, notas, estado, zona, created_at')
          .order('fecha', { ascending: true })
          .order('hora', { ascending: true }),
        supabase
          .from('configuracion_local')
          .select('id, cocina_abierta, reservas_web_activas, hora_corte_reservas_hoy, hora_apertura_reservas')
          .eq('id', 1)
          .maybeSingle()
      ]);

      if (resMesas.error) {
        console.error('Error cargando mesas_local:', resMesas.error);
      } else if (resMesas.data) {
        setMesas(resMesas.data as MesaLocal[]);
      }

      if (resReservas.error) {
        console.error('Error cargando reservas_mesas:', resReservas.error);
      } else if (resReservas.data) {
        setReservas(resReservas.data as ReservaMesa[]);
      }

      if (!resConfig.error && resConfig.data) {
        setConfigLocal({
          id: 1,
          cocina_abierta: resConfig.data.cocina_abierta !== false,
          reservas_web_activas: resConfig.data.reservas_web_activas !== false,
          hora_corte_reservas_hoy: String(resConfig.data.hora_corte_reservas_hoy || '13:30').slice(0, 5),
          hora_apertura_reservas: String(resConfig.data.hora_apertura_reservas || '09:00').slice(0, 5)
        });
      }
    } catch (err: any) {
      console.error('Excepción cargando mesas y reservas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();

    const channel = supabase
      .channel('realtime-mesas-reservas-panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas_local' }, () => {
        cargarDatos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservas_mesas' }, () => {
        cargarDatos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_local' }, () => {
        cargarDatos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const guardarConfiguracionWeb = async (
    override?: Partial<ConfiguracionLocal>
  ) => {
    setGuardandoConfig(true);
    try {
      const payload = {
        id: 1,
        cocina_abierta: override?.cocina_abierta ?? configLocal.cocina_abierta,
        reservas_web_activas: override?.reservas_web_activas ?? configLocal.reservas_web_activas,
        hora_corte_reservas_hoy: override?.hora_corte_reservas_hoy ?? configLocal.hora_corte_reservas_hoy,
        hora_apertura_reservas: override?.hora_apertura_reservas ?? configLocal.hora_apertura_reservas
      };

      const { error } = await supabase
        .from('configuracion_local')
        .upsert([payload], { onConflict: 'id' });

      if (error) throw error;
      setConfigLocal(payload);
      notificar('Configuración de reservas web guardada correctamente.', 'ok');
    } catch (err: any) {
      notificar('Error guardando configuración local: ' + err.message, 'error');
    } finally {
      setGuardandoConfig(false);
    }
  };

  // Mesas separadas por zona (Salón, Terraza Fumadores y Terraza No Fumadores)
  const mesasSalon = useMemo(
    () =>
      mesas
        .filter((m) => normalizarZona(m.zona) === 'interior')
        .sort((a, b) => extraerNumeroMesa(a.nombre) - extraerNumeroMesa(b.nombre)),
    [mesas]
  );
  const mesasTerrazaFumadores = useMemo(
    () =>
      mesas
        .filter((m) => normalizarZona(m.zona) === 'terraza_fumadores')
        .sort((a, b) => extraerNumeroMesa(a.nombre) - extraerNumeroMesa(b.nombre)),
    [mesas]
  );
  const mesasTerrazaNoFumadores = useMemo(
    () =>
      mesas
        .filter((m) => normalizarZona(m.zona) === 'terraza_no_fumadores')
        .sort((a, b) => extraerNumeroMesa(a.nombre) - extraerNumeroMesa(b.nombre)),
    [mesas]
  );

  const salonAbierto = useMemo(() => mesasSalon.some((m) => m.activa), [mesasSalon]);
  const terrazaFumadoresAbierta = useMemo(
    () => mesasTerrazaFumadores.some((m) => m.activa),
    [mesasTerrazaFumadores]
  );
  const terrazaNoFumadoresAbierta = useMemo(
    () => mesasTerrazaNoFumadores.some((m) => m.activa),
    [mesasTerrazaNoFumadores]
  );

  const obtenerMesasDeZona = (zona: 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores') =>
    zona === 'interior'
      ? mesasSalon
      : zona === 'terraza_fumadores'
      ? mesasTerrazaFumadores
      : mesasTerrazaNoFumadores;

  const toggleZonaGlobal = async (
    zona: 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores',
    nuevoEstado: boolean
  ) => {
    try {
      const idsZona = obtenerMesasDeZona(zona).map((m) => m.id);
      if (idsZona.length === 0) return;

      const { error } = await supabase
        .from('mesas_local')
        .update({ activa: nuevoEstado })
        .in('id', idsZona);

      if (error) throw error;
      const etiqueta =
        zona === 'interior'
          ? '🏠 Salón'
          : zona === 'terraza_fumadores'
          ? '🚬 Terraza Fumadores'
          : '☀️ Terraza No Fumadores';
      notificar(
        `${etiqueta} ${nuevoEstado ? 'abierta' : 'cerrada'} correctamente.`,
        'ok'
      );
      await cargarDatos();
    } catch (err: any) {
      notificar('Error al cambiar estado de zona: ' + err.message, 'error');
    }
  };

  const ajustarCantidadMesasZona = async (
    zona: 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores',
    incremento: number
  ) => {
    const mesasDeZona = obtenerMesasDeZona(zona);
    const totalActual = mesasDeZona.length;
    if (totalActual + incremento < 0) return;

    try {
      if (incremento > 0) {
        const prefijo =
          zona === 'interior'
            ? 'Mesa'
            : zona === 'terraza_fumadores'
            ? 'Terraza Fumadores'
            : 'Terraza No Fumadores';
        const maxNum = mesasDeZona.reduce(
          (acc, m) => Math.max(acc, extraerNumeroMesa(m.nombre)),
          0
        );
        const siguiente = maxNum + 1;
        const nombreNuevo = `${prefijo} ${siguiente}`;

        const { error } = await supabase.from('mesas_local').insert([
          {
            nombre: nombreNuevo,
            zona,
            capacidad: 4,
            activa: true
          }
        ]);
        if (error) throw error;
        notificar(`${nombreNuevo} añadida a ${etiquetaZona(zona)}.`, 'ok');
      } else if (incremento < 0 && totalActual > 0) {
        const ultimaMesa = mesasDeZona[mesasDeZona.length - 1];
        const { error } = await supabase.from('mesas_local').delete().eq('id', ultimaMesa.id);
        if (error) throw error;
        notificar(`${ultimaMesa.nombre} eliminada de ${etiquetaZona(zona)}.`, 'info');
      }
      await cargarDatos();
    } catch (err: any) {
      notificar('Error ajustando mesas: ' + err.message, 'error');
    }
  };

  // Mapa de ocupación por fecha seleccionada (considera tanto mesa_id como mesa_adicional_id)
  const reservasActivasFecha = useMemo(() => {
    return reservas.filter(
      (r) =>
        r.fecha === fechaFiltro &&
        (r.estado === 'confirmada' || r.estado === 'sentada') &&
        r.tipo_servicio !== 'llevar'
    );
  }, [reservas, fechaFiltro]);

  const mapaOcupacionPorMesaId = useMemo(() => {
    const map = new Map<string, ReservaMesa>();
    reservasActivasFecha.forEach((r) => {
      if (r.mesa_id) map.set(String(r.mesa_id), r);
      if (r.mesa_adicional_id) map.set(String(r.mesa_adicional_id), r);
    });
    return map;
  }, [reservasActivasFecha]);

  // Mesas libres para formulario rápido camarero
  const mesasLibresParaCamarero = useMemo(() => {
    const ocupadas = new Set<string>();
    reservas
      .filter(
        (r) =>
          r.fecha === camareroFecha &&
          (r.estado === 'confirmada' || r.estado === 'sentada') &&
          r.tipo_servicio !== 'llevar'
      )
      .forEach((r) => {
        if (r.mesa_id) ocupadas.add(String(r.mesa_id));
        if (r.mesa_adicional_id) ocupadas.add(String(r.mesa_adicional_id));
      });

    return mesas.filter(
      (m) => m.activa && normalizarZona(m.zona) === camareroZona && !ocupadas.has(String(m.id))
    );
  }, [mesas, reservas, camareroFecha, camareroZona]);

  const handleCrearReservaCamarero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!camareroNombre.trim() || !camareroTelefono.trim() || guardandoReserva) return;

    setGuardandoReserva(true);
    try {
      let mesaAsignadaId: string | null = camareroMesaId || null;
      if (!mesaAsignadaId && mesasLibresParaCamarero.length > 0) {
        mesaAsignadaId = String(mesasLibresParaCamarero[0].id);
      }

      let mesaAdicionalId: string | null = null;
      let grupoId: string | null = null;
      if (camareroComensales > 4) {
        if (camareroMesaAdicionalId && camareroMesaAdicionalId !== mesaAsignadaId) {
          mesaAdicionalId = camareroMesaAdicionalId;
        } else {
          const segundaLibre = mesasLibresParaCamarero.find(
            (m) => String(m.id) !== String(mesaAsignadaId)
          );
          if (segundaLibre) mesaAdicionalId = String(segundaLibre.id);
        }
        grupoId = generarUuidV4();
      }

      const mesaIdFinal = mesaAsignadaId && String(mesaAsignadaId).trim() ? mesaAsignadaId : null;
      const mesaAdicFinal = mesaAdicionalId && String(mesaAdicionalId).trim() ? mesaAdicionalId : null;

      const payload = {
        fecha: camareroFecha,
        hora: camareroHora,
        zona: normalizarZona(camareroZona),
        mesa_id: mesaIdFinal,
        mesa_adicional_id: mesaAdicFinal,
        comensales: camareroComensales,
        nombre_cliente: camareroNombre.trim(),
        telefono: camareroTelefono.trim(),
        origen: 'camarero',
        tipo_servicio: 'local',
        grupo_reserva_id: grupoId,
        notas: camareroNotas.trim() || null,
        estado: 'confirmada'
      };

      const { error } = await supabase.from('reservas_mesas').insert([payload]);
      if (error) throw error;

      notificar(
        `Reserva confirmada para ${payload.nombre_cliente} (${payload.comensales} pers) a las ${payload.hora}.`,
        'ok'
      );

      setCamareroNombre('');
      setCamareroTelefono('');
      setCamareroNotas('');
      setCamareroMesaId('');
      setCamareroMesaAdicionalId('');
      await cargarDatos();
    } catch (err: any) {
      notificar('Error creando reserva: ' + err.message, 'error');
    } finally {
      setGuardandoReserva(false);
    }
  };

  const cambiarEstadoReserva = async (
    reservaId: string,
    nuevoEstado: 'confirmada' | 'sentada' | 'finalizada' | 'cancelada'
  ) => {
    try {
      const { error } = await supabase
        .from('reservas_mesas')
        .update({ estado: nuevoEstado })
        .eq('id', reservaId);
      if (error) throw error;
      const etiquetas: Record<string, string> = {
        sentada: 'Cliente marcado como sentado',
        finalizada: 'Mesa liberada / reserva finalizada',
        cancelada: 'Reserva cancelada',
        confirmada: 'Reserva reactivada'
      };
      notificar(etiquetas[nuevoEstado] || `Reserva: ${nuevoEstado}`, 'info');
      await cargarDatos();
    } catch (err: any) {
      notificar('Error al actualizar reserva: ' + err.message, 'error');
    }
  };

  const handleGuardarMesaEditada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mesaAEditar) return;

    try {
      const { error } = await supabase
        .from('mesas_local')
        .update({
          nombre: mesaAEditar.nombre.trim(),
          zona: normalizarZona(mesaAEditar.zona),
          capacidad: Math.max(1, Number(mesaAEditar.capacidad || 4)),
          activa: Boolean(mesaAEditar.activa)
        })
        .eq('id', mesaAEditar.id);

      if (error) throw error;
      notificar(`${mesaAEditar.nombre} actualizada correctamente.`, 'ok');
      setMesaAEditar(null);
      await cargarDatos();
    } catch (err: any) {
      notificar('Error al actualizar mesa: ' + err.message, 'error');
    }
  };

  const handleEliminarMesa = async (mesa: MesaLocal) => {
    const ok = window.confirm(
      `¿Eliminar definitivamente "${mesa.nombre}" (${etiquetaZona(mesa.zona)})?`
    );
    if (!ok) return;

    try {
      const { error } = await supabase.from('mesas_local').delete().eq('id', mesa.id);
      if (error) throw error;
      notificar(`${mesa.nombre} eliminada.`, 'info');
      await cargarDatos();
    } catch (err: any) {
      notificar('Error al eliminar mesa: ' + err.message, 'error');
    }
  };

  const reservasFiltradas = useMemo(() => {
    return reservas.filter((r) => {
      if (fechaFiltro && r.fecha !== fechaFiltro) return false;
      if (zonaFiltro !== 'todas' && normalizarZona(r.zona) !== zonaFiltro) return false;
      if (busquedaCliente.trim()) {
        const q = busquedaCliente.toLowerCase();
        const coincide =
          (r.nombre_cliente || '').toLowerCase().includes(q) ||
          (r.telefono || '').includes(q) ||
          (r.notas && r.notas.toLowerCase().includes(q));
        if (!coincide) return false;
      }
      return true;
    });
  }, [reservas, fechaFiltro, zonaFiltro, busquedaCliente]);

  const obtenerNombreMesa = (id?: string | null) => {
    if (!id) return '';
    const m = mesas.find((x) => String(x.id) === String(id));
    return m ? m.nombre : `Mesa #${id}`;
  };

  const horaActual = obtenerHoraActualHHMM();
  const corteSuperadoHoy =
    Boolean(configLocal.hora_corte_reservas_hoy) &&
    horaActual >= configLocal.hora_corte_reservas_hoy;

  return (
    <div className="space-y-6">
      {/* CABECERA */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0f172a] border border-slate-800 rounded-3xl p-5 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center font-black text-xl">
            🪑
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              Mesas, Zonas y Reservas Web
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Control de Salón y Terraza, horario límite para reservas en el mismo día y gestión en tiempo real.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onVolver && (
            <button
              type="button"
              onClick={onVolver}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all cursor-pointer"
            >
              Volver
            </button>
          )}
          <button
            type="button"
            onClick={cargarDatos}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* ================= PANEL CONTROL CONFIGURACION_LOCAL (RESERVAS WEB Y HORA CORTE) ================= */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-base font-black text-white">
                Control de Reservas Web y Horario Límite (configuracion_local)
              </h3>
              <p className="text-[11px] text-slate-400">
                A partir de la hora de corte se bloquean nuevas reservas web para <strong>hoy ({hoyISO})</strong>, manteniendo disponibles los días posteriores.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={guardandoConfig}
            onClick={() => {
              const nuevoEstado = !configLocal.reservas_web_activas;
              guardarConfiguracionWeb({ reservas_web_activas: nuevoEstado });
            }}
            className={`px-4 py-2 rounded-xl font-black text-xs border transition-all cursor-pointer ${
              configLocal.reservas_web_activas
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-rose-500/20 border-rose-500/50 text-rose-300 hover:bg-rose-500/30'
            }`}
          >
            {configLocal.reservas_web_activas ? '🟢 Reservas Web ACTIVAS' : '🔴 Reservas Web PAUSADAS'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
              <Clock className="h-3.5 w-3.5 text-amber-400" /> Hora Corte Reservas Hoy
            </label>
            <input
              type="time"
              value={configLocal.hora_corte_reservas_hoy}
              onChange={(e) =>
                setConfigLocal((prev) => ({ ...prev, hora_corte_reservas_hoy: e.target.value }))
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-black text-white"
            />
            {corteSuperadoHoy && (
              <span className="text-[10px] text-amber-400 font-bold block mt-1">
                ⚠️ Hora actual ({horaActual}) superó el corte de hoy. Reservas web para hoy bloqueadas.
              </span>
            )}
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
              <Clock className="h-3.5 w-3.5 text-cyan-400" /> Hora Apertura Reservas
            </label>
            <input
              type="time"
              value={configLocal.hora_apertura_reservas}
              onChange={(e) =>
                setConfigLocal((prev) => ({ ...prev, hora_apertura_reservas: e.target.value }))
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-black text-white"
            />
          </div>

          <button
            type="button"
            disabled={guardandoConfig}
            onClick={() => guardarConfiguracionWeb()}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{guardandoConfig ? 'Guardando...' : 'Guardar Horario Web'}</span>
          </button>
        </div>
      </div>

      {/* ================= BLOQUE 1: MESAS POR ZONA (SALÓN Y TERRAZAS) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* ZONA 1: SALÓN */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <Home className="h-5 w-5 text-indigo-400" />
              <div>
                <h3 className="text-base font-black text-white">🏠 Salón</h3>
                <p className="text-[11px] text-slate-400">
                  {mesasSalon.filter((m) => m.activa).length} de {mesasSalon.length} mesas activas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleZonaGlobal('interior', !salonAbierto)}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
                salonAbierto
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-rose-500/20 border-rose-500/50 text-rose-300 hover:bg-rose-500/30'
              }`}
            >
              {salonAbierto ? '🟢 Salón Abierto' : '🔴 Salón Cerrado'}
            </button>
          </div>

          <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3">
            <span className="text-xs font-bold text-slate-300">Nº Total de Mesas Salón:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('interior', -1)}
                className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-rose-950/50 border border-slate-800 text-slate-300 hover:text-rose-300 flex items-center justify-center font-bold cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center font-black text-base text-white">{mesasSalon.length}</span>
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('interior', 1)}
                className="h-8 w-8 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center font-bold cursor-pointer shadow-md"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mesasSalon.map((mesa) => {
              const res = mapaOcupacionPorMesaId.get(String(mesa.id));
              return (
                <div
                  key={mesa.id}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    !mesa.activa
                      ? 'bg-slate-950/40 border-slate-800/40 text-slate-500 opacity-60'
                      : res
                      ? 'bg-amber-950/30 border-amber-500/40 text-white'
                      : 'bg-slate-950 border-slate-800 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span className="font-bold truncate">{mesa.nombre}</span>
                    <span className="font-mono text-indigo-400 font-bold">{mesa.capacidad}p</span>
                  </div>
                  <div className="text-[11px] font-black">
                    {!mesa.activa ? (
                      <span className="text-slate-500">Inactiva</span>
                    ) : res ? (
                      <span className="text-amber-300 truncate block" title={res.nombre_cliente}>
                        {res.estado === 'sentada' ? '🪑 Sentada' : `📅 ${res.hora}`}
                      </span>
                    ) : (
                      <span className="text-emerald-400">🟢 Libre</span>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-2 pt-1 border-t border-slate-900">
                    <button
                      type="button"
                      onClick={() => setMesaAEditar(mesa)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      title="Editar mesa"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminarMesa(mesa)}
                      className="p-1 rounded hover:bg-rose-950 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Eliminar mesa"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ZONA 2: TERRAZA FUMADORES */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <Sun className="h-5 w-5 text-amber-400" />
              <div>
                <h3 className="text-base font-black text-white">🚬 Terraza Fumadores</h3>
                <p className="text-[11px] text-slate-400">
                  {mesasTerrazaFumadores.filter((m) => m.activa).length} de {mesasTerrazaFumadores.length} mesas activas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleZonaGlobal('terraza_fumadores', !terrazaFumadoresAbierta)}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
                terrazaFumadoresAbierta
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 hover:bg-amber-500/30'
                  : 'bg-rose-500/20 border-rose-500/50 text-rose-300 hover:bg-rose-500/30'
              }`}
            >
              {terrazaFumadoresAbierta ? '🚬 Abierta' : '🌧️ Cerrada'}
            </button>
          </div>

          <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3">
            <span className="text-xs font-bold text-slate-300">Nº Mesas Fumadores:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('terraza_fumadores', -1)}
                className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-rose-950/50 border border-slate-800 text-slate-300 hover:text-rose-300 flex items-center justify-center font-bold cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center font-black text-base text-white">{mesasTerrazaFumadores.length}</span>
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('terraza_fumadores', 1)}
                className="h-8 w-8 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-bold cursor-pointer shadow-md"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {mesasTerrazaFumadores.map((mesa) => {
              const res = mapaOcupacionPorMesaId.get(String(mesa.id));
              return (
                <div
                  key={mesa.id}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    !mesa.activa
                      ? 'bg-slate-950/40 border-slate-800/40 text-slate-500 opacity-60'
                      : res
                      ? 'bg-amber-950/30 border-amber-500/40 text-white'
                      : 'bg-slate-950 border-slate-800 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span className="font-bold truncate">{mesa.nombre}</span>
                    <span className="font-mono text-amber-400 font-bold">{mesa.capacidad}p</span>
                  </div>
                  <div className="text-[11px] font-black">
                    {!mesa.activa ? (
                      <span className="text-slate-500">Inactiva</span>
                    ) : res ? (
                      <span className="text-amber-300 truncate block" title={res.nombre_cliente}>
                        {res.estado === 'sentada' ? '🪑 Sentada' : `📅 ${res.hora}`}
                      </span>
                    ) : (
                      <span className="text-emerald-400">🟢 Libre</span>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-2 pt-1 border-t border-slate-900">
                    <button
                      type="button"
                      onClick={() => setMesaAEditar(mesa)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      title="Editar mesa"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminarMesa(mesa)}
                      className="p-1 rounded hover:bg-rose-950 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Eliminar mesa"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ZONA 3: TERRAZA NO FUMADORES */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <Sun className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-black text-white">☀️ Terraza No Fumadores</h3>
                <p className="text-[11px] text-slate-400">
                  {mesasTerrazaNoFumadores.filter((m) => m.activa).length} de {mesasTerrazaNoFumadores.length} mesas activas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => toggleZonaGlobal('terraza_no_fumadores', !terrazaNoFumadoresAbierta)}
              className={`px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer border ${
                terrazaNoFumadoresAbierta
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-rose-500/20 border-rose-500/50 text-rose-300 hover:bg-rose-500/30'
              }`}
            >
              {terrazaNoFumadoresAbierta ? '☀️ Abierta' : '🌧️ Cerrada'}
            </button>
          </div>

          <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3">
            <span className="text-xs font-bold text-slate-300">Nº Mesas No Fumadores:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('terraza_no_fumadores', -1)}
                className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-rose-950/50 border border-slate-800 text-slate-300 hover:text-rose-300 flex items-center justify-center font-bold cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center font-black text-base text-white">{mesasTerrazaNoFumadores.length}</span>
              <button
                type="button"
                onClick={() => ajustarCantidadMesasZona('terraza_no_fumadores', 1)}
                className="h-8 w-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center font-bold cursor-pointer shadow-md"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {mesasTerrazaNoFumadores.map((mesa) => {
              const res = mapaOcupacionPorMesaId.get(String(mesa.id));
              return (
                <div
                  key={mesa.id}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    !mesa.activa
                      ? 'bg-slate-950/40 border-slate-800/40 text-slate-500 opacity-60'
                      : res
                      ? 'bg-amber-950/30 border-amber-500/40 text-white'
                      : 'bg-slate-950 border-slate-800 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span className="font-bold truncate">{mesa.nombre}</span>
                    <span className="font-mono text-amber-400 font-bold">{mesa.capacidad}p</span>
                  </div>
                  <div className="text-[11px] font-black">
                    {!mesa.activa ? (
                      <span className="text-slate-500">Inactiva</span>
                    ) : res ? (
                      <span className="text-amber-300 truncate block" title={res.nombre_cliente}>
                        {res.estado === 'sentada' ? '🪑 Sentada' : `📅 ${res.hora}`}
                      </span>
                    ) : (
                      <span className="text-emerald-400">🟢 Libre</span>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-2 pt-1 border-t border-slate-900">
                    <button
                      type="button"
                      onClick={() => setMesaAEditar(mesa)}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      title="Editar mesa"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminarMesa(mesa)}
                      className="p-1 rounded hover:bg-rose-950 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Eliminar mesa"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================= BLOQUE 2: FORMULARIO RÁPIDO + LISTADO DE RESERVAS DEL DÍA ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* FORMULARIO RÁPIDO (4 cols) */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4 self-start">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-base font-black text-white">⚡ Nueva Reserva Manual</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Registra reservas telefónicas o presenciales (hasta 8 personas con mesa adicional).
            </p>
          </div>

          <form onSubmit={handleCrearReservaCamarero} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Día</label>
                <input
                  type="date"
                  required
                  value={camareroFecha}
                  onChange={(e) => setCamareroFecha(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Hora</label>
                <select
                  value={camareroHora}
                  onChange={(e) => setCamareroHora(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-amber-300"
                >
                  {TRAMOS_HORARIOS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Zona</label>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCamareroZona('interior');
                      setCamareroMesaId('');
                      setCamareroMesaAdicionalId('');
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      camareroZona === 'interior'
                        ? 'bg-indigo-600/30 border-indigo-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Salón
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCamareroZona('terraza_fumadores');
                      setCamareroMesaId('');
                      setCamareroMesaAdicionalId('');
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      camareroZona === 'terraza_fumadores'
                        ? 'bg-amber-500/30 border-amber-500 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    T. Fumad.
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCamareroZona('terraza_no_fumadores');
                      setCamareroMesaId('');
                      setCamareroMesaAdicionalId('');
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      camareroZona === 'terraza_no_fumadores'
                        ? 'bg-emerald-500/30 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    T. No Fum.
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Comensales (1-8)</label>
                <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1 justify-between">
                  <button
                    type="button"
                    onClick={() => setCamareroComensales((p) => Math.max(1, p - 1))}
                    className="h-7 w-7 rounded-lg bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-black text-sm text-white">{camareroComensales}</span>
                  <button
                    type="button"
                    onClick={() => setCamareroComensales((p) => Math.min(8, p + 1))}
                    className="h-7 w-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                Mesa Principal ({mesasLibresParaCamarero.length} libres)
              </label>
              <select
                value={camareroMesaId}
                onChange={(e) => setCamareroMesaId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              >
                <option value="">-- Primera libre automáticamente --</option>
                {mesasLibresParaCamarero.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre} ({etiquetaZona(m.zona)} · {m.capacidad}p)
                  </option>
                ))}
              </select>
            </div>

            {camareroComensales > 4 && (
              <div>
                <label className="text-[10px] font-black uppercase text-amber-400 block mb-1">
                  2ª Mesa Adicional (&gt;4 comensales)
                </label>
                <select
                  value={camareroMesaAdicionalId}
                  onChange={(e) => setCamareroMesaAdicionalId(e.target.value)}
                  className="w-full bg-slate-950 border border-amber-500/40 rounded-xl px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="">-- Asignar otra libre automáticamente --</option>
                  {mesasLibresParaCamarero
                    .filter((m) => String(m.id) !== String(camareroMesaId))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre} ({etiquetaZona(m.zona)} · {m.capacidad}p)
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-[10px] font-bold text-slate-300 block mb-1">Nombre del Cliente *</label>
              <input
                type="text"
                required
                placeholder="Ej: Laura Gómez"
                value={camareroNombre}
                onChange={(e) => setCamareroNombre(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-300 block mb-1">Teléfono *</label>
              <input
                type="tel"
                required
                placeholder="Ej: 600 123 456"
                value={camareroTelefono}
                onChange={(e) => setCamareroTelefono(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 block mb-1">Notas (opcional)</label>
              <input
                type="text"
                placeholder="Trona, alergia..."
                value={camareroNotas}
                onChange={(e) => setCamareroNotas(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={guardandoReserva}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-lg disabled:opacity-50 cursor-pointer"
            >
              {guardandoReserva ? 'Guardando...' : 'Confirmar Reserva'}
            </button>
          </form>
        </div>

        {/* LISTADO DE RESERVAS DEL DÍA (8 cols) */}
        <div className="lg:col-span-8 bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-black text-white">
                📋 Reservas del Día ({reservasFiltradas.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Marca como sentada, libera la mesa al terminar o cancela reservas en tiempo real.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={fechaFiltro}
                onChange={(e) => setFechaFiltro(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white"
              />
              <select
                value={zonaFiltro}
                onChange={(e) => setZonaFiltro(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white"
              >
                <option value="todas">Todas las zonas</option>
                <option value="interior">Salón</option>
                <option value="terraza_fumadores">Terraza Fumadores</option>
                <option value="terraza_no_fumadores">Terraza No Fumadores</option>
              </select>
              <input
                type="text"
                placeholder="Buscar cliente/tel..."
                value={busquedaCliente}
                onChange={(e) => setBusquedaCliente(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          {reservasFiltradas.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No hay reservas registradas para el {fechaFiltro}.
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {reservasFiltradas.map((r) => {
                const esWeb = r.origen === 'web';
                const esLlevar = r.tipo_servicio === 'llevar';
                const menus = Array.isArray(r.menus_reservados) ? r.menus_reservados : [];
                const nombreMesa1 = obtenerNombreMesa(r.mesa_id);
                const nombreMesa2 = obtenerNombreMesa(r.mesa_adicional_id);

                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-black text-xs">
                          {r.hora}
                        </span>
                        <span className="font-black text-sm text-white">{r.nombre_cliente}</span>
                        <span className="text-xs text-slate-400 font-mono">{r.telefono}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            esWeb
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {esWeb ? '🌐 WEB' : '🧑‍🍳 TPV'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            esLlevar
                              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                              : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                          }`}
                        >
                          {esLlevar ? '🥡 Para Llevar' : `🏠 ${etiquetaZona(r.zona)} · ${r.comensales}p`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            r.estado === 'sentada'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : r.estado === 'confirmada'
                              ? 'bg-amber-500/20 text-amber-300'
                              : r.estado === 'finalizada'
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {r.estado}
                        </span>
                      </div>

                      {!esLlevar && (nombreMesa1 || nombreMesa2) && (
                        <div className="text-xs text-slate-300">
                          Mesa asignada: <strong className="text-white">{nombreMesa1}</strong>
                          {nombreMesa2 && (
                            <>
                              {' '}+ <strong className="text-amber-300">{nombreMesa2}</strong>
                              <span className="ml-1.5 text-[10px] text-slate-400">(Grupo &gt;4p)</span>
                            </>
                          )}
                        </div>
                      )}

                      {menus.length > 0 && (
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-[11px] text-slate-300 space-y-0.5">
                          <div className="font-black text-amber-400 flex items-center gap-1">
                            <UtensilsCrossed className="h-3 w-3" /> Menús Reservados ({menus.length}):
                          </div>
                          {menus.map((m, idx) => (
                            <div key={idx}>
                              • <strong>{m.tipo}</strong>:{' '}
                              {[m.primero, m.segundo, m.postre].filter(Boolean).join(' · ')}
                            </div>
                          ))}
                        </div>
                      )}

                      {r.notas && (
                        <p className="text-[11px] text-slate-400 italic">Notas: {r.notas}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {r.estado === 'confirmada' && (
                        <button
                          type="button"
                          onClick={() => cambiarEstadoReserva(r.id, 'sentada')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Sentar
                        </button>
                      )}
                      {(r.estado === 'confirmada' || r.estado === 'sentada') && (
                        <>
                          {!esLlevar && (
                            <button
                              type="button"
                              onClick={() => setReservaACambiarMesa(r)}
                              className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 border border-cyan-500/40 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" /> Cambiar mesa
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => cambiarEstadoReserva(r.id, 'finalizada')}
                            className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="h-3.5 w-3.5" /> Liberar
                          </button>
                          <button
                            type="button"
                            onClick={() => cambiarEstadoReserva(r.id, 'cancelada')}
                            className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL EDITAR MESA */}
      {mesaAEditar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setMesaAEditar(null)}
        >
          <form
            onSubmit={handleGuardarMesaEditada}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white">Editar {mesaAEditar.nombre}</h3>
              <button
                type="button"
                onClick={() => setMesaAEditar(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Nombre</label>
              <input
                type="text"
                required
                value={mesaAEditar.nombre}
                onChange={(e) => setMesaAEditar({ ...mesaAEditar, nombre: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              />
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Zona</label>
              <select
                value={normalizarZona(mesaAEditar.zona)}
                onChange={(e) => setMesaAEditar({ ...mesaAEditar, zona: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              >
                <option value="interior">Salón</option>
                <option value="terraza_fumadores">Terraza Fumadores</option>
                <option value="terraza_no_fumadores">Terraza No Fumadores</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">Capacidad</label>
              <input
                type="number"
                min={1}
                max={12}
                value={mesaAEditar.capacidad}
                onChange={(e) =>
                  setMesaAEditar({ ...mesaAEditar, capacidad: Number(e.target.value) })
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mesaAEditar.activa}
                onChange={(e) => setMesaAEditar({ ...mesaAEditar, activa: e.target.checked })}
              />
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Mesa activa para reservas y TPV</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setMesaAEditar(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {reservaACambiarMesa && (
        <CambiarMesaModal
          isOpen={true}
          onClose={() => setReservaACambiarMesa(null)}
          tituloCliente={reservaACambiarMesa.nombre_cliente}
          fecha={reservaACambiarMesa.fecha}
          hora={reservaACambiarMesa.hora || '14:00'}
          mesaActualId={reservaACambiarMesa.mesa_id}
          mesaAdicionalActualId={reservaACambiarMesa.mesa_adicional_id}
          comensales={reservaACambiarMesa.comensales || 2}
          permitirMesaAdicional={true}
          mesasPreload={mesas}
          excluirReservaMesaId={reservaACambiarMesa.id}
          excluirReservaGuisoId={
            (reservaACambiarMesa as any).reserva_guiso_id || null
          }
          onConfirmar={async (nuevaMesaId, nuevaMesaAdicionalId) => {
            const res = await cambiarMesaReservaMesa({
              reservaId: reservaACambiarMesa.id,
              nuevaMesaId,
              nuevaMesaAdicionalId,
              mesas
            });
            if (res.ok) {
              await cargarDatos();
              notificar(res.mensaje || 'Mesa actualizada.', 'ok');
            } else if (res.error) {
              notificar(res.error, 'error');
            }
            return res;
          }}
        />
      )}
    </div>
  );
}
