import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  Flame,
  Moon,
  Package,
  Search,
  X
} from 'lucide-react';
import { supabase } from './supabase';
import { formatearFechaLocalYMD, formatearFechaES } from './FiltroFechaVentasBar';
import { redondearMoneda } from './fiscalService';

interface VentasPorHorasModalProps {
  abierto: boolean;
  onCerrar: () => void;
}

type PresetRango = 'hoy' | '7d' | '30d' | 'personalizado';
type VistaModal = 'totales' | 'productos';

interface TicketHorarioRow {
  id: string;
  serie?: string | null;
  estado_fiscal?: string | null;
  ticket_origen_id?: string | null;
  fecha_expedicion?: string | null;
  total_final?: number | null;
  descuento_general_porcentaje?: number | null;
  lineas?: any[] | null;
}

interface ResumenHora {
  hora: number;
  etiqueta: string;
  tickets: number;
  importeTotal: number;
  ticketMedio: number;
  unidades: number;
}

interface ProductoEnHora {
  nombre: string;
  unidades: number;
  importe: number;
}

interface ProductoPorHoraResumen {
  nombre: string;
  unidadesTotales: number;
  importeTotal: number;
  porHora: Map<number, { unidades: number; importe: number }>;
}

const DIAS_SEMANA = [
  { dow: 1, corto: 'L', nombre: 'Lunes' },
  { dow: 2, corto: 'M', nombre: 'Martes' },
  { dow: 3, corto: 'X', nombre: 'Miércoles' },
  { dow: 4, corto: 'J', nombre: 'Jueves' },
  { dow: 5, corto: 'V', nombre: 'Viernes' },
  { dow: 6, corto: 'S', nombre: 'Sábado' },
  { dow: 0, corto: 'D', nombre: 'Domingo' }
];

const TODOS_DIAS = [1, 2, 3, 4, 5, 6, 0];
const DIAS_LABORABLES = [1, 2, 3, 4, 5];
const FIN_DE_SEMANA = [6, 0];

const formatearEuroES = (valor: number): string =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(valor || 0);

const formatearUnidadesES = (valor: number): string =>
  new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: 2
  }).format(valor || 0);

const formatearFranjaHora = (h: number): string => {
  const ini = String(h).padStart(2, '0');
  const fin = String((h + 1) % 24).padStart(2, '0');
  return `${ini}:00–${fin}:00`;
};

const obtenerFechasPreset = (preset: Exclude<PresetRango, 'personalizado'>): { inicio: string; fin: string } => {
  const hoy = new Date();
  const fin = formatearFechaLocalYMD(hoy);
  const dInicio = new Date(hoy);
  if (preset === '7d') {
    dInicio.setDate(hoy.getDate() - 6);
  } else if (preset === '30d') {
    dInicio.setDate(hoy.getDate() - 29);
  }
  return {
    inicio: formatearFechaLocalYMD(dInicio),
    fin
  };
};

export const VentasPorHorasModal: React.FC<VentasPorHorasModalProps> = ({ abierto, onCerrar }) => {
  const rangoInicial = useMemo(() => obtenerFechasPreset('7d'), []);
  const [presetRango, setPresetRango] = useState<PresetRango>('7d');
  const [fechaInicio, setFechaInicio] = useState<string>(rangoInicial.inicio);
  const [fechaFin, setFechaFin] = useState<string>(rangoInicial.fin);
  const [diasSeleccionados, setDiasSeleccionados] = useState<number[]>(TODOS_DIAS);

  const [vista, setVista] = useState<VistaModal>('totales');
  const [horaSeleccionada, setHoraSeleccionada] = useState<number | null>(null);
  const [busquedaProducto, setBusquedaProducto] = useState<string>('');
  const [productoFoco, setProductoFoco] = useState<string | null>(null);

  const [cargando, setCargando] = useState<boolean>(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [ticketsCrudos, setTicketsCrudos] = useState<TicketHorarioRow[]>([]);

  // Cerrar con Escape
  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, onCerrar]);

  // Cargar tickets de Supabase cuando el modal está abierto o cambia el rango
  useEffect(() => {
    if (!abierto) return;
    if (!fechaInicio || !fechaFin) return;

    const dInicio = new Date(`${fechaInicio}T00:00:00.000`);
    const dFin = new Date(`${fechaFin}T23:59:59.999`);
    if (isNaN(dInicio.getTime()) || isNaN(dFin.getTime()) || dInicio > dFin) {
      setErrorCarga('El rango de fechas seleccionado no es válido.');
      setTicketsCrudos([]);
      return;
    }

    let cancelado = false;

    const cargar = async () => {
      setCargando(true);
      setErrorCarga(null);
      try {
        const PAGE_SIZE = 1000;
        const MAX_FILAS = 10000;
        const acumulado: TicketHorarioRow[] = [];
        let desde = 0;

        while (desde < MAX_FILAS) {
          const { data, error } = await supabase
            .from('facturas_tickets')
            .select('id, serie, estado_fiscal, ticket_origen_id, fecha_expedicion, total_final, descuento_general_porcentaje, lineas')
            .gte('fecha_expedicion', dInicio.toISOString())
            .lte('fecha_expedicion', dFin.toISOString())
            .order('fecha_expedicion', { ascending: true })
            .range(desde, desde + PAGE_SIZE - 1);

          if (error) throw error;
          if (!data || data.length === 0) break;
          acumulado.push(...(data as TicketHorarioRow[]));
          if (data.length < PAGE_SIZE) break;
          desde += PAGE_SIZE;
        }

        if (!cancelado) {
          setTicketsCrudos(acumulado);
        }
      } catch (err: any) {
        if (!cancelado) {
          console.error('Error cargando ventas por horas:', err);
          setErrorCarga(err?.message || 'Error al consultar facturas_tickets.');
          setTicketsCrudos([]);
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    };

    cargar();
    return () => {
      cancelado = true;
    };
  }, [abierto, fechaInicio, fechaFin]);

  const seleccionarPreset = (preset: Exclude<PresetRango, 'personalizado'>) => {
    const r = obtenerFechasPreset(preset);
    setPresetRango(preset);
    setFechaInicio(r.inicio);
    setFechaFin(r.fin);
  };

  const toggleDia = (dow: number) => {
    setDiasSeleccionados((prev) => {
      if (prev.includes(dow)) {
        // Evitar dejar 0 días seleccionados
        return prev.length > 1 ? prev.filter((d) => d !== dow) : prev;
      }
      return [...prev, dow];
    });
  };

  const esMismoConjuntoDias = (a: number[], b: number[]) =>
    a.length === b.length && b.every((x) => a.includes(x));

  // Agregación horaria y por producto
  const analisis = useMemo(() => {
    const diasSet = new Set(diasSeleccionados);

    // Mapa auxiliar de tickets por ID para atribuir rectificativas al horario de su ticket original si está en el rango
    const mapaTicketsPorId = new Map<string, TicketHorarioRow>();
    for (const t of ticketsCrudos) {
      if (t.id) mapaTicketsPorId.set(String(t.id), t);
    }

    // Inicializar acumuladores de 0 a 23
    const horasMap = new Map<
      number,
      {
        tickets: number;
        importeTotal: number;
        unidades: number;
        productos: Map<string, ProductoEnHora>;
      }
    >();
    for (let h = 0; h < 24; h++) {
      horasMap.set(h, {
        tickets: 0,
        importeTotal: 0,
        unidades: 0,
        productos: new Map()
      });
    }

    const productosGlobalMap = new Map<string, ProductoPorHoraResumen>();

    let ticketsSinHoraExacta = 0;
    let rectificativasAplicadas = 0;
    let importeRectificativas = 0;
    let canjeadosExcluidos = 0;

    // Conjunto de IDs de tickets originales anulados por una rectificativa presente en este mismo lote
    const origenesRectificadosEnLote = new Set<string>();
    for (const t of ticketsCrudos) {
      if (t.serie === 'R' && t.ticket_origen_id) {
        origenesRectificadosEnLote.add(String(t.ticket_origen_id));
      }
    }

    for (const t of ticketsCrudos) {
      // Evitar doble contabilización cuando un ticket T se canjea por factura nominativa F
      if (t.serie === 'F' && t.ticket_origen_id) {
        canjeadosExcluidos += 1;
        continue;
      }

      // Determinar fecha de referencia para agrupar hora/día:
      // Si es rectificativa (serie R) y su ticket origen está en este lote, usar la fecha del origen
      // para que anule exactamente en la misma franja horaria sin crear horas con ventas negativas.
      let fechaRefStr = t.fecha_expedicion;
      if (t.serie === 'R' && t.ticket_origen_id && mapaTicketsPorId.has(String(t.ticket_origen_id))) {
        const orig = mapaTicketsPorId.get(String(t.ticket_origen_id))!;
        if (orig.serie === 'F' && orig.ticket_origen_id && mapaTicketsPorId.has(String(orig.ticket_origen_id))) {
          fechaRefStr = mapaTicketsPorId.get(String(orig.ticket_origen_id))!.fecha_expedicion || fechaRefStr;
        } else {
          fechaRefStr = orig.fecha_expedicion || fechaRefStr;
        }
      }

      if (!fechaRefStr) {
        ticketsSinHoraExacta += 1;
        continue;
      }

      const fecha = new Date(fechaRefStr);
      if (isNaN(fecha.getTime())) {
        ticketsSinHoraExacta += 1;
        continue;
      }

      const dow = fecha.getDay();
      if (!diasSet.has(dow)) continue;

      const hora = fecha.getHours();
      const bucket = horasMap.get(hora)!;
      const total = Number(t.total_final || 0);

      if (t.serie === 'R') {
        rectificativasAplicadas += 1;
        importeRectificativas = redondearMoneda(importeRectificativas + total);
      } else {
        // Si el ticket tiene rectificativa en este lote o está marcado RECTIFICADO con importe anulado,
        // no sumarlo como ticket activo para no inflar el nº de tickets ni distorsionar el ticket medio.
        const fueAnuladoEnLote = t.id && origenesRectificadosEnLote.has(String(t.id));
        if (!fueAnuladoEnLote && t.estado_fiscal !== 'RECTIFICADO') {
          bucket.tickets += 1;
        }
      }

      bucket.importeTotal = redondearMoneda(bucket.importeTotal + total);

      // Desglose de líneas de producto (misma lógica que resumenVentasTickets en LoyverseDashboard)
      const factorDto =
        1 - Math.min(100, Math.max(0, Number(t.descuento_general_porcentaje || 0))) / 100;
      const lineasArr = Array.isArray(t.lineas) ? t.lineas : [];

      for (const l of lineasArr) {
        const nombreArt = String(l?.nombre || '').trim();
        if (!nombreArt || nombreArt.includes('├─')) continue;

        const cant = Number(l?.cantidad || 0);
        const subtotal = redondearMoneda(Number(l?.subtotal_linea || 0) * factorDto);

        bucket.unidades = Number((bucket.unidades + cant).toFixed(2));

        // En la hora
        const prevHoraProd = bucket.productos.get(nombreArt) || {
          nombre: nombreArt,
          unidades: 0,
          importe: 0
        };
        prevHoraProd.unidades = Number((prevHoraProd.unidades + cant).toFixed(2));
        prevHoraProd.importe = redondearMoneda(prevHoraProd.importe + subtotal);
        bucket.productos.set(nombreArt, prevHoraProd);

        // Global por producto
        let prodGlobal = productosGlobalMap.get(nombreArt);
        if (!prodGlobal) {
          prodGlobal = {
            nombre: nombreArt,
            unidadesTotales: 0,
            importeTotal: 0,
            porHora: new Map()
          };
          productosGlobalMap.set(nombreArt, prodGlobal);
        }
        prodGlobal.unidadesTotales = Number((prodGlobal.unidadesTotales + cant).toFixed(2));
        prodGlobal.importeTotal = redondearMoneda(prodGlobal.importeTotal + subtotal);

        const prevProdH = prodGlobal.porHora.get(hora) || { unidades: 0, importe: 0 };
        prevProdH.unidades = Number((prevProdH.unidades + cant).toFixed(2));
        prevProdH.importe = redondearMoneda(prevProdH.importe + subtotal);
        prodGlobal.porHora.set(hora, prevProdH);
      }
    }

    // Construir lista de horas cubriendo desde la primera hora con actividad hasta la última
    const horasConActividad: number[] = [];
    horasMap.forEach((v, h) => {
      if (v.tickets > 0 || v.importeTotal !== 0 || v.unidades !== 0) {
        horasConActividad.push(h);
      }
    });

    const minHora = horasConActividad.length > 0 ? Math.min(...horasConActividad) : 7;
    const maxHora = horasConActividad.length > 0 ? Math.max(...horasConActividad) : 17;

    const filasHoras: ResumenHora[] = [];
    for (let h = minHora; h <= maxHora; h++) {
      const b = horasMap.get(h)!;
      const ticketMedio = b.tickets > 0 ? redondearMoneda(b.importeTotal / b.tickets) : 0;
      filasHoras.push({
        hora: h,
        etiqueta: formatearFranjaHora(h),
        tickets: b.tickets,
        importeTotal: b.importeTotal,
        ticketMedio,
        unidades: b.unidades
      });
    }

    // Hora pico (mayor importe total) y franja con menor movimiento (entre las horas del tramo operativo)
    let horaPico: number | null = null;
    let maxImporte = 0;
    for (const f of filasHoras) {
      if (f.importeTotal > maxImporte) {
        maxImporte = f.importeTotal;
        horaPico = f.hora;
      }
    }

    // Menor movimiento: horas dentro del tramo operativo con menos actividad (o 0 si hay huecos)
    let minImporte = Infinity;
    for (const f of filasHoras) {
      if (f.importeTotal < minImporte) {
        minImporte = f.importeTotal;
      }
    }
    const horasMenorMovimiento = new Set<number>();
    if (horasConActividad.length > 1) {
      // Marcar las horas cuyo importe es igual al mínimo (o <= 15% del pico y no son la hora pico)
      for (const f of filasHoras) {
        if (f.hora === horaPico) continue;
        if (f.importeTotal === minImporte || (maxImporte > 0 && f.importeTotal <= maxImporte * 0.15)) {
          horasMenorMovimiento.add(f.hora);
        }
      }
    }

    const totalTicketsPeriodo = filasHoras.reduce((acc, f) => acc + f.tickets, 0);
    const totalImportePeriodo = redondearMoneda(
      filasHoras.reduce((acc, f) => acc + f.importeTotal, 0)
    );
    const ticketMedioPeriodo =
      totalTicketsPeriodo > 0 ? redondearMoneda(totalImportePeriodo / totalTicketsPeriodo) : 0;

    // Lista de productos ordenada por facturación
    const productosGlobales = Array.from(productosGlobalMap.values())
      .filter((p) => p.unidadesTotales > 0 || p.importeTotal !== 0)
      .sort((a, b) => b.importeTotal - a.importeTotal);

    return {
      filasHoras,
      horasMap,
      horasConActividad,
      horaPico,
      maxImporte,
      horasMenorMovimiento,
      totalTicketsPeriodo,
      totalImportePeriodo,
      ticketMedioPeriodo,
      productosGlobales,
      ticketsSinHoraExacta,
      rectificativasAplicadas,
      importeRectificativas,
      canjeadosExcluidos
    };
  }, [ticketsCrudos, diasSeleccionados]);

  // Ajustar horaSeleccionada por defecto a la hora pico cuando cambian los datos
  useEffect(() => {
    if (analisis.filasHoras.length === 0) {
      setHoraSeleccionada(null);
      return;
    }
    if (
      horaSeleccionada === null ||
      !analisis.filasHoras.some((f) => f.hora === horaSeleccionada)
    ) {
      setHoraSeleccionada(analisis.horaPico ?? analisis.filasHoras[0].hora);
    }
  }, [analisis.filasHoras, analisis.horaPico, horaSeleccionada]);

  // Productos filtrados para la vista "Por producto"
  const productosEnHoraSeleccionada = useMemo(() => {
    if (horaSeleccionada === null) return [];
    const bucket = analisis.horasMap.get(horaSeleccionada);
    if (!bucket) return [];
    const q = busquedaProducto.trim().toLowerCase();
    return Array.from(bucket.productos.values())
      .filter((p) => p.unidades !== 0 || p.importe !== 0)
      .filter((p) => (!q ? true : p.nombre.toLowerCase().includes(q)))
      .sort((a, b) => b.importe - a.importe);
  }, [analisis.horasMap, horaSeleccionada, busquedaProducto]);

  const productosBuscadosGlobal = useMemo(() => {
    const q = busquedaProducto.trim().toLowerCase();
    if (!q) return analisis.productosGlobales.slice(0, 15);
    return analisis.productosGlobales.filter((p) => p.nombre.toLowerCase().includes(q));
  }, [analisis.productosGlobales, busquedaProducto]);

  const productoDetalle = useMemo(() => {
    if (productoFoco) {
      return analisis.productosGlobales.find((p) => p.nombre === productoFoco) || null;
    }
    if (busquedaProducto.trim() && productosBuscadosGlobal.length === 1) {
      return productosBuscadosGlobal[0];
    }
    return null;
  }, [productoFoco, analisis.productosGlobales, busquedaProducto, productosBuscadosGlobal]);

  if (!abierto) return null;

  const abrirDetalleHora = (hora: number) => {
    setHoraSeleccionada(hora);
    setVista('productos');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] bg-[#0f172a] border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CABECERA */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white truncate">
                Análisis de Ventas por Horas
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Del {formatearFechaES(fechaInicio)} al {formatearFechaES(fechaFin)} · Fuente: facturas_tickets (hora local)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCerrar}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BARRA DE FILTROS: RANGO Y DÍAS DE LA SEMANA */}
        <div className="px-5 py-3.5 bg-[#020617]/60 border-b border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Selector rápido de rango */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Rango:
              </span>
              {(
                [
                  { id: 'hoy', label: 'Hoy' },
                  { id: '7d', label: 'Últimos 7 días' },
                  { id: '30d', label: 'Últimos 30 días' }
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => seleccionarPreset(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    presetRango === p.id
                      ? 'bg-cyan-600 text-white shadow'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <div className="flex items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => {
                    setPresetRango('personalizado');
                    setFechaInicio(e.target.value);
                  }}
                  className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
                <span className="text-xs text-slate-500">–</span>
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(e) => {
                    setPresetRango('personalizado');
                    setFechaFin(e.target.value);
                  }}
                  className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Selector de vista */}
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setVista('totales')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  vista === 'totales'
                    ? 'bg-cyan-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Totales por hora
              </button>
              <button
                type="button"
                onClick={() => setVista('productos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  vista === 'productos'
                    ? 'bg-cyan-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                Productos por hora
              </button>
            </div>
          </div>

          {/* Filtro por día de la semana */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                Días:
              </span>
              <button
                type="button"
                onClick={() => setDiasSeleccionados(TODOS_DIAS)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  esMismoConjuntoDias(diasSeleccionados, TODOS_DIAS)
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                Todos (L–D)
              </button>
              <button
                type="button"
                onClick={() => setDiasSeleccionados(DIAS_LABORABLES)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  esMismoConjuntoDias(diasSeleccionados, DIAS_LABORABLES)
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                L–V
              </button>
              <button
                type="button"
                onClick={() => setDiasSeleccionados(FIN_DE_SEMANA)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  esMismoConjuntoDias(diasSeleccionados, FIN_DE_SEMANA)
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                S–D
              </button>

              <div className="flex items-center gap-1 ml-1">
                {DIAS_SEMANA.map((d) => {
                  const activo = diasSeleccionados.includes(d.dow);
                  return (
                    <button
                      key={d.dow}
                      type="button"
                      onClick={() => toggleDia(d.dow)}
                      title={d.nombre}
                      className={`w-7 h-7 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                        activo
                          ? 'bg-cyan-500/20 border border-cyan-500/50 text-cyan-300'
                          : 'bg-slate-900 border border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {d.corto}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* KPIs rápidos del filtro */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-400">
                Tickets:{' '}
                <strong className="text-white font-mono">{analisis.totalTicketsPeriodo}</strong>
              </span>
              <span className="text-slate-400">
                Total:{' '}
                <strong className="text-emerald-400 font-mono">
                  {formatearEuroES(analisis.totalImportePeriodo)}
                </strong>
              </span>
              <span className="text-slate-400">
                Ticket medio:{' '}
                <strong className="text-cyan-300 font-mono">
                  {formatearEuroES(analisis.ticketMedioPeriodo)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* CONTENIDO */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cargando ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              Cargando ventas por horas...
            </div>
          ) : errorCarga ? (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {errorCarga}
            </div>
          ) : analisis.horasConActividad.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              No hay tickets registrados para el rango y días seleccionados.
            </div>
          ) : vista === 'totales' ? (
            <div className="space-y-4">
              {/* Gráfico de barras compacto */}
              <div className="bg-[#020617]/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-300 uppercase tracking-wider">
                    Distribución horaria (clic en una franja para ver productos)
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1 text-amber-300">
                      <Flame className="w-3.5 h-3.5" /> Hora pico
                    </span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <Moon className="w-3.5 h-3.5" /> Menor movimiento
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {analisis.filasHoras.map((f) => {
                    const esPico = f.hora === analisis.horaPico;
                    const esBaja = analisis.horasMenorMovimiento.has(f.hora);
                    const pct =
                      analisis.maxImporte > 0
                        ? Math.max(0, Math.min(100, (f.importeTotal / analisis.maxImporte) * 100))
                        : 0;

                    return (
                      <button
                        key={f.hora}
                        type="button"
                        onClick={() => abrirDetalleHora(f.hora)}
                        className="w-full flex items-center gap-3 text-left group hover:bg-slate-800/40 rounded-xl px-2 py-1 transition-colors cursor-pointer"
                      >
                        <span className="w-24 shrink-0 text-xs font-mono font-bold text-slate-300 group-hover:text-white">
                          {f.etiqueta}
                        </span>
                        <div className="flex-1 h-5 bg-slate-900 rounded-lg overflow-hidden border border-slate-800/80 relative">
                          <div
                            className={`h-full rounded-lg transition-all ${
                              esPico
                                ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                                : esBaja
                                  ? 'bg-slate-600/60'
                                  : 'bg-gradient-to-r from-cyan-600 to-emerald-500'
                            }`}
                            style={{ width: `${f.importeTotal > 0 ? Math.max(2, pct) : 0}%` }}
                          />
                        </div>
                        <span className="w-24 shrink-0 text-right text-xs font-mono font-bold text-white">
                          {formatearEuroES(f.importeTotal)}
                        </span>
                        <span className="w-16 shrink-0 text-right text-[11px] text-slate-400 hidden sm:inline">
                          {f.tickets} tk
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tabla detallada por hora */}
              <div className="overflow-x-auto border border-slate-800 rounded-2xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#020617] text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
                      <th className="py-3 px-4">Franja horaria</th>
                      <th className="py-3 px-4 text-right">Nº tickets</th>
                      <th className="py-3 px-4 text-right">Uds. vendidas</th>
                      <th className="py-3 px-4 text-right">Importe total</th>
                      <th className="py-3 px-4 text-right">Ticket medio</th>
                      <th className="py-3 px-4 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {analisis.filasHoras.map((f) => {
                      const esPico = f.hora === analisis.horaPico;
                      const esBaja = analisis.horasMenorMovimiento.has(f.hora);
                      return (
                        <tr
                          key={f.hora}
                          onClick={() => abrirDetalleHora(f.hora)}
                          className={`cursor-pointer transition-colors ${
                            esPico
                              ? 'bg-amber-500/10 hover:bg-amber-500/15'
                              : esBaja
                                ? 'bg-slate-900/50 hover:bg-slate-800/60'
                                : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-mono font-bold text-white">
                            {f.etiqueta}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-200">
                            {f.tickets}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-300">
                            {formatearUnidadesES(f.unidades)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">
                            {formatearEuroES(f.importeTotal)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-cyan-300">
                            {formatearEuroES(f.ticketMedio)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {esPico ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                                <Flame className="w-3 h-3" /> Hora pico
                              </span>
                            ) : esBaja ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-semibold text-[10px]">
                                <Moon className="w-3 h-3" /> Menor mov.
                              </span>
                            ) : (
                              <span className="text-slate-500 text-[10px]">Ver detalle →</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* VISTA: PRODUCTOS POR HORA */
            <div className="space-y-4">
              {/* Buscador de producto */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busquedaProducto}
                    onChange={(e) => {
                      setBusquedaProducto(e.target.value);
                      setProductoFoco(null);
                    }}
                    placeholder="Buscar producto (ej. café, tostada, menú) para ver en qué horas sale más..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  {busquedaProducto && (
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaProducto('');
                        setProductoFoco(null);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Si hay un producto seleccionado o coincidencia única, mostrar su distribución horaria */}
              {productoDetalle ? (
                <div className="bg-[#020617]/80 border border-cyan-500/30 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-bold text-cyan-400">
                        Distribución horaria del artículo
                      </span>
                      <h4 className="text-sm font-black text-white">{productoDetalle.nombre}</h4>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-300">
                        Total:{' '}
                        <strong className="text-white font-mono">
                          {formatearUnidadesES(productoDetalle.unidadesTotales)} uds
                        </strong>
                      </span>
                      <span className="text-emerald-400 font-mono font-bold">
                        {formatearEuroES(productoDetalle.importeTotal)}
                      </span>
                      {productoFoco && (
                        <button
                          type="button"
                          onClick={() => setProductoFoco(null)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                        >
                          Cerrar foco
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {analisis.filasHoras.map((f) => {
                      const datosH = productoDetalle.porHora.get(f.hora);
                      const uds = datosH?.unidades || 0;
                      const imp = datosH?.importe || 0;
                      const maxUdsProd = Math.max(
                        1,
                        ...Array.from(productoDetalle.porHora.values()).map((x) => x.unidades)
                      );
                      const pct = uds > 0 ? Math.max(3, (uds / maxUdsProd) * 100) : 0;

                      return (
                        <div key={f.hora} className="flex items-center gap-3 text-xs">
                          <span className="w-24 shrink-0 font-mono text-slate-400">
                            {f.etiqueta}
                          </span>
                          <div className="flex-1 h-4 bg-slate-900 rounded-md overflow-hidden border border-slate-800">
                            <div
                              className="h-full bg-cyan-500 rounded-md"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-16 shrink-0 text-right font-mono text-slate-200">
                            {formatearUnidadesES(uds)} uds
                          </span>
                          <span className="w-20 shrink-0 text-right font-mono text-emerald-400">
                            {formatearEuroES(imp)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : busquedaProducto.trim() && productosBuscadosGlobal.length > 1 ? (
                <div className="bg-[#020617]/70 border border-slate-800 rounded-2xl p-3 space-y-2">
                  <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                    Coincidencias ({productosBuscadosGlobal.length}) — haz clic en un artículo para ver sus horas punta:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {productosBuscadosGlobal.slice(0, 20).map((p) => (
                      <button
                        key={p.nombre}
                        type="button"
                        onClick={() => setProductoFoco(p.nombre)}
                        className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-cyan-600/30 border border-slate-700 hover:border-cyan-500/50 text-xs text-slate-200 cursor-pointer transition-colors"
                      >
                        {p.nombre}{' '}
                        <span className="text-cyan-300 font-mono">
                          ({formatearUnidadesES(p.unidadesTotales)} uds)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Selector de franja horaria */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Franja:
                </span>
                {analisis.filasHoras.map((f) => {
                  const activa = horaSeleccionada === f.hora;
                  return (
                    <button
                      key={f.hora}
                      type="button"
                      onClick={() => setHoraSeleccionada(f.hora)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer ${
                        activa
                          ? 'bg-cyan-600 text-white shadow'
                          : f.importeTotal > 0
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            : 'bg-slate-900 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {String(f.hora).padStart(2, '0')}:00
                    </button>
                  );
                })}
              </div>

              {/* Tabla de productos vendidos en la franja seleccionada */}
              <div className="overflow-x-auto border border-slate-800 rounded-2xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#020617] text-slate-400 uppercase tracking-wider text-[11px] border-b border-slate-800">
                      <th className="py-3 px-4">
                        Artículo ({horaSeleccionada !== null ? formatearFranjaHora(horaSeleccionada) : ''})
                      </th>
                      <th className="py-3 px-4 text-right">Unidades</th>
                      <th className="py-3 px-4 text-right">Total facturado</th>
                      <th className="py-3 px-4 text-right">Horario artículo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {productosEnHoraSeleccionada.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          Sin artículos vendidos en esta franja horaria.
                        </td>
                      </tr>
                    ) : (
                      productosEnHoraSeleccionada.map((prod) => (
                        <tr key={prod.nombre} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-semibold text-white">{prod.nombre}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-200">
                            {formatearUnidadesES(prod.unidades)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">
                            {formatearEuroES(prod.importe)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setProductoFoco(prod.nombre)}
                              className="text-cyan-400 hover:text-cyan-300 text-[11px] font-bold cursor-pointer"
                            >
                              Ver horas →
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* PIE INFORMATIVO SOBRE AJUSTES DE ANULACIONES / HORAS */}
        {(analisis.rectificativasAplicadas > 0 ||
          analisis.ticketsSinHoraExacta > 0 ||
          analisis.canjeadosExcluidos > 0) && (
          <div className="px-5 py-2.5 bg-[#020617] border-t border-slate-800 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            {analisis.rectificativasAplicadas > 0 && (
              <span>
                ↩️ {analisis.rectificativasAplicadas} rectificativa(s) descontadas (
                {formatearEuroES(analisis.importeRectificativas)})
              </span>
            )}
            {analisis.canjeadosExcluidos > 0 && (
              <span>
                🔁 {analisis.canjeadosExcluidos} factura(s) F canjeadas excluidas para evitar duplicidad
              </span>
            )}
            {analisis.ticketsSinHoraExacta > 0 && (
              <span className="text-amber-300">
                ⚠️ {analisis.ticketsSinHoraExacta} ticket(s) sin hora válida excluidos
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
