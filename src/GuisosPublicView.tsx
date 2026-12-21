// src/GuisosPublicView.tsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Flame,
  UtensilsCrossed,
  ShoppingBag,
  Sparkles,
  ArrowRight,
  CalendarDays,
  Phone,
  Mail,
  User,
  Minus,
  Plus,
  X,
  AlertTriangle,
  MessageCircle,
  CreditCard,
  Lock,
  RefreshCw
} from 'lucide-react';
import { supabase } from './supabase';
import { cumpleFiltroAlergenos } from './alergenos';
import { AlergenosBadges, FiltroAlergenosBar, TablaAlergenosModal } from './AlergenosUI';
import {
  estaEnPlanB,
  haSuperadoFechaHoraCorte,
  calcularImporteReserva,
  calcularDesgloseImporteReserva,
  formatearFechaHumana,
  formatearFechaCorteHumana,
  generarEnlaceWhatsAppClienteABar,
  dispararEmailGuiso,
  cargarConfiguracionGuisosDB,
  limpiarReservasExpiradasEnDB,
  formatearHoraLimiteHumana,
  generarEnlaceGestionCliente,
  type ConfiguracionPagoGuisos,
  type GuisoProgramado,
  type ReservaGuiso,
  type ModalidadReservaGuiso,
  type MesaLocal,
  type ReservaMesa
} from './notificacionesGuisos';

interface GuisosPublicViewProps {
  onIrACartaBar: () => void;
}

// Interruptor temporal para desactivar pedidos/encargos sin eliminar la lógica existente.
// Cambiar a `true` para reactivar el calendario y las reservas de Guisos de la Casa.
const GUISOS_PEDIDOS_ACTIVOS = true;

const NOMBRES_DIAS_SEMANA = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo'
];

// URLs genéricas de Unsplash antiguas para descartar y no mostrar fotos falsas
const URLS_UNSPLASH_DESCARTADAS = new Set([
  'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1534939561126-855b8675edd7?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1574484284002-952d92456975?auto=format&fit=crop&w=900&q=80'
]);

const obtenerImagenRealGuiso = (url?: string | null): string => {
  if (!url) return '';
  const limpia = url.trim();
  if (!limpia || URLS_UNSPLASH_DESCARTADAS.has(limpia)) return '';
  return limpia;
};

const formatearEuroES = (valor?: number | string | null): string => {
  return `${Number(valor || 0).toFixed(2).replace('.', ',')} €`;
};

const corregirOrtografiaTexto = (texto?: string | null): string => {
  return String(texto || '').replace(/Pedro\s+Ximenez/gi, 'Pedro Ximénez');
};

const formatFechaISO = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const construirDiasSemana = (
  offsetSemanas: number = 0
): Array<{ nombre: string; fecha: string; diaMes: string; esHoy: boolean }> => {
  const hoy = new Date();
  const hoyISO = formatFechaISO(hoy);
  const dayOfWeek = hoy.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() + diffToMonday + offsetSemanas * 7);

  return NOMBRES_DIAS_SEMANA.map((nombre, idx) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + idx);
    const iso = formatFechaISO(d);
    return {
      nombre,
      fecha: iso,
      diaMes: d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }),
      esHoy: iso === hoyISO
    };
  });
};

const SUPABASE_TIMEOUT_MS = 15000;

async function ejecutarConTimeout<T>(
  promesa: PromiseLike<T>,
  timeoutMs = SUPABASE_TIMEOUT_MS,
  mensajeTimeout = 'Tiempo de espera agotado al conectar con el servidor (504).'
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(mensajeTimeout) as Error & { status?: number; code?: string };
      err.status = 504;
      err.code = 'TIMEOUT';
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(promesa), timeoutPromise]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

function esErrorTimeoutORed(err: any): boolean {
  if (!err) return false;
  const status = Number(err?.status || err?.statusCode || 0);
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || err?.details || err || '').toLowerCase();
  return (
    status === 504 ||
    status === 502 ||
    status === 503 ||
    status === 408 ||
    code === 'TIMEOUT' ||
    msg.includes('504') ||
    msg.includes('gateway timeout') ||
    msg.includes('tiempo de espera') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('connection pool') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('aborterror')
  );
}

function esErrorColumnaInexistente(err: any): boolean {
  if (!err) return false;
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
}

export default function GuisosPublicView({ onIrACartaBar }: GuisosPublicViewProps) {
  const [guisos, setGuisos] = useState<GuisoProgramado[]>([]);
  const [reservas, setReservas] = useState<ReservaGuiso[]>([]);
  const [mesasLocal, setMesasLocal] = useState<MesaLocal[]>([]);
  const [reservasMesas, setReservasMesas] = useState<ReservaMesa[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [configPago, setConfigPago] = useState<ConfiguracionPagoGuisos | null>(null);

  // Portal / Modal de Autogestión de Reservas
  const [mostrarModalGestion, setMostrarModalGestion] = useState<boolean>(false);
  const [telBusqueda, setTelBusqueda] = useState<string>('');
  const [busquedaRealizada, setBusquedaRealizada] = useState<boolean>(false);
  const [idReservaEnURL, setIdReservaEnURL] = useState<string | null>(null);
  const [reservaSeleccionada, setReservaSeleccionada] = useState<ReservaGuiso | null>(null);
  const [modoCambiarGuiso, setModoCambiarGuiso] = useState<boolean>(false);
  const [confirmandoCancelacion, setConfirmandoCancelacion] = useState<boolean>(false);
  const [procesandoGestion, setProcesandoGestion] = useState<boolean>(false);
  const [mensajeGestionOk, setMensajeGestionOk] = useState<string | null>(null);
  const [mensajeGestionError, setMensajeGestionError] = useState<string | null>(null);

  // Navegación estricta del Calendario Semanal (0 = Esta semana, 1 = Próxima semana)
  const [semanaOffset, setSemanaOffset] = useState<number>(0);
  const semanaAutoSeleccionadaRef = useRef<boolean>(false);
  const [diaSeleccionado, setDiaSeleccionado] = useState<string>('TODOS');
  const [excluidosAlergenos, setExcluidosAlergenos] = useState<string[]>([]);
  const [incluirTrazasEnFiltro, setIncluirTrazasEnFiltro] = useState<boolean>(false);

  // Estado del formulario interactivo de sugerencias
  const [mostrarFormSugerencias, setMostrarFormSugerencias] = useState<boolean>(false);
  const [sugerenciaPlato, setSugerenciaPlato] = useState<string>('');
  const [sugerenciaNombre, setSugerenciaNombre] = useState<string>('');
  const [sugerenciaContacto, setSugerenciaContacto] = useState<string>('');
  const [sugerenciaComentarios, setSugerenciaComentarios] = useState<string>('');
  const [enviandoSugerencia, setEnviandoSugerencia] = useState<boolean>(false);
  const [sugerenciaEnviada, setSugerenciaEnviada] = useState<boolean>(false);
  const [errorSugerencia, setErrorSugerencia] = useState<string | null>(null);
  const [modalAlergenosAbierto, setModalAlergenosAbierto] = useState<boolean>(false);

  // Estado del Modal de Reserva
  const [guisoActivoModal, setGuisoActivoModal] = useState<GuisoProgramado | null>(null);
  const [nombreCliente, setNombreCliente] = useState<string>('');
  const [telefonoCliente, setTelefonoCliente] = useState<string>('');
  const [emailCliente, setEmailCliente] = useState<string>('');
  const [racionesReserva, setRacionesReserva] = useState<number>(1);
  const [modalidadReserva, setModalidadReserva] = useState<ModalidadReservaGuiso>('barra');
  const [horaServicio, setHoraServicio] = useState<string>('14:00');
  const [zonaPreferida, setZonaPreferida] = useState<'interior' | 'terraza_fumadores' | 'terraza_no_fumadores'>('interior');
  const [comensalesMesa, setComensalesMesa] = useState<number>(1);
  const [enviandoReserva, setEnviandoReserva] = useState<boolean>(false);
  const [errorReserva, setErrorReserva] = useState<string | null>(null);
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState<boolean>(false);

  // Estado para aviso de reserva duplicada ("YA TIENES UNA RESERVA")
  const [reservaDuplicadaAviso, setReservaDuplicadaAviso] = useState<{
    reservaExistente: ReservaGuiso;
    guiso: GuisoProgramado;
    racionesNuevasAñadir: number;
  } | null>(null);
  const [actualizandoDuplicada, setActualizandoDuplicada] = useState<boolean>(false);

  // Paso de confirmación post-reserva dentro del modal
  const [reservaCompletada, setReservaCompletada] = useState<{
    reserva: ReservaGuiso;
    guiso: GuisoProgramado;
    yaEstabaConfirmado: boolean;
    recienConfirmadoConEstaReserva: boolean;
    racionesTotalesAhora: number;
    enlaceWhatsApp: string;
    horaLimiteHumana?: string;
    enlaceGestion?: string;
  } | null>(null);

  const diasSemana = useMemo(() => construirDiasSemana(semanaOffset), [semanaOffset]);
  const diasEstaSemana = useMemo(() => construirDiasSemana(0), []);
  const diasProximaSemana = useMemo(() => construirDiasSemana(1), []);

  const cargarDatos = async () => {
    try {
      const [resGuisos, resReservas, resMesas, resReservasMesas] = await Promise.all([
        supabase.from('guisos_programados').select('*').order('fecha', { ascending: true }),
        supabase.from('reservas_guisos').select('*'),
        supabase.from('mesas_local').select('*'),
        supabase.from('reservas_mesas').select('*')
      ]);

      if (!resGuisos.error && resGuisos.data) {
        const listaGuisos = resGuisos.data as GuisoProgramado[];
        setGuisos(listaGuisos);

        if (!semanaAutoSeleccionadaRef.current) {
          semanaAutoSeleccionadaRef.current = true;
          const setActual = new Set(diasEstaSemana.map((d) => d.fecha));
          const setSig = new Set(diasProximaSemana.map((d) => d.fecha));
          if (listaGuisos.some((g) => setActual.has(g.fecha))) {
            setSemanaOffset(0);
          } else if (listaGuisos.some((g) => setSig.has(g.fecha))) {
            setSemanaOffset(1);
          } else {
            const hoyISO = formatFechaISO(new Date());
            const futuro = listaGuisos.find((g) => g.fecha >= hoyISO);
            if (futuro && diasEstaSemana[0]?.fecha) {
              const lunesActual = new Date(`${diasEstaSemana[0].fecha}T00:00:00`);
              const fechaGuiso = new Date(`${futuro.fecha}T00:00:00`);
              const diffDias = Math.floor((fechaGuiso.getTime() - lunesActual.getTime()) / 86400000);
              const offsetCalculado = Math.max(0, Math.floor(diffDias / 7));
              setSemanaOffset(offsetCalculado);
            }
          }
        }
      }
      if (!resReservas.error && resReservas.data) {
        setReservas(resReservas.data as ReservaGuiso[]);
      }
      if (!resMesas.error && resMesas.data) {
        setMesasLocal(resMesas.data as MesaLocal[]);
      }
      if (!resReservasMesas.error && resReservasMesas.data) {
        setReservasMesas(resReservasMesas.data as ReservaMesa[]);
      }
    } catch (err) {
      console.error('Error cargando guisos y mesas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!GUISOS_PEDIDOS_ACTIVOS) {
      setLoading(false);
      return;
    }

    // Detectar enlace de autogestión de reserva directa desde URL (?reserva=UUID#guisos)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const paramReserva = urlParams.get('reserva');
      if (paramReserva && paramReserva.trim()) {
        setIdReservaEnURL(paramReserva.trim());
        setMostrarModalGestion(true);
      }
    } catch {}

    // Cargar configuración de plazos y pagos
    cargarConfiguracionGuisosDB()
      .then(setConfigPago)
      .catch((e) => console.warn('Aviso cargando config_guisos:', e));

    // Limpieza de reservas con plazo de pago expirado (estrictamente SIN disparo de emails desde el cliente público)
    limpiarReservasExpiradasEnDB({ notificarPorEmail: false }).catch((e) =>
      console.warn('Aviso limpiando reservas expiradas:', e)
    );

    cargarDatos();

    const channel = supabase
      .channel('public-guisos-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guisos_programados' }, () => {
        cargarDatos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservas_guisos' }, () => {
        cargarDatos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas_local' }, () => {
        cargarDatos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservas_mesas' }, () => {
        cargarDatos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Autoseleccionar la reserva si el cliente entró con ?reserva=UUID
  useEffect(() => {
    if (idReservaEnURL && reservas.length > 0) {
      const encontrada = reservas.find((r) => r.id === idReservaEnURL);
      if (encontrada) {
        setReservaSeleccionada(encontrada);
      }
    }
  }, [idReservaEnURL, reservas]);

  // Mapa de raciones reservadas en vivo por cada guiso_id (ignora expiradas y canceladas)
  const racionesPorGuiso = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const r of reservas) {
      if (r.estado_pago === 'expirado' || r.estado_pago === 'cancelado') continue;
      const prev = mapa.get(r.guiso_id) || 0;
      mapa.set(r.guiso_id, prev + Number(r.raciones || 0));
    }
    return mapa;
  }, [reservas]);

  // Conjuntos estrictos de los 7 días (Lunes a Domingo) para no mezclar semanas nunca
  const fechasDeLaSemanaSet = useMemo(() => {
    return new Set(diasSemana.map((d) => d.fecha));
  }, [diasSemana]);

  const cantidadGuisosEstaSemana = useMemo(() => {
    const setActual = new Set(diasEstaSemana.map((d) => d.fecha));
    return guisos.filter((g) => setActual.has(g.fecha)).length;
  }, [guisos, diasEstaSemana]);

  const cantidadGuisosProximaSemana = useMemo(() => {
    const setSig = new Set(diasProximaSemana.map((d) => d.fecha));
    return guisos.filter((g) => setSig.has(g.fecha)).length;
  }, [guisos, diasProximaSemana]);

  // FILTRO ESTRICTO: "Semana completa" muestra ÚNICAMENTE los guisos entre Lunes y Domingo de la semana seleccionada
  const guisosSemanaBase = useMemo(() => {
    const enSemana = guisos.filter((g) => fechasDeLaSemanaSet.has(g.fecha));
    if (diaSeleccionado === 'TODOS') return enSemana;
    return enSemana.filter((g) => g.fecha === diaSeleccionado);
  }, [guisos, fechasDeLaSemanaSet, diaSeleccionado]);

  const guisosSemanaActiva = useMemo(() => {
    return guisosSemanaBase.filter((g) =>
      cumpleFiltroAlergenos(g.alergenos, g.trazas, excluidosAlergenos, incluirTrazasEnFiltro)
    );
  }, [guisosSemanaBase, excluidosAlergenos, incluirTrazasEnFiltro]);

  const rangoSemanaTexto = useMemo(() => {
    if (diasSemana.length < 7) return '';
    return `${diasSemana[0].diaMes} — ${diasSemana[6].diaMes}`;
  }, [diasSemana]);

  // Disponibilidad de mesas activas en tiempo real por franja horaria para el modal de reserva
  const disponibilidadMesasModal = useMemo(() => {
    if (!guisoActivoModal) {
      return {
        interiorLibres: 0,
        interiorTotal: 0,
        terrazaFumadoresLibres: 0,
        terrazaFumadoresTotal: 0,
        terrazaNoFumadoresLibres: 0,
        terrazaNoFumadoresTotal: 0,
        hayMesasEnZonaElegida: false,
        hayAlgunaMesaEnLocal: false
      };
    }

    const fechaPlato = guisoActivoModal.fecha;
    // Reservas confirmadas de mesa en esa misma fecha y hora
    const reservasEnTurno = reservasMesas.filter(
      (r) =>
        r.fecha === fechaPlato &&
        (r.hora_servicio || (r as any).hora) === horaServicio &&
        r.estado === 'confirmada'
    );
    const mesasOcupadasIds = new Set(reservasEnTurno.map((r) => r.mesa_id).filter(Boolean));

    const normZonaGuiso = (z?: string | null) =>
      z === 'terraza_fumadores'
        ? 'terraza_fumadores'
        : z === 'terraza_no_fumadores' || z === 'terraza'
        ? 'terraza_no_fumadores'
        : 'interior';

    const activasInterior = mesasLocal.filter((m) => normZonaGuiso(m.zona) === 'interior' && m.activa);
    const activasTerrazaFum = mesasLocal.filter((m) => normZonaGuiso(m.zona) === 'terraza_fumadores' && m.activa);
    const activasTerrazaNoFum = mesasLocal.filter((m) => normZonaGuiso(m.zona) === 'terraza_no_fumadores' && m.activa);

    const interiorLibres = activasInterior.filter((m) => !mesasOcupadasIds.has(m.id)).length;
    const terrazaFumadoresLibres = activasTerrazaFum.filter((m) => !mesasOcupadasIds.has(m.id)).length;
    const terrazaNoFumadoresLibres = activasTerrazaNoFum.filter((m) => !mesasOcupadasIds.has(m.id)).length;

    const hayAlgunaMesaEnLocal =
      interiorLibres > 0 || terrazaFumadoresLibres > 0 || terrazaNoFumadoresLibres > 0;
    const hayMesasEnZonaElegida =
      zonaPreferida === 'interior'
        ? interiorLibres > 0
        : zonaPreferida === 'terraza_fumadores'
        ? terrazaFumadoresLibres > 0
        : terrazaNoFumadoresLibres > 0;

    return {
      interiorLibres,
      interiorTotal: activasInterior.length,
      terrazaFumadoresLibres,
      terrazaFumadoresTotal: activasTerrazaFum.length,
      terrazaNoFumadoresLibres,
      terrazaNoFumadoresTotal: activasTerrazaNoFum.length,
      hayMesasEnZonaElegida,
      hayAlgunaMesaEnLocal
    };
  }, [guisoActivoModal, horaServicio, zonaPreferida, mesasLocal, reservasMesas]);

  const abrirModalReserva = (guiso: GuisoProgramado) => {
    if (haSuperadoFechaHoraCorte(guiso)) {
      return;
    }
    setGuisoActivoModal(guiso);
    setReservaCompletada(null);
    setErrorReserva(null);
    setRacionesReserva(1);
    setComensalesMesa(1);
    setHoraServicio('14:00');
    setZonaPreferida('interior');
    setModalidadReserva('barra');
    setAceptaPrivacidad(false);
  };

  const cerrarModalReserva = () => {
    setGuisoActivoModal(null);
    setReservaCompletada(null);
    setErrorReserva(null);
    setReservaDuplicadaAviso(null);
    setAceptaPrivacidad(false);
  };

  const handleConfirmarReserva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guisoActivoModal || enviandoReserva) return;

    if (haSuperadoFechaHoraCorte(guisoActivoModal)) {
      setErrorReserva(
        `El plazo de preventa para este plato finalizó (${formatearFechaCorteHumana(guisoActivoModal)}).`
      );
      return;
    }

    if (nombreCliente.trim().length < 2) {
      setErrorReserva('Por favor, indica tu nombre para anotar tu ración.');
      return;
    }
    if (telefonoCliente.replace(/\D+/g, '').length < 9) {
      setErrorReserva('Introduce un teléfono / WhatsApp válido (mínimo 9 dígitos) para avisarte.');
      return;
    }

    setEnviandoReserva(true);
    setErrorReserva(null);

    try {
      // 1. COMPROBACIÓN PREVIA DE DUPLICADOS POR TELÉFONO Y PLATO/DÍA:
      const telNumeros = telefonoCliente.replace(/\D/g, '');
      const ultimos9 = telNumeros.length >= 9 ? telNumeros.slice(-9) : telNumeros;

      // Consultar en Supabase reservas activas ('pendiente' o 'pagado') para este guiso
      const { data: reservasExistentes, error: errDuplicadas } = await ejecutarConTimeout(
        supabase
          .from('reservas_guisos')
          .select('id, guiso_id, nombre_cliente, telefono, email, raciones, modalidad, estado_pago, comensales, mesa_id, hora_servicio, zona_preferida')
          .eq('guiso_id', guisoActivoModal.id)
          .in('estado_pago', ['pendiente', 'pagado']),
        SUPABASE_TIMEOUT_MS,
        'El servidor tardó demasiado al comprobar reservas previas (504). Inténtalo de nuevo.'
      );

      if (errDuplicadas) {
        throw errDuplicadas;
      }

      const duplicada = (reservasExistentes || []).find((r) => {
        const telR = (r.telefono || '').replace(/\D/g, '');
        const r9 = telR.length >= 9 ? telR.slice(-9) : telR;
        return r9 === ultimos9 || (telNumeros.length >= 7 && telR === telNumeros);
      });

      if (duplicada) {
        setEnviandoReserva(false);
        setReservaDuplicadaAviso({
          reservaExistente: duplicada as ReservaGuiso,
          guiso: guisoActivoModal,
          racionesNuevasAñadir: Math.max(1, Number(racionesReserva || 1))
        });
        return;
      }
      const racionesPrevias = racionesPorGuiso.get(guisoActivoModal.id) || 0;
      const yaEstabaConfirmado = guisoActivoModal.estado === 'confirmado';
      const racionesNuevas = Math.max(1, Number(racionesReserva || 1));
      const nuevoTotalRaciones = racionesPrevias + racionesNuevas;
      const alcanzaMinimoAhora =
        guisoActivoModal.estado === 'buscando_minimo' &&
        nuevoTotalRaciones >= Number(guisoActivoModal.min_raciones || 1);

      // Con pago directo en el local no se aplica caducidad automática por falta de prepago
      const expiraISO: string | null = null;

      // Si es comer en el local, buscar y asignar mesa libre en la zona elegida
      let mesaAsignadaId: string | null = null;
      if (modalidadReserva === 'barra') {
        const reservasEnTurno = reservasMesas.filter(
          (r) =>
            r.fecha === guisoActivoModal.fecha &&
            (r.hora_servicio || (r as any).hora) === horaServicio &&
            r.estado === 'confirmada'
        );
        const ocupadasIds = new Set(reservasEnTurno.map((r) => r.mesa_id).filter(Boolean));
        const mesasLibresEnZona = mesasLocal.filter(
          (m) =>
            m.activa &&
            (m.zona === zonaPreferida ||
              (zonaPreferida === 'terraza_no_fumadores' && m.zona === 'terraza')) &&
            !ocupadasIds.has(m.id)
        );

        if (mesasLibresEnZona.length > 0) {
          mesaAsignadaId = mesasLibresEnZona[0].id;
        } else {
          // Si en esa zona no hay pero en la otra sí, usar la otra zona
          const mesasLibresOtra = mesasLocal.filter(
            (m) => m.activa && !ocupadasIds.has(m.id)
          );
          if (mesasLibresOtra.length > 0) {
            mesaAsignadaId = mesasLibresOtra[0].id;
          }
        }
      }

      const importeTotalCalculado = calcularImporteReserva(
        guisoActivoModal,
        racionesNuevas,
        modalidadReserva
      );

      const nuevaReservaPayload = {
        guiso_id: guisoActivoModal.id,
        nombre_cliente: nombreCliente.trim(),
        telefono: telefonoCliente.trim(),
        email: emailCliente.trim() ? emailCliente.trim() : null,
        raciones: racionesNuevas,
        modalidad: modalidadReserva,
        importe_total: importeTotalCalculado,
        estado_pago: 'pendiente' as const,
        expira_pago_at: expiraISO,
        hora_servicio: horaServicio,
        zona_preferida: modalidadReserva === 'barra' ? zonaPreferida : 'interior',
        comensales: modalidadReserva === 'barra' ? comensalesMesa : racionesNuevas,
        mesa_id: mesaAsignadaId
      };

      let reservaInsertadaFinal: any = null;
      const { data: reservaInsertada, error: insertError } = await ejecutarConTimeout(
        supabase
          .from('reservas_guisos')
          .insert([nuevaReservaPayload])
          .select()
          .single(),
        SUPABASE_TIMEOUT_MS,
        'El servidor tardó demasiado en registrar la reserva (504). Antes de reintentar, comprueba si ya aparece registrada o vuelve a pulsar el botón.'
      );

      if (insertError) {
        // Solo hacer fallback si faltan columnas nuevas en la tabla; nunca reintentar un 504/timeout automáticamente
        if (esErrorColumnaInexistente(insertError)) {
          const payloadMinimo = {
            guiso_id: guisoActivoModal.id,
            nombre_cliente: nombreCliente.trim(),
            telefono: telefonoCliente.trim(),
            email: emailCliente.trim() ? emailCliente.trim() : null,
            raciones: racionesNuevas,
            modalidad: modalidadReserva,
            estado_pago: 'pendiente' as const,
            expira_pago_at: expiraISO
          };
          const { data: reservaFallback, error: errFallback } = await ejecutarConTimeout(
            supabase
              .from('reservas_guisos')
              .insert([payloadMinimo])
              .select()
              .single(),
            SUPABASE_TIMEOUT_MS,
            'El servidor tardó demasiado en registrar la reserva (504).'
          );
          if (errFallback) throw errFallback;
          reservaInsertadaFinal = reservaFallback;
        } else {
          throw insertError;
        }
      } else {
        reservaInsertadaFinal = reservaInsertada;
      }

      const idReservaGuisoFinal =
        (reservaInsertadaFinal as any)?.id || crypto.randomUUID();

      // Si es comer en el local, registrar también en reservas_mesas (usando las columnas reales de la tabla)
      if (modalidadReserva === 'barra') {
        try {
          const { error: errMesa } = await ejecutarConTimeout(
            supabase.from('reservas_mesas').insert([
              {
                mesa_id: mesaAsignadaId,
                reserva_guiso_id: idReservaGuisoFinal,
                fecha: guisoActivoModal.fecha,
                hora: horaServicio,
                zona: zonaPreferida,
                comensales: comensalesMesa,
                nombre_cliente: nombreCliente.trim(),
                telefono: telefonoCliente.trim(),
                origen: 'guisos_web',
                estado: 'confirmada',
                notas: `Reserva con ${racionesNuevas} raciones de "${guisoActivoModal.nombre_plato}"`
              }
            ]),
            10000
          );
          if (errMesa) console.warn('Aviso guardando en reservas_mesas:', errMesa);
        } catch (errMesa) {
          console.warn('Aviso guardando en reservas_mesas:', errMesa);
        }
      }

      let guisoActualizado: GuisoProgramado = { ...guisoActivoModal };

      // LÓGICA HÍBRIDA: El trigger trg_auto_confirmar_guiso ya actualiza a 'confirmado' en BD;
      // sincronizamos en cliente solo si hace falta y sin bloquear la confirmación si hubiera contención.
      if (alcanzaMinimoAhora) {
        try {
          const { error: updateErr } = await ejecutarConTimeout(
            supabase
              .from('guisos_programados')
              .update({ estado: 'confirmado' })
              .eq('id', guisoActivoModal.id),
            8000
          );

          if (!updateErr) {
            guisoActualizado = { ...guisoActivoModal, estado: 'confirmado' };

            // Actualizar expira_pago_at a las reservas que ya estaban inscritas
            if (expiraISO) {
              await ejecutarConTimeout(
                supabase
                  .from('reservas_guisos')
                  .update({ expira_pago_at: expiraISO })
                  .eq('guiso_id', guisoActivoModal.id)
                  .eq('estado_pago', 'pendiente'),
                8000
              ).catch(() => {});
            }

            // Disparar aviso 'plato_confirmado_pago' a todos los clientes que ya estaban en lista de espera
            const inscritosPrevios = reservas.filter(
              (r) =>
                r.guiso_id === guisoActivoModal.id &&
                r.email &&
                r.email.includes('@') &&
                r.estado_pago !== 'cancelado' &&
                r.estado_pago !== 'expirado'
            );
            for (const prevRes of inscritosPrevios) {
              dispararEmailGuiso({
                tipo: 'plato_confirmado_pago',
                reserva: { ...prevRes, expira_pago_at: expiraISO },
                guiso: guisoActualizado,
                horaLimiteHumana: formatearHoraLimiteHumana(expiraISO),
                enlaceGestion: generarEnlaceGestionCliente(prevRes.id)
              }).catch((e) => console.warn('Error enviando email confirmacion guiso en cola:', e));
            }
          }
        } catch (errConfirm) {
          console.warn('Aviso confirmando guiso tras reserva:', errConfirm);
          guisoActualizado = { ...guisoActivoModal, estado: 'confirmado' };
        }
      }

      const reservaFinalObj: ReservaGuiso = (reservaInsertadaFinal as ReservaGuiso) || {
        id: idReservaGuisoFinal,
        ...nuevaReservaPayload
      };

      const platoConfirmadoFinal = yaEstabaConfirmado || alcanzaMinimoAhora;
      const enlaceWA = generarEnlaceWhatsAppClienteABar(
        reservaFinalObj,
        guisoActualizado,
        platoConfirmadoFinal
      );

      const horaHumana = formatearHoraLimiteHumana(expiraISO);
      const enlaceGestionFinal = generarEnlaceGestionCliente(idReservaGuisoFinal);

      // Enviar correo al nuevo cliente (reserva_en_cola o plato_confirmado_pago con datos de Bizum)
      dispararEmailGuiso({
        tipo: platoConfirmadoFinal ? 'plato_confirmado_pago' : 'reserva_en_cola',
        reserva: reservaFinalObj,
        guiso: guisoActualizado,
        horaLimiteHumana: horaHumana,
        enlaceGestion: enlaceGestionFinal,
        zonaMesa:
          modalidadReserva === 'barra'
            ? `${
                zonaPreferida === 'terraza_fumadores'
                  ? '🚬 Terraza Fumadores'
                  : zonaPreferida === 'terraza_no_fumadores'
                  ? '☀️ Terraza No Fumadores'
                  : '🏠 Salón Interior'
              } (Mesa asignada)`
            : `🛍️ Para llevar (Recogida ${horaServicio})`
      }).catch((err) => console.warn('Aviso notificación email:', err));

      await ejecutarConTimeout(cargarDatos(), 10000).catch((errLoad) =>
        console.warn('Aviso recargando datos tras confirmar reserva:', errLoad)
      );

      setReservaCompletada({
        reserva: reservaFinalObj,
        guiso: guisoActualizado,
        yaEstabaConfirmado,
        recienConfirmadoConEstaReserva: alcanzaMinimoAhora,
        racionesTotalesAhora: nuevoTotalRaciones,
        enlaceWhatsApp: enlaceWA,
        horaLimiteHumana: horaHumana,
        enlaceGestion: enlaceGestionFinal
      });
    } catch (err: any) {
      console.error('Error registrando reserva en reservas_guisos:', err);
      if (esErrorTimeoutORed(err)) {
        setErrorReserva(
          'El servidor tardó demasiado en responder (error 504 / tiempo de espera agotado). Por seguridad, puedes volver a pulsar el botón para comprobar si ya se registró tu reserva sin duplicarla.'
        );
      } else {
        setErrorReserva(
          'No se pudo registrar la reserva en este momento: ' + (err?.message || 'Inténtalo de nuevo')
        );
      }
    } finally {
      setEnviandoReserva(false);
    }
  };

  // ACCIÓN RÁPIDA: Añadir ración/es extra a la reserva existente detectada por duplicidad
  const handleSumarRacionesAReservaExistente = async () => {
    if (!reservaDuplicadaAviso || actualizandoDuplicada) return;
    setActualizandoDuplicada(true);

    try {
      const { reservaExistente, guiso, racionesNuevasAñadir } = reservaDuplicadaAviso;
      const racionesTotales = (reservaExistente.raciones || 1) + racionesNuevasAñadir;
      const comensalesNuevos =
        reservaExistente.modalidad === 'barra'
          ? (reservaExistente.comensales || reservaExistente.raciones || 1) + racionesNuevasAñadir
          : racionesTotales;

      const nuevoImporteTotal = calcularImporteReserva(
        guiso,
        racionesTotales,
        reservaExistente.modalidad
      );

      // Actualizar raciones, comensales e importe_total en reservas_guisos (fallback solo si falta columna)
      const { error: updErr } = await ejecutarConTimeout(
        supabase
          .from('reservas_guisos')
          .update({
            raciones: racionesTotales,
            comensales: comensalesNuevos,
            importe_total: nuevoImporteTotal
          })
          .eq('id', reservaExistente.id),
        SUPABASE_TIMEOUT_MS,
        'El servidor tardó demasiado en actualizar tu reserva (504). Inténtalo de nuevo.'
      );

      if (updErr) {
        if (esErrorColumnaInexistente(updErr)) {
          const { error: updFallbackErr } = await ejecutarConTimeout(
            supabase
              .from('reservas_guisos')
              .update({
                raciones: racionesTotales,
                comensales: comensalesNuevos
              })
              .eq('id', reservaExistente.id),
            SUPABASE_TIMEOUT_MS,
            'El servidor tardó demasiado en actualizar tu reserva (504).'
          );
          if (updFallbackErr) throw updFallbackErr;
        } else {
          throw updErr;
        }
      }

      // Si tiene mesa asignada en reservas_mesas, actualizar comensales y nota
      try {
        await supabase
          .from('reservas_mesas')
          .update({
            comensales: comensalesNuevos,
            notas: `Reserva con ${racionesTotales} raciones de "${guiso.nombre_plato}"`
          })
          .eq('reserva_guiso_id', reservaExistente.id);
      } catch (errMesa) {
        console.warn('Aviso actualizando comensales en mesa:', errMesa);
      }

      // Comprobar si con este incremento el guiso alcanza min_raciones
      const racionesPrevias = racionesPorGuiso.get(guiso.id) || 0;
      const nuevoTotalRaciones = racionesPrevias + racionesNuevasAñadir;
      const yaEstabaConfirmado = guiso.estado === 'confirmado';
      const alcanzaMinimoAhora =
        guiso.estado === 'buscando_minimo' &&
        nuevoTotalRaciones >= Number(guiso.min_raciones || 1);

      let guisoActualizado = { ...guiso };
      const expiraISO: string | null = null;

      if (alcanzaMinimoAhora) {
        const { error: errConf } = await supabase
          .from('guisos_programados')
          .update({ estado: 'confirmado' })
          .eq('id', guiso.id);

        if (!errConf) {
          guisoActualizado = { ...guiso, estado: 'confirmado' };

          if (expiraISO) {
            await supabase
              .from('reservas_guisos')
              .update({ expira_pago_at: expiraISO })
              .eq('guiso_id', guiso.id)
              .eq('estado_pago', 'pendiente');
          }

          // Notificar por email a otros clientes en lista de espera
          const inscritosPrevios = reservas.filter(
            (r) =>
              r.guiso_id === guiso.id &&
              r.email &&
              r.email.includes('@') &&
              r.estado_pago !== 'cancelado' &&
              r.estado_pago !== 'expirado' &&
              r.id !== reservaExistente.id
          );
          for (const prevRes of inscritosPrevios) {
            dispararEmailGuiso({
              tipo: 'plato_confirmado_pago',
              reserva: { ...prevRes, expira_pago_at: expiraISO },
              guiso: guisoActualizado,
              horaLimiteHumana: formatearHoraLimiteHumana(expiraISO),
              enlaceGestion: generarEnlaceGestionCliente(prevRes.id)
            }).catch(() => {});
          }
        }
      }

      const reservaActualizadaObj: ReservaGuiso = {
        ...reservaExistente,
        raciones: racionesTotales,
        comensales: comensalesNuevos,
        expira_pago_at: expiraISO
      };

      const platoConfirmadoFinal = yaEstabaConfirmado || alcanzaMinimoAhora;
      const enlaceWA = generarEnlaceWhatsAppClienteABar(
        reservaActualizadaObj,
        guisoActualizado,
        platoConfirmadoFinal
      );
      const horaHumana = formatearHoraLimiteHumana(expiraISO);
      const enlaceGestionFinal = generarEnlaceGestionCliente(reservaExistente.id);

      if (reservaExistente.email && reservaExistente.email.includes('@')) {
        dispararEmailGuiso({
          tipo: platoConfirmadoFinal ? 'plato_confirmado_pago' : 'reserva_en_cola',
          reserva: reservaActualizadaObj,
          guiso: guisoActualizado,
          horaLimiteHumana: horaHumana,
          enlaceGestion: enlaceGestionFinal,
          zonaMesa:
            reservaExistente.modalidad === 'barra'
              ? `${
                  reservaExistente.zona_preferida === 'terraza_fumadores'
                    ? '🚬 Terraza Fumadores'
                    : reservaExistente.zona_preferida === 'terraza_no_fumadores' ||
                      reservaExistente.zona_preferida === 'terraza'
                    ? '☀️ Terraza No Fumadores'
                    : '🏠 Salón Interior'
                } (Reserva ampliada)`
              : `🛍️ Para llevar (Recogida ${reservaExistente.hora_servicio || '14:00'})`
        }).catch((err) => console.warn('Aviso email ampliación reserva:', err));
      }

      await ejecutarConTimeout(cargarDatos(), 10000).catch((errLoad) =>
        console.warn('Aviso recargando datos tras ampliar reserva:', errLoad)
      );

      setReservaDuplicadaAviso(null);
      setReservaCompletada({
        reserva: reservaActualizadaObj,
        guiso: guisoActualizado,
        yaEstabaConfirmado,
        recienConfirmadoConEstaReserva: alcanzaMinimoAhora,
        racionesTotalesAhora: nuevoTotalRaciones,
        enlaceWhatsApp: enlaceWA,
        horaLimiteHumana: horaHumana,
        enlaceGestion: enlaceGestionFinal
      });
    } catch (err: any) {
      console.error('Error ampliando reserva existente:', err);
      alert('Error al ampliar la reserva existente: ' + (err?.message || 'Inténtalo de nuevo'));
    } finally {
      setActualizandoDuplicada(false);
    }
  };

  // MÉTODOS DE AUTOGESTIÓN DE RESERVAS PARA EL CLIENTE
  const handleBuscarReservasPorTelefono = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusquedaRealizada(true);
    setMensajeGestionError(null);
    setMensajeGestionOk(null);

    const limpio = telBusqueda.replace(/\D/g, '');
    if (limpio.length < 6 && telBusqueda.trim().length < 8) {
      setMensajeGestionError('Por favor, introduce al menos 6 dígitos de tu número de teléfono.');
      return;
    }

    const encontradas = reservas.filter((r) => {
      const tel = (r.telefono || '').replace(/\D/g, '');
      return tel.endsWith(limpio) || tel === limpio || r.id === telBusqueda.trim();
    });

    if (encontradas.length === 1) {
      setReservaSeleccionada(encontradas[0]);
    } else if (encontradas.length === 0) {
      setReservaSeleccionada(null);
    }
  };

  const reservasEncontradasPorTelefono = useMemo(() => {
    if (!busquedaRealizada) return [];
    const limpio = telBusqueda.replace(/\D/g, '');
    if (!limpio && !telBusqueda.trim()) return [];
    return reservas.filter((r) => {
      const tel = (r.telefono || '').replace(/\D/g, '');
      return tel.endsWith(limpio) || tel === limpio || r.id === telBusqueda.trim();
    });
  }, [busquedaRealizada, telBusqueda, reservas]);

  const handleCambiarGuiso = async (nuevoGuiso: GuisoProgramado) => {
    if (!reservaSeleccionada || procesandoGestion) return;
    if (haSuperadoFechaHoraCorte(nuevoGuiso)) {
      setMensajeGestionError(`El plazo para apuntarse a "${nuevoGuiso.nombre_plato}" ha finalizado.`);
      return;
    }

    setProcesandoGestion(true);
    setMensajeGestionError(null);
    setMensajeGestionOk(null);

    try {
      const nuevoExpiraISO: string | null = null;

      // 1. Actualizar reserva_guiso
      const { error: errUpdateRes } = await supabase
        .from('reservas_guisos')
        .update({
          guiso_id: nuevoGuiso.id,
          expira_pago_at: nuevoExpiraISO,
          estado_pago: 'pendiente'
        })
        .eq('id', reservaSeleccionada.id);

      if (errUpdateRes) throw errUpdateRes;

      // 2. Si tenía mesa asignada en local, actualizar fecha y notas en reservas_mesas
      try {
        await supabase
          .from('reservas_mesas')
          .update({
            fecha: nuevoGuiso.fecha,
            notas: `Reserva cambiada al plato: ${nuevoGuiso.nombre_plato}`
          })
          .eq('reserva_guiso_id', reservaSeleccionada.id);
      } catch {}

      // 3. Comprobar si el nuevo guiso alcanza el mínimo ahora
      const racionesPreviasNuevo = racionesPorGuiso.get(nuevoGuiso.id) || 0;
      const totalNuevo = racionesPreviasNuevo + Number(reservaSeleccionada.raciones || 1);
      if (
        nuevoGuiso.estado === 'buscando_minimo' &&
        totalNuevo >= Number(nuevoGuiso.min_raciones || 1)
      ) {
        await supabase
          .from('guisos_programados')
          .update({ estado: 'confirmado' })
          .eq('id', nuevoGuiso.id);
      }

      // 4. Enviar email de plato_cambiado
      const reservaActualizada: ReservaGuiso = {
        ...reservaSeleccionada,
        guiso_id: nuevoGuiso.id,
        expira_pago_at: nuevoExpiraISO,
        estado_pago: 'pendiente'
      };

      if (reservaActualizada.email && reservaActualizada.email.includes('@')) {
        dispararEmailGuiso({
          tipo: 'plato_cambiado',
          reserva: reservaActualizada,
          guiso: nuevoGuiso,
          horaLimiteHumana: formatearHoraLimiteHumana(nuevoExpiraISO),
          enlaceGestion: generarEnlaceGestionCliente(reservaActualizada.id)
        }).catch((e) => console.warn('Error enviando email plato cambiado:', e));
      }

      setReservaSeleccionada(reservaActualizada);
      setModoCambiarGuiso(false);
      setMensajeGestionOk(
        `✅ Has cambiado tu reserva con éxito al plato "${nuevoGuiso.nombre_plato}" (${formatearFechaHumana(nuevoGuiso.fecha)}).`
      );
      await ejecutarConTimeout(cargarDatos(), 10000).catch((errLoad) =>
        console.warn('Aviso recargando datos tras ampliar reserva:', errLoad)
      );
    } catch (err: any) {
      setMensajeGestionError('Error al cambiar de guiso: ' + (err.message || String(err)));
    } finally {
      setProcesandoGestion(false);
    }
  };

  const handleCancelarReserva = async () => {
    if (!reservaSeleccionada || procesandoGestion) return;

    setProcesandoGestion(true);
    setMensajeGestionError(null);
    setMensajeGestionOk(null);

    try {
      // 1. Marcar reserva como cancelada y registrar aviso_cancelacion_enviado atómicamente
      const yaEnviadoAviso = Boolean((reservaSeleccionada as any).aviso_cancelacion_enviado);

      const { error: errRes } = await supabase
        .from('reservas_guisos')
        .update({
          estado_pago: 'cancelado',
          aviso_cancelacion_enviado: true
        })
        .eq('id', reservaSeleccionada.id);

      if (errRes) throw errRes;

      // 2. Liberar mesa en reservas_mesas
      try {
        await supabase
          .from('reservas_mesas')
          .update({ estado: 'cancelada' })
          .eq('reserva_guiso_id', reservaSeleccionada.id);
      } catch {}

      // 3. Enviar email de cancelación SOLO SI no se había enviado antes (idempotencia)
      const guisoActual = guisos.find((g) => g.id === reservaSeleccionada.guiso_id);
      if (!yaEnviadoAviso && guisoActual && reservaSeleccionada.email && reservaSeleccionada.email.includes('@')) {
        dispararEmailGuiso({
          tipo: 'reserva_cancelada',
          reserva: {
            ...reservaSeleccionada,
            aviso_cancelacion_enviado: true
          },
          guiso: guisoActual
        }).catch((e) => console.warn('Error enviando email cancelacion:', e));
      }

      setReservaSeleccionada({
        ...reservaSeleccionada,
        estado_pago: 'cancelado',
        aviso_cancelacion_enviado: true
      });
      setConfirmandoCancelacion(false);
      setMensajeGestionOk(
        'Tu reserva ha sido cancelada correctamente. Se han liberado tus raciones y tu mesa.'
      );
      await ejecutarConTimeout(cargarDatos(), 10000).catch((errLoad) =>
        console.warn('Aviso recargando datos tras ampliar reserva:', errLoad)
      );
    } catch (err: any) {
      setMensajeGestionError('Error al cancelar tu reserva: ' + (err.message || String(err)));
    } finally {
      setProcesandoGestion(false);
    }
  };

  const enviarSugerenciaGuiso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enviandoSugerencia) return;

    const platoLimpio = sugerenciaPlato.trim();
    if (!platoLimpio) {
      setErrorSugerencia('Por favor, indícanos qué plato o guiso te gustaría ver en la carta.');
      return;
    }

    setEnviandoSugerencia(true);
    setErrorSugerencia(null);

    try {
      const { error } = await supabase.from('sugerencias_guisos').insert([
        {
          plato_sugerido: platoLimpio,
          nombre_cliente: sugerenciaNombre.trim() || null,
          contacto: sugerenciaContacto.trim() || null,
          comentarios: sugerenciaComentarios.trim() || null
        }
      ]);

      if (error) {
        throw error;
      }

      setSugerenciaEnviada(true);
      setSugerenciaPlato('');
      setSugerenciaNombre('');
      setSugerenciaContacto('');
      setSugerenciaComentarios('');
    } catch (err) {
      console.error('Error guardando sugerencia de guiso:', err);
      setErrorSugerencia(
        'No hemos podido registrar tu sugerencia en este momento. Por favor, inténtalo de nuevo en unos segundos.'
      );
    } finally {
      setEnviandoSugerencia(false);
    }
  };

  const renderContenidoFormularioSugerencias = () =>
    sugerenciaEnviada ? (
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-6 text-center space-y-4">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-400">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-lg font-black text-white">
            ¡Gracias por tu propuesta!
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
            Hemos tomado nota de tu sugerencia para los próximos Guisos de la Casa. Si nos dejaste tu contacto, te avisaremos en cuanto encendamos los fogones.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setSugerenciaEnviada(false);
              setErrorSugerencia(null);
            }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wider shadow-[0_0_20px_rgba(245,158,11,0.25)] hover:opacity-95 transition-all cursor-pointer"
          >
            Enviar otra sugerencia
          </button>
          {GUISOS_PEDIDOS_ACTIVOS ? (
            <button
              type="button"
              onClick={() => setMostrarFormSugerencias(false)}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>Cerrar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onIrACartaBar}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <UtensilsCrossed className="h-4 w-4 text-amber-400" />
              <span>Ver Carta del Bar</span>
            </button>
          )}
        </div>
      </div>
    ) : (
      <form onSubmit={enviarSugerenciaGuiso} className="space-y-4">
        <div>
          <label
            htmlFor="sugerencia-plato"
            className="block text-xs font-black uppercase tracking-wider text-amber-300 mb-1.5"
          >
            Plato o guiso que te gustaría ver <span className="text-rose-400">*</span>
          </label>
          <input
            id="sugerencia-plato"
            type="text"
            required
            maxLength={150}
            value={sugerenciaPlato}
            onChange={(e) => setSugerenciaPlato(e.target.value)}
            placeholder="Carrillada en salsa, rabo de toro, fabada, lentejas caseras..."
            className="w-full rounded-xl bg-[#08090d] border border-white/15 focus:border-amber-400 focus:outline-none px-4 py-3 text-sm text-white placeholder:text-slate-500 transition-colors"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="sugerencia-nombre"
              className="block text-xs font-bold text-slate-300 mb-1.5"
            >
              Tu nombre <span className="text-slate-500 font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sugerencia-nombre"
                type="text"
                maxLength={100}
                value={sugerenciaNombre}
                onChange={(e) => setSugerenciaNombre(e.target.value)}
                placeholder="Ej: Laura, Carlos..."
                className="w-full rounded-xl bg-[#08090d] border border-white/15 focus:border-amber-400 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sugerencia-contacto"
              className="block text-xs font-bold text-slate-300 mb-1.5"
            >
              Email o teléfono <span className="text-slate-500 font-normal">(opcional)</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sugerencia-contacto"
                type="text"
                maxLength={120}
                value={sugerenciaContacto}
                onChange={(e) => setSugerenciaContacto(e.target.value)}
                placeholder="tu@email.com o 600 000 000"
                className="w-full rounded-xl bg-[#08090d] border border-white/15 focus:border-amber-400 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 transition-colors"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Déjanos tu contacto si quieres que te avisemos cuando lo estrenemos.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="sugerencia-comentarios"
            className="block text-xs font-bold text-slate-300 mb-1.5"
          >
            Comentarios o sugerencias <span className="text-slate-500 font-normal">(opcional)</span>
          </label>
          <textarea
            id="sugerencia-comentarios"
            rows={3}
            maxLength={500}
            value={sugerenciaComentarios}
            onChange={(e) => setSugerenciaComentarios(e.target.value)}
            placeholder="Cuéntanos cómo te gusta, si lo pedirías para comer aquí o para llevar, qué día prefieres..."
            className="w-full rounded-xl bg-[#08090d] border border-white/15 focus:border-amber-400 focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-500 transition-colors resize-y"
          />
        </div>

        {errorSugerencia && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorSugerencia}</span>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="submit"
            disabled={enviandoSugerencia}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wider shadow-[0_0_25px_rgba(245,158,11,0.3)] hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="h-4 w-4" />
            <span>{enviandoSugerencia ? 'Enviando propuesta...' : 'Enviar propuesta de guiso'}</span>
            {!enviandoSugerencia && <ArrowRight className="h-4 w-4" />}
          </button>

          {GUISOS_PEDIDOS_ACTIVOS ? (
            <button
              type="button"
              onClick={() => setMostrarFormSugerencias(false)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>Cancelar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onIrACartaBar}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <UtensilsCrossed className="h-3.5 w-3.5 text-amber-400" />
              <span>Mientras tanto, ver Carta del Bar</span>
            </button>
          )}
        </div>
      </form>
    );

  return (
    <main className="flex-grow">
      {/* HERO COMPACTO DE GUISOS DE LA CASA (#guisos) */}
      <section className="relative overflow-hidden py-10 sm:py-14 border-b border-white/[0.06] bg-gradient-to-b from-[#12101b] via-[#0c0d14] to-[#08090d]">
        <div className="max-w-5xl mx-auto px-5 text-center relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-950/80 backdrop-blur-md px-3.5 py-1.5 text-xs sm:text-sm font-bold text-amber-300 mb-4 shadow-[0_0_25px_rgba(245,158,11,0.2)]">
            <Flame className="w-4 h-4 text-amber-400 animate-pulse" />
            <span>
              {GUISOS_PEDIDOS_ACTIVOS
                ? 'Cocina Casera Bajo Demanda · Cero Desperdicio · Av. de Chinales 45, 14007 Córdoba'
                : 'Próximo Lanzamiento · Cocina Casera Tradicional · Av. de Chinales 45, 14007 Córdoba'}
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-tight">
            🍲 Guisos de la{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-300">
              Casa
            </span>
          </h1>

          {!GUISOS_PEDIDOS_ACTIVOS ? (
            <>
              {/* BANNER DE ESTADO: MUY PRONTO */}
              <div className="mt-5 max-w-2xl mx-auto rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-amber-500/15 px-5 py-4 shadow-[0_0_30px_rgba(245,158,11,0.18)]">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>En fase de preparación y lanzamiento</span>
                </div>
                <p className="mt-1.5 text-sm sm:text-base font-bold text-white">
                  Los Guisos a la Carta estarán disponibles muy pronto
                </p>
                <p className="mt-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Estamos ultimando los fogones y la selección de recetas. Muy pronto podrás reservar tus raciones directamente desde aquí.
                </p>
              </div>

              <p className="mt-5 text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                Así funcionará nuestro servicio de <strong className="text-amber-300">Guisos de la Casa</strong>:
                platos de cuchara y recetas tradicionales elaboradas <strong className="text-white">por encargo con antelación</strong> para garantizar la máxima calidad, ingredientes frescos y el punto exacto de cocción, ideales tanto para <strong className="text-white">comer en el local como para recoger</strong>.
              </p>

              {/* PASOS EXPLICATIVOS DE CÓMO FUNCIONARÁ EL SERVICIO */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto text-left">
                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-4 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center font-black text-sm shrink-0">
                    1
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Encarga con antelación</h3>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Elige tu guiso favorito de la programación semanal antes de la hora de cierre de encargos.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-4 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center font-black text-sm shrink-0">
                    2
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Cocina al punto exacto</h3>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Preparamos las raciones justas a fuego lento, sin prisas y evitando el desperdicio.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-4 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-black text-sm shrink-0">
                    3
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">En el local o para llevar</h3>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Disfrútalo recién hecho en nuestra sala o pásate a recogerlo listo para tu mesa.
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                Cada día proponemos nuestros mejores guisos tradicionales de cuchara.{' '}
                <strong className="text-amber-300">Apúntate gratis sin pagar nada por adelantado:</strong>{' '}
                confirmas por WhatsApp cuando se apruebe el plato y{' '}
                <strong className="text-white">pagas directamente en el local</strong>.
              </p>

              {/* PASOS EXPLICATIVOS CLAROS DE LA OPERATIVA */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center font-black text-sm shrink-0">
                    1
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Solicitud sin pago</h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Te apuntas en la web sin pagar nada por adelantado y recibes un <strong className="text-white">primer correo</strong> de confirmación de solicitud.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center font-black text-sm shrink-0">
                    2
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Plato aprobado</h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Al alcanzar el mínimo de raciones, recibes un <strong className="text-white">segundo correo</strong> confirmando que el guiso está aprobado.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-black text-sm shrink-0">
                    3
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Confirma por WhatsApp</h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Desde ese segundo correo abres nuestro{' '}
                      <a
                        href={`https://wa.me/${configPago?.telefonoWhatsAppBar || '34624262059'}?text=${encodeURIComponent('Hola, quiero apuntarme a un guiso')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-300 hover:text-emerald-200 underline"
                      >
                        WhatsApp (624 26 20 59)
                      </a>{' '}
                      para confirmar tu ración o recogida.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#0c0d14]/85 backdrop-blur p-3.5 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center font-black text-sm shrink-0">
                    4
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-white uppercase">Pago en el local</h3>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      <strong className="text-white">Pagas directamente en el local</strong> al disfrutarlo en sala o al pasar a recoger tu pedido.
                    </p>
                  </div>
                </div>
              </div>

              {/* PROMOCIONES DE LANZAMIENTO */}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl mx-auto text-left">
                <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/15 to-orange-500/10 px-4 py-3 flex items-center gap-3">
                  <span className="text-xl shrink-0">🎉</span>
                  <div>
                    <p className="text-xs sm:text-sm font-black text-amber-300">
                      10 % de descuento automático
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300">
                      En pedidos de <strong className="text-white">4 raciones o más</strong>.
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 to-cyan-500/10 px-4 py-3 flex items-center gap-3">
                  <span className="text-xl shrink-0">🥖🥤</span>
                  <div>
                    <p className="text-xs sm:text-sm font-black text-emerald-300">
                      Bebida y pan gratuitos
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-300">
                      Al elegir <strong className="text-white">comer en el local</strong> (1 por ración).
                    </p>
                  </div>
                </div>
              </div>

              {/* BOTÓN RÁPIDO PARA GESTIONAR O CONSULTAR RESERVA + SUGERIR GUISO */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMostrarModalGestion(true);
                    setMensajeGestionOk(null);
                    setMensajeGestionError(null);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/50 text-cyan-300 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(6,182,212,0.2)] transition-all cursor-pointer"
                >
                  <span>🔍</span>
                  <span>Gestionar / Cambiar mi reserva</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSugerenciaEnviada(false);
                    setErrorSugerencia(null);
                    setMostrarFormSugerencias(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/45 text-amber-200 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(245,158,11,0.18)] transition-all cursor-pointer"
                >
                  <span>💡</span>
                  <span>Sugerir un guiso para la carta</span>
                </button>
                <a
                  href={`https://wa.me/${configPago?.telefonoWhatsAppBar || '34624262059'}?text=${encodeURIComponent('Hola, quiero apuntarme a un guiso')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(16,185,129,0.2)] transition-all"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  <span>WhatsApp Guisos (624 26 20 59)</span>
                </a>
              </div>
            </>
          )}
        </div>
      </section>

      {!GUISOS_PEDIDOS_ACTIVOS ? (
        /* VISTA INFORMATIVA E INTERACTIVA DE PRE-LANZAMIENTO: FORMULARIO DE SUGERENCIAS */
        <section className="max-w-3xl mx-auto px-5 py-8 sm:py-10 space-y-6">
          <div className="rounded-3xl border border-amber-500/25 bg-gradient-to-b from-[#131722] to-[#0c0d14] p-6 sm:p-8 shadow-2xl">
            <div className="text-center space-y-2 mb-6">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <ChefHat className="h-6 w-6" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                ¿Qué guiso te gustaría que cocináramos?
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
                Queremos preparar la carta a vuestro gusto. Cuéntanos qué plato casero no puede faltar en nuestros fogones y ayúdanos a diseñar los primeros estrenos.
              </p>
            </div>

            {renderContenidoFormularioSugerencias()}
          </div>
        </section>
      ) : (
        /* CALENDARIO SEMANAL INTERACTIVO ESTRICTO (LUNES A DOMINGO) */
        <section id="guisos-calendario" className="max-w-6xl mx-auto px-5 py-8 space-y-6">
        {cantidadGuisosEstaSemana === 0 && cantidadGuisosProximaSemana === 0 && (
          <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/10 px-4 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg shadow-amber-950/25">
            <div className="text-xs sm:text-sm font-bold text-amber-100">
              🥂 Especial Nochevieja: 29, 30 y 31 de diciembre
            </div>
            <button
              type="button"
              onClick={() => {
                if (diasEstaSemana[0]?.fecha) {
                  const lunesActual = new Date(`${diasEstaSemana[0].fecha}T00:00:00`);
                  const fechaNochevieja = new Date('2026-12-29T00:00:00');
                  const diffDias = Math.floor((fechaNochevieja.getTime() - lunesActual.getTime()) / 86400000);
                  const offsetNV = Math.max(0, Math.floor(diffDias / 7));
                  setSemanaOffset(offsetNV);
                  setDiaSeleccionado('TODOS');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors shrink-0 self-start sm:self-auto"
            >
              <span>Ver platos</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="bg-[#0c0d14] border border-white/10 rounded-3xl p-4 sm:p-5 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 text-amber-400 text-[11px] font-black uppercase tracking-wider">
                <CalendarDays className="h-3.5 w-3.5" />
                <span>
                  {semanaOffset === 0
                    ? 'Esta Semana'
                    : semanaOffset === 1
                    ? 'Próxima Semana'
                    : 'Semana Programada'}{' '}
                  ({rangoSemanaTexto})
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
                Programación de Lunes a Domingo
              </h2>
            </div>

            {/* SELECTOR LIMPIO ESTA SEMANA / PRÓXIMA SEMANA + BOTÓN MI RESERVA */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setMostrarModalGestion(true);
                  setMensajeGestionOk(null);
                  setMensajeGestionError(null);
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold text-cyan-300 bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/40 cursor-pointer flex items-center gap-1.5"
                title="Buscar o modificar mi reserva existente"
              >
                <span>🔍</span>
                <span>Mi reserva</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSemanaOffset(0);
                  setDiaSeleccionado('TODOS');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all cursor-pointer border flex items-center gap-1.5 ${
                  semanaOffset === 0
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                <span>Esta semana</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    semanaOffset === 0
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-white/10 text-amber-300'
                  }`}
                >
                  {cantidadGuisosEstaSemana}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSemanaOffset(1);
                  setDiaSeleccionado('TODOS');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all cursor-pointer border flex items-center gap-1.5 ${
                  semanaOffset === 1
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                <span>Próxima semana ▶</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    semanaOffset === 1
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-white/10 text-amber-300'
                  }`}
                >
                  {cantidadGuisosProximaSemana}
                </span>
              </button>
            </div>
          </div>

          {/* PESTAÑAS INTERACTIVAS: SEMANA COMPLETA (ESTRICTA 7 DÍAS) + LUNES A DOMINGO */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <button
              type="button"
              onClick={() => setDiaSeleccionado('TODOS')}
              className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                diaSeleccionado === 'TODOS'
                  ? 'bg-gradient-to-br from-amber-500/25 to-orange-500/10 border-amber-400 text-white shadow-[0_0_20px_rgba(245,158,11,0.2)]'
                  : 'bg-[#131722]/80 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <span className="text-xs font-black uppercase text-amber-400">Semana completa</span>
              <div>
                <span className="text-xs sm:text-sm font-black mt-0.5 block">Lun - Dom</span>
                <span className="text-xs text-slate-400 block">{rangoSemanaTexto}</span>
              </div>
            </button>

            {diasSemana.map((dia) => {
              const guisosDelDia = guisos.filter((g) => g.fecha === dia.fecha);
              const confirmadosDia = guisosDelDia.filter((g) => g.estado === 'confirmado').length;
              const seleccionado = diaSeleccionado === dia.fecha;
              const esFinDeSemanaCerrado =
                (dia.nombre === 'Sábado' || dia.nombre === 'Domingo') && guisosDelDia.length === 0;

              return (
                <button
                  key={dia.fecha}
                  type="button"
                  disabled={esFinDeSemanaCerrado}
                  onClick={() => {
                    if (!esFinDeSemanaCerrado) setDiaSeleccionado(dia.fecha);
                  }}
                  className={`p-2.5 rounded-2xl border text-left transition-all flex flex-col justify-between relative ${
                    esFinDeSemanaCerrado
                      ? 'bg-[#0b0d14]/60 border-white/5 text-slate-500 opacity-60 cursor-not-allowed'
                      : seleccionado
                      ? 'bg-gradient-to-br from-cyan-500/25 to-blue-600/15 border-cyan-400 text-white shadow-[0_0_20px_rgba(0,242,254,0.2)] cursor-pointer'
                      : 'bg-[#131722]/80 border-white/10 text-slate-300 hover:border-white/25 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                      {dia.nombre}
                    </span>
                    {dia.esHoy && !esFinDeSemanaCerrado && (
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950">
                        Hoy
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <span className="text-xs sm:text-sm font-bold block text-white">{dia.diaMes}</span>
                    {esFinDeSemanaCerrado ? (
                      <span className="text-xs font-bold text-slate-500 mt-0.5 block">Cerrado</span>
                    ) : guisosDelDia.length > 0 ? (
                      <span
                        className={`text-xs font-black mt-0.5 block ${
                          confirmadosDia > 0 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {guisosDelDia.length} {guisosDelDia.length === 1 ? 'guiso' : 'guisos'}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 mt-0.5 block">Sin programar</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <FiltroAlergenosBar
          excluidos={excluidosAlergenos}
          onToggleExcluido={(id) =>
            setExcluidosAlergenos((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onLimpiarFiltros={() => {
            setExcluidosAlergenos([]);
            setIncluirTrazasEnFiltro(false);
          }}
          incluirTrazas={incluirTrazasEnFiltro}
          onToggleIncluirTrazas={() => setIncluirTrazasEnFiltro((v) => !v)}
          onAbrirTablaAlergenos={() => setModalAlergenosAbierto(true)}
          totalOcultos={guisosSemanaBase.length - guisosSemanaActiva.length}
        />

        {/* LISTADO COMPACTO DE TARJETAS DE GUISOS O BLOQUES "PLAN B" */}
        {loading ? (
          <div className="rounded-3xl border border-white/10 bg-[#0c0d14] p-12 text-center space-y-3">
            <ChefHat className="h-9 w-9 text-amber-400 mx-auto animate-bounce" />
            <p className="text-xs font-bold text-slate-300">
              Consultando el estado de los fogones en tiempo real...
            </p>
          </div>
        ) : guisosSemanaActiva.length === 0 ? (
          <div className="rounded-3xl border border-amber-500/25 bg-gradient-to-b from-[#131722] to-[#0c0d14] p-8 sm:p-10 text-center space-y-4">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <ChefHat className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-black text-white">
              {diaSeleccionado === 'TODOS'
                ? semanaOffset === 0
                  ? 'No hay guisos programados para esta semana (Lunes a Domingo)'
                  : 'No hay guisos programados para la próxima semana'
                : 'No hay guisos programados para este día'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto">
              {semanaOffset === 0 && cantidadGuisosProximaSemana > 0
                ? `Tenemos ${cantidadGuisosProximaSemana} ${
                    cantidadGuisosProximaSemana === 1 ? 'guiso programado' : 'guisos programados'
                  } para la próxima semana. Puedes cambiar a "Próxima semana" o visitar nuestra carta principal.`
                : 'Puedes consultar otros días de la semana o descubrir nuestra carta habitual de sala y desayunos en Café Bar Nexus.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              {diaSeleccionado !== 'TODOS' && (
                <button
                  type="button"
                  onClick={() => setDiaSeleccionado('TODOS')}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Ver semana completa
                </button>
              )}
              {semanaOffset === 0 && cantidadGuisosProximaSemana > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSemanaOffset(1);
                    setDiaSeleccionado('TODOS');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Ver Próxima Semana ({cantidadGuisosProximaSemana}) ▶
                </button>
              )}
              <button
                type="button"
                onClick={onIrACartaBar}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-black uppercase tracking-wider shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:opacity-95 cursor-pointer flex items-center gap-2"
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                <span>Ir a la Carta Principal (#bar)</span>
              </button>
            </div>
          </div>
        ) : (
          /* GRID COMPACTO (grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4) Y ANCHO MÁXIMO ESTRICTO (max-w-[360px]) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 justify-items-center sm:justify-items-start">
            {guisosSemanaActiva.map((guiso) => {
              const racionesActuales = racionesPorGuiso.get(guiso.id) || 0;
              const minRequerido = Math.max(1, Number(guiso.min_raciones || 1));
              const porcentajeProgreso = Math.min(
                100,
                Math.round((racionesActuales / minRequerido) * 100)
              );
              const mostrarPlanB = estaEnPlanB(guiso, racionesActuales);
              const preventaCerradaPorFecha = haSuperadoFechaHoraCorte(guiso);
              const imagenReal = obtenerImagenRealGuiso(guiso.imagen_url);

              // Otros guisos de ese mismo día que SÍ están confirmados (para el Plan B Inteligente)
              const otrosGuisosConfirmadosHoy = guisos.filter(
                (otro) =>
                  otro.id !== guiso.id &&
                  otro.fecha === guiso.fecha &&
                  otro.estado === 'confirmado'
              );

              if (mostrarPlanB) {
                /* ================= BLOQUE "PLAN B" INTELIGENTE COMPACTO ================= */
                return (
                  <div
                    key={guiso.id}
                    className="w-full max-w-[360px] rounded-2xl border border-amber-500/40 bg-gradient-to-b from-[#16131f] to-[#0c0d14] p-4 flex flex-col justify-between shadow-xl space-y-3.5 relative overflow-hidden"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300">
                          📅 {formatearFechaHumana(guiso.fecha)}
                        </span>
                        <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Sin mínimo
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-black text-slate-300 line-through decoration-rose-500/70">
                          {corregirOrtografiaTexto(guiso.nombre_plato)}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1">
                          No alcanzó el mínimo antes del cierre ({formatearFechaCorteHumana(guiso)}).
                        </p>
                      </div>

                      {/* 1º ALTERNATIVA DINÁMICA: OTROS GUISOS DE ESE MISMO DÍA QUE SÍ ESTÁN CONFIRMADOS */}
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-2">
                        <p className="text-xs sm:text-sm font-black text-emerald-300 flex items-center gap-1.5">
                          <Flame className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span>¡No te quedes con hambre! Guisos confirmados hoy:</span>
                        </p>

                        {otrosGuisosConfirmadosHoy.length > 0 ? (
                          <div className="space-y-2">
                            {otrosGuisosConfirmadosHoy.map((alt) => {
                              const cerradoAlt = haSuperadoFechaHoraCorte(alt);
                              const fotoAlt = obtenerImagenRealGuiso(alt.imagen_url);
                              return (
                                <div
                                  key={alt.id}
                                  className="flex items-center justify-between gap-2 bg-[#0c0d14]/90 border border-emerald-500/30 rounded-xl p-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {fotoAlt ? (
                                      <img
                                        src={fotoAlt}
                                        alt={alt.nombre_plato}
                                        className="w-10 h-10 rounded-lg object-cover shrink-0 border border-white/10"
                                      />
                                    ) : (
                                      <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-base shrink-0">
                                        🍲
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <h4 className="text-xs sm:text-sm font-black text-white break-words">
                                        {corregirOrtografiaTexto(alt.nombre_plato)}
                                      </h4>
                                      <p className="text-xs text-emerald-400 font-bold">
                                        🪑 {formatearEuroES(alt.precio_barra)} · 🛍️{' '}
                                        {formatearEuroES(alt.precio_takeaway)}
                                      </p>
                                    </div>
                                  </div>
                                  {!cerradoAlt ? (
                                    <button
                                      type="button"
                                      onClick={() => abrirModalReserva(alt)}
                                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shrink-0 cursor-pointer transition-all"
                                    >
                                      ⚡ Reservar
                                    </button>
                                  ) : (
                                    <span className="text-xs font-bold text-amber-300 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 shrink-0">
                                      En barra
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs sm:text-sm text-slate-300">
                            Tenemos nuestra cocina de sala a pleno rendimiento con toda la carta principal.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* 2º BOTÓN DESTACADO DE REDIRECCIÓN DIRECTA AL MENÚ GENERAL DE SALA (#bar) */}
                    <div className="pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={onIrACartaBar}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_20px_rgba(245,158,11,0.25)] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        <UtensilsCrossed className="h-4 w-4" />
                        <span>Ver Carta Principal (#bar)</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              const esConfirmado = guiso.estado === 'confirmado';

              /* ================= TARJETA COMPACTA DE GUISO ACTIVO (max-w-[360px]) ================= */
              return (
                <div
                  key={guiso.id}
                  className={`w-full max-w-[360px] rounded-2xl border bg-[#0c0d14]/95 overflow-hidden flex flex-col justify-between transition-all shadow-xl group ${
                    esConfirmado
                      ? 'border-emerald-500/50 shadow-[0_0_25px_rgba(16,185,129,0.12)]'
                      : 'border-white/10 hover:border-amber-400/50'
                  }`}
                >
                  <div>
                    {/* CABECERA CON IMAGEN REAL (h-36) O ENCABEZADO ELEGANTE CON ICONO 🍲 SIN FOTO INVENTADA */}
                    {imagenReal ? (
                      <div className="relative h-36 overflow-hidden bg-slate-900">
                        <img
                          src={imagenReal}
                          alt={corregirOrtografiaTexto(guiso.nombre_plato)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d14] via-[#0c0d14]/25 to-transparent" />

                        <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5">
                          <span className="px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-xs font-bold text-white capitalize">
                            📅 {formatearFechaHumana(guiso.fecha)}
                          </span>

                          {esConfirmado ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black shadow flex items-center gap-1 shrink-0">
                              🟢 Confirmado
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow flex items-center gap-1 shrink-0">
                              🟡 Preventa
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-xs text-slate-200">
                          <span className="inline-flex items-center gap-1 bg-black/75 backdrop-blur px-2.5 py-1 rounded-md border border-white/10">
                            <Clock className="h-3.5 w-3.5 text-amber-400" />
                            <span>
                              Corte: <strong className="text-amber-300">{formatearFechaCorteHumana(guiso)}</strong>
                            </span>
                          </span>
                        </div>
                      </div>
                    ) : (
                      /* ENCABEZADO LIMPIO Y COMPACTO SIN FOTO INVENTADA */
                      <div className="relative px-4 pt-3.5 pb-3 bg-gradient-to-br from-[#171926] via-[#10131e] to-[#0c0d14] border-b border-white/[0.07]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold text-amber-300 capitalize">
                            📅 {formatearFechaHumana(guiso.fecha)}
                          </span>

                          {esConfirmado ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black shadow flex items-center gap-1 shrink-0">
                              🟢 Confirmado
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow flex items-center gap-1 shrink-0">
                              🟡 Buscando mínimo
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-black/40 px-2.5 py-1 rounded-lg border border-white/10">
                            <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            <span>
                              Cierre preventa:{' '}
                              <strong className="text-amber-300">{formatearFechaCorteHumana(guiso)}</strong>
                            </span>
                          </div>
                          <div className="h-8 w-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-base shrink-0">
                            🍲
                          </div>
                        </div>
                      </div>
                    )}

                    {/* CONTENIDO COMPACTO DEL PLATO (p-4) */}
                    <div className="p-4 space-y-3">
                      <div>
                        <h3 className="text-base sm:text-lg font-black text-white leading-snug break-words">
                          {corregirOrtografiaTexto(guiso.nombre_plato)}
                        </h3>
                        {guiso.descripcion && (
                          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed break-words">
                            {corregirOrtografiaTexto(guiso.descripcion)}
                          </p>
                        )}
                        <AlergenosBadges alergenos={guiso.alergenos} trazas={guiso.trazas} compact />
                      </div>

                      {/* BLOQUES DE PRECIO COMPACTOS Y ESTILIZADOS */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 px-2.5 py-2 flex flex-col justify-between">
                          <span className="text-[10px] sm:text-xs font-black uppercase text-amber-300 tracking-wide">
                            🪑 En el Bar
                          </span>
                          <div className="flex items-baseline justify-between mt-0.5">
                            <span className="text-base sm:text-lg font-black text-white">
                              {formatearEuroES(guiso.precio_barra)}
                            </span>
                            <span className="text-[10px] sm:text-xs text-slate-400">Sala/Mesa</span>
                          </div>
                        </div>

                        <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/20 px-2.5 py-2 flex flex-col justify-between">
                          <span className="text-[10px] sm:text-xs font-black uppercase text-cyan-300 tracking-wide">
                            🛍️ Para llevar
                          </span>
                          <div className="flex items-baseline justify-between mt-0.5">
                            <span className="text-base sm:text-lg font-black text-white">
                              {formatearEuroES(guiso.precio_takeaway)}
                            </span>
                            <span className="text-[10px] sm:text-xs text-slate-400">Takeaway</span>
                          </div>
                        </div>
                      </div>

                      {/* BARRA DE RACIONES ESTILIZADA */}
                      <div className="rounded-xl bg-[#131722] border border-white/10 p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs sm:text-sm">
                          <span className="font-black text-white flex items-center gap-1">
                            <Flame
                              className={`h-4 w-4 ${
                                esConfirmado ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            />
                            {racionesActuales}/{minRequerido} raciones
                          </span>
                          <span
                            className={`font-black text-xs ${
                              esConfirmado ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {esConfirmado
                              ? '¡En fogones!'
                              : `Faltan ${Math.max(0, minRequerido - racionesActuales)}`}
                          </span>
                        </div>

                        <div className="w-full h-2.5 bg-black/60 rounded-full overflow-hidden border border-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              esConfirmado
                                ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400'
                                : 'bg-gradient-to-r from-amber-500 to-orange-500'
                            }`}
                            style={{ width: `${Math.max(8, porcentajeProgreso)}%` }}
                          />
                        </div>

                        <p className="text-xs text-slate-300 leading-normal">
                          {preventaCerradaPorFecha
                            ? '🔒 Preventa online finalizada. Consulta en barra.'
                            : esConfirmado
                            ? '⚡ Mínimo alcanzado: tu ración queda asegurada.'
                            : '💡 Apúntate gratis. Se confirma al llegar al mínimo.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* BOTÓN DE RESERVA COMPACTO */}
                  <div className="px-4 pb-4">
                    {preventaCerradaPorFecha ? (
                      <div className="w-full py-2.5 px-3 rounded-xl bg-slate-900 border border-white/10 text-slate-400 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">Cerrado ({formatearFechaCorteHumana(guiso)})</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => abrirModalReserva(guiso)}
                        className={`w-full py-3 px-4 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md ${
                          esConfirmado
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.25)] hover:opacity-95'
                            : 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.25)] hover:opacity-95'
                        }`}
                      >
                        {esConfirmado ? (
                          <>
                            <Sparkles className="h-4 w-4" />
                            <span>⚡ Reservar Ración</span>
                          </>
                        ) : (
                          <>
                            <ChefHat className="h-4 w-4" />
                            <span>🍲 Apuntarme Gratis</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* ================= MODAL DE RESERVA SIN FRICCIÓN Y LÓGICA HÍBRIDA ================= */}
      {guisoActivoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 overflow-y-auto"
          onClick={cerrarModalReserva}
        >
          <div
            className="w-full max-w-[calc(100vw-1rem)] sm:max-w-xl mx-auto box-border rounded-3xl border border-amber-500/40 bg-[#0c0d14] shadow-2xl my-auto max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* CABECERA FIJA DEL MODAL */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-white/10 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400 block">
                  📅 {formatearFechaHumana(guisoActivoModal.fecha)} · 🛑 Corte:{' '}
                  {formatearFechaCorteHumana(guisoActivoModal)}
                </span>
                <h3 className="text-lg sm:text-2xl font-black text-white mt-1 break-words">
                  {guisoActivoModal.nombre_plato}
                </h3>
              </div>
              <button
                type="button"
                onClick={cerrarModalReserva}
                aria-label="Cerrar modal de reserva"
                className="text-slate-400 hover:text-white p-2 rounded-xl bg-white/5 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* CUERPO CON SCROLL VERTICAL FLUIDO */}
            <div className="p-4 sm:p-6 pt-3 sm:pt-4 space-y-4 overflow-y-auto overflow-x-hidden flex-1 min-h-0">
            {!reservaCompletada ? (
              /* FORMULARIO DE RESERVA SIN FRICCIÓN */
              <form onSubmit={handleConfirmarReserva} className="space-y-4">
                {/* AVISO DESTACADO SI EL GUISO YA ESTÁ CONFIRMADO */}
                {guisoActivoModal.estado === 'confirmado' ? (
                  <div className="rounded-2xl border border-emerald-500/50 bg-emerald-950/40 p-3.5 sm:p-4 text-xs sm:text-sm text-emerald-200 leading-relaxed shadow-[0_0_25px_rgba(16,185,129,0.15)]">
                    <p className="font-bold">
                      ⚡ ¡Plato Confirmado y en marcha! Este guiso ya ha alcanzado su mínimo y se cocinará sin falta. Al apuntarte ahora, confirmas por WhatsApp y pagas directamente en el local.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-950/30 p-3.5 sm:p-4 text-xs sm:text-sm text-amber-200/90 leading-relaxed">
                    🟡 <strong>Preventa sin pago anticipado:</strong> Te apuntas gratis hoy, confirmas por WhatsApp cuando alcance las{' '}
                    <strong>{guisoActivoModal.min_raciones} raciones mínimas</strong> y pagas directamente en el local.
                  </div>
                )}

                {/* 1. MODALIDAD: BARRA vs TAKEAWAY Y CONTROL DE AFORO */}
                <div>
                  <label className="text-xs sm:text-sm font-black uppercase text-slate-300 block mb-2">
                    1. ¿Cómo prefieres disfrutarlo?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={!disponibilidadMesasModal.hayAlgunaMesaEnLocal}
                      onClick={() => setModalidadReserva('barra')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                        modalidadReserva === 'barra'
                          ? 'bg-amber-500/20 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                          : !disponibilidadMesasModal.hayAlgunaMesaEnLocal
                          ? 'bg-white/[0.02] border-white/5 text-slate-500 opacity-60 cursor-not-allowed'
                          : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="text-sm sm:text-base font-black block">🪑 Comer en el local</span>
                      <span className="text-xs sm:text-sm text-amber-400 font-bold mt-1 block">
                        {formatearEuroES(guisoActivoModal.precio_barra)} / ración
                      </span>
                      {!disponibilidadMesasModal.hayAlgunaMesaEnLocal && (
                        <span className="text-xs text-rose-400 font-black block mt-1">
                          ⚠️ Aforo completo a las {horaServicio}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setModalidadReserva('takeaway')}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        modalidadReserva === 'takeaway'
                          ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_15px_rgba(0,242,254,0.2)]'
                          : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <ShoppingBag className="h-4 w-4 text-cyan-400" />
                        <span className="text-sm sm:text-base font-black">🛍️ Pasar a recoger</span>
                      </div>
                      <span className="text-xs sm:text-sm text-cyan-400 font-bold mt-1 block">
                        {formatearEuroES(guisoActivoModal.precio_takeaway)} / ración
                      </span>
                      <span className="text-xs text-slate-400 block mt-1">
                        Listo a la hora indicada
                      </span>
                    </button>
                  </div>

                  {modalidadReserva === 'barra' && (
                    <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-200 font-semibold">
                      <span className="text-base shrink-0">🥖🥤</span>
                      <span>
                        <strong>Promoción en el local:</strong> Incluye <strong>1 bebida y pan gratis por ración</strong>.
                      </span>
                    </div>
                  )}
                </div>

                {/* AVISO AUTOMÁTICO SI TODAS LAS MESAS ESTÁN COMPLETAS */}
                {!disponibilidadMesasModal.hayAlgunaMesaEnLocal && modalidadReserva === 'takeaway' && (
                  <div className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-3.5 text-xs sm:text-sm text-amber-200">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>
                        Todas nuestras mesas están reservadas para esa franja horaria. Solo está disponible la opción de <strong>Pasar a recoger (Takeaway)</strong> (o elige otra hora con mesas libres).
                      </span>
                    </p>
                  </div>
                )}

                {/* 2. SELECCIÓN DE HORA Y CONFIGURACIÓN DE MESA/ZONA */}
                <div className="bg-[#131722] border border-white/10 rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-black uppercase text-amber-400 block">
                      {modalidadReserva === 'barra' ? '2. Turno y Zona en el Local' : '2. Hora de Recogida'}
                    </label>
                  </div>

                  {/* SELECTOR DE HORA (Tramos de 13:00 a 16:00 o cena) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-xs font-bold text-slate-300 block mb-1">
                        ⏰ {modalidadReserva === 'barra' ? 'Hora deseada de comida:' : 'Hora para pasar a recoger:'}
                      </span>
                      <select
                        value={horaServicio}
                        onChange={(e) => {
                          const nuevaHora = e.target.value;
                          setHoraServicio(nuevaHora);
                        }}
                        className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-amber-300 outline-none"
                      >
                        {['13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00'].map((h) => (
                          <option key={h} value={h}>
                            {h} h
                          </option>
                        ))}
                      </select>
                    </div>

                    {modalidadReserva === 'barra' && (
                      <div>
                        <span className="text-xs font-bold text-slate-300 block mb-1">
                          👥 Comensales en mesa:
                        </span>
                        <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl p-1 justify-between">
                          <button
                            type="button"
                            onClick={() => setComensalesMesa((p) => Math.max(1, p - 1))}
                            className="h-8 w-8 rounded-lg bg-white/5 text-white flex items-center justify-center font-bold"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="text-xs sm:text-sm font-black text-white">{comensalesMesa} pers.</span>
                          <button
                            type="button"
                            onClick={() => setComensalesMesa((p) => Math.min(25, p + 1))}
                            className="h-8 w-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-bold"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SI ELIGE COMER EN EL LOCAL: ELECCIÓN DE ZONA Y MESAS LIBRES EN TIEMPO REAL */}
                  {modalidadReserva === 'barra' && (
                    <div>
                      <span className="text-xs font-bold text-slate-300 block mb-2">
                        📍 Elige Zona Preferida (Disponibilidad en vivo a las {horaServicio}):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {/* BOTÓN INTERIOR */}
                        <button
                          type="button"
                          disabled={disponibilidadMesasModal.interiorLibres === 0}
                          onClick={() => setZonaPreferida('interior')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            zonaPreferida === 'interior'
                              ? 'bg-indigo-600/30 border-indigo-400 text-white font-black shadow-md'
                              : disponibilidadMesasModal.interiorLibres === 0
                              ? 'bg-slate-950/40 border-slate-800 text-slate-600 opacity-60 cursor-not-allowed'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="text-xs sm:text-sm font-bold block">🏠 Salón Interior</span>
                          <span
                            className={`text-xs block mt-1 ${
                              disponibilidadMesasModal.interiorLibres > 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {disponibilidadMesasModal.interiorLibres > 0
                              ? `🟢 ${disponibilidadMesasModal.interiorLibres} mesas libres`
                              : '🔴 Zona llena / cerrada'}
                          </span>
                        </button>

                        {/* BOTÓN TERRAZA FUMADORES */}
                        <button
                          type="button"
                          disabled={disponibilidadMesasModal.terrazaFumadoresLibres === 0}
                          onClick={() => setZonaPreferida('terraza_fumadores')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            zonaPreferida === 'terraza_fumadores'
                              ? 'bg-amber-500/30 border-amber-400 text-white font-black shadow-md'
                              : disponibilidadMesasModal.terrazaFumadoresLibres === 0
                              ? 'bg-slate-950/40 border-slate-800 text-slate-600 opacity-60 cursor-not-allowed'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="text-xs sm:text-sm font-bold block">🚬 Terraza Fumadores</span>
                          <span
                            className={`text-xs block mt-1 ${
                              disponibilidadMesasModal.terrazaFumadoresLibres > 0
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {disponibilidadMesasModal.terrazaFumadoresLibres > 0
                              ? `🟢 ${disponibilidadMesasModal.terrazaFumadoresLibres} mesas libres`
                              : '🔴 Zona llena / cerrada'}
                          </span>
                        </button>

                        {/* BOTÓN TERRAZA NO FUMADORES */}
                        <button
                          type="button"
                          disabled={disponibilidadMesasModal.terrazaNoFumadoresLibres === 0}
                          onClick={() => setZonaPreferida('terraza_no_fumadores')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            zonaPreferida === 'terraza_no_fumadores'
                              ? 'bg-emerald-500/30 border-emerald-400 text-white font-black shadow-md'
                              : disponibilidadMesasModal.terrazaNoFumadoresLibres === 0
                              ? 'bg-slate-950/40 border-slate-800 text-slate-600 opacity-60 cursor-not-allowed'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="text-xs sm:text-sm font-bold block">☀️ Terraza No Fumadores</span>
                          <span
                            className={`text-xs block mt-1 ${
                              disponibilidadMesasModal.terrazaNoFumadoresLibres > 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {disponibilidadMesasModal.terrazaNoFumadoresLibres > 0
                              ? `🟢 ${disponibilidadMesasModal.terrazaNoFumadoresLibres} mesas libres`
                              : '🔴 Zona llena / cerrada'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. SELECTOR NUMÉRICO DE RACIONES */}
                <div>
                  <label className="text-xs sm:text-sm font-black uppercase text-slate-300 block mb-2">
                    3. Número de raciones
                  </label>
                  <div className="flex items-center justify-between bg-[#131722] border border-white/10 rounded-2xl p-3.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setRacionesReserva((prev) => Math.max(1, prev - 1))}
                        className="h-10 w-10 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="text-2xl font-black text-white w-10 text-center">
                        {racionesReserva}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRacionesReserva((prev) => Math.min(25, prev + 1))}
                        className="h-10 w-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-black cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {(() => {
                      const desglose = calcularDesgloseImporteReserva(
                        guisoActivoModal,
                        racionesReserva,
                        modalidadReserva
                      );
                      return (
                        <div className="text-right space-y-0.5">
                          <span className="text-xs uppercase font-bold text-slate-400 block">
                            Total a pagar en el local
                          </span>
                          {desglose.aplicaDescuento && (
                            <div className="space-y-0.5">
                              <span className="text-xs text-slate-400 line-through block">
                                {desglose.subtotal.toFixed(2).replace('.', ',')} €
                              </span>
                              <span className="text-[11px] font-bold text-amber-300 block">
                                Descuento 10 % (4+ raciones): -{desglose.descuento.toFixed(2).replace('.', ',')} €
                              </span>
                            </div>
                          )}
                          <span className="text-xl sm:text-2xl font-black text-emerald-400 block">
                            {desglose.total.toFixed(2).replace('.', ',')} €
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* 4. DATOS DEL CLIENTE SIN FRICCIÓN */}
                <div className="space-y-3 pt-1">
                  <label className="text-xs sm:text-sm font-black uppercase text-slate-300 block mb-1">
                    4. Tus datos de contacto
                  </label>
                  <div>
                    <label className="text-xs sm:text-sm font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
                      <User className="h-4 w-4 text-amber-400" />
                      <span>Nombre y Apellidos *</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={nombreCliente}
                      onChange={(e) => setNombreCliente(e.target.value)}
                      placeholder="Ej: Carlos Rodríguez"
                      className="w-full bg-[#131722] border border-white/15 focus:border-amber-400 rounded-xl px-3.5 py-3 text-xs sm:text-sm font-bold text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs sm:text-sm font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
                      <Phone className="h-4 w-4 text-emerald-400" />
                      <span>Teléfono / WhatsApp *</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={telefonoCliente}
                      onChange={(e) => setTelefonoCliente(e.target.value)}
                      placeholder="Ej: 600 123 456"
                      className="w-full bg-[#131722] border border-white/15 focus:border-amber-400 rounded-xl px-3.5 py-3 text-xs sm:text-sm font-bold text-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs sm:text-sm font-bold text-slate-300 flex items-center gap-1.5 mb-1.5">
                      <Mail className="h-4 w-4 text-cyan-400" />
                      <span>Correo electrónico (Opcional)</span>
                    </label>
                    <input
                      type="email"
                      value={emailCliente}
                      onChange={(e) => setEmailCliente(e.target.value)}
                      placeholder="tu@email.com"
                      className="w-full bg-[#131722] border border-white/15 focus:border-cyan-400 rounded-xl px-3.5 py-3 text-xs sm:text-sm text-white outline-none"
                    />
                    <span className="text-xs text-cyan-300/90 mt-1 block">
                      ✨ Recibe avisos de nuestros guisos especiales y novedades de la casa
                    </span>
                  </div>
                </div>

                {errorReserva && (
                  <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs sm:text-sm text-rose-300 font-bold">
                    ⚠️ {errorReserva}
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    required
                    checked={aceptaPrivacidad}
                    onChange={(e) => setAceptaPrivacidad(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-amber-400 focus:ring-amber-400 cursor-pointer"
                  />
                  <span>
                    Acepto la{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        window.dispatchEvent(new CustomEvent('abrir-politica-privacidad'));
                      }}
                      className="underline text-amber-300 hover:text-amber-200 cursor-pointer bg-transparent border-0 p-0 font-semibold"
                    >
                      Política de Privacidad
                    </button>{' '}
                    y que mis datos se usen para gestionar mi reserva *
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={enviandoReserva || !aceptaPrivacidad}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 disabled:opacity-50 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_25px_rgba(245,158,11,0.35)] cursor-pointer transition-all"
                >
                  {enviandoReserva
                    ? 'Registrando tu reserva...'
                    : guisoActivoModal.estado === 'confirmado'
                    ? '⚡ Confirmar Ración'
                    : '🍲 Apuntarme Ahora a la Preventa'}
                </button>
              </form>
            ) : (
              /* ================= PASO POST-CONFIRMACIÓN (WHATSAPP + PAGO EN LOCAL) ================= */
              <div className="space-y-5">
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-5 text-center space-y-2">
                  <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
                  <h4 className="text-lg font-black text-white">
                    {reservaCompletada.yaEstabaConfirmado ||
                    reservaCompletada.recienConfirmadoConEstaReserva
                      ? '¡Plato confirmado! Confirma tu ración por WhatsApp'
                      : '¡Solicitud registrada sin pago anticipado!'}
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {reservaCompletada.recienConfirmadoConEstaReserva
                      ? '🎉 ¡Genial! Con tus raciones acabamos de alcanzar el mínimo requerido y el guiso queda APROBADO. Envíanos un WhatsApp para confirmar y pagarás directamente en el local.'
                      : reservaCompletada.yaEstabaConfirmado
                      ? 'El guiso ya está aprobado en cocina. Pulsa el botón de WhatsApp inferior para confirmar definitivamente tu ración/recogida. El pago se realiza directamente en el local.'
                      : `Ya sumamos ${reservaCompletada.racionesTotalesAhora} de ${reservaCompletada.guiso.min_raciones} raciones. Te hemos enviado un primer correo de solicitud y recibirás un segundo correo con el enlace a WhatsApp cuando se apruebe el plato.`}
                  </p>
                </div>

                {/* RESUMEN DE IMPORTE A PAGAR EN EL LOCAL */}
                {(reservaCompletada.yaEstabaConfirmado ||
                  reservaCompletada.recienConfirmadoConEstaReserva) && (
                  <div className="rounded-2xl border border-amber-500/40 bg-[#131722] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-400 font-black text-xs uppercase">
                      <CreditCard className="h-4 w-4" />
                      <span>Confirmación por WhatsApp · Pago en el local</span>
                    </div>

                    {(() => {
                      const desglosePost = calcularDesgloseImporteReserva(
                        reservaCompletada.guiso,
                        reservaCompletada.reserva.raciones,
                        reservaCompletada.reserva.modalidad
                      );
                      return (
                        <div className="text-xs text-slate-300 leading-relaxed space-y-1">
                          <p>
                            Importe a abonar directamente en el local por tus{' '}
                            <strong>{reservaCompletada.reserva.raciones} raciones</strong>:{' '}
                            {desglosePost.aplicaDescuento && (
                              <span className="text-slate-400 line-through mr-1.5">
                                {desglosePost.subtotal.toFixed(2).replace('.', ',')} €
                              </span>
                            )}
                            <strong className="text-emerald-400 text-sm">
                              {desglosePost.total.toFixed(2).replace('.', ',')} €
                            </strong>
                          </p>
                          {desglosePost.aplicaDescuento && (
                            <p className="text-[11px] font-bold text-amber-300">
                              🎉 Descuento 10 % (4+ raciones): -{desglosePost.descuento.toFixed(2).replace('.', ',')} € aplicado
                            </p>
                          )}
                        </div>
                      );
                    })()}
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      No pagas nada por adelantado. Pulsa el botón de WhatsApp (624 26 20 59) para confirmar definitivamente tu asistencia o recogida.
                    </p>
                  </div>
                )}

                <div className="space-y-2.5">
                  <a
                    href={reservaCompletada.enlaceWhatsApp}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-4 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(16,185,129,0.4)] transition-all"
                  >
                    <MessageCircle className="h-5 w-5" />
                    <span>
                      {reservaCompletada.yaEstabaConfirmado ||
                      reservaCompletada.recienConfirmadoConEstaReserva
                        ? '📲 Confirmar mi reserva por WhatsApp'
                        : '📲 Abrir WhatsApp (624 26 20 59)'}
                    </span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      const res = reservaCompletada.reserva;
                      cerrarModalReserva();
                      setReservaSeleccionada(res);
                      setMostrarModalGestion(true);
                    }}
                    className="w-full py-2.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-xs font-bold text-cyan-300 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>🔍</span>
                    <span>Acceder a la autogestión de mi reserva</span>
                  </button>

                  <button
                    type="button"
                    onClick={cerrarModalReserva}
                    className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Volver al Calendario de Guisos
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DE AVISO DE DUPLICIDAD ("YA TIENES UNA RESERVA") ================= */}
      {reservaDuplicadaAviso && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in"
          onClick={() => setReservaDuplicadaAviso(null)}
        >
          <div
            className="w-full max-w-md bg-[#0c1017] border border-amber-500/40 rounded-3xl p-6 sm:p-7 shadow-[0_0_50px_rgba(245,158,11,0.2)] text-left space-y-5 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* CABECERA */}
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center text-2xl shrink-0">
                ⚠️
              </div>
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-black text-white leading-tight">
                  Ya tienes una reserva para este plato hoy
                </h3>
                <p className="text-xs text-amber-300/90 font-medium">
                  {corregirOrtografiaTexto(reservaDuplicadaAviso.guiso.nombre_plato)} ({formatearFechaHumana(reservaDuplicadaAviso.guiso.fecha)})
                </p>
              </div>
            </div>

            {/* DETALLES DE LA RESERVA EXISTENTE */}
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5 text-xs text-slate-300">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-slate-400">Raciones actuales:</span>
                <span className="font-black text-amber-400 text-sm">
                  {reservaDuplicadaAviso.reservaExistente.raciones} ración{reservaDuplicadaAviso.reservaExistente.raciones > 1 ? 'es' : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Modalidad y Turno:</span>
                <span className="font-bold text-white">
                  {reservaDuplicadaAviso.reservaExistente.modalidad === 'barra'
                    ? `🏠 En el local (${
                        reservaDuplicadaAviso.reservaExistente.zona_preferida === 'terraza_fumadores'
                          ? 'Terraza Fumadores'
                          : reservaDuplicadaAviso.reservaExistente.zona_preferida ===
                              'terraza_no_fumadores' ||
                            reservaDuplicadaAviso.reservaExistente.zona_preferida === 'terraza'
                          ? 'Terraza No Fumadores'
                          : 'Salón'
                      })`
                    : '🛍️ Para llevar'}{' '}
                  · {reservaDuplicadaAviso.reservaExistente.hora_servicio || '14:00'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Estado de abono:</span>
                <span className="font-bold text-emerald-400">
                  {reservaDuplicadaAviso.reservaExistente.estado_pago === 'pagado'
                    ? '🟢 Reserva abonada'
                    : '⏳ Pendiente de pago / En cola'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Detectamos que el teléfono <strong className="text-white">{reservaDuplicadaAviso.reservaExistente.telefono}</strong> ya figura con una reserva activa para este mismo plato. ¿Qué deseas hacer?
            </p>

            {/* BOTONES DE ACCIÓN RÁPIDA */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={actualizandoDuplicada}
                onClick={handleSumarRacionesAReservaExistente}
                className="w-full py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wide flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(245,158,11,0.3)] transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${actualizandoDuplicada ? 'animate-spin' : ''}`} />
                <span>
                  {actualizandoDuplicada
                    ? 'Actualizando reserva...'
                    : `🔄 Añadir ${reservaDuplicadaAviso.racionesNuevasAñadir} ración${reservaDuplicadaAviso.racionesNuevasAñadir > 1 ? 'es' : ''} más a mi reserva`}
                </span>
              </button>

              <button
                type="button"
                disabled={actualizandoDuplicada}
                onClick={() => setReservaDuplicadaAviso(null)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <span>❌ Fue un error / Cancelar</span>
              </button>
            </div>

            {/* ENLACE AL PORTAL DE AUTOGESTIÓN */}
            <div className="pt-2 border-t border-slate-800/80 text-center">
              <button
                type="button"
                onClick={() => {
                  const res = reservaDuplicadaAviso.reservaExistente;
                  setReservaDuplicadaAviso(null);
                  cerrarModalReserva();
                  setTelBusqueda(res.telefono || '');
                  setReservaSeleccionada(res);
                  setMostrarModalGestion(true);
                }}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 underline font-semibold transition-colors cursor-pointer"
              >
                ¿Deseas cancelar o cambiar tu reserva existente? Gestionar mis reservas aquí
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL / PORTAL DE AUTOGESTIÓN DE RESERVAS PARA EL CLIENTE ================= */}
      {mostrarModalGestion && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => setMostrarModalGestion(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl border border-cyan-500/40 bg-[#0c0d14] p-5 sm:p-7 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* CABECERA DEL MODAL */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 font-bold text-base shrink-0">
                  🔍
                </div>
                <div>
                  <h3 className="text-lg font-black text-white leading-tight">
                    Gestión de mi Reserva
                  </h3>
                  <p className="text-xs text-slate-400">
                    Consulta el estado de tu plato, cambia de guiso o cancela tu reserva.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalGestion(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-xl bg-white/5 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* AVISOS DE MENSAJE OK O ERROR */}
            {mensajeGestionOk && (
              <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/50 text-xs text-emerald-200 leading-relaxed font-bold animate-in fade-in-50">
                {mensajeGestionOk}
              </div>
            )}
            {mensajeGestionError && (
              <div className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 leading-relaxed font-bold animate-in fade-in-50">
                ⚠️ {mensajeGestionError}
              </div>
            )}

            {/* CASO A: SI NO HAY RESERVA SELECCIONADA -> FORMULARIO DE BÚSQUEDA POR TELÉFONO */}
            {!reservaSeleccionada ? (
              <div className="space-y-4">
                <form onSubmit={handleBuscarReservasPorTelefono} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1.5">
                      Introduce tu número de teléfono / WhatsApp para localizar tu reserva:
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                        <input
                          type="tel"
                          required
                          value={telBusqueda}
                          onChange={(e) => setTelBusqueda(e.target.value)}
                          placeholder="Ej: 600 123 456"
                          className="w-full bg-[#131722] border border-white/15 focus:border-cyan-400 rounded-xl pl-10 pr-3.5 py-2.5 text-xs font-bold text-white outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs cursor-pointer shadow-md whitespace-nowrap"
                      >
                        Buscar
                      </button>
                    </div>
                  </div>
                </form>

                {/* RESULTADOS DE BÚSQUEDA */}
                {busquedaRealizada && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <h4 className="text-xs font-bold uppercase text-slate-400">
                      Reservas encontradas ({reservasEncontradasPorTelefono.length})
                    </h4>

                    {reservasEncontradasPorTelefono.length === 0 ? (
                      <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-1">
                        <p className="text-xs font-bold text-slate-300">
                          No encontramos reservas con el número indicado.
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Revisa que hayas escrito el mismo teléfono con el que te apuntaste al guiso.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {reservasEncontradasPorTelefono.map((res) => {
                          const guisoObj = guisos.find((g) => g.id === res.guiso_id);
                          return (
                            <div
                              key={res.id}
                              className="p-3 rounded-2xl border border-white/10 bg-[#131722] hover:border-cyan-500/50 flex items-center justify-between gap-3 transition-colors"
                            >
                              <div className="min-w-0">
                                <h5 className="text-xs font-black text-white truncate">
                                  {guisoObj?.nombre_plato || 'Guiso'}
                                </h5>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  📅 {guisoObj ? formatearFechaHumana(guisoObj.fecha) : ''} ·{' '}
                                  {res.raciones} {res.raciones === 1 ? 'ración' : 'raciones'} ·{' '}
                                  {res.modalidad === 'takeaway' ? '🛍️ Llevar' : '🏠 Sala'}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => setReservaSeleccionada(res)}
                                className="px-3 py-1.5 rounded-xl bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-300 font-bold text-xs whitespace-nowrap cursor-pointer"
                              >
                                Ver y Gestionar →
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* CASO B: DETALLE Y ACCIONES DE LA RESERVA SELECCIONADA */
              (() => {
                const guisoActual = guisos.find((g) => g.id === reservaSeleccionada.guiso_id);
                const desgloseGestion = guisoActual
                  ? calcularDesgloseImporteReserva(
                      guisoActual,
                      reservaSeleccionada.raciones,
                      reservaSeleccionada.modalidad
                    )
                  : null;
                const precioTotal = desgloseGestion ? desgloseGestion.total : 0;

                const waUrl = guisoActual
                  ? generarEnlaceWhatsAppClienteABar(
                      reservaSeleccionada,
                      guisoActual,
                      guisoActual.estado === 'confirmado'
                    )
                  : `https://wa.me/${configPago?.telefonoWhatsAppBar || '34624262059'}`;

                const esCancelada = reservaSeleccionada.estado_pago === 'cancelado';
                const esExpirada = reservaSeleccionada.estado_pago === 'expirado';
                const esPagada = reservaSeleccionada.estado_pago === 'pagado';
                const esPendiente = reservaSeleccionada.estado_pago === 'pendiente';

                const otrosGuisosDisponibles = guisos.filter(
                  (g) =>
                    g.id !== reservaSeleccionada.guiso_id &&
                    g.estado !== 'cancelado' &&
                    !haSuperadoFechaHoraCorte(g)
                );

                return (
                  <div className="space-y-4">
                    {/* BOTÓN VOLVER A LA BÚSQUEDA */}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setReservaSeleccionada(null);
                          setModoCambiarGuiso(false);
                          setConfirmandoCancelacion(false);
                        }}
                        className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <span>◀</span>
                        <span>Buscar otra reserva</span>
                      </button>

                      <span className="text-[10px] font-mono text-slate-500">
                        ID: {reservaSeleccionada.id.slice(0, 8)}...
                      </span>
                    </div>

                    {/* TARJETA DE RESUMEN DE LA RESERVA */}
                    <div className="p-4 rounded-2xl border border-white/10 bg-[#131722] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                        <div>
                          <span className="text-[10px] font-black uppercase text-amber-400 block">
                            📅 {guisoActual ? formatearFechaHumana(guisoActual.fecha) : ''}
                          </span>
                          <h4 className="text-base font-black text-white">
                            {guisoActual?.nombre_plato || 'Guiso'}
                          </h4>
                        </div>

                        <div className="text-right">
                          {desgloseGestion?.aplicaDescuento && (
                            <span className="text-[10px] text-slate-400 line-through block font-mono">
                              {desgloseGestion.subtotal.toFixed(2).replace('.', ',')} €
                            </span>
                          )}
                          <span className="text-sm font-black text-emerald-400 font-mono">
                            {precioTotal.toFixed(2).replace('.', ',')} €
                          </span>
                          {desgloseGestion?.aplicaDescuento && (
                            <span className="text-[10px] font-bold text-amber-300 block">
                              Dto. 10 % (4+ raciones): -{desgloseGestion.descuento.toFixed(2).replace('.', ',')} €
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 block">
                            {reservaSeleccionada.raciones}{' '}
                            {reservaSeleccionada.raciones === 1 ? 'ración' : 'raciones'} ·{' '}
                            {reservaSeleccionada.modalidad === 'takeaway' ? '🛍️ Llevar' : '🏠 Sala'}
                          </span>
                        </div>
                      </div>

                      {/* ESTADO DEL PLATO Y ESTADO DE PAGO */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-black/40 border border-white/5 space-y-0.5">
                          <span className="text-[10px] uppercase text-slate-400 block">Estado del Plato</span>
                          <p className="font-bold text-white">
                            {guisoActual?.estado === 'confirmado'
                              ? '🟢 Confirmado en fogones'
                              : guisoActual?.estado === 'cancelado'
                              ? '🚫 Cancelado (Plan B activo)'
                              : '🟡 Preventa (Buscando mínimo)'}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-black/40 border border-white/5 space-y-0.5">
                          <span className="text-[10px] uppercase text-slate-400 block">Estado de tu Reserva</span>
                          <p className="font-bold">
                            {esPagada ? (
                              <span className="text-emerald-300">✅ Pagada y 100% asegurada</span>
                            ) : esCancelada ? (
                              <span className="text-rose-400">❌ Cancelada</span>
                            ) : esExpirada ? (
                              <span className="text-rose-400">⌛ Plazo expirado</span>
                            ) : (
                              <span className="text-amber-300">⏳ Pendiente de abono</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* BLOQUE INFORMATIVO DE CONFIRMACIÓN POR WHATSAPP Y PAGO EN EL LOCAL */}
                      {esPendiente && guisoActual?.estado === 'confirmado' && (
                        <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-950/20 space-y-2.5 text-center">
                          <p className="text-xs text-emerald-200/95 leading-relaxed">
                            🍲 <strong>¡Plato aprobado!</strong> Confirma definitivamente tu ración o recogida escribiéndonos por nuestro WhatsApp (<strong>624 26 20 59</strong>).{' '}
                            <strong className="text-white">El pago se realiza directamente en el local</strong> al comer en sala o recoger tu pedido.
                          </p>

                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                            >
                              <span>📲</span>
                              <span>Confirmar por WhatsApp (624 26 20 59)</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {/* MENSAJE SI YA ESTÁ PAGADA */}
                      {esPagada && (
                        <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-center">
                          <p className="text-xs text-emerald-300 font-bold">
                            🎉 ¡Tu plaza y tu mesa están completamente confirmadas! Te esperamos en Café Bar Nexus.
                          </p>
                        </div>
                      )}

                      {/* MENSAJE SI ESTÁ EN PREVENTA (BUSCANDO MÍNIMO) */}
                      {esPendiente && guisoActual?.estado === 'buscando_minimo' && (
                        <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/40 text-center">
                          <p className="text-xs text-cyan-200">
                            🟡 Tu reserva está guardada en preventa. No tienes que pagar nada hasta que alcancemos el mínimo de raciones.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* SECCIÓN DE ACCIONES: CAMBIAR POR OTRO GUISO O CANCELAR */}
                    {!esCancelada && !esExpirada && (
                      <div className="space-y-3 pt-2">
                        {/* BOTONES DE ACCIÓN PRINCIPAL */}
                        {!modoCambiarGuiso && !confirmandoCancelacion && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setModoCambiarGuiso(true)}
                              className="py-3 px-4 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                              <span>🔄</span>
                              <span>Cambiar por otro guiso</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setConfirmandoCancelacion(true)}
                              className="py-3 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
                            >
                              <span>❌</span>
                              <span>Cancelar mi reserva</span>
                            </button>
                          </div>
                        )}

                        {/* SUB-PANEL: 🔄 CAMBIAR POR OTRO GUISO */}
                        {modoCambiarGuiso && (
                          <div className="p-4 rounded-2xl border border-indigo-500/40 bg-indigo-950/20 space-y-3 animate-in fade-in-50">
                            <div className="flex items-center justify-between border-b border-indigo-500/30 pb-2">
                              <h4 className="text-xs font-black text-indigo-300 uppercase">
                                🔄 Selecciona el nuevo guiso al que deseas cambiar:
                              </h4>
                              <button
                                type="button"
                                onClick={() => setModoCambiarGuiso(false)}
                                className="text-xs text-slate-400 hover:text-white cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>

                            {otrosGuisosDisponibles.length === 0 ? (
                              <p className="text-xs text-slate-400 py-2 text-center">
                                No hay otros guisos disponibles para cambiar en este momento.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {otrosGuisosDisponibles.map((og) => (
                                  <div
                                    key={og.id}
                                    className="p-3 rounded-xl border border-white/10 bg-[#0c0d14] hover:border-indigo-400 flex items-center justify-between gap-3 transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <span className="text-[10px] text-amber-400 font-bold block">
                                        📅 {formatearFechaHumana(og.fecha)}
                                      </span>
                                      <h5 className="text-xs font-bold text-white truncate">
                                        {corregirOrtografiaTexto(og.nombre_plato)}
                                      </h5>
                                      <span className="text-[10px] text-slate-400">
                                        {og.estado === 'confirmado' ? '🟢 Confirmado' : '🟡 Preventa'} ·{' '}
                                        {reservaSeleccionada.modalidad === 'takeaway'
                                          ? `${formatearEuroES(og.precio_takeaway)} llevar`
                                          : `${formatearEuroES(og.precio_barra)} sala`}
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      disabled={procesandoGestion}
                                      onClick={() => handleCambiarGuiso(og)}
                                      className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-sm"
                                    >
                                      {procesandoGestion ? 'Cambiando...' : 'Elegir este plato'}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* SUB-PANEL: ❌ CONFIRMACIÓN DE CANCELACIÓN */}
                        {confirmandoCancelacion && (
                          <div className="p-4 rounded-2xl border border-rose-500/50 bg-rose-950/30 space-y-3 text-center animate-in fade-in-50">
                            <AlertTriangle className="h-8 w-8 text-rose-400 mx-auto" />
                            <h4 className="text-sm font-black text-white">
                              ¿Confirmas que deseas cancelar tu reserva?
                            </h4>
                            <p className="text-xs text-rose-200/90 leading-relaxed max-w-md mx-auto">
                              Al cancelar, se liberarán inmediatamente tus{' '}
                              <strong>{reservaSeleccionada.raciones} raciones</strong> y la mesa reservada en el local, permitiendo que otros clientes puedan ocuparla.
                            </p>

                            <div className="flex items-center justify-center gap-2.5 pt-1">
                              <button
                                type="button"
                                disabled={procesandoGestion}
                                onClick={() => setConfirmandoCancelacion(false)}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                              >
                                No, mantener mi reserva
                              </button>

                              <button
                                type="button"
                                disabled={procesandoGestion}
                                onClick={handleCancelarReserva}
                                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-lg disabled:opacity-50"
                              >
                                {procesandoGestion ? 'Cancelando...' : 'Sí, confirmar cancelación'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}
      {/* ================= MODAL DE SUGERENCIAS DE GUISOS ================= */}
      {mostrarFormSugerencias && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => setMostrarFormSugerencias(false)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl border border-amber-500/40 bg-gradient-to-b from-[#131722] to-[#0c0d14] p-5 sm:p-7 shadow-2xl space-y-5 my-auto max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                  <ChefHat className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                    ¿Qué guiso te gustaría que cocináramos?
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Cuéntanos qué plato casero no puede faltar en nuestros fogones.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrarFormSugerencias(false)}
                aria-label="Cerrar formulario de sugerencias"
                className="text-slate-400 hover:text-white p-1.5 rounded-xl bg-white/5 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderContenidoFormularioSugerencias()}
          </div>
        </div>
      )}

      <TablaAlergenosModal
        abierto={modalAlergenosAbierto}
        onCerrar={() => setModalAlergenosAbierto(false)}
        titulo="Tabla de Alérgenos · Guisos de la Casa"
        productos={guisos.map((g) => ({
          id: g.id,
          nombre: g.nombre_plato,
          categoria: formatearFechaHumana(g.fecha),
          precioTexto: `${Number(g.precio_barra).toFixed(2).replace('.', ',')} €`,
          alergenos: g.alergenos,
          trazas: g.trazas
        }))}
      />
    </main>
  );
}
