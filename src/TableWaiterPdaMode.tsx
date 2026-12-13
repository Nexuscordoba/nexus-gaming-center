import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Beer,
  ChevronRight,
  Coffee,
  CreditCard,
  Flame,
  GlassWater,
  MapPin,
  MessageSquarePlus,
  Minus,
  Pencil,
  Pizza,
  Plus,
  Printer,
  Sandwich,
  Send,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wine,
  X,
  Zap,
  Croissant
} from 'lucide-react';
import {
  type ReservaMesa,
  type SaborMonsterDef,
  type ZonaLocal,
  type PreciosTostadaMap,
  TOSTADA_TIPOS,
  TOSTADA_EXTRAS,
  obtenerPrecioExtraTostada,
  calcularImporteExtrasTostada,
  calcularPrecioBaseTostada,
  esProductoZumoBatido,
  esProductoRefresco,
  esProductoMonster,
  esProductoCombinadoRefresco,
  esProductoCombinadoEnergetica,
  esVariedadCombinadoRefresco,
  esProductoTostada,
  esProductoMenu
} from './reservasMenuTypes';

export interface PdaProducto {
  id: number | string;
  nombre: string;
  precio: number;
  categoria: string;
  destino: 'cocina' | 'barra';
  es_combo?: boolean;
  opciones_combo?: any[];
  imagen_url?: string;
  controla_stock?: boolean;
  stock_actual?: number;
  unidad_medida?: string;
  tipo_iva?: number;
  porcentaje_iva?: number;
  articulo_inventario_id?: string;
  notaExtra?: string;
  saborMonster?: string;
  saborArticuloId?: string | number;
}

export interface PdaCarritoItem extends PdaProducto {
  cantidad: number;
  idCarritoUnico: number;
}

export interface PdaItemEnviado {
  producto_id?: number | string;
  nombre: string;
  precio: number;
  cantidad: number;
  destino: string;
}

export interface PdaMesaConfig {
  val: string;
  nombreMesaDB: string;
  etiquetaBoton: string;
  zona: ZonaLocal | 'barra';
  mesaLocalId?: string;
}

export interface PdaMesaAbierta {
  id: string;
  mesa: string;
  ticket_number: string;
  items: PdaItemEnviado[];
  total_ticket: number;
}

export interface PdaPlatoCocina {
  mesa: string;
  cantidad: number;
  estado: 'pendiente' | 'en_preparacion' | 'listo' | 'servido';
  listo: boolean;
}

interface TableWaiterPdaModeProps {
  paso: 'plano' | 'comanda';
  setPaso: (paso: 'plano' | 'comanda') => void;
  mesaSeleccionada: string;
  onSeleccionarMesa: (val: string) => void;
  listaBotonesMesas: PdaMesaConfig[];
  mesasAbiertas: PdaMesaAbierta[];
  platosEnviadosCocina: PdaPlatoCocina[];
  mesasCuentaSolicitada: string[];
  ticketsBarraCount: number;
  onIrABarra: () => void;
  mesaCoincide: (a?: string, b?: string) => boolean;
  getNombreMesa: (val: string) => string;
  calcularImporteMesa: (nombreMesa: string, items: PdaItemEnviado[]) => number;
  obtenerReservaDeMesa: (btn: PdaMesaConfig) => ReservaMesa | undefined;

  productosCarta: PdaProducto[];
  saboresMonster: SaborMonsterDef[];
  variedadesRefresco: SaborMonsterDef[];
  variedadesZumoBatido: SaborMonsterDef[];
  preciosTostadaCarta: PreciosTostadaMap;

  carritoActual: PdaCarritoItem[];
  cuentaMesaActual: PdaItemEnviado[];
  totalCarritoActual: number;
  totalMesaFinal: number;
  enviando: boolean;
  imprimiendoPreTicket: boolean;
  cobrandoMesa: string | null;

  onAgregarProductoDirecto: (prod: PdaProducto) => void;
  onAgregarVariedadDirecta: (
    prodBase: PdaProducto,
    variedad: SaborMonsterDef,
    tipo: 'monster' | 'refresco' | 'zumo_batido' | 'combinado_refresco' | 'combinado_energetica',
    precioOverride?: number
  ) => void;
  onAgregarTostadaDirecta: (params: {
    tamano: 'Media' | 'Entera';
    tipo: string;
    extras: string[];
    nota?: string;
  }) => void;
  onAbrirMenuDia: () => void;
  onAgregarArticuloLibre: (params: {
    nombre: string;
    precio: number;
    destino: 'barra' | 'cocina';
    cantidad: number;
    nota?: string;
  }) => void;
  onAgregarPromocion: (importe: number, motivo: string) => void;

  onCambiarCantidadCarrito: (idCarritoUnico: number, delta: number) => void;
  onEliminarLineaCarrito: (idCarritoUnico: number) => void;
  onActualizarNotaCarrito: (idCarritoUnico: number, nota: string) => void;
  onEnviarComanda: () => Promise<void> | void;
  onImprimirPreTicket: () => void;
  onCobrarMesa: () => void;
}

type ZonaTab = 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores';

type PdaNode =
  | 'root'
  | 'desayuno'
  | 'desayuno_cafe'
  | 'desayuno_resto'
  | 'desayuno_zumos'
  | 'desayuno_tostadas'
  | 'bocadillos'
  | 'pizzas'
  | 'tapas'
  | 'bebidas'
  | 'bebidas_agua'
  | 'bebidas_refrescos'
  | 'bebidas_monster'
  | 'bebidas_cerveza'
  | 'bebidas_comb_refresco'
  | 'bebidas_comb_energetica'
  | 'libre';

const NODE_TITLES: Record<PdaNode, string> = {
  root: 'Categorías',
  desayuno: 'Desayuno',
  desayuno_cafe: 'Café',
  desayuno_resto: 'Resto Bebidas',
  desayuno_zumos: 'Zumos y Batidos',
  desayuno_tostadas: 'Tostadas',
  bocadillos: 'Bocadillos',
  pizzas: 'Pizzas',
  tapas: 'Tapas y Raciones',
  bebidas: 'Bebidas',
  bebidas_agua: 'Agua',
  bebidas_refrescos: 'Refrescos',
  bebidas_monster: 'Monster',
  bebidas_cerveza: 'Cerveza',
  bebidas_comb_refresco: 'Combinado con refresco',
  bebidas_comb_energetica: 'Combinado con energética',
  libre: 'Libre / Promoción'
};

const NOTAS_RAPIDAS = [
  'Sin hielo',
  'Hielo aparte',
  'Sin lactosa',
  'Muy caliente',
  'Templada',
  'Poco hecho',
  'Muy hecho',
  'Sin tomate',
  'Para compartir'
];

const normalizarTexto = (s?: string | null): string =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const formatearMesaCorta = (val: string, nombreMesaDB?: string): string => {
  const v = (val || '').trim().toUpperCase();
  if (v === 'BARRA') return 'Barra';
  if (v.startsWith('TNF')) return `Mesa TNF-${v.slice(3)}`;
  if (v.startsWith('TF')) return `Mesa TF-${v.slice(2)}`;
  if (/^\d+$/.test(v)) return `Mesa ${v}`;
  return nombreMesaDB || `Mesa ${val}`;
};

export default function TableWaiterPdaMode({
  paso,
  setPaso,
  mesaSeleccionada,
  onSeleccionarMesa,
  listaBotonesMesas,
  mesasAbiertas,
  platosEnviadosCocina,
  mesasCuentaSolicitada,
  ticketsBarraCount,
  onIrABarra,
  mesaCoincide,
  getNombreMesa,
  calcularImporteMesa,
  obtenerReservaDeMesa,
  productosCarta,
  saboresMonster,
  variedadesRefresco,
  variedadesZumoBatido,
  preciosTostadaCarta,
  carritoActual,
  cuentaMesaActual,
  totalCarritoActual,
  totalMesaFinal,
  enviando,
  imprimiendoPreTicket,
  cobrandoMesa,
  onAgregarProductoDirecto,
  onAgregarVariedadDirecta,
  onAgregarTostadaDirecta,
  onAbrirMenuDia,
  onAgregarArticuloLibre,
  onAgregarPromocion,
  onCambiarCantidadCarrito,
  onEliminarLineaCarrito,
  onActualizarNotaCarrito,
  onEnviarComanda,
  onImprimirPreTicket,
  onCobrarMesa
}: TableWaiterPdaModeProps) {
  const [zonaActiva, setZonaActiva] = useState<ZonaTab>('interior');
  const [navStack, setNavStack] = useState<PdaNode[]>(['root']);
  const [carritoAbierto, setCarritoAbierto] = useState(false);

  // Estado del flujo guiado de Tostadas (3 pasos)
  const [tostadaStep, setTostadaStep] = useState<1 | 2 | 3>(1);
  const [tostadaTamano, setTostadaTamano] = useState<'Media' | 'Entera'>('Media');
  const [tostadaTipo, setTostadaTipo] = useState<string>('Aceite y tomate');
  const [tostadaExtras, setTostadaExtras] = useState<string[]>([]);

  // Estado del formulario rápido Libre / Promoción
  const [modoLibreTab, setModoLibreTab] = useState<'libre' | 'promocion'>('libre');
  const [libreNombre, setLibreNombre] = useState('');
  const [librePrecio, setLibrePrecio] = useState('');
  const [libreDestino, setLibreDestino] = useState<'barra' | 'cocina'>('barra');
  const [libreCantidad, setLibreCantidad] = useState(1);
  const [libreNota, setLibreNota] = useState('');
  const [promoImporte, setPromoImporte] = useState('');
  const [promoMotivo, setPromoMotivo] = useState('');

  // Modal rápido de nota en carrito
  const [notaEditando, setNotaEditando] = useState<{
    idCarritoUnico: number;
    nombre: string;
    texto: string;
  } | null>(null);

  const currentNode = navStack[navStack.length - 1] || 'root';

  const navegarA = (node: PdaNode) => {
    if (node === 'desayuno_tostadas') {
      setTostadaStep(1);
      setTostadaTamano('Media');
      setTostadaTipo('Aceite y tomate');
      setTostadaExtras([]);
    }
    setNavStack((prev) => [...prev, node]);
  };

  const handleVolver = () => {
    if (currentNode === 'desayuno_tostadas' && tostadaStep > 1) {
      setTostadaStep((prev) => (prev === 3 ? 2 : 1));
      return;
    }
    if (navStack.length > 1) {
      setNavStack((prev) => prev.slice(0, -1));
      return;
    }
    setPaso('plano');
  };

  const mesasPorZona = useMemo(() => {
    return {
      interior: listaBotonesMesas.filter((m) => m.zona === 'interior'),
      terraza_fumadores: listaBotonesMesas.filter((m) => m.zona === 'terraza_fumadores'),
      terraza_no_fumadores: listaBotonesMesas.filter((m) => m.zona === 'terraza_no_fumadores')
    };
  }, [listaBotonesMesas]);

  const buscarProductoEnCarta = (
    keywords: string[],
    fallbackNombre: string,
    fallbackPrecio: number,
    fallbackDestino: 'barra' | 'cocina' = 'barra',
    fallbackCategoria = 'General'
  ): PdaProducto => {
    const normKeywords = keywords.map((k) => normalizarTexto(k));
    const exacto = productosCarta.find((p) => {
      const n = normalizarTexto(p.nombre);
      return normKeywords.some((k) => n === k);
    });
    if (exacto) {
      return {
        ...exacto,
        nombre: fallbackNombre,
        precio: fallbackPrecio,
        destino: exacto.destino || fallbackDestino
      };
    }
    const parcial = productosCarta.find((p) => {
      const n = normalizarTexto(p.nombre);
      return normKeywords.some((k) => n.includes(k));
    });
    if (parcial) {
      return {
        ...parcial,
        nombre: fallbackNombre,
        precio: fallbackPrecio,
        destino: parcial.destino || fallbackDestino
      };
    }
    return {
      id: `pda-${normalizarTexto(fallbackNombre).replace(/[^a-z0-9]+/g, '-')}`,
      nombre: fallbackNombre,
      precio: fallbackPrecio,
      categoria: fallbackCategoria,
      destino: fallbackDestino,
      porcentaje_iva: 10,
      tipo_iva: 10,
      controla_stock: false
    };
  };

  const prodRefrescoBase = useMemo(
    () =>
      productosCarta.find((p) => esProductoRefresco(p.nombre)) ||
      buscarProductoEnCarta(['refresco'], 'Refrescos', 2.0, 'barra', 'Bebidas'),
    [productosCarta]
  );

  const prodMonsterBase = useMemo(
    () =>
      productosCarta.find((p) => esProductoMonster(p.nombre)) ||
      buscarProductoEnCarta(['monster'], 'Monster', 2.5, 'barra', 'Bebidas'),
    [productosCarta]
  );

  const prodZumoBatidoBase = useMemo(
    () =>
      productosCarta.find((p) => esProductoZumoBatido(p.nombre)) ||
      buscarProductoEnCarta(['zumo', 'batido'], 'Zumos y Batidos', 2.2, 'barra', 'Desayunos y Cafés'),
    [productosCarta]
  );

  const prodCombRefrescoBase = useMemo(
    () =>
      productosCarta.find((p) => esProductoCombinadoRefresco(p.nombre)) ||
      buscarProductoEnCarta(['combinado con refresco', 'combinado'], 'Combinado con refresco', 5.0, 'barra', 'Bebidas'),
    [productosCarta]
  );

  const prodCombEnergeticaBase = useMemo(
    () =>
      productosCarta.find((p) => esProductoCombinadoEnergetica(p.nombre)) ||
      buscarProductoEnCarta(
        ['combinado con energetica', 'combinado con bebida energetica', 'combinado'],
        'Combinado con Bebida energética',
        5.5,
        'barra',
        'Bebidas'
      ),
    [productosCarta]
  );

  const prodBolleria = useMemo(() => {
    const found = productosCarta.find((p) => {
      const n = normalizarTexto(p.nombre);
      return n.includes('bolleria') || n.includes('croissant') || n.includes('palmera') || n.includes('magdalena');
    });
    if (found) return found;
    return buscarProductoEnCarta(['bolleria'], 'Bollería', 1.8, 'barra', 'Desayunos y Cafés');
  }, [productosCarta]);

  const bocadillosCarta = useMemo(
    () =>
      productosCarta.filter((p) => {
        const cat = normalizarTexto(p.categoria);
        const nom = normalizarTexto(p.nombre);
        return cat.includes('bocadillo') || nom.includes('bocadillo') || nom.includes('serranito');
      }),
    [productosCarta]
  );

  const pizzasCarta = useMemo(
    () =>
      productosCarta.filter((p) => {
        const cat = normalizarTexto(p.categoria);
        const nom = normalizarTexto(p.nombre);
        return cat.includes('pizza') || nom.includes('pizza');
      }),
    [productosCarta]
  );

  const tapasRacionesCarta = useMemo(
    () =>
      productosCarta.filter((p) => {
        const cat = normalizarTexto(p.categoria);
        const nom = normalizarTexto(p.nombre);
        if (esProductoTostada(p.nombre) || esProductoMenu(p.nombre)) return false;
        if (cat.includes('bocadillo') || nom.includes('bocadillo') || nom.includes('serranito')) return false;
        if (cat.includes('pizza') || nom.includes('pizza')) return false;
        return (
          cat.includes('tapa') ||
          cat.includes('racion') ||
          cat.includes('plato') ||
          cat.includes('cocina') ||
          cat.includes('comida') ||
          (p.destino === 'cocina' && !cat.includes('desayuno') && !cat.includes('libre'))
        );
      }),
    [productosCarta]
  );

  const cantidadEnCarritoPorNombre = (nombre: string): number => {
    const norm = normalizarTexto(nombre);
    return carritoActual
      .filter((i) => normalizarTexto(i.nombre) === norm)
      .reduce((acc, i) => acc + i.cantidad, 0);
  };

  const cantidadTotalCarrito = useMemo(
    () => carritoActual.reduce((acc, i) => acc + i.cantidad, 0),
    [carritoActual]
  );

  const mesaConfigActiva = useMemo(
    () => listaBotonesMesas.find((m) => mesaCoincide(m.val, mesaSeleccionada)),
    [listaBotonesMesas, mesaSeleccionada]
  );

  const etiquetaMesaActiva = formatearMesaCorta(mesaSeleccionada, mesaConfigActiva?.nombreMesaDB);

  const breadcrumbItems = useMemo(() => {
    const crumbs = navStack.slice(1).map((n) => NODE_TITLES[n]);
    if (currentNode === 'desayuno_tostadas') {
      if (tostadaStep >= 2) crumbs.push(tostadaTamano);
      if (tostadaStep >= 3) crumbs.push(tostadaTipo);
    }
    return [etiquetaMesaActiva, ...crumbs];
  }, [etiquetaMesaActiva, navStack, currentNode, tostadaStep, tostadaTamano, tostadaTipo]);

  const agregarItemFijo = (
    nombre: string,
    precio: number,
    destino: 'barra' | 'cocina' = 'barra',
    keywords?: string[],
    categoria = 'General'
  ) => {
    const prod = buscarProductoEnCarta(keywords || [nombre], nombre, precio, destino, categoria);
    onAgregarProductoDirecto(prod);
  };

  const renderMesaTile = (btn: PdaMesaConfig) => {
    const mesaAbiertaObj = mesasAbiertas.find((m) => mesaCoincide(m.mesa, btn.val));
    const importeMesa = mesaAbiertaObj ? calcularImporteMesa(btn.nombreMesaDB, mesaAbiertaObj.items) : 0;
    const estaOcupada = Boolean(mesaAbiertaObj && importeMesa > 0);
    const pideCuentaQR = mesasCuentaSolicitada.some((m) => mesaCoincide(m, btn.val));
    const platosListos = platosEnviadosCocina
      .filter((p) => mesaCoincide(p.mesa, btn.val) && (p.listo || p.estado === 'listo') && p.estado !== 'servido')
      .reduce((acc, p) => acc + (p.cantidad || 1), 0);
    const platosPendientes = platosEnviadosCocina
      .filter((p) => mesaCoincide(p.mesa, btn.val) && !p.listo && p.estado !== 'listo' && p.estado !== 'servido')
      .reduce((acc, p) => acc + (p.cantidad || 1), 0);
    const reserva = obtenerReservaDeMesa(btn);
    const activa = mesaCoincide(mesaSeleccionada, btn.val);
    const tieneCarritoPendiente = activa && cantidadTotalCarrito > 0;

    let statusLabel = 'Libre';
    let cardStyle =
      'bg-slate-900/90 border-white/15 text-slate-200 hover:border-emerald-400/60 hover:bg-slate-800/90';

    if (pideCuentaQR) {
      statusLabel = 'Pre-ticket / Cuenta';
      cardStyle =
        'bg-rose-500/25 border-rose-400 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.3)]';
    } else if (platosListos > 0) {
      statusLabel = `Listo (${platosListos})`;
      cardStyle =
        'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.3)] animate-pulse';
    } else if (estaOcupada) {
      statusLabel = platosPendientes > 0 ? 'Pre-ticket · Cocina' : 'Ocupada';
      cardStyle =
        'bg-amber-500/20 border-amber-400/70 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.2)]';
    } else if (tieneCarritoPendiente) {
      statusLabel = 'Borrador';
      cardStyle = 'bg-cyan-500/20 border-cyan-400 text-cyan-100';
    } else if (reserva) {
      statusLabel = `Reserva ${reserva.hora}`;
      cardStyle = 'bg-sky-500/15 border-sky-400/60 text-sky-100';
    }

    return (
      <button
        key={btn.val}
        type="button"
        onClick={() => {
          onSeleccionarMesa(btn.val);
          setNavStack(['root']);
          setPaso('comanda');
        }}
        className={`relative rounded-2xl border-2 p-3 min-h-[92px] flex flex-col justify-between text-left transition-all active:scale-95 cursor-pointer ${cardStyle} ${
          activa ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-[#070910]' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-1 w-full">
          <span className="text-lg font-black tracking-tight leading-none">{btn.etiquetaBoton}</span>
          <span
            className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded-md ${
              pideCuentaQR
                ? 'bg-rose-500 text-white'
                : estaOcupada
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            {statusLabel}
          </span>
        </div>

        <div className="mt-2 flex items-end justify-between gap-1 w-full">
          {estaOcupada ? (
            <span className="font-mono text-base font-black text-white">
              {importeMesa.toFixed(2)} €
            </span>
          ) : (
            <span className="text-[11px] text-slate-400 font-semibold truncate">
              {reserva ? reserva.nombre_cliente : 'Tocar para abrir'}
            </span>
          )}
          {tieneCarritoPendiente && (
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-cyan-400 text-slate-950">
              +{cantidadTotalCarrito}
            </span>
          )}
        </div>
      </button>
    );
  };

  // ==========================================
  // PASO 1: PLANO VISUAL DE MESAS
  // ==========================================
  if (paso === 'plano') {
    const mesasZonaActual = mesasPorZona[zonaActiva];

    return (
      <main className="flex-1 min-h-0 max-w-5xl w-full mx-auto flex flex-col overflow-hidden">
        {/* Selector rápido de zona + Barra (fijo arriba sin solapar) */}
        <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2 bg-[#050609] border-b border-white/10">
          <div className="bg-[#0d0f17] border border-white/10 rounded-2xl p-3 space-y-3 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <MapPin className="h-5 w-5 text-amber-400" />
                <span>Plano de Sala · Modo PDA</span>
              </h2>
              <p className="text-xs text-slate-400">
                Pulsa una mesa para tomar comanda al instante
              </p>
            </div>
            <button
              type="button"
              onClick={onIrABarra}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              <Beer className="h-4 w-4" />
              <span>Ir a Barra</span>
              {ticketsBarraCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-slate-950 text-amber-400 text-[11px] font-black">
                  {ticketsBarraCount}
                </span>
              )}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'interior', label: 'Salón', count: mesasPorZona.interior.length },
                { id: 'terraza_fumadores', label: 'Terraza Fum.', count: mesasPorZona.terraza_fumadores.length },
                { id: 'terraza_no_fumadores', label: 'Terraza No Fum.', count: mesasPorZona.terraza_no_fumadores.length }
              ] as Array<{ id: ZonaTab; label: string; count: number }>
            ).map((z) => {
              const activa = zonaActiva === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setZonaActiva(z.id)}
                  className={`py-3 px-2 rounded-xl font-black text-xs sm:text-sm transition-all cursor-pointer border ${
                    activa
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div>{z.label}</div>
                  <div className={`text-[10px] font-bold ${activa ? 'text-slate-900' : 'text-slate-400'}`}>
                    {z.count} mesas
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        </div>

        {/* Plano visual interactivo de la zona seleccionada (área con scroll independiente) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 pt-3 pb-10">
        <div className="bg-[#0b0d14] border border-white/10 rounded-3xl p-4 sm:p-5 space-y-4 shadow-2xl relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/10 pb-2">
            <span className="font-black uppercase tracking-wider text-slate-300">
              {zonaActiva === 'interior'
                ? '🏠 Distribución Salón Interior'
                : zonaActiva === 'terraza_fumadores'
                ? '🚬 Terraza Fumadores'
                : '🌿 Terraza No Fumadores'}
            </span>
            <span className="text-[11px] font-semibold">
              {mesasZonaActual.filter((m) => mesasAbiertas.some((a) => mesaCoincide(a.mesa, m.val))).length} ocupadas
            </span>
          </div>

          {zonaActiva === 'interior' && (
            <button
              type="button"
              onClick={onIrABarra}
              className="w-full rounded-2xl border-2 border-dashed border-amber-500/50 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-amber-500/15 hover:from-amber-500/25 hover:to-amber-500/20 p-3.5 flex items-center justify-between cursor-pointer transition-all active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow">
                  <Beer className="h-5 w-5" />
                </div>
                <div className="text-left">
                  <div className="font-black text-amber-300 text-sm uppercase tracking-wide">
                    Mostrador de Barra
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Acceso directo a tickets y comandas de barra
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {ticketsBarraCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 font-black text-xs">
                    {ticketsBarraCount} abiertos
                  </span>
                )}
                <ChevronRight className="h-5 w-5 text-amber-400" />
              </div>
            </button>
          )}

          {/* Cuadrícula de plano */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
            {mesasZonaActual.map((btn) => renderMesaTile(btn))}
          </div>

          {/* Leyenda de estados */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-white/10 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-slate-800 border border-white/25 inline-block" />
              Libre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-amber-500/40 border border-amber-400 inline-block" />
              Ocupada (con importe)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-rose-500/40 border border-rose-400 inline-block" />
              Pre-ticket / Cuenta
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-emerald-500/40 border border-emerald-400 inline-block" />
              Plato listo
            </span>
          </div>
        </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // PASO 2 Y 3: COMANDERO TÁCTIL POR NIVELES
  // ==========================================
  const renderProductButton = (
    label: string,
    price: number | null,
    onClick: () => void,
    options?: {
      colorClass?: string;
      badge?: string;
      countInCart?: number;
      subtitle?: string;
      icon?: React.ReactNode;
    }
  ) => {
    const count = options?.countInCart ?? 0;
    return (
      <button
        key={label + (options?.subtitle || '')}
        type="button"
        onClick={onClick}
        className={`relative rounded-2xl border p-3.5 min-h-[92px] sm:min-h-[100px] flex flex-col justify-between text-left transition-all active:scale-95 cursor-pointer shadow-md ${
          options?.colorClass ||
          'bg-[#111522] border-white/15 hover:border-amber-400/60 text-white hover:bg-[#171c2e]'
        }`}
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <div className="font-black text-sm sm:text-base leading-tight break-words">
            {label}
          </div>
          {options?.icon && <div className="shrink-0 opacity-85">{options.icon}</div>}
        </div>

        <div className="flex items-end justify-between gap-2 w-full mt-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {price !== null && (
              <span className="font-mono text-xs sm:text-sm font-black px-2 py-0.5 rounded-lg bg-black/40 text-amber-300 border border-white/10">
                {price.toFixed(2)} €
              </span>
            )}
            {options?.subtitle && (
              <span className="text-[11px] font-semibold opacity-80">{options.subtitle}</span>
            )}
          </div>
          {options?.badge && (
            <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white/15">
              {options.badge}
            </span>
          )}
        </div>

        {count > 0 && (
          <span className="absolute -top-2 -right-2 h-7 min-w-[28px] px-1.5 rounded-full bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center shadow-lg border-2 border-[#070910]">
            {count}
          </span>
        )}
      </button>
    );
  };

  const renderGridContent = () => {
    // NIVEL RAÍZ (7 categorías)
    if (currentNode === 'root') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {renderProductButton('Menú Diario', null, onAbrirMenuDia, {
            colorClass: 'bg-gradient-to-br from-amber-500/25 to-orange-600/20 border-amber-400/60 text-amber-100',
            subtitle: 'Menú / Medio Menú',
            icon: <UtensilsCrossed className="h-6 w-6 text-amber-300" />
          })}
          {renderProductButton('Desayuno', null, () => navegarA('desayuno'), {
            colorClass: 'bg-gradient-to-br from-yellow-500/20 to-amber-700/20 border-yellow-400/50 text-yellow-100',
            subtitle: 'Cafés, Tostadas, Bollería',
            icon: <Coffee className="h-6 w-6 text-yellow-300" />
          })}
          {renderProductButton('Bocadillos', null, () => navegarA('bocadillos'), {
            colorClass: 'bg-gradient-to-br from-orange-500/20 to-rose-600/20 border-orange-400/50 text-orange-100',
            subtitle: `${bocadillosCarta.length} tipos`,
            icon: <Sandwich className="h-6 w-6 text-orange-300" />
          })}
          {renderProductButton('Pizzas', null, () => navegarA('pizzas'), {
            colorClass: 'bg-gradient-to-br from-rose-500/20 to-red-700/20 border-rose-400/50 text-rose-100',
            subtitle: `${pizzasCarta.length} tipos`,
            icon: <Pizza className="h-6 w-6 text-rose-300" />
          })}
          {renderProductButton('Tapas y Raciones', null, () => navegarA('tapas'), {
            colorClass: 'bg-gradient-to-br from-emerald-500/20 to-teal-700/20 border-emerald-400/50 text-emerald-100',
            subtitle: `${tapasRacionesCarta.length} platos`,
            icon: <Flame className="h-6 w-6 text-emerald-300" />
          })}
          {renderProductButton('Bebidas', null, () => navegarA('bebidas'), {
            colorClass: 'bg-gradient-to-br from-cyan-500/20 to-blue-700/20 border-cyan-400/50 text-cyan-100',
            subtitle: 'Agua, Refrescos, Cerveza...',
            icon: <Wine className="h-6 w-6 text-cyan-300" />
          })}
          {renderProductButton('Libre', null, () => navegarA('libre'), {
            colorClass: 'col-span-2 sm:col-span-3 bg-gradient-to-r from-purple-500/20 to-fuchsia-600/20 border-purple-400/50 text-purple-100',
            subtitle: 'Importe manual o Promoción (-€)',
            icon: <Pencil className="h-6 w-6 text-purple-300" />
          })}
        </div>
      );
    }

    // DESAYUNO -> 4 botones
    if (currentNode === 'desayuno') {
      return (
        <div className="grid grid-cols-2 gap-3">
          {renderProductButton('Café', null, () => navegarA('desayuno_cafe'), {
            colorClass: 'bg-amber-950/50 border-amber-500/50 text-amber-100',
            subtitle: 'Solos, cortados, dobles...',
            icon: <Coffee className="h-6 w-6 text-amber-300" />
          })}
          {renderProductButton('Resto Bebidas', null, () => navegarA('desayuno_resto'), {
            colorClass: 'bg-cyan-950/50 border-cyan-500/50 text-cyan-100',
            subtitle: 'Leche, tés, zumos...',
            icon: <GlassWater className="h-6 w-6 text-cyan-300" />
          })}
          {renderProductButton('Tostadas', null, () => navegarA('desayuno_tostadas'), {
            colorClass: 'bg-orange-950/50 border-orange-500/50 text-orange-100',
            subtitle: 'Media / Entera · Extras',
            icon: <UtensilsCrossed className="h-6 w-6 text-orange-300" />
          })}
          {renderProductButton('Bollería', Number(prodBolleria.precio || 1.8), () => onAgregarProductoDirecto(prodBolleria), {
            colorClass: 'bg-yellow-950/50 border-yellow-500/50 text-yellow-100',
            countInCart: cantidadEnCarritoPorNombre(prodBolleria.nombre),
            icon: <Croissant className="h-6 w-6 text-yellow-300" />
          })}
        </div>
      );
    }

    // DESAYUNO -> CAFÉ
    if (currentNode === 'desayuno_cafe') {
      const cafes: Array<{ nombre: string; precio: number }> = [
        { nombre: 'Café solo', precio: 1.5 },
        { nombre: 'Cortado', precio: 1.5 },
        { nombre: 'Con leche', precio: 1.5 },
        { nombre: 'Leche manchada', precio: 1.5 },
        { nombre: 'Descafeinado sobre', precio: 1.5 },
        { nombre: 'Descafeinado máquina', precio: 1.5 },
        { nombre: 'Café doble', precio: 1.8 },
        { nombre: 'Manchado largo', precio: 1.8 },
        { nombre: 'Bombón', precio: 1.8 }
      ];
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {cafes.map((c) =>
            renderProductButton(
              c.nombre,
              c.precio,
              () => agregarItemFijo(c.nombre, c.precio, 'barra', [c.nombre], 'Desayunos y Cafés'),
              { countInCart: cantidadEnCarritoPorNombre(c.nombre) }
            )
          )}
        </div>
      );
    }

    // DESAYUNO -> RESTO BEBIDAS
    if (currentNode === 'desayuno_resto') {
      const itemsResto: Array<{ nombre: string; precio: number }> = [
        { nombre: 'Leche', precio: 1.0 },
        { nombre: 'Manzanilla', precio: 1.5 },
        { nombre: 'Tila', precio: 1.5 },
        { nombre: 'Poleo', precio: 1.5 },
        { nombre: 'Té Verde', precio: 1.5 },
        { nombre: 'Té Negro', precio: 1.5 },
        { nombre: 'Té Rojo', precio: 1.5 },
        { nombre: 'Zumo de naranja', precio: 2.5 }
      ];
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {itemsResto.map((item) =>
            renderProductButton(
              item.nombre,
              item.precio,
              () => agregarItemFijo(item.nombre, item.precio, 'barra', [item.nombre], 'Desayunos y Cafés'),
              { countInCart: cantidadEnCarritoPorNombre(item.nombre) }
            )
          )}
          {renderProductButton('Zumos y Batidos', null, () => navegarA('desayuno_zumos'), {
            colorClass: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-100',
            subtitle: `${variedadesZumoBatido.length} sabores`,
            icon: <ChevronRight className="h-5 w-5 text-cyan-300" />
          })}
        </div>
      );
    }

    // DESAYUNO -> ZUMOS Y BATIDOS
    if (currentNode === 'desayuno_zumos') {
      const precioBase = Number(prodZumoBatidoBase.precio || 2.2);
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {variedadesZumoBatido.map((v) =>
            renderProductButton(
              v.nombre,
              precioBase,
              () => onAgregarVariedadDirecta(prodZumoBatidoBase, v, 'zumo_batido', precioBase),
              {
                countInCart: cantidadEnCarritoPorNombre(`Zumo / Batido (${v.nombre})`),
                subtitle: typeof v.stock_actual === 'number' ? `${v.stock_actual} uds` : undefined
              }
            )
          )}
        </div>
      );
    }

    // DESAYUNO -> TOSTADAS (3 pasos)
    if (currentNode === 'desayuno_tostadas') {
      if (tostadaStep === 1) {
        return (
          <div className="space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-amber-300">
              Paso 1 de 3 · Elige tamaño
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(['Media', 'Entera'] as const).map((tam) =>
                renderProductButton(
                  tam,
                  calcularPrecioBaseTostada(tam, 'Aceite y tomate', preciosTostadaCarta),
                  () => {
                    setTostadaTamano(tam);
                    setTostadaStep(2);
                  },
                  {
                    colorClass: 'bg-amber-500/20 border-amber-400/60 text-amber-100 min-h-[115px]',
                    subtitle: 'Desde este precio'
                  }
                )
              )}
            </div>
          </div>
        );
      }

      if (tostadaStep === 2) {
        return (
          <div className="space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-amber-300">
              Paso 2 de 3 · Tipo de tostada ({tostadaTamano})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {TOSTADA_TIPOS.map((tipo) =>
                renderProductButton(
                  tipo,
                  calcularPrecioBaseTostada(tostadaTamano, tipo, preciosTostadaCarta),
                  () => {
                    setTostadaTipo(tipo);
                    setTostadaExtras([]);
                    setTostadaStep(3);
                  },
                  {
                    colorClass: 'bg-[#141827] border-amber-400/40 text-white'
                  }
                )
              )}
            </div>
          </div>
        );
      }

      const precioBase = calcularPrecioBaseTostada(tostadaTamano, tostadaTipo, preciosTostadaCarta);
      const importeExtras = calcularImporteExtrasTostada(tostadaExtras, tostadaTamano);
      const totalTostada = precioBase + importeExtras;

      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-amber-300">
              Paso 3 de 3 · Extra opcional ({tostadaTamano} · {tostadaTipo})
            </span>
            <span className="font-mono text-sm font-black text-emerald-300">
              {totalTostada.toFixed(2)} €
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {TOSTADA_EXTRAS.map((extra) => {
              const activo = tostadaExtras.includes(extra);
              const precioExtra = obtenerPrecioExtraTostada(extra, tostadaTamano);
              return renderProductButton(
                `+ ${extra}`,
                precioExtra,
                () =>
                  setTostadaExtras((prev) =>
                    prev.includes(extra) ? prev.filter((e) => e !== extra) : [...prev, extra]
                  ),
                {
                  colorClass: activo
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                    : 'bg-[#111522] border-white/15 text-slate-200',
                  badge: activo ? 'Seleccionado' : undefined
                }
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onAgregarTostadaDirecta({
                tamano: tostadaTamano,
                tipo: tostadaTipo,
                extras: tostadaExtras
              });
              setNavStack(['root', 'desayuno']);
            }}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-base shadow-xl active:scale-98 transition-all cursor-pointer"
          >
            {tostadaExtras.length === 0
              ? `Sin extra · Añadir Tostada (${totalTostada.toFixed(2)} €)`
              : `Añadir Tostada con ${tostadaExtras.length} extra(s) (${totalTostada.toFixed(2)} €)`}
          </button>
        </div>
      );
    }

    // BOCADILLOS / PIZZAS / TAPAS Y RACIONES
    if (currentNode === 'bocadillos' || currentNode === 'pizzas' || currentNode === 'tapas') {
      const lista =
        currentNode === 'bocadillos'
          ? bocadillosCarta
          : currentNode === 'pizzas'
          ? pizzasCarta
          : tapasRacionesCarta;

      if (lista.length === 0) {
        return (
          <div className="p-8 rounded-2xl bg-[#111522] border border-white/10 text-center text-slate-400 text-sm">
            No hay artículos activos en esta categoría.
          </div>
        );
      }

      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {lista.map((prod) =>
            renderProductButton(prod.nombre, Number(prod.precio || 0), () => onAgregarProductoDirecto(prod), {
              countInCart: cantidadEnCarritoPorNombre(prod.nombre),
              subtitle: prod.destino === 'cocina' ? 'Cocina' : 'Barra'
            })
          )}
        </div>
      );
    }

    // BEBIDAS (raíz de bebidas)
    if (currentNode === 'bebidas') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {renderProductButton('Agua', null, () => navegarA('bebidas_agua'), {
            colorClass: 'bg-sky-950/50 border-sky-400/50 text-sky-100',
            subtitle: '50cl / 1,5L',
            icon: <GlassWater className="h-5 w-5 text-sky-300" />
          })}
          {renderProductButton('Refrescos', null, () => navegarA('bebidas_refrescos'), {
            colorClass: 'bg-cyan-950/50 border-cyan-400/50 text-cyan-100',
            subtitle: 'Refrescos, Aquarius, Monster',
            icon: <Sparkles className="h-5 w-5 text-cyan-300" />
          })}
          {renderProductButton('Cerveza', null, () => navegarA('bebidas_cerveza'), {
            colorClass: 'bg-amber-950/50 border-amber-400/50 text-amber-100',
            subtitle: 'Caña, Copa, Botellines...',
            icon: <Beer className="h-5 w-5 text-amber-300" />
          })}
          {renderProductButton(
            'Copa de vino',
            2.8,
            () => agregarItemFijo('Copa de vino', 2.8, 'barra', ['copa de vino', 'vino'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Copa de vino') }
          )}
          {renderProductButton(
            'Medio de Vino',
            2.0,
            () => agregarItemFijo('Medio de Vino', 2.0, 'barra', ['medio de vino'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Medio de Vino') }
          )}
          {renderProductButton(
            'Carajillo',
            2.2,
            () => agregarItemFijo('Carajillo', 2.2, 'barra', ['carajillo'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Carajillo') }
          )}
          {renderProductButton(
            'Copa Anís',
            3.0,
            () => agregarItemFijo('Copa Anís', 3.0, 'barra', ['copa anis', 'anis'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Copa Anís') }
          )}
          {renderProductButton('Combinado con refresco', null, () => navegarA('bebidas_comb_refresco'), {
            colorClass: 'bg-purple-950/50 border-purple-400/50 text-purple-100',
            subtitle: `${Number(prodCombRefrescoBase.precio || 5).toFixed(2)} €`,
            icon: <Wine className="h-5 w-5 text-purple-300" />
          })}
          {renderProductButton('Combinado con Bebida energética', null, () => navegarA('bebidas_comb_energetica'), {
            colorClass: 'bg-fuchsia-950/50 border-fuchsia-400/50 text-fuchsia-100',
            subtitle: `${Number(prodCombEnergeticaBase.precio || 5.5).toFixed(2)} €`,
            icon: <Zap className="h-5 w-5 text-fuchsia-300" />
          })}
          {renderProductButton(
            'Chupitos',
            2.0,
            () => agregarItemFijo('Chupitos', 2.0, 'barra', ['chupito'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Chupitos') }
          )}
          {renderProductButton(
            'Batido proteico',
            2.0,
            () => agregarItemFijo('Batido proteico', 2.0, 'barra', ['batido proteico'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Batido proteico') }
          )}
        </div>
      );
    }

    // BEBIDAS -> AGUA
    if (currentNode === 'bebidas_agua') {
      return (
        <div className="grid grid-cols-2 gap-3">
          {renderProductButton(
            'Agua 50cl',
            1.0,
            () => agregarItemFijo('Agua 50cl', 1.0, 'barra', ['agua mineral (50 cl)', 'agua 50'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Agua 50cl') }
          )}
          {renderProductButton(
            'Agua 1,5L',
            2.5,
            () => agregarItemFijo('Agua 1,5L', 2.5, 'barra', ['agua mineral (litro y medio)', 'agua 1,5', 'agua 1.5'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Agua 1,5L') }
          )}
        </div>
      );
    }

    // BEBIDAS -> REFRESCOS
    if (currentNode === 'bebidas_refrescos') {
      const precioRefresco = Number(prodRefrescoBase.precio || 2.0);
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {variedadesRefresco.map((v) =>
            renderProductButton(
              v.nombre,
              precioRefresco,
              () => onAgregarVariedadDirecta(prodRefrescoBase, v, 'refresco', precioRefresco),
              {
                countInCart: cantidadEnCarritoPorNombre(`Refresco (${v.nombre})`),
                subtitle: typeof v.stock_actual === 'number' ? `${v.stock_actual} uds` : undefined
              }
            )
          )}
          {renderProductButton(
            'Aquarius',
            2.0,
            () => agregarItemFijo('Aquarius', 2.0, 'barra', ['aquarius'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Aquarius') }
          )}
          {renderProductButton(
            'Sangría',
            2.0,
            () => agregarItemFijo('Sangría', 2.0, 'barra', ['sangria'], 'Bebidas'),
            { countInCart: cantidadEnCarritoPorNombre('Sangría') }
          )}
          {renderProductButton('Monster', 2.5, () => navegarA('bebidas_monster'), {
            colorClass: 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100',
            subtitle: `${saboresMonster.length} sabores`,
            icon: <Zap className="h-5 w-5 text-emerald-300" />
          })}
        </div>
      );
    }

    // BEBIDAS -> MONSTER
    if (currentNode === 'bebidas_monster') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {saboresMonster.map((sabor) =>
            renderProductButton(
              sabor.nombre.replace(/^Monster\s+/i, ''),
              2.5,
              () => onAgregarVariedadDirecta(prodMonsterBase, sabor, 'monster', 2.5),
              {
                colorClass: 'bg-emerald-950/40 border-emerald-500/40 text-emerald-50',
                countInCart: cantidadEnCarritoPorNombre(`Monster (${sabor.nombre.replace(/^Monster\s+/i, '')})`),
                subtitle: typeof sabor.stock_actual === 'number' ? `${sabor.stock_actual} uds` : undefined
              }
            )
          )}
        </div>
      );
    }

    // BEBIDAS -> CERVEZA
    if (currentNode === 'bebidas_cerveza') {
      const cervezas: Array<{ nombre: string; precio: number; keywords: string[] }> = [
        { nombre: 'Cerveza sin alcohol (lata)', precio: 2.0, keywords: ['cerveza sin alcohol', 'sin alcohol'] },
        { nombre: 'Caña', precio: 1.6, keywords: ['caña de cerveza', 'caña'] },
        { nombre: 'Copa', precio: 2.2, keywords: ['copa de cerveza', 'copa cerveza'] },
        { nombre: 'Maceta', precio: 3.0, keywords: ['maceta'] },
        { nombre: 'Botellín 1925', precio: 3.2, keywords: ['1925'] },
        { nombre: 'Botellín Especial Alhambra', precio: 2.8, keywords: ['especial alhambra', 'alhambra'] }
      ];
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {cervezas.map((c) =>
            renderProductButton(
              c.nombre,
              c.precio,
              () => agregarItemFijo(c.nombre, c.precio, 'barra', c.keywords, 'Bebidas'),
              { countInCart: cantidadEnCarritoPorNombre(c.nombre) }
            )
          )}
        </div>
      );
    }

    // BEBIDAS -> COMBINADO CON REFRESCO
    if (currentNode === 'bebidas_comb_refresco') {
      const opciones = variedadesRefresco.filter((v) => esVariedadCombinadoRefresco(v.nombre));
      const precio = Number(prodCombRefrescoBase.precio || 5.0);
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {opciones.map((v) =>
            renderProductButton(
              v.nombre,
              precio,
              () => onAgregarVariedadDirecta(prodCombRefrescoBase, v, 'combinado_refresco', precio),
              {
                countInCart: cantidadEnCarritoPorNombre(`Combinado (${v.nombre})`),
                subtitle: typeof v.stock_actual === 'number' ? `${v.stock_actual} uds` : undefined
              }
            )
          )}
        </div>
      );
    }

    // BEBIDAS -> COMBINADO CON ENERGÉTICA
    if (currentNode === 'bebidas_comb_energetica') {
      const precio = Number(prodCombEnergeticaBase.precio || 5.5);
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {saboresMonster.map((sabor) =>
            renderProductButton(
              sabor.nombre.replace(/^Monster\s+/i, ''),
              precio,
              () => onAgregarVariedadDirecta(prodCombEnergeticaBase, sabor, 'combinado_energetica', precio),
              {
                countInCart: cantidadEnCarritoPorNombre(`Combinado (${sabor.nombre})`),
                subtitle: typeof sabor.stock_actual === 'number' ? `${sabor.stock_actual} uds` : undefined
              }
            )
          )}
        </div>
      );
    }

    // LIBRE Y PROMOCIÓN
    if (currentNode === 'libre') {
      return (
        <div className="bg-[#111522] border border-white/15 rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setModoLibreTab('libre')}
              className={`py-2.5 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                modoLibreTab === 'libre'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-white/5 text-slate-300 border-white/10'
              }`}
            >
              ✏️ Artículo Libre
            </button>
            <button
              type="button"
              onClick={() => setModoLibreTab('promocion')}
              className={`py-2.5 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                modoLibreTab === 'promocion'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-white/5 text-slate-300 border-white/10'
              }`}
            >
              🎁 Promoción (-€)
            </button>
          </div>

          {modoLibreTab === 'libre' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const precioNum = Number(String(librePrecio).replace(',', '.'));
                if (!libreNombre.trim() || !Number.isFinite(precioNum) || precioNum <= 0) return;
                onAgregarArticuloLibre({
                  nombre: libreNombre.trim(),
                  precio: precioNum,
                  destino: libreDestino,
                  cantidad: libreCantidad,
                  nota: libreNota.trim() || undefined
                });
                setLibreNombre('');
                setLibrePrecio('');
                setLibreCantidad(1);
                setLibreNota('');
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Nombre del artículo</label>
                <input
                  type="text"
                  required
                  value={libreNombre}
                  onChange={(e) => setLibreNombre(e.target.value)}
                  placeholder="Ej. Ración especial, Suplemento..."
                  className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Precio (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={librePrecio}
                    onChange={(e) => setLibrePrecio(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-3 text-base font-mono font-bold text-amber-300 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">Cantidad</label>
                  <div className="flex items-center gap-2 bg-black/60 border border-white/15 rounded-xl p-1.5">
                    <button
                      type="button"
                      onClick={() => setLibreCantidad((q) => Math.max(1, q - 1))}
                      className="h-9 w-9 rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="flex-1 text-center font-black text-white">{libreCantidad}</span>
                    <button
                      type="button"
                      onClick={() => setLibreCantidad((q) => q + 1)}
                      className="h-9 w-9 rounded-lg bg-white/10 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['barra', 'cocina'] as const).map((dest) => (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setLibreDestino(dest)}
                    className={`py-2.5 rounded-xl text-xs font-black uppercase border cursor-pointer ${
                      libreDestino === dest
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-black/40 border-white/10 text-slate-400'
                    }`}
                  >
                    Destino: {dest}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={libreNota}
                onChange={(e) => setLibreNota(e.target.value)}
                placeholder="Nota opcional para cocina/barra..."
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-400"
              />

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg cursor-pointer active:scale-98"
              >
                Añadir Artículo Libre al Carrito
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const imp = Number(String(promoImporte).replace(',', '.'));
                if (!Number.isFinite(imp) || imp <= 0) return;
                onAgregarPromocion(imp, promoMotivo.trim());
                setPromoImporte('');
                setPromoMotivo('');
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">
                  Importe a descontar (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={promoImporte}
                  onChange={(e) => setPromoImporte(e.target.value)}
                  placeholder="Ej. 2.00"
                  className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-3 text-base font-mono font-bold text-emerald-300 outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-400 block mb-1">
                  Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={promoMotivo}
                  onChange={(e) => setPromoMotivo(e.target.value)}
                  placeholder="Ej. Invitación, Descuento cliente..."
                  className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg cursor-pointer active:scale-98 flex items-center justify-center gap-2"
              >
                <Tag className="h-4 w-4" />
                <span>Aplicar Promoción (-€)</span>
              </button>
            </form>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <main className="flex-1 min-h-0 max-w-4xl w-full mx-auto flex flex-col overflow-hidden">
      {/* Barra de navegación fija (no invasiva sobre el contenido) */}
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2 bg-[#050609] border-b border-white/10">
        <div className="bg-[#0d101b] border border-white/15 rounded-2xl p-2.5 sm:p-3 shadow-xl flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleVolver}
          className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-black text-xs sm:text-sm active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{navStack.length > 1 || (currentNode === 'desayuno_tostadas' && tostadaStep > 1) ? 'Volver' : 'Mesas'}</span>
        </button>

        {/* Indicador de mesa y ruta */}
        <div className="flex-1 min-w-0 px-1">
          <div className="flex items-center gap-1 flex-wrap text-xs sm:text-sm font-black text-amber-300 truncate">
            {breadcrumbItems.map((crumb, idx) => (
              <React.Fragment key={`${crumb}-${idx}`}>
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />}
                <span className={idx === breadcrumbItems.length - 1 ? 'text-white truncate' : 'text-amber-300 truncate'}>
                  {crumb}
                </span>
              </React.Fragment>
            ))}
          </div>
          <div className="text-[10px] text-slate-400 font-semibold truncate">
            {getNombreMesa(mesaSeleccionada)}
            {cuentaMesaActual.length > 0 ? ` · Enviado: ${totalMesaFinal.toFixed(2)} €` : ''}
          </div>
        </div>

        {/* Botón Carrito */}
        <button
          type="button"
          onClick={() => setCarritoAbierto(true)}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-black text-xs sm:text-sm shadow-lg active:scale-95 transition-all cursor-pointer shrink-0 ${
            cantidadTotalCarrito > 0
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200'
          }`}
        >
          <ShoppingBag className="h-4 w-4" />
          <span>{cantidadTotalCarrito}</span>
          <span className="font-mono">{totalCarritoActual.toFixed(2)} €</span>
        </button>
        </div>
      </div>

      {/* Cuadrícula de categorías / artículos con scroll independiente */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 pt-3 pb-24">
        {renderGridContent()}
      </div>

      {/* Cajón / Modal de Carrito del Comandero */}
      {carritoAbierto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-[#0d0f17] border border-white/15 rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Cabecera del carrito */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#121625]">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-amber-400" />
                  <span>Comanda · {etiquetaMesaActiva}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {cantidadTotalCarrito} artículo(s) nuevo(s) · Total mesa: {totalMesaFinal.toFixed(2)} €
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCarritoAbierto(false)}
                className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Contenido scrollable */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Sección 1: Artículos nuevos en esta ronda */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                    🆕 Pendiente de enviar ({cantidadTotalCarrito})
                  </span>
                  <span className="font-mono text-sm font-black text-emerald-300">
                    {totalCarritoActual.toFixed(2)} €
                  </span>
                </div>

                {carritoActual.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-black/40 border border-white/10 text-center text-xs text-slate-400">
                    No hay artículos nuevos en esta ronda.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {carritoActual.map((item) => (
                      <div
                        key={item.idCarritoUnico}
                        className="p-3 rounded-2xl bg-[#151a2b] border border-emerald-500/30 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-white text-sm leading-tight">
                              {item.nombre}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="font-mono text-xs font-bold text-amber-400">
                                {(Number(item.precio) * item.cantidad).toFixed(2)} €
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                  item.destino === 'cocina'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-cyan-500/20 text-cyan-300'
                                }`}
                              >
                                {item.destino}
                              </span>
                            </div>
                            {item.notaExtra && (
                              <div className="mt-1 text-xs text-cyan-300 font-semibold">
                                ✏️ {item.notaExtra}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onEliminarLineaCarrito(item.idCarritoUnico)}
                            className="h-9 w-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                            title="Eliminar línea"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onCambiarCantidadCarrito(item.idCarritoUnico, -1)}
                              className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer active:scale-95"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-8 text-center font-black text-base text-white">
                              {item.cantidad}
                            </span>
                            <button
                              type="button"
                              onClick={() => onCambiarCantidadCarrito(item.idCarritoUnico, 1)}
                              className="h-10 w-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center cursor-pointer active:scale-95"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setNotaEditando({
                                idCarritoUnico: item.idCarritoUnico,
                                nombre: item.nombre,
                                texto: item.notaExtra || ''
                              })
                            }
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-bold cursor-pointer"
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                            <span>{item.notaExtra ? 'Editar nota' : 'Nota'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sección 2: Artículos ya enviados anteriormente */}
              {cuentaMesaActual.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                      ✅ Ya enviado a mesa ({cuentaMesaActual.length} líneas)
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-300">
                      Solo lectura
                    </span>
                  </div>
                  <div className="space-y-1.5 opacity-80">
                    {cuentaMesaActual.map((item, idx) => (
                      <div
                        key={`${item.nombre}-${idx}`}
                        className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-black text-slate-300">{item.cantidad}x</span>
                          <span className="text-slate-300 truncate">{item.nombre}</span>
                        </div>
                        <span className="font-mono text-slate-400 shrink-0 ml-2">
                          {(Number(item.precio) * item.cantidad).toFixed(2)} €
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Acciones inferiores del Carrito */}
            <div className="p-4 border-t border-white/10 bg-[#121625] space-y-2.5">
              <button
                type="button"
                disabled={carritoActual.length === 0 || enviando}
                onClick={async () => {
                  await onEnviarComanda();
                  setCarritoAbierto(false);
                }}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-base shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 active:scale-98"
              >
                <Send className="h-5 w-5" />
                <span>{enviando ? 'Enviando comanda...' : 'Enviar Comanda (Barra / Cocina)'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={imprimiendoPreTicket || (cuentaMesaActual.length === 0 && carritoActual.length === 0)}
                  onClick={onImprimirPreTicket}
                  className="py-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" />
                  <span>Solicitar Pre-ticket</span>
                </button>
                <button
                  type="button"
                  disabled={cobrandoMesa !== null || (cuentaMesaActual.length === 0 && carritoActual.length === 0)}
                  onClick={() => {
                    setCarritoAbierto(false);
                    onCobrarMesa();
                  }}
                  className="py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Cobrar Mesa</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal rápido de Nota / Observación */}
      {notaEditando && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0d0f17] border border-cyan-500/40 rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-white text-sm truncate">
                Nota: {notaEditando.nombre}
              </h4>
              <button
                type="button"
                onClick={() => setNotaEditando(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {NOTAS_RAPIDAS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setNotaEditando((prev) =>
                      prev
                        ? {
                            ...prev,
                            texto: prev.texto.trim()
                              ? `${prev.texto.trim()}, ${preset}`
                              : preset
                          }
                        : null
                    )
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500/25 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={notaEditando.texto}
              onChange={(e) =>
                setNotaEditando((prev) => (prev ? { ...prev, texto: e.target.value } : null))
              }
              placeholder="Escribe observación para cocina o barra..."
              className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-3 text-sm text-white outline-none focus:border-cyan-400"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onActualizarNotaCarrito(notaEditando.idCarritoUnico, '');
                  setNotaEditando(null);
                }}
                className="px-4 py-3 rounded-xl bg-white/10 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => {
                  onActualizarNotaCarrito(notaEditando.idCarritoUnico, notaEditando.texto.trim());
                  setNotaEditando(null);
                }}
                className="flex-1 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm cursor-pointer"
              >
                Guardar Nota
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
