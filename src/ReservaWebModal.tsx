// src/ReservaWebModal.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';
import {
  X,
  CalendarDays,
  Users,
  UtensilsCrossed,
  CheckCircle2,
  Home,
  Sun,
  Clock,
  Phone,
  User,
  ShoppingBag,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2
} from 'lucide-react';
import {
  type MesaLocal,
  type ReservaMesa,
  type ConfiguracionLocal,
  type MenuDiarioSemanal,
  type MenuReservadoItem,
  etiquetaZona,
  extraerNumeroMesa,
  normalizarListaPlatos,
  generarUuidV4,
  normalizarZona,
  obtenerDiaSemanaDesdeFecha,
  obtenerFechaHoyISO,
  obtenerHoraActualHHMM
} from './reservasMenuTypes';

interface ReservaWebModalProps {
  abierto: boolean;
  onCerrar: () => void;
}

const HORAS_LLEGADA_LOCAL = ['13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'];
const HORAS_RECOGIDA_LLEVAR = ['12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30'];

const obtenerSiguienteDiaLaborableISO = (horaCorteHHMM: string = '13:30'): string => {
  const ahora = new Date();
  const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  const cursor = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

  // Si hoy es fin de semana (0=Dom, 6=Sáb) o ya pasó la hora de corte de hoy, empezamos desde mañana
  const diaHoy = cursor.getDay();
  if (diaHoy === 0 || diaHoy === 6 || (horaCorteHHMM && hhmm >= horaCorteHHMM)) {
    cursor.setDate(cursor.getDate() + 1);
  }

  while (cursor.getDay() === 0 || cursor.getDay() === 6) {
    cursor.setDate(cursor.getDate() + 1);
  }

  const y = cursor.getFullYear();
  const m = String(cursor.getMonth() + 1).padStart(2, '0');
  const d = String(cursor.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export default function ReservaWebModal({ abierto, onCerrar }: ReservaWebModalProps) {
  const hoyISO = useMemo(() => obtenerFechaHoyISO(), []);
  const fechaLaborableInicial = useMemo(() => obtenerSiguienteDiaLaborableISO('13:30'), []);

  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reservaConfirmada, setReservaConfirmada] = useState<ReservaMesa | null>(null);

  const [configLocal, setConfigLocal] = useState<ConfiguracionLocal>({
    id: 1,
    cocina_abierta: true,
    reservas_web_activas: true,
    hora_corte_reservas_hoy: '13:30',
    hora_apertura_reservas: '09:00'
  });
  const [mesas, setMesas] = useState<MesaLocal[]>([]);
  const [reservasExistentes, setReservasExistentes] = useState<ReservaMesa[]>([]);
  const [menusSemanales, setMenusSemanales] = useState<MenuDiarioSemanal[]>([]);

  // Flujo en pasos
  const [paso, setPaso] = useState<1 | 2 | 3 | 4>(1);
  const [modoEntrada, setModoEntrada] = useState<'mesa' | 'solo_menu'>('mesa');
  const [tipoServicio, setTipoServicio] = useState<'local' | 'llevar'>('local');
  const [fecha, setFecha] = useState<string>(fechaLaborableInicial);
  const [comensales, setComensales] = useState<number>(2);
  const [mesaId, setMesaId] = useState<string>('');
  const [mesaAdicionalId, setMesaAdicionalId] = useState<string>('');

  // Menús del día reservados
  const [menusReservados, setMenusReservados] = useState<MenuReservadoItem[]>([]);
  const [tipoMenuDraft, setTipoMenuDraft] = useState<'Menú del Día' | 'Medio Menú'>('Menú del Día');
  const [primeroDraft, setPrimeroDraft] = useState<string>('');
  const [segundoDraft, setSegundoDraft] = useState<string>('');
  const [postreDraft, setPostreDraft] = useState<string>('');

  // Datos cliente
  const [nombreCliente, setNombreCliente] = useState<string>('');
  const [telefono, setTelefono] = useState<string>('');
  const [hora, setHora] = useState<string>('14:00');
  const [notas, setNotas] = useState<string>('');

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [resConfig, resMesas, resReservas, resMenus] = await Promise.all([
        supabase
          .from('configuracion_local')
          .select('id, cocina_abierta, reservas_web_activas, hora_corte_reservas_hoy, hora_apertura_reservas')
          .eq('id', 1)
          .maybeSingle(),
        supabase
          .from('mesas_local')
          .select('id, nombre, capacidad, activa, zona')
          .eq('activa', true)
          .order('zona', { ascending: true })
          .order('id', { ascending: true }),
        supabase
          .from('reservas_mesas')
          .select('id, fecha, hora, mesa_id, mesa_adicional_id, estado, tipo_servicio, zona')
          .gte('fecha', hoyISO)
          .in('estado', ['confirmada', 'sentada']),
        supabase
          .from('menu_diario_semanal')
          .select('id, dia_semana, orden, primeros, segundos, postres, activo')
          .order('orden', { ascending: true })
      ]);

      if (!resConfig.error && resConfig.data) {
        const horaCorte = String(resConfig.data.hora_corte_reservas_hoy || '13:30').slice(0, 5);
        setConfigLocal({
          id: 1,
          cocina_abierta: resConfig.data.cocina_abierta !== false,
          reservas_web_activas: resConfig.data.reservas_web_activas !== false,
          hora_corte_reservas_hoy: horaCorte,
          hora_apertura_reservas: String(resConfig.data.hora_apertura_reservas || '09:00').slice(0, 5)
        });
        setFecha(obtenerSiguienteDiaLaborableISO(horaCorte));
      }

      if (!resMesas.error && resMesas.data) {
        setMesas(resMesas.data as MesaLocal[]);
      }

      if (!resReservas.error && resReservas.data) {
        setReservasExistentes(resReservas.data as ReservaMesa[]);
      }

      if (!resMenus.error && resMenus.data) {
        setMenusSemanales(
          resMenus.data.map((m: any) => ({
            id: m.id,
            dia_semana: m.dia_semana,
            orden: Number(m.orden || 1),
            primeros: normalizarListaPlatos(m.primeros),
            segundos: normalizarListaPlatos(m.segundos),
            postres: normalizarListaPlatos(m.postres),
            activo: m.activo !== false
          }))
        );
      }
    } catch (err) {
      console.error('Error cargando datos de reserva web:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!abierto) return;
    setErrorMsg(null);
    setReservaConfirmada(null);
    setPaso(1);
    setModoEntrada('mesa');
    setTipoServicio('local');
    setFecha(obtenerSiguienteDiaLaborableISO(configLocal.hora_corte_reservas_hoy || '13:30'));
    setComensales(2);
    setMesaId('');
    setMesaAdicionalId('');
    setMenusReservados([]);
    setNombreCliente('');
    setTelefono('');
    setHora('14:00');
    setNotas('');
    cargarDatos();

    const channel = supabase
      .channel('public-web-reservas-mesas')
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
  }, [abierto]);

  // Verificar bloqueo por hora de corte en el mismo día
  const horaActualHHMM = obtenerHoraActualHHMM();
  const bloqueadoPorCorteHoy = useMemo(() => {
    if (fecha !== hoyISO) return false;
    if (!configLocal.hora_corte_reservas_hoy) return false;
    return horaActualHHMM >= configLocal.hora_corte_reservas_hoy;
  }, [fecha, hoyISO, configLocal.hora_corte_reservas_hoy, horaActualHHMM]);

  // Mesas ocupadas para la fecha elegida
  const mesasOcupadasIds = useMemo(() => {
    const set = new Set<string>();
    reservasExistentes
      .filter((r) => r.fecha === fecha && r.tipo_servicio !== 'llevar')
      .forEach((r) => {
        if (r.mesa_id) set.add(String(r.mesa_id));
        if (r.mesa_adicional_id) set.add(String(r.mesa_adicional_id));
      });
    return set;
  }, [reservasExistentes, fecha]);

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

  const mesaPrincipalObj = useMemo(
    () => mesas.find((m) => String(m.id) === String(mesaId)) || null,
    [mesas, mesaId]
  );

  const mesaAdicionalObj = useMemo(
    () => mesas.find((m) => String(m.id) === String(mesaAdicionalId)) || null,
    [mesas, mesaAdicionalId]
  );

  // Menú del día correspondiente al día de la semana de la fecha seleccionada
  const diaSemanaFecha = useMemo(() => obtenerDiaSemanaDesdeFecha(fecha), [fecha]);
  const menuDelDiaParaFecha = useMemo(() => {
    return (
      menusSemanales.find(
        (m) => m.dia_semana.toLowerCase() === diaSemanaFecha.toLowerCase() && m.activo
      ) || null
    );
  }, [menusSemanales, diaSemanaFecha]);

  useEffect(() => {
    if (menuDelDiaParaFecha) {
      setPrimeroDraft(menuDelDiaParaFecha.primeros[0] || '');
      setSegundoDraft(menuDelDiaParaFecha.segundos[0] || '');
      setPostreDraft(menuDelDiaParaFecha.postres[0] || '');
    } else {
      setPrimeroDraft('');
      setSegundoDraft('');
      setPostreDraft('');
    }
  }, [menuDelDiaParaFecha]);

  // Limpiar mesa adicional si baja a <=4 comensales o cambia de mesa principal
  useEffect(() => {
    if (comensales <= 4) {
      setMesaAdicionalId('');
    } else if (mesaPrincipalObj && mesaAdicionalObj) {
      if (
        normalizarZona(mesaPrincipalObj.zona) !== normalizarZona(mesaAdicionalObj.zona) ||
        String(mesaPrincipalObj.id) === String(mesaAdicionalObj.id)
      ) {
        setMesaAdicionalId('');
      }
    }
  }, [comensales, mesaPrincipalObj, mesaAdicionalObj]);

  const handleSeleccionarMesaMapa = (mesa: MesaLocal) => {
    const idStr = String(mesa.id);
    if (mesasOcupadasIds.has(idStr)) return;

    if (!mesaId || comensales <= 4) {
      setMesaId(idStr);
      setMesaAdicionalId('');
      return;
    }

    // Si comensales > 4 (5 a 8):
    if (idStr === mesaId) {
      setMesaId('');
      setMesaAdicionalId('');
      return;
    }

    const zonaPrincipal = mesaPrincipalObj ? normalizarZona(mesaPrincipalObj.zona) : null;
    if (zonaPrincipal && normalizarZona(mesa.zona) === zonaPrincipal) {
      setMesaAdicionalId(idStr);
    } else {
      // Si pulsa otra zona, la convierte en mesa principal y resetea la adicional
      setMesaId(idStr);
      setMesaAdicionalId('');
    }
  };

  const agregarMenuALista = () => {
    if (!menuDelDiaParaFecha) return;
    if (!primeroDraft && !segundoDraft) return;

    const nuevo: MenuReservadoItem = {
      tipo: tipoMenuDraft,
      primero: primeroDraft || undefined,
      segundo:
        tipoMenuDraft === 'Medio Menú' && primeroDraft
          ? undefined
          : segundoDraft || undefined,
      postre: postreDraft || undefined,
      cantidad: 1
    };
    setMenusReservados((prev) => [...prev, nuevo]);
  };

  const renderMapaMesas = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-300 font-semibold">
          {comensales > 4
            ? `Grupo de ${comensales} personas: selecciona 1ª mesa y una 2ª mesa libre en la misma zona.`
            : `Selecciona una mesa libre para ${comensales} ${comensales === 1 ? 'persona' : 'personas'}.`}
        </span>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 inline-block" /> Libre
          </span>
          <span className="flex items-center gap-1 text-rose-300">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block" /> Ocupada
          </span>
          <span className="flex items-center gap-1 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400 inline-block" /> Seleccionada
          </span>
        </div>
      </div>

      {/* SALÓN */}
      <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-indigo-300">
          <Home className="h-4 w-4" /> Salón Interior
        </div>
        {mesasSalon.length === 0 ? (
          <p className="text-xs text-slate-500">No hay mesas activas en Salón para esta fecha.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mesasSalon.map((m) => {
              const idStr = String(m.id);
              const ocupada = mesasOcupadasIds.has(idStr);
              const esPrincipal = mesaId === idStr;
              const esAdicional = mesaAdicionalId === idStr;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={ocupada}
                  onClick={() => handleSeleccionarMesaMapa(m)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    ocupada
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-300/60 cursor-not-allowed'
                      : esPrincipal || esAdicional
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-2 ring-amber-400/50 cursor-pointer'
                      : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200 hover:border-emerald-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>{m.nombre}</span>
                    <span className="text-[10px] opacity-80">{m.capacidad}p</span>
                  </div>
                  <div className="text-[10px] font-bold mt-1">
                    {ocupada
                      ? 'Reservada'
                      : esPrincipal
                      ? '1ª Mesa elegida'
                      : esAdicional
                      ? '2ª Mesa elegida'
                      : 'Libre'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TERRAZA FUMADORES */}
      <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-300">
          <Sun className="h-4 w-4" /> Terraza Fumadores
        </div>
        {mesasTerrazaFumadores.length === 0 ? (
          <p className="text-xs text-slate-500">No hay mesas activas en Terraza Fumadores para esta fecha.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mesasTerrazaFumadores.map((m) => {
              const idStr = String(m.id);
              const ocupada = mesasOcupadasIds.has(idStr);
              const esPrincipal = mesaId === idStr;
              const esAdicional = mesaAdicionalId === idStr;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={ocupada}
                  onClick={() => handleSeleccionarMesaMapa(m)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    ocupada
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-300/60 cursor-not-allowed'
                      : esPrincipal || esAdicional
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-2 ring-amber-400/50 cursor-pointer'
                      : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200 hover:border-emerald-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>{m.nombre}</span>
                    <span className="text-[10px] opacity-80">{m.capacidad}p</span>
                  </div>
                  <div className="text-[10px] font-bold mt-1">
                    {ocupada
                      ? 'Reservada'
                      : esPrincipal
                      ? '1ª Mesa elegida'
                      : esAdicional
                      ? '2ª Mesa elegida'
                      : 'Libre'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TERRAZA NO FUMADORES */}
      <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-black uppercase text-emerald-300">
          <Sun className="h-4 w-4" /> Terraza No Fumadores
        </div>
        {mesasTerrazaNoFumadores.length === 0 ? (
          <p className="text-xs text-slate-500">No hay mesas activas en Terraza No Fumadores para esta fecha.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mesasTerrazaNoFumadores.map((m) => {
              const idStr = String(m.id);
              const ocupada = mesasOcupadasIds.has(idStr);
              const esPrincipal = mesaId === idStr;
              const esAdicional = mesaAdicionalId === idStr;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={ocupada}
                  onClick={() => handleSeleccionarMesaMapa(m)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    ocupada
                      ? 'bg-rose-950/30 border-rose-500/30 text-rose-300/60 cursor-not-allowed'
                      : esPrincipal || esAdicional
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-2 ring-amber-400/50 cursor-pointer'
                      : 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200 hover:border-emerald-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>{m.nombre}</span>
                    <span className="text-[10px] opacity-80">{m.capacidad}p</span>
                  </div>
                  <div className="text-[10px] font-bold mt-1">
                    {ocupada
                      ? 'Reservada'
                      : esPrincipal
                      ? '1ª Mesa elegida'
                      : esAdicional
                      ? '2ª Mesa elegida'
                      : 'Libre'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const confirmarReservaWeb = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!configLocal.reservas_web_activas) {
      setErrorMsg('Las reservas web están temporalmente desactivadas.');
      return;
    }
    if (bloqueadoPorCorteHoy) {
      setErrorMsg(
        `A partir de las ${configLocal.hora_corte_reservas_hoy} no se admiten reservas web para hoy. Elige otra fecha.`
      );
      return;
    }
    if (!nombreCliente.trim() || !telefono.trim() || !hora) {
      setErrorMsg('Por favor, completa nombre, teléfono y hora.');
      return;
    }
    if (tipoServicio === 'local') {
      if (!mesaId) {
        setErrorMsg('Debes seleccionar una mesa libre en el mapa.');
        return;
      }
      if (comensales > 4 && !mesaAdicionalId) {
        setErrorMsg('Para más de 4 comensales debes seleccionar una 2ª mesa adicional libre en la misma zona.');
        return;
      }
    }
    if (modoEntrada === 'solo_menu' && menusReservados.length === 0) {
      setErrorMsg('Añade al menos un Menú del Día a tu reserva.');
      return;
    }

    setEnviando(true);
    try {
      const grupoId =
        tipoServicio === 'local' && comensales > 4
          ? generarUuidV4()
          : null;

      const zonaElegida =
        tipoServicio === 'local' && mesaPrincipalObj
          ? normalizarZona(mesaPrincipalObj.zona)
          : null;

      const payload = {
        fecha,
        hora,
        mesa_id: tipoServicio === 'local' ? mesaId : null,
        mesa_adicional_id: tipoServicio === 'local' && comensales > 4 ? mesaAdicionalId : null,
        nombre_cliente: nombreCliente.trim(),
        telefono: telefono.trim(),
        comensales: tipoServicio === 'llevar' ? Math.max(1, menusReservados.length) : comensales,
        origen: 'web',
        tipo_servicio: tipoServicio,
        menus_reservados: menusReservados,
        grupo_reserva_id: grupoId,
        notas: notas.trim() || null,
        estado: 'confirmada',
        zona: zonaElegida
      };

      const { data, error } = await supabase
        .from('reservas_mesas')
        .insert([payload])
        .select('*')
        .maybeSingle();

      if (error) throw error;
      setReservaConfirmada((data || payload) as ReservaMesa);
    } catch (err: any) {
      setErrorMsg('No se pudo completar la reserva: ' + err.message);
    } finally {
      setEnviando(false);
    }
  };

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-3xl rounded-3xl border border-amber-500/30 bg-[#0d121d] text-slate-100 p-6 sm:p-8 shadow-2xl space-y-6 my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CABECERA */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">
                Reservar Mesa y/o Menú del Día
              </h3>
              <p className="text-xs text-slate-400">
                Café Bar Nexus · Salón, Terraza o Menú del Día para llevar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Comprobando disponibilidad de mesas y menú del día...
          </div>
        ) : !configLocal.reservas_web_activas ? (
          <div className="rounded-2xl bg-rose-950/30 border border-rose-500/30 p-6 text-center space-y-2">
            <AlertTriangle className="h-8 w-8 text-rose-400 mx-auto" />
            <h4 className="text-base font-black text-white">Reservas web pausadas temporalmente</h4>
            <p className="text-xs text-slate-300">
              En este momento no admitimos reservas online. Puedes consultarnos directamente en barra.
            </p>
          </div>
        ) : reservaConfirmada ? (
          <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/40 p-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
            <h4 className="text-xl font-black text-white">¡Reserva Confirmada!</h4>
            <div className="text-xs text-slate-300 space-y-1 bg-black/30 rounded-xl p-4 text-left max-w-md mx-auto">
              <p><strong>Cliente:</strong> {reservaConfirmada.nombre_cliente} ({reservaConfirmada.telefono})</p>
              <p><strong>Fecha y Hora:</strong> {reservaConfirmada.fecha} a las {reservaConfirmada.hora}</p>
              <p>
                <strong>Servicio:</strong>{' '}
                {reservaConfirmada.tipo_servicio === 'llevar'
                  ? 'Para llevar (Recogida en barra)'
                  : `En local (${etiquetaZona(reservaConfirmada.zona)} · ${reservaConfirmada.comensales} pers.)`}
              </p>
              {mesaPrincipalObj && (
                <p>
                  <strong>Mesa:</strong> {mesaPrincipalObj.nombre}
                  {mesaAdicionalObj ? ` + ${mesaAdicionalObj.nombre}` : ''}
                </p>
              )}
              {menusReservados.length > 0 && (
                <p><strong>Menús reservados:</strong> {menusReservados.length}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onCerrar}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* INDICADOR DE PASOS */}
            <div className="flex items-center gap-2 text-[11px] font-bold">
              {[
                { n: 1, label: '1. Servicio y Fecha' },
                { n: 2, label: tipoServicio === 'local' ? '2. Elegir Mesa' : '2. Recogida' },
                { n: 3, label: '3. Menú del Día' },
                { n: 4, label: '4. Confirmar' }
              ].map((s) => (
                <div
                  key={s.n}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-center border ${
                    paso === s.n
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-black'
                      : paso > s.n
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/5 border-white/10 text-slate-500'
                  }`}
                >
                  {s.label}
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-rose-950/40 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {bloqueadoPorCorteHoy && (
              <div className="rounded-xl bg-amber-950/40 border border-amber-500/40 px-4 py-3 text-xs text-amber-200 flex items-start gap-2">
                <Clock className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong>Reservas para hoy cerradas:</strong> A partir de las{' '}
                  <strong>{configLocal.hora_corte_reservas_hoy}</strong> no se admiten nuevas reservas web para hoy ({hoyISO}). Puedes seleccionar mañana o cualquier día posterior.
                </div>
              </div>
            )}

            {/* PASO 1: MODALIDAD, FECHA, COMENSALES */}
            {paso === 1 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setModoEntrada('mesa');
                      setTipoServicio('local');
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      modoEntrada === 'mesa'
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-black text-sm flex items-center gap-2 text-amber-300">
                      <Home className="h-4 w-4" /> Reservar Mesa
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Elige tu mesa en Salón o Terraza (y opcionalmente encarga tu Menú del Día).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModoEntrada('solo_menu');
                      setMesaId('');
                      setMesaAdicionalId('');
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      modoEntrada === 'solo_menu'
                        ? 'bg-cyan-500/15 border-cyan-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-black text-sm flex items-center gap-2 text-cyan-300">
                      <UtensilsCrossed className="h-4 w-4" /> Solo Menú del Día
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Encarga tus platos del menú diario para llevar o para tomar en el local.
                    </p>
                  </button>
                </div>

                {/* Si entra a reservar solo el Menú del Día sin mesa previa */}
                {modoEntrada === 'solo_menu' && (
                  <div className="bg-slate-900/80 border border-cyan-500/30 rounded-2xl p-4 space-y-3">
                    <p className="text-xs font-black uppercase text-cyan-300">
                      ¿Cómo deseas disfrutar tu Menú del Día?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setTipoServicio('llevar');
                          setHora('13:30');
                        }}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                          tipoServicio === 'llevar'
                            ? 'bg-purple-500/20 border-purple-400 text-white'
                            : 'bg-black/30 border-white/10 text-slate-300'
                        }`}
                      >
                        <div className="font-black text-xs flex items-center gap-1.5 text-purple-300">
                          <ShoppingBag className="h-4 w-4" /> Para Llevar (Recogida)
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          No bloquea mesa. Indícanos la hora de recogida en barra.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTipoServicio('local');
                          setHora('14:00');
                        }}
                        className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                          tipoServicio === 'local'
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-black/30 border-white/10 text-slate-300'
                        }`}
                      >
                        <div className="font-black text-xs flex items-center gap-1.5 text-amber-300">
                          <Home className="h-4 w-4" /> Para Tomar en el Local
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Te recomendamos reservar mesa: elige Salón o Terraza aquí mismo.
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 block mb-1">
                      Fecha de la reserva *
                    </label>
                    <input
                      type="date"
                      min={hoyISO}
                      value={fecha}
                      onChange={(e) => {
                        setFecha(e.target.value);
                        setMesaId('');
                        setMesaAdicionalId('');
                      }}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white"
                    />
                  </div>

                  {tipoServicio === 'local' && (
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
                        <Users className="h-3.5 w-3.5 text-amber-400" /> Comensales (1 a 8)
                      </label>
                      <select
                        value={comensales}
                        onChange={(e) => setComensales(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'persona' : 'personas'}{' '}
                            {n > 4 ? '(2 mesas en misma zona)' : '(1 mesa)'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Si eligió Solo Menú + Para tomar en el local, habilitamos el mapa en este mismo paso */}
                {modoEntrada === 'solo_menu' && tipoServicio === 'local' && !bloqueadoPorCorteHoy && (
                  <div className="pt-2 border-t border-white/10">
                    {renderMapaMesas()}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={bloqueadoPorCorteHoy}
                    onClick={() => {
                      setErrorMsg(null);
                      if (modoEntrada === 'solo_menu' && tipoServicio === 'local') {
                        if (!mesaId) {
                          setErrorMsg('Por favor selecciona una mesa libre en el mapa para tomar en el local.');
                          return;
                        }
                        if (comensales > 4 && !mesaAdicionalId) {
                          setErrorMsg('Para más de 4 comensales selecciona también una 2ª mesa libre en la misma zona.');
                          return;
                        }
                        setPaso(3);
                      } else if (tipoServicio === 'llevar') {
                        setPaso(3);
                      } else {
                        setPaso(2);
                      }
                    }}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs uppercase flex items-center gap-2 cursor-pointer"
                  >
                    <span>Siguiente</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* PASO 2: MAPA DE MESAS */}
            {paso === 2 && (
              <div className="space-y-4">
                {renderMapaMesas()}

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setPaso(1)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" /> Atrás
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      if (!mesaId) {
                        setErrorMsg('Selecciona una mesa libre para continuar.');
                        return;
                      }
                      if (comensales > 4 && !mesaAdicionalId) {
                        setErrorMsg('Para 5-8 comensales selecciona una 2ª mesa libre en la misma zona.');
                        return;
                      }
                      setPaso(3);
                    }}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase flex items-center gap-2 cursor-pointer"
                  >
                    <span>Siguiente: Menú del Día</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* PASO 3: RESERVA DE MENÚ DEL DÍA */}
            {paso === 3 && (
              <div className="space-y-4">
                <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-amber-300">
                        Menú del Día · {diaSemanaFecha} ({fecha})
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {modoEntrada === 'solo_menu'
                          ? 'Configura los menús que deseas reservar.'
                          : 'Opcional: puedes dejar reservados tus platos del Menú del Día.'}
                      </p>
                    </div>
                  </div>

                  {!menuDelDiaParaFecha ? (
                    <div className="rounded-xl bg-black/30 border border-white/10 p-4 text-xs text-slate-400">
                      No hay Menú del Día activo configurado para <strong>{diaSemanaFecha}</strong> (disponible de Lunes a Viernes).
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {(['Menú del Día', 'Medio Menú'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              setTipoMenuDraft(t);
                              if (t === 'Medio Menú' && primeroDraft && segundoDraft) {
                                setSegundoDraft('');
                              }
                            }}
                            className={`py-2 px-3 rounded-xl text-xs font-black border cursor-pointer ${
                              tipoMenuDraft === t
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                : 'bg-black/30 border-white/10 text-slate-400'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      {tipoMenuDraft === 'Medio Menú' && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                          <span>
                            En <strong>Medio Menú</strong> solo se elige <strong>1 plato principal</strong> (1º o 2º) + postre o café.
                          </span>
                          {(primeroDraft || segundoDraft) && (
                            <button
                              type="button"
                              onClick={() => {
                                setPrimeroDraft('');
                                setSegundoDraft('');
                              }}
                              className="shrink-0 px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold cursor-pointer"
                            >
                              Cambiar plato
                            </button>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {(() => {
                          const primeroBloqueado = tipoMenuDraft === 'Medio Menú' && Boolean(segundoDraft);
                          const segundoBloqueado = tipoMenuDraft === 'Medio Menú' && Boolean(primeroDraft);
                          return (
                            <>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[10px] font-black uppercase text-slate-400">
                                    1º Plato
                                  </label>
                                  {tipoMenuDraft === 'Medio Menú' && primeroDraft && (
                                    <button
                                      type="button"
                                      onClick={() => setPrimeroDraft('')}
                                      className="text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                                    >
                                      Limpiar
                                    </button>
                                  )}
                                </div>
                                <select
                                  value={primeroDraft}
                                  disabled={primeroBloqueado}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPrimeroDraft(val);
                                    if (tipoMenuDraft === 'Medio Menú' && val) {
                                      setSegundoDraft('');
                                    }
                                  }}
                                  className={`w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white ${
                                    primeroBloqueado ? 'opacity-45 cursor-not-allowed' : ''
                                  }`}
                                >
                                  <option value="">
                                    {primeroBloqueado ? '(Bloqueado por elegir 2º plato)' : '(Sin 1º / No aplica)'}
                                  </option>
                                  {menuDelDiaParaFecha.primeros.map((p, i) => (
                                    <option key={i} value={p}>{p}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[10px] font-black uppercase text-slate-400">
                                    2º Plato
                                  </label>
                                  {tipoMenuDraft === 'Medio Menú' && segundoDraft && (
                                    <button
                                      type="button"
                                      onClick={() => setSegundoDraft('')}
                                      className="text-[10px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                                    >
                                      Limpiar
                                    </button>
                                  )}
                                </div>
                                <select
                                  value={segundoDraft}
                                  disabled={segundoBloqueado}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSegundoDraft(val);
                                    if (tipoMenuDraft === 'Medio Menú' && val) {
                                      setPrimeroDraft('');
                                    }
                                  }}
                                  className={`w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white ${
                                    segundoBloqueado ? 'opacity-45 cursor-not-allowed' : ''
                                  }`}
                                >
                                  <option value="">
                                    {segundoBloqueado ? '(Bloqueado por elegir 1º plato)' : '(Sin 2º / No aplica)'}
                                  </option>
                                  {menuDelDiaParaFecha.segundos.map((s, i) => (
                                    <option key={i} value={s}>{s}</option>
                                  ))}
                                </select>
                              </div>
                            </>
                          );
                        })()}

                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                            Postre
                          </label>
                          <select
                            value={postreDraft}
                            onChange={(e) => setPostreDraft(e.target.value)}
                            className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white"
                          >
                            <option value="">(Sin postre)</option>
                            {menuDelDiaParaFecha.postres.map((po, i) => (
                              <option key={i} value={po}>{po}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={agregarMenuALista}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Añadir Menú a la Reserva
                      </button>
                    </div>
                  )}

                  {menusReservados.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <span className="text-[11px] font-black uppercase text-emerald-300">
                        Menús añadidos ({menusReservados.length}):
                      </span>
                      {menusReservados.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs"
                        >
                          <span>
                            <strong className="text-amber-300">{m.tipo}</strong>:{' '}
                            {[m.primero, m.segundo, m.postre].filter(Boolean).join(' · ')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setMenusReservados((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setPaso(tipoServicio === 'llevar' || modoEntrada === 'solo_menu' ? 1 : 2)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" /> Atrás
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      if (modoEntrada === 'solo_menu' && menusReservados.length === 0) {
                        setErrorMsg('Añade al menos un menú para continuar.');
                        return;
                      }
                      setPaso(4);
                    }}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase flex items-center gap-2 cursor-pointer"
                  >
                    <span>Siguiente: Datos de Contacto</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* PASO 4: DATOS OBLIGATORIOS Y CONFIRMACIÓN */}
            {paso === 4 && (
              <form onSubmit={confirmarReservaWeb} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
                      <User className="h-3.5 w-3.5 text-amber-400" /> Nombre *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Tu nombre completo"
                      value={nombreCliente}
                      onChange={(e) => setNombreCliente(e.target.value)}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
                      <Phone className="h-3.5 w-3.5 text-amber-400" /> Teléfono *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="Ej: 600 123 456"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 flex items-center gap-1 mb-1">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />{' '}
                      {tipoServicio === 'llevar' ? 'Hora de Recogida *' : 'Hora de Llegada *'}
                    </label>
                    <select
                      value={hora}
                      onChange={(e) => setHora(e.target.value)}
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-bold text-amber-300"
                    >
                      {(tipoServicio === 'llevar' ? HORAS_RECOGIDA_LLEVAR : HORAS_LLEGADA_LOCAL).map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase text-slate-400 block mb-1">
                    Notas / Alergias (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Sin gluten, trona..."
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white"
                  />
                </div>

                <div className="rounded-2xl bg-black/35 border border-white/10 p-4 text-xs text-slate-300 space-y-1">
                  <div className="font-black text-white mb-1">Resumen de tu reserva:</div>
                  <div>• <strong>Fecha:</strong> {fecha} ({diaSemanaFecha})</div>
                  <div>
                    • <strong>Servicio:</strong>{' '}
                    {tipoServicio === 'llevar'
                      ? 'Para llevar'
                      : `En local (${etiquetaZona(mesaPrincipalObj?.zona)} · ${comensales} comensales)`}
                  </div>
                  {mesaPrincipalObj && (
                    <div>
                      • <strong>Mesa(s):</strong> {mesaPrincipalObj.nombre}
                      {mesaAdicionalObj ? ` + ${mesaAdicionalObj.nombre}` : ''}
                    </div>
                  )}
                  {menusReservados.length > 0 && (
                    <div>• <strong>Menús del Día:</strong> {menusReservados.length} seleccionado(s)</div>
                  )}
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setPaso(3)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" /> Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={enviando || bloqueadoPorCorteHoy}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-105 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg cursor-pointer"
                  >
                    {enviando ? 'Confirmando...' : 'Confirmar Reserva'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
