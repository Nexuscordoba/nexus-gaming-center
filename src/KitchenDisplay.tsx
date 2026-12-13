import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from './supabase';
import QuickClockInModal from './QuickClockInModal';
import FichajeObligatorioModal from './FichajeObligatorioModal';
import CalculadoraEscandallos from './CalculadoraEscandallos';
import { consultarUltimoFichajeHoy, determinarFichajeObligatorio } from './personalUtils';
import {
  ChefHat,
  CheckCircle2,
  Clock,
  Flame,
  Utensils,
  ArrowLeft,
  CheckSquare,
  Square,
  RotateCcw,
  Layers,
  X,
  Lock,
  LogIn,
  Calculator
} from 'lucide-react';
import {
  type GuisoProgramado,
  type ReservaGuiso,
  type MesaLocal,
  formatearFechaHumana
} from './notificacionesGuisos';

interface ItemComanda {
  id?: string | number;
  producto_id?: number;
  nombre: string;
  cantidad: number;
  comentarios?: string;
  notas?: string;
  notaExtra?: string;
  es_menu?: boolean;
  listo?: boolean;
  entregado?: boolean;
  estado_cocina?: 'pendiente' | 'en_preparacion' | 'listo' | 'servido';
  destino?: string;
  categoria?: string;
}

interface Comanda {
  id: string;
  ticket_number: string;
  mesa: string;
  created_at: string;
  items: ItemComanda[];
  estado: 'pendiente' | 'listo' | 'servido';
  tipo_destino: string;
}

interface GrupoPlatoConHijos {
  padre: ItemComanda;
  padreIdx: number;
  hijos: Array<{ item: ItemComanda; idx: number }>;
}

const obtenerIconoLote = (nombre: string): string => {
  const n = nombre.toLowerCase();
  if (n.includes('hamburguesa') || n.includes('burger')) return '🍔';
  if (n.includes('patata') || n.includes('brava') || n.includes('frita')) return '🍟';
  if (n.includes('bocadillo') || n.includes('campero') || n.includes('flauta') || n.includes('sandwich')) return '🥖';
  if (n.includes('tostada') || n.includes('mollete') || n.includes('croissant')) return '🥐';
  if (n.includes('ensalada')) return '🥗';
  if (n.includes('pizza')) return '🍕';
  if (n.includes('croqueta') || n.includes('racion') || n.includes('ración') || n.includes('tapa')) return '🍲';
  if (n.includes('postre') || n.includes('tarta') || n.includes('gofre') || n.includes('tortita')) return '🍰';
  return '🍳';
};

export default function KitchenDisplay() {
  const [cocineroActivo, setCocineroActivo] = useState<{
    id: string;
    nombre: string;
    rol: string;
    tolerancia_minutos?: number | null;
  } | null>(null);
  const [fichajeObligatorioCocina, setFichajeObligatorioCocina] = useState<'entrada' | 'fin_descanso' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState(false);
  const [procesandoLogin, setProcesandoLogin] = useState(false);

  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [loading, setLoading] = useState(true);
  const [procesandoKey, setProcesandoKey] = useState<string | null>(null);
  const [ahoraMs, setAhoraMs] = useState<number>(() => Date.now());

  // Estado para la Previsión de Cocina (Cocinera)
  const [mostrarPrevisionGuisos, setMostrarPrevisionGuisos] = useState<boolean>(false);
  const [mostrarCalculadoraEscandallos, setMostrarCalculadoraEscandallos] = useState<boolean>(false);
  const [mostrarFichajeRapido, setMostrarFichajeRapido] = useState<boolean>(false);
  const [vistaCocina, setVistaCocina] = useState<'activas' | 'listos_recientes'>('activas');
  const [recienCompletadasIds, setRecienCompletadasIds] = useState<string[]>([]);
  const timeoutsCompletadasRef = useRef<Record<string, number>>({});
  const [guisosProgramados, setGuisosProgramados] = useState<GuisoProgramado[]>([]);
  const [reservasGuisos, setReservasGuisos] = useState<ReservaGuiso[]>([]);
  const [, setMesasLocal] = useState<Pick<MesaLocal, 'id' | 'numero' | 'zona'>[]>([]);

  const comandasPreviasIdsRef = useRef<Set<string>>(new Set());
  const audioInicializadoRef = useRef<boolean>(false);

  const evaluarFichajeObligatorioCocina = useCallback(async (usuario: { id: string; rol: string }) => {
    if (usuario.rol === 'admin') {
      setFichajeObligatorioCocina(null);
      return;
    }
    try {
      const ultimo = await consultarUltimoFichajeHoy(usuario.id);
      const requerido = determinarFichajeObligatorio(ultimo?.tipo ?? null);
      setFichajeObligatorioCocina(requerido);
    } catch (err) {
      console.error('Error al comprobar estado de fichaje en Cocina:', err);
      if (navigator.onLine) {
        setFichajeObligatorioCocina('entrada');
      }
    }
  }, []);

  useEffect(() => {
    const sesionGuardada = sessionStorage.getItem('nexus_cocina_sesion');
    if (!sesionGuardada) return;
    try {
      const parsed = JSON.parse(sesionGuardada);
      if (parsed?.id) {
        setCocineroActivo(parsed);
        evaluarFichajeObligatorioCocina(parsed);
      }
    } catch (err) {
      console.error('Error al restaurar sesión de cocina:', err);
    }
  }, [evaluarFichajeObligatorioCocina]);

  const loginCocinero = async (e: React.FormEvent) => {
    e.preventDefault();
    const pinLimpio = pinInput.trim();
    if (!pinLimpio || procesandoLogin) return;
    setLoginError(false);
    setProcesandoLogin(true);

    try {
      const { data, error } = await supabase
        .from('empleados')
        .select('*')
        .eq('pin_acceso', pinLimpio)
        .eq('activo', true)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        const usuario = {
          id: data.id,
          nombre: data.nombre,
          rol: data.rol || 'empleado',
          tolerancia_minutos: data.tolerancia_minutos ?? null
        };
        setCocineroActivo(usuario);
        setPinInput('');
        sessionStorage.setItem('nexus_cocina_sesion', JSON.stringify(usuario));
        await evaluarFichajeObligatorioCocina(usuario);
      } else {
        setLoginError(true);
      }
    } catch (err) {
      console.error('Error en loginCocinero:', err);
      setLoginError(true);
    } finally {
      setProcesandoLogin(false);
    }
  };

  const bloquearPantallaCocina = () => {
    setCocineroActivo(null);
    setFichajeObligatorioCocina(null);
    setPinInput('');
    setLoginError(false);
    sessionStorage.removeItem('nexus_cocina_sesion');
  };

  // Sintetizador de campana de cocina mediante Web Audio API (sin archivos externos)
  const reproducirCampanaCocina = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Golpe metálico de campana de pase de cocina (dos parciales inarmónicos + fundamental aguda)
      const frecuencias = [1046.5, 1567.98, 2093.0];
      frecuencias.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(i === 0 ? 0.18 : 0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.65);
      });

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 750);
    } catch (err) {
      console.warn('AudioContext no disponible en KDS Cocina:', err);
    }
  }, []);

  const esItemCocina = useCallback((it: ItemComanda, tipoDestinoComanda?: string): boolean => {
    const destItem = String(it.destino || tipoDestinoComanda || '').trim().toLowerCase();
    const catItem = String(it.categoria || '').trim().toLowerCase();
    if (destItem === 'cocina') return true;
    if (
      !it.destino &&
      (catItem.includes('cocina') ||
        catItem.includes('tapa') ||
        catItem.includes('comida') ||
        catItem.includes('bocadillo') ||
        catItem.includes('hamburguesa') ||
        catItem.includes('racion') ||
        catItem.includes('ración') ||
        catItem.includes('plato') ||
        catItem.includes('pizza') ||
        catItem.includes('menu') ||
        catItem.includes('menú') ||
        catItem.includes('guiso'))
    ) {
      return true;
    }
    return false;
  }, []);

  const cargarComandas = useCallback(async () => {
    try {
      const ahora = new Date();
      const inicioHoyISO = new Date(
        ahora.getFullYear(),
        ahora.getMonth(),
        ahora.getDate(),
        0,
        0,
        0,
        0
      ).toISOString();
      const hoyISO = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(
        ahora.getDate()
      ).padStart(2, '0')}`;

      const [resComandas, resGuisos, resMesas] = await Promise.all([
        supabase
          .from('comandas_cocina')
          .select('id, ticket_number, mesa, created_at, items, estado, tipo_destino')
          .neq('tipo_destino', 'cuenta')
          .in('estado', ['pendiente', 'listo'])
          .gte('created_at', inicioHoyISO)
          .order('created_at', { ascending: true }),
        supabase
          .from('guisos_programados')
          .select('id, fecha, nombre_plato, min_raciones, estado')
          .gte('fecha', hoyISO)
          .order('fecha', { ascending: true }),
        supabase
          .from('mesas_local')
          .select('id, numero, zona')
          .eq('activa', true)
      ]);

      const guisosData = (!resGuisos.error && resGuisos.data ? resGuisos.data : []) as GuisoProgramado[];
      if (!resGuisos.error && resGuisos.data) {
        setGuisosProgramados(guisosData);
      }

      const guisoIdsActivos = guisosData.map((g) => g.id);
      let reservasData: ReservaGuiso[] = [];

      if (guisoIdsActivos.length > 0) {
        const resReservas = await supabase
          .from('reservas_guisos')
          .select(
            'id, guiso_id, nombre_cliente, telefono, raciones, modalidad, estado_pago, hora_servicio, zona_preferida, mesa_id'
          )
          .in('guiso_id', guisoIdsActivos)
          .neq('estado_pago', 'expirado')
          .neq('estado_pago', 'cancelado');

        if (!resReservas.error && resReservas.data) {
          reservasData = resReservas.data as ReservaGuiso[];
          setReservasGuisos(reservasData);
        }
      } else {
        setReservasGuisos([]);
      }

      const mesasData = (!resMesas.error && resMesas.data ? resMesas.data : []) as Pick<
        MesaLocal,
        'id' | 'numero' | 'zona'
      >[];
      if (!resMesas.error && resMesas.data) {
        setMesasLocal(mesasData);
      }

      const comandasDB = (!resComandas.error && resComandas.data ? resComandas.data : []) as Comanda[];

      // Construir tarjetas virtuales para las reservas de guisos confirmados de HOY
      const guisosHoy = guisosData.filter(
        (g) => g.fecha === hoyISO && g.estado === 'confirmado'
      );
      const reservasHoy = reservasData.filter(
        (r) =>
          guisosHoy.some((g) => g.id === r.guiso_id) &&
          r.estado_pago !== 'expirado' &&
          r.estado_pago !== 'cancelado'
      );

      const comandasGuisosHoy: Comanda[] = [];
      const mapaMesas = new Map<string, Pick<MesaLocal, 'id' | 'numero' | 'zona'>>();
      mesasData.forEach((m) => mapaMesas.set(m.id, m));

      reservasHoy.forEach((res) => {
        // Si ya existe una comanda en comandas_cocina vinculada, evitar duplicar
        const yaExisteEnDB = comandasDB.some(
          (c) =>
            (c as any).reserva_guiso_id === res.id ||
            c.items.some((it) => it.comentarios?.includes(`Reserva Guiso #${res.id.slice(0, 6)}`))
        );
        if (yaExisteEnDB) return;

        const platoGuiso = guisosHoy.find((g) => g.id === res.guiso_id);
        if (!platoGuiso) return;

        let etiquetaDestino = '🛍️ RECOGER';
        if (res.modalidad === 'barra') {
          if (res.mesa_id && mapaMesas.has(res.mesa_id)) {
            const mObj = mapaMesas.get(res.mesa_id)!;
            const numM = (mObj as any).numero ?? '';
            etiquetaDestino =
              mObj.zona === 'interior'
                ? `🏠 MESA ${numM} (Interior)`
                : mObj.zona === 'terraza_fumadores'
                ? `🚬 TERRAZA FUMADORES ${numM}`
                : `☀️ TERRAZA NO FUMADORES ${numM}`;
          } else {
            etiquetaDestino =
              res.zona_preferida === 'terraza_fumadores'
                ? '🚬 TERRAZA FUMADORES (Guiso)'
                : res.zona_preferida === 'terraza_no_fumadores' || res.zona_preferida === 'terraza'
                ? '☀️ TERRAZA NO FUMADORES (Guiso)'
                : '🏠 SALÓN (Guiso)';
          }
        } else {
          etiquetaDestino = `🛍️ RECOGER ${res.hora_servicio || '14:00'}`;
        }

        const idVirtual = `guiso_res_${res.id}`;
        comandasGuisosHoy.push({
          id: idVirtual,
          ticket_number: `GUISO-${res.id.slice(0, 4).toUpperCase()}`,
          mesa: etiquetaDestino,
          created_at: new Date().toISOString(),
          tipo_destino: 'cocina',
          estado: 'pendiente',
          items: [
            {
              id: idVirtual + '_item',
              nombre: `🍲 ${platoGuiso.nombre_plato}`,
              cantidad: res.raciones,
              destino: 'cocina',
              categoria: 'Guisos',
              estado_cocina: 'pendiente',
              listo: false,
              entregado: false,
              comentarios: `Cliente: ${res.nombre_cliente} · Tel: ${res.telefono} · Hora: ${
                res.hora_servicio || '14:00'
              }`
            }
          ]
        });
      });

      const todasComandas = [...comandasDB, ...comandasGuisosHoy];

      const filtradasCocina = todasComandas.filter((c) => {
        const tieneItemsCocina =
          String(c.tipo_destino || '').trim().toLowerCase() === 'cocina' ||
          (Array.isArray(c.items) && c.items.some((it) => esItemCocina(it, c.tipo_destino)));

        if (!tieneItemsCocina) return false;

        const itemsReales = Array.isArray(c.items) ? c.items : [];
        const todosEntregados =
          itemsReales.length > 0 &&
          itemsReales.every((it) => Boolean(it.entregado) || it.estado_cocina === 'servido');

        return !todosEntregados;
      });

      const idsActuales = new Set<string>(filtradasCocina.map((c) => String(c.id)));
      let hayNuevaComanda = false;
      if (audioInicializadoRef.current) {
        idsActuales.forEach((id) => {
          if (!comandasPreviasIdsRef.current.has(id)) {
            hayNuevaComanda = true;
          }
        });
      }
      comandasPreviasIdsRef.current = idsActuales;
      if (!audioInicializadoRef.current) {
        audioInicializadoRef.current = true;
      } else if (hayNuevaComanda) {
        reproducirCampanaCocina();
      }

      setComandas(filtradasCocina);
    } catch (err) {
      console.error('Error al cargar comandas en Cocina:', err);
    } finally {
      setLoading(false);
    }
  }, [esItemCocina, reproducirCampanaCocina]);

  useEffect(() => {
    cargarComandas();

    let debounceTimer: number | null = null;
    const programarRecargaRealtime = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        cargarComandas();
      }, 250);
    };

    const channel = supabase
      .channel('realtime-cocina-kds-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comandas_cocina' },
        programarRecargaRealtime
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mesas_local' },
        programarRecargaRealtime
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guisos_programados' },
        programarRecargaRealtime
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservas_guisos' },
        programarRecargaRealtime
      )
      .subscribe();

    // Refresco de seguridad espaciado (60s) para WebView / Mi TV si se pierde la conexión Realtime
    const interval = setInterval(() => {
      cargarComandas();
    }, 60000);

    const clockInterval = setInterval(() => {
      setAhoraMs(Date.now());
    }, 10000);

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      supabase.removeChannel(channel);
      clearInterval(interval);
      clearInterval(clockInterval);
      Object.values(timeoutsCompletadasRef.current).forEach((tId) => window.clearTimeout(tId));
    };
  }, [cargarComandas]);

  const programarOcultacionComanda = useCallback((id: string) => {
    const key = String(id);
    if (timeoutsCompletadasRef.current[key]) {
      window.clearTimeout(timeoutsCompletadasRef.current[key]);
    }
    setRecienCompletadasIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
    timeoutsCompletadasRef.current[key] = window.setTimeout(() => {
      setRecienCompletadasIds((prev) => prev.filter((item) => item !== key));
      delete timeoutsCompletadasRef.current[key];
    }, 4000);
  }, []);

  const cancelarOcultacionComanda = useCallback((id: string) => {
    const key = String(id);
    if (timeoutsCompletadasRef.current[key]) {
      window.clearTimeout(timeoutsCompletadasRef.current[key]);
      delete timeoutsCompletadasRef.current[key];
    }
    setRecienCompletadasIds((prev) => prev.filter((item) => item !== key));
  }, []);

  // Paso 1: Marcar o desmarcar un plato (y sus modificadores ├─ asociados) como "Listo"
  const marcarPlatoListo = async (
    comandaId: string,
    itemIdx: number,
    platoUid: string,
    indicesHijos: number[] = []
  ) => {
    if (procesandoKey === platoUid) return;
    setProcesandoKey(platoUid);

    try {
      const comandaActual = comandas.find((c) => String(c.id) === String(comandaId));
      if (!comandaActual || !Array.isArray(comandaActual.items) || !comandaActual.items[itemIdx]) {
        return;
      }

      const itemObjetivo = comandaActual.items[itemIdx];
      const estaListoAhora = Boolean(itemObjetivo.listo || itemObjetivo.estado_cocina === 'listo');
      const nuevoEstadoListo = !estaListoAhora;
      const indicesAActualizar = new Set<number>([itemIdx, ...indicesHijos]);

      const nuevosItems = comandaActual.items.map((item, idx) => {
        if (!indicesAActualizar.has(idx)) return { ...item };
        return {
          ...item,
          listo: nuevoEstadoListo,
          estado_cocina: (nuevoEstadoListo ? 'listo' : 'pendiente') as ItemComanda['estado_cocina'],
          entregado: nuevoEstadoListo ? Boolean(item.entregado) : false
        };
      });

      const todosListosEnCocina = nuevosItems.every((it) =>
        Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
      );
      const nuevoEstadoComanda: Comanda['estado'] = todosListosEnCocina ? 'listo' : 'pendiente';

      if (todosListosEnCocina) {
        programarOcultacionComanda(String(comandaId));
      } else {
        cancelarOcultacionComanda(String(comandaId));
      }

      setComandas((prev) =>
        prev.map((c) =>
          String(c.id) === String(comandaId)
            ? { ...c, items: nuevosItems, estado: nuevoEstadoComanda }
            : c
        )
      );

      if (!String(comandaId).startsWith('guiso_res_')) {
        const { error } = await supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstadoComanda
          })
          .eq('id', comandaId);

        if (error) {
          console.error('Error al actualizar estado del plato en cocina:', error);
        }
      }

      await cargarComandas();
    } finally {
      setProcesandoKey(null);
    }
  };

  // Paso 1b: Marcar un plato individual (y sus modificadores ├─ asociados) como "Servido"
  const marcarPlatoServido = async (
    comandaId: string,
    itemIdx: number,
    platoUid: string,
    indicesHijos: number[] = []
  ) => {
    const lockServido = `servido_${platoUid}`;
    if (procesandoKey === lockServido) return;
    setProcesandoKey(lockServido);

    try {
      const comandaActual = comandas.find((c) => String(c.id) === String(comandaId));
      if (!comandaActual || !Array.isArray(comandaActual.items) || !comandaActual.items[itemIdx]) {
        return;
      }

      const indicesAActualizar = new Set<number>([itemIdx, ...indicesHijos]);
      const nuevosItems = comandaActual.items.map((item, idx) => {
        if (!indicesAActualizar.has(idx)) return { ...item };
        return {
          ...item,
          listo: true,
          entregado: true,
          estado_cocina: 'servido' as ItemComanda['estado_cocina']
        };
      });

      const todosServidos = nuevosItems.every((it) =>
        Boolean(it.entregado || it.estado_cocina === 'servido')
      );
      const todosListosOServidos = nuevosItems.every((it) =>
        Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
      );
      const nuevoEstadoComanda: Comanda['estado'] = todosServidos
        ? 'servido'
        : todosListosOServidos
        ? 'listo'
        : 'pendiente';

      if (todosServidos) {
        cancelarOcultacionComanda(String(comandaId));
      }

      setComandas((prev) =>
        prev
          .map((c) =>
            String(c.id) === String(comandaId)
              ? { ...c, items: nuevosItems, estado: nuevoEstadoComanda }
              : c
          )
          .filter((c) => c.estado !== 'servido')
      );

      if (!String(comandaId).startsWith('guiso_res_')) {
        const { error } = await supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstadoComanda
          })
          .eq('id', comandaId);

        if (error) {
          console.error('Error al marcar plato servido en cocina:', error);
        }
      }

      await cargarComandas();
    } finally {
      setProcesandoKey(null);
    }
  };

  // Paso 2: Marcar toda la comanda como lista, o revertirla a pendiente si ya estaba lista ("Deshacer / Revertir")
  const alternarTodaComandaLista = async (comandaId: string, revertirAPendiente: boolean) => {
    const lockId = `all_${comandaId}`;
    if (procesandoKey === lockId) return;
    setProcesandoKey(lockId);

    try {
      const comandaActual = comandas.find((c) => String(c.id) === String(comandaId));
      if (!comandaActual || !Array.isArray(comandaActual.items)) return;

      const nuevoEstadoItem: ItemComanda['estado_cocina'] = revertirAPendiente ? 'pendiente' : 'listo';
      const nuevoEstadoComanda: Comanda['estado'] = revertirAPendiente ? 'pendiente' : 'listo';

      if (!revertirAPendiente) {
        programarOcultacionComanda(String(comandaId));
      } else {
        cancelarOcultacionComanda(String(comandaId));
      }

      const nuevosItems: ItemComanda[] = comandaActual.items.map((item) => {
        if (Boolean(item.entregado) || item.estado_cocina === 'servido') {
          return { ...item };
        }
        return {
          ...item,
          listo: !revertirAPendiente,
          estado_cocina: nuevoEstadoItem,
          entregado: false
        };
      });

      setComandas((prev) =>
        prev.map((c) =>
          String(c.id) === String(comandaId)
            ? { ...c, items: nuevosItems, estado: nuevoEstadoComanda }
            : c
        )
      );

      if (!String(comandaId).startsWith('guiso_res_')) {
        const { error } = await supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstadoComanda
          })
          .eq('id', comandaId);

        if (error) {
          console.error('Error al actualizar comanda completa en cocina:', error);
        }
      }

      await cargarComandas();
    } finally {
      setProcesandoKey(null);
    }
  };

  // Totalizador de Producción por Lotes (All-Day Counter) de platos pendientes (!it.listo)
  const lotesPendientes = useMemo(() => {
    const mapa = new Map<string, number>();
    comandas.forEach((comanda) => {
      (comanda.items || []).forEach((it) => {
        const nombreLimpio = String(it.nombre || '').trim();
        if (!nombreLimpio || nombreLimpio.startsWith('🍲 LISTO PARA RECOGER:') || nombreLimpio.includes('├─')) {
          return;
        }
        if (!esItemCocina(it, comanda.tipo_destino)) return;
        const estaListoOEntregado = Boolean(
          it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido'
        );
        if (estaListoOEntregado) return;

        const cant = Number(it.cantidad) || 1;
        mapa.set(nombreLimpio, (mapa.get(nombreLimpio) || 0) + cant);
      });
    });

    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total, icono: obtenerIconoLote(nombre) }))
      .sort((a, b) => b.total - a.total);
  }, [comandas, esItemCocina]);

  const esComandaListaEnCocina = useCallback((c: Comanda): boolean => {
    if (c.estado === 'listo' || c.estado === 'servido') return true;
    if (!Array.isArray(c.items) || c.items.length === 0) return false;
    return c.items.every((it) =>
      Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
    );
  }, []);

  // Comandas activas en fuego (oculta automáticamente las ya listas salvo las marcadas en los últimos 4s)
  const comandasEnFuego = useMemo(() => {
    return comandas
      .filter((c) => !esComandaListaEnCocina(c) || recienCompletadasIds.includes(String(c.id)))
      .sort((a, b) => {
        const aLista = esComandaListaEnCocina(a);
        const bLista = esComandaListaEnCocina(b);
        if (aLista !== bLista) return aLista ? 1 : -1;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
  }, [comandas, esComandaListaEnCocina, recienCompletadasIds]);

  // Permanencia perenne en "Listos" para platos/lotes marcados como listos que aún no han sido servidos
  const comandasListasRecientes = useMemo(() => {
    return comandas
      .filter((c) => {
        if (esComandaListaEnCocina(c)) return true;
        return Array.isArray(c.items) && c.items.some((it) =>
          Boolean(it.listo || it.estado_cocina === 'listo') &&
          !Boolean(it.entregado || it.estado_cocina === 'servido')
        );
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [comandas, esComandaListaEnCocina]);

  const comandasOrdenadas = vistaCocina === 'activas' ? comandasEnFuego : comandasListasRecientes;

  const agruparItemsConModificadores = (items: ItemComanda[]): GrupoPlatoConHijos[] => {
    const grupos: GrupoPlatoConHijos[] = [];
    items.forEach((it, idx) => {
      const nombre = String(it.nombre || '');
      if (nombre.startsWith('🍲 LISTO PARA RECOGER:')) return;
      if (Boolean(it.entregado || it.estado_cocina === 'servido')) return;

      if (nombre.includes('├─') && grupos.length > 0) {
        grupos[grupos.length - 1].hijos.push({ item: it, idx });
      } else {
        grupos.push({ padre: it, padreIdx: idx, hijos: [] });
      }
    });
    return grupos;
  };

  const volverAWebPrincipal = () => {
    if (window.location.hash) {
      window.location.hash = '';
    } else {
      window.location.href = 'https://nexusgamingcenter.es';
    }
  };

  if (!cocineroActivo) {
    return (
      <div className="min-h-screen bg-[#050609] flex items-center justify-center p-4">
        <div className="w-full max-w-sm p-8 rounded-3xl bg-[#0d0f17] border border-white/10 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="h-16 w-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-4">
              <ChefHat className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-black text-white">Cocina · Acceso KDS</h2>
            <p className="text-sm text-slate-400">Introduce tu PIN individual de empleado o administrador.</p>
          </div>
          <form onSubmit={loginCocinero} className="space-y-4 pt-2">
            <input
              type="password"
              pattern="[0-9]*"
              inputMode="numeric"
              autoFocus
              placeholder="••••"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setLoginError(false);
              }}
              className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-4 text-center text-2xl tracking-[1em] font-mono font-bold text-white outline-none focus:border-amber-400"
            />
            {loginError && (
              <p className="text-xs text-rose-400 text-center font-bold">PIN incorrecto o usuario inactivo.</p>
            )}
            <button
              type="submit"
              disabled={procesandoLogin || pinInput.trim().length === 0}
              className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              <span>{procesandoLogin ? 'Verificando...' : 'Entrar a Cocina'}</span>
            </button>
            <button
              type="button"
              onClick={volverAWebPrincipal}
              className="w-full text-xs text-slate-500 hover:text-white pt-2 cursor-pointer transition-colors"
            >
              Cancelar y volver a la web
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (fichajeObligatorioCocina && cocineroActivo.rol !== 'admin') {
    return (
      <FichajeObligatorioModal
        empleado={cocineroActivo}
        tipoRequerido={fichajeObligatorioCocina}
        pantalla="Cocina"
        notasOrigen="Fichaje obligatorio al iniciar sesión en Cocina (KDS)"
        onCompletado={() => setFichajeObligatorioCocina(null)}
        onCancelar={bloquearPantallaCocina}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#050609] text-slate-100 p-4 sm:p-6 flex flex-col justify-between selection:bg-amber-500 selection:text-black">
      <header className="border-b border-white/10 pb-4 mb-4 flex items-center justify-between sticky top-0 bg-[#050609]/95 backdrop-blur-md z-30">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <ChefHat className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-wide text-white">NEXUS KDS · PANTALLA DE COCINA</h1>
            <p className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
              <span>Chinales 45 · Control de lotes en tiempo real</span>
              <span className="text-slate-600">•</span>
              <span>
                Sesión: <strong className="text-amber-400">{cocineroActivo.nombre}</strong>
              </span>
              {cocineroActivo.rol === 'admin' && (
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-black uppercase">
                  Admin
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setMostrarPrevisionGuisos(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            <span>🍲 Platos Confirmados (Previsión Cocina)</span>
          </button>

          <button
            type="button"
            onClick={() => setMostrarCalculadoraEscandallos(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs shadow-md transition-all cursor-pointer"
            title="Abrir Calculadora de Costes y Escandallos de Platos"
          >
            <Calculator className="h-4 w-4 text-emerald-400" />
            <span>🧮 Escandallos</span>
          </button>

          <div className="flex items-center gap-1 bg-white/5 border border-white/10 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setVistaCocina('activas')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                vistaCocina === 'activas'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-amber-300 hover:bg-white/5'
              }`}
            >
              🔥 {comandas.filter((c) => !esComandaListaEnCocina(c)).length} En fuego
            </button>
            <button
              type="button"
              onClick={() => setVistaCocina('listos_recientes')}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                vistaCocina === 'listos_recientes'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-emerald-300 hover:bg-white/5'
              }`}
              title="Ver comandas marcadas como listas recientemente para revertir en caso de error"
            >
              ✅ Listos ({comandasListasRecientes.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMostrarFichajeRapido(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold text-xs shadow-md transition-all cursor-pointer"
            title="Fichaje Rápido de Jornada (Entrada, Pausa, Salida)"
          >
            <Clock className="h-4 w-4 text-cyan-400" />
            <span>⏱️ Fichar</span>
          </button>

          <button
            type="button"
            onClick={bloquearPantallaCocina}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-rose-500/15 hover:border-rose-500/40 text-xs text-slate-300 hover:text-rose-300 transition-all cursor-pointer"
            title="Bloquear pantalla de cocina o cambiar de empleado"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Cambiar / Bloquear</span>
          </button>

          <button
            type="button"
            onClick={volverAWebPrincipal}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs text-slate-300 hover:text-white transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver a la web</span>
          </button>
        </div>
      </header>

      {/* 1. BARRA SUPERIOR DE TOTALIZADOR DE PRODUCCIÓN POR LOTES (ALL-DAY COUNTER) */}
      {vistaCocina === 'activas' && lotesPendientes.length > 0 && (
        <section className="mb-6 p-3.5 rounded-2xl bg-[#0b0d14] border border-amber-500/30 shadow-lg">
          <div className="flex items-center gap-2 mb-2.5 text-[11px] font-black uppercase tracking-wider text-amber-400">
            <Layers className="h-4 w-4" />
            <span>Totalizador en Fuego (Producción por Lotes Pendientes)</span>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none flex-wrap">
            {lotesPendientes.map((lote) => (
              <div
                key={lote.nombre}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shrink-0 shadow-sm"
              >
                <span>{lote.icono}</span>
                <span className="text-slate-100">{lote.nombre}:</span>
                <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 font-mono font-black text-sm">
                  {lote.total}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <main className="flex-1">
        {loading ? (
          <div className="text-center py-20 text-slate-500 text-sm">Sincronizando cocina...</div>
        ) : comandasOrdenadas.length === 0 ? (
          <div className="text-center py-24 space-y-3">
            <Utensils className="h-12 w-12 text-slate-600 mx-auto" />
            <p className="text-slate-400 text-base font-semibold">
              {vistaCocina === 'activas'
                ? '¡Todo al día! No hay platos pendientes en cocina.'
                : 'No hay comandas marcadas como listas en las últimas horas.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {comandasOrdenadas.map((comanda) => {
              const minutosTranscurridos = Math.max(
                0,
                Math.floor((ahoraMs - new Date(comanda.created_at).getTime()) / 60000)
              );
              const todosPlatosListos =
                Array.isArray(comanda.items) &&
                comanda.items.length > 0 &&
                comanda.items.every((it) =>
                  Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
                );

              // Semáforo SLA en 3 fases: 0-6 min (En tiempo), 7-11 min (Preventivo), +12 min (Crítico)
              const faseSla: 'en_tiempo' | 'preventivo' | 'critico' =
                minutosTranscurridos >= 12
                  ? 'critico'
                  : minutosTranscurridos >= 7
                  ? 'preventivo'
                  : 'en_tiempo';

              const porcentajeBarraSla = Math.min(100, Math.round((minutosTranscurridos / 12) * 100));

              const clasesTarjeta = todosPlatosListos
                ? 'bg-emerald-950/20 border-emerald-500/40 opacity-75 hover:opacity-100'
                : faseSla === 'critico'
                ? 'bg-rose-950/35 border-rose-500/80 shadow-[0_0_25px_rgba(244,63,94,0.2)] animate-pulse'
                : faseSla === 'preventivo'
                ? 'bg-amber-950/35 border-amber-500/70 shadow-[0_0_20px_rgba(245,158,11,0.15)]'
                : 'bg-[#0c0e17] border-white/10';

              const gruposPlatos = agruparItemsConModificadores(comanda.items || []);

              return (
                <div
                  key={comanda.id}
                  className={`rounded-3xl border overflow-hidden flex flex-col justify-between transition-all ${clasesTarjeta}`}
                >
                  {/* Barra de progreso superior SLA */}
                  <div className="w-full h-1.5 bg-white/5 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        todosPlatosListos
                          ? 'bg-emerald-500 w-full'
                          : faseSla === 'critico'
                          ? 'bg-rose-500'
                          : faseSla === 'preventivo'
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${todosPlatosListos ? 100 : Math.max(10, porcentajeBarraSla)}%` }}
                    />
                  </div>

                  <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-white/10 gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs font-black px-3 py-1 rounded-xl uppercase shadow-md ${
                              todosPlatosListos
                                ? 'bg-emerald-500 text-slate-950'
                                : faseSla === 'critico'
                                ? 'bg-rose-500 text-white'
                                : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {comanda.mesa}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">#{comanda.ticket_number}</span>
                          {todosPlatosListos && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              ✓ Listo en Barra
                            </span>
                          )}
                        </div>

                        <div
                          className={`flex items-center gap-1.5 text-xs font-mono font-bold px-2.5 py-1 rounded-xl border ${
                            todosPlatosListos
                              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                              : faseSla === 'critico'
                              ? 'bg-rose-500/25 border-rose-500/60 text-rose-300'
                              : faseSla === 'preventivo'
                              ? 'bg-amber-500/25 border-amber-500/50 text-amber-300'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>{minutosTranscurridos} min</span>
                        </div>
                      </div>

                      {/* Lista de platos 100% táctiles con modificadores de combo indentados */}
                      <div className="space-y-2.5">
                        {gruposPlatos.map(({ padre, padreIdx, hijos }) => {
                          const platoUid = `${comanda.id}_item_${padre.id ?? padre.producto_id ?? padreIdx}_${padreIdx}`;
                          const estaListo = Boolean(padre.listo || padre.estado_cocina === 'listo');
                          const indicesHijos = hijos.map((h) => h.idx);

                          return (
                            <div
                              key={platoUid}
                              className={`w-full p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                                estaListo
                                  ? 'bg-emerald-950/50 border-emerald-500/70 text-emerald-200'
                                  : 'bg-black/60 border-white/15 hover:border-amber-400 text-white shadow-md'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={procesandoKey === platoUid}
                                onClick={() => marcarPlatoListo(comanda.id, padreIdx, platoUid, indicesHijos)}
                                className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer active:scale-[0.99]"
                              >
                                <div className="mt-0.5 shrink-0">
                                  {estaListo ? (
                                    <CheckSquare className="h-6 w-6 text-emerald-400" />
                                  ) : (
                                    <Square className="h-6 w-6 text-amber-400" />
                                  )}
                                </div>
                                <div className="space-y-1.5 min-w-0 flex-1">
                                  <span
                                    className={`font-black text-base sm:text-lg block break-words leading-snug ${
                                      estaListo ? 'line-through text-emerald-300/90' : 'text-white'
                                    }`}
                                  >
                                    <span className="text-amber-400 font-mono mr-2">{padre.cantidad}x</span>
                                    {padre.nombre}
                                  </span>

                                  {hijos.length > 0 && (
                                    <div className="pl-3 border-l-2 border-amber-500/40 space-y-1 mt-1">
                                      {hijos.map(({ item: hijo, idx: hIdx }) => {
                                        const notaHijoRaw = String(hijo.notas || hijo.notaExtra || '').trim();
                                        const matchNotaHijo = String(hijo.comentarios || '').match(/NOTA:\s*(.+)$/i);
                                        const notaHijo = notaHijoRaw || (matchNotaHijo ? matchNotaHijo[1].trim() : '');
                                        return (
                                          <div key={`${platoUid}_hijo_${hIdx}`} className="space-y-0.5">
                                            <span
                                              className={`block text-xs font-bold ${
                                                estaListo ? 'text-emerald-300/75' : 'text-amber-200'
                                              }`}
                                            >
                                              {hijo.nombre}
                                            </span>
                                            {notaHijo && (
                                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-rose-100 bg-rose-500/25 border border-rose-400/60 px-2 py-0.5 rounded-lg">
                                                <Flame className="h-3 w-3 shrink-0 text-rose-300" /> NOTA: {notaHijo}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {(() => {
                                    const comentariosRaw = String(padre.comentarios || '').trim();
                                    const notaDirecta = String(padre.notas || padre.notaExtra || '').trim();
                                    const matchNota = comentariosRaw.match(/NOTA:\s*(.+)$/i);
                                    const notaDestacada = notaDirecta || (matchNota ? matchNota[1].trim() : '');
                                    const metaComentario = matchNota
                                      ? comentariosRaw.replace(/\|?\s*NOTA:\s*.+$/i, '').trim()
                                      : notaDirecta
                                      ? comentariosRaw
                                      : comentariosRaw;

                                    return (
                                      <>
                                        {notaDestacada && (
                                          <div className="mt-1.5 px-3 py-2 rounded-xl bg-rose-500/25 border-2 border-rose-400/80 text-rose-100 text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm">
                                            <Flame className="h-4 w-4 shrink-0 text-rose-300" />
                                            <span className="break-words">NOTA: {notaDestacada}</span>
                                          </div>
                                        )}
                                        {!notaDestacada && metaComentario && !metaComentario.startsWith('Anotado por') && metaComentario !== 'Pedido desde QR mesa' && (
                                          <p className="text-xs text-rose-200 font-bold bg-rose-500/15 border border-rose-400/40 rounded-lg px-2.5 py-1 flex items-center gap-1.5 mt-1">
                                            <Flame className="h-3.5 w-3.5 shrink-0 text-rose-400" /> {metaComentario}
                                          </p>
                                        )}
                                        {(notaDestacada || metaComentario === 'Pedido desde QR mesa' || metaComentario.startsWith('Anotado por')) && metaComentario && (
                                          <p className="text-[11px] text-slate-400 font-medium pt-0.5">
                                            {metaComentario}
                                          </p>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </button>

                              <div className="shrink-0 flex flex-col items-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={procesandoKey === platoUid}
                                  onClick={() => marcarPlatoListo(comanda.id, padreIdx, platoUid, indicesHijos)}
                                  className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-xl border cursor-pointer transition-all ${
                                    estaListo
                                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                  }`}
                                >
                                  {estaListo ? 'Listo' : 'Pendiente'}
                                </button>
                                <button
                                  type="button"
                                  disabled={procesandoKey === `servido_${platoUid}`}
                                  onClick={() => marcarPlatoServido(comanda.id, padreIdx, platoUid, indicesHijos)}
                                  className="text-[10px] font-black uppercase px-2.5 py-1 rounded-xl border bg-cyan-500/20 hover:bg-cyan-500 text-cyan-200 hover:text-slate-950 border-cyan-400/50 cursor-pointer transition-all"
                                  title="Marcar este plato individualmente como servido"
                                >
                                  {procesandoKey === `servido_${platoUid}` ? '...' : '✓ Servido'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10">
                      <button
                        type="button"
                        disabled={procesandoKey === `all_${comanda.id}`}
                        onClick={() => alternarTodaComandaLista(comanda.id, todosPlatosListos)}
                        className={`w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                          todosPlatosListos
                            ? 'bg-slate-800 hover:bg-rose-950/60 border border-emerald-500/40 hover:border-rose-500/50 text-emerald-300 hover:text-rose-200'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {todosPlatosListos ? (
                          <>
                            <RotateCcw className="h-4 w-4" />
                            <span>↩️ Revertir a Pendiente</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Marcar Todo Listo para Servir</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <footer className="mt-8 border-t border-white/5 pt-4 text-center text-xs text-slate-500">
        NEXUS KDS · Módulo de Cocina sincronizado en tiempo real con Barra
      </footer>

      {/* ================= MODAL DE PREVISIÓN PARA LA COCINERA ================= */}
      {mostrarPrevisionGuisos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-[#0c0d14] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-5 my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center font-black">
                  🍲
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">
                    Previsión de Cocina · Guisos Confirmados y Preventa
                  </h3>
                  <p className="text-xs text-slate-400">
                    Calendario de raciones a preparar desglosadas por Local / Llevar y tramos horarios.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMostrarPrevisionGuisos(false)}
                className="text-slate-400 hover:text-white p-2 rounded-xl bg-white/5 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {guisosProgramados.length === 0 ? (
                <p className="text-xs text-slate-500 py-12 text-center">
                  No hay guisos programados en el calendario actualmente.
                </p>
              ) : (
                guisosProgramados.map((guiso) => {
                  const reservasDeEsteGuiso = reservasGuisos.filter((r) => r.guiso_id === guiso.id);
                  const totalRaciones = reservasDeEsteGuiso.reduce((acc, r) => acc + Number(r.raciones || 0), 0);
                  const racionesLocal = reservasDeEsteGuiso
                    .filter((r) => r.modalidad === 'barra')
                    .reduce((acc, r) => acc + Number(r.raciones || 0), 0);
                  const racionesLlevar = reservasDeEsteGuiso
                    .filter((r) => r.modalidad === 'takeaway')
                    .reduce((acc, r) => acc + Number(r.raciones || 0), 0);

                  // Agrupar reservas por tramo horario
                  const tramosMapa = new Map<string, { local: number; llevar: number; clientes: string[] }>();
                  reservasDeEsteGuiso.forEach((r) => {
                    const h = r.hora_servicio || '14:00';
                    const prev = tramosMapa.get(h) || { local: 0, llevar: 0, clientes: [] };
                    if (r.modalidad === 'barra') {
                      prev.local += Number(r.raciones || 0);
                    } else {
                      prev.llevar += Number(r.raciones || 0);
                    }
                    prev.clientes.push(`${r.nombre_cliente} (${r.raciones}r)`);
                    tramosMapa.set(h, prev);
                  });

                  const tramosOrdenados = Array.from(tramosMapa.entries()).sort(([a], [b]) => a.localeCompare(b));

                  return (
                    <div
                      key={guiso.id}
                      className={`p-4 rounded-2xl border ${
                        guiso.estado === 'confirmado'
                          ? 'bg-[#10141f] border-emerald-500/40 shadow-md'
                          : guiso.estado === 'cancelado'
                          ? 'bg-black/30 border-rose-500/30 opacity-70'
                          : 'bg-[#131622] border-amber-500/30'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-900 border border-white/10 text-amber-300">
                              📅 {formatearFechaHumana(guiso.fecha)}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                                guiso.estado === 'confirmado'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {guiso.estado === 'confirmado'
                                ? '🟢 ¡Confirmado para cocinar!'
                                : `🟡 Preventa (${totalRaciones}/${guiso.min_raciones})`}
                            </span>
                          </div>
                          <h4 className="text-base font-black text-white mt-1">
                            {guiso.nombre_plato}
                          </h4>
                        </div>

                        {/* TOTALIZADOR DE RACIONES */}
                        <div className="flex items-center gap-2">
                          <div className="px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-center">
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">
                              Total Olla
                            </span>
                            <span className="text-lg font-black text-white font-mono">
                              {totalRaciones} rac.
                            </span>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-center">
                            <span className="text-[9px] uppercase font-bold text-amber-300 block">
                              🪑 Local
                            </span>
                            <span className="text-lg font-black text-amber-200 font-mono">
                              {racionesLocal}
                            </span>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-center">
                            <span className="text-[9px] uppercase font-bold text-cyan-300 block">
                              🛍️ Llevar
                            </span>
                            <span className="text-lg font-black text-cyan-200 font-mono">
                              {racionesLlevar}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* DESGLOSE POR TRAMOS HORARIOS */}
                      <div className="mt-3 pt-1">
                        <span className="text-[10px] font-black uppercase text-slate-400 block mb-2">
                          ⏰ Distribución por Horas de Servicio:
                        </span>
                        {tramosOrdenados.length === 0 ? (
                          <p className="text-xs text-slate-500 italic">
                            Sin reservas horarias anotadas todavía.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {tramosOrdenados.map(([hora, datos]) => (
                              <div
                                key={hora}
                                className="bg-black/40 border border-white/5 rounded-xl p-2.5 space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-mono font-black text-amber-400">
                                    {hora} h
                                  </span>
                                  <span className="text-[11px] font-bold text-slate-300">
                                    🪑 {datos.local} · 🛍️ {datos.llevar}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {datos.clientes.join(', ')}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setMostrarPrevisionGuisos(false)}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
              >
                Cerrar Previsión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL CALCULADORA DE COSTES Y ESCANDALLOS ================= */}
      {mostrarCalculadoraEscandallos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
          <div className="w-full max-w-5xl bg-[#0c0d14] border border-emerald-500/40 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 my-4 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Calculator className="h-5 w-5 text-emerald-400" />
                <span className="text-sm sm:text-base font-black text-white">
                  Cocina · Escandallos y Costes
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMostrarCalculadoraEscandallos(false)}
                className="text-slate-400 hover:text-white p-2 rounded-xl bg-white/5 cursor-pointer"
                aria-label="Cerrar calculadora de escandallos"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              <CalculadoraEscandallos enModal />
            </div>

            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setMostrarCalculadoraEscandallos(false)}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
              >
                Cerrar Calculadora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE FICHAJE RÁPIDO PARA PERSONAL DE COCINA */}
      <QuickClockInModal
        isOpen={mostrarFichajeRapido}
        onClose={() => setMostrarFichajeRapido(false)}
        pantallaOrigen="cocina"
      />
    </div>
  );
}
