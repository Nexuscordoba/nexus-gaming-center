// src/TableWaiter.tsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from './supabase';
import LoyverseDashboard from './LoyverseDashboard';
import MesasReservasPanel from './MesasReservasPanel';
import CambiarMesaModal from './CambiarMesaModal';
import { cambiarMesaReservaMesa } from './reservasMesaService';
import BarraView from './BarraView';
import QuickClockInModal from './QuickClockInModal';
import FichajeObligatorioModal from './FichajeObligatorioModal';
import FidelidadScannerModal from './FidelidadScannerModal';
import { guardarPinSesionStaff } from './fidelidadService';
import { emitirDocumentoFiscalConRespaldo, esErrorSesionOPermisos } from './fiscalRpcClient';
import { consultarUltimoFichajeHoy, determinarFichajeObligatorio } from './personalUtils';
import CobroModal, { type DatosFiscalesCliente } from './CobroModal';
import {
  cargarTicketsBarraAbiertos,
  type TicketBarra
} from './barraService';
import {
  obtenerConfiguracionFiscal,
  calcularDesgloseImpuestosLineas,
  imprimirDocumentoFiscalHTML,
  abrirCajonPortamonedasRawBT,
  redondearMoneda,
  type ConfiguracionFiscal,
  type LineaTicketFiscal
} from './fiscalService';
import {
  actualizarCajaDiariaAtomica,
  obtenerCajaAbiertaUnica,
  esErrorDeRed,
  formatearErrorSupabase
} from './concurrencyHelpers';
import { descontarStockVenta } from './stockService';
import {
  Utensils,
  Plus,
  Minus,
  Send,
  ArrowLeft,
  MapPin,
  CheckCircle2,
  Check,
  DollarSign,
  CreditCard,
  Lock,
  LockOpen,
  Calculator,
  Beer,
  User,
  X,
  AlertTriangle,
  Power,
  ClipboardList,
  Printer,
  Info,
  Percent,
  ShieldCheck,
  RotateCcw,
  FileText,
  Settings,
  Barcode,
  Search,
  CornerDownRight,
  PenLine,
  ArrowRightLeft,
  Split,
  FolderOpen,
  TrendingUp,
  TrendingDown,
  Save,
  RefreshCw,
  ChefHat,
  Clock,
  Wifi,
  WifiOff,
  Package,
  Zap,
  QrCode,
  Trash2,
  Smartphone,
  Monitor
} from 'lucide-react';
import TableWaiterPdaMode, { type PdaProducto } from './TableWaiterPdaMode';
import {
  obtenerCatalogoCompletoUnificado,
  obtenerProductosUnificadosPorCategoria
} from './catalogoTpvUnificado';
import {
  type ReservaMesa,
  type MenuReservadoItem,
  type ZonaLocal,
  normalizarZona,
  obtenerFechaHoyISO,
  MONSTER_SABORES_DEFAULT,
  REFRESCOS_VARIEDADES_DEFAULT,
  ZUMOS_BATIDOS_VARIEDADES_DEFAULT,
  esProductoMonster,
  esProductoRefresco,
  esProductoZumoBatido,
  esProductoCombinadoRefresco,
  esProductoCombinadoEnergetica,
  esProductoLibre,
  esProductoPromocion,
  esVariedadRefrescoInterna,
  esVariedadZumoBatidoInterna,
  esVariedadCombinadoRefresco,
  resolverMenuHoyDesdeFilas,
  construirOpcionesComboDesdeMenu,
  TOSTADA_TIPOS,
  TOSTADA_EXTRAS,
  obtenerPrecioExtraTostada,
  calcularImporteExtrasTostada,
  PRECIOS_TOSTADA_DEFAULT,
  esProductoTostada,
  esProductoMenu,
  calcularPrecioBaseTostada,
  type PreciosTostadaMap,
  type SaborMonsterDef
} from './reservasMenuTypes';
import {
  esCategoriaMenuCocina,
  esDestinoCocinaProducto
} from './catalogoTpvUnificado';

interface OpcionCombo {
  nombre: string;
  destino: 'cocina' | 'barra';
}

interface PasoCombo {
  titulo: string;
  opciones: OpcionCombo[];
}

interface Producto {
  id: number | string;
  nombre: string;
  precio: number;
  categoria: string;
  destino: 'cocina' | 'barra';
  es_combo?: boolean;
  opciones_combo?: PasoCombo[];
  loyverse_variant_id?: string;
  imagen_url?: string;
  codigo_barras?: string;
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

interface ItemPedido {
  producto_id?: number | string;
  articulo_inventario_id?: string;
  sabor_articulo_id?: string | number;
  nombre: string;
  precio: number;
  cantidad: number;
  destino: string;
  descuento_porcentaje?: number;
  estado_cocina?: 'pendiente' | 'en_preparacion' | 'listo' | 'servido';
  listo?: boolean;
  porcentaje_iva?: number;
  tipo_iva?: number;
  stock_descontado?: boolean;
}

interface PlatoCocinaActivo {
  comandaId: string;
  itemIdx: number;
  producto_id?: number;
  ticket_number: string;
  mesa: string;
  nombre: string;
  cantidad: number;
  comentarios?: string;
  estado: 'pendiente' | 'en_preparacion' | 'listo' | 'servido';
  listo: boolean;
  entregado?: boolean;
  created_at: string;
}

interface MesaAbierta {
  id: string;
  mesa: string;
  ticket_number: string;
  items: ItemPedido[];
  total_ticket: number;
  created_at: string;
}

interface CajaDiaria {
  id: number;
  fecha: string;
  remanente_apertura: number;
  total_efectivo: number;
  total_tarjeta: number;
  efectivo_real: number;
  descuadre: number;
  remanente_cierre: number;
  efectivo_retirado: number;
  estado: 'abierta' | 'cerrada';
}

interface TableWaiterProps {
  onBack: () => void;
}

interface BotonMesaConfig {
  val: string;
  nombreMesaDB: string;
  etiquetaBoton: string;
  zona: ZonaLocal | 'barra';
  mesaLocalId?: string;
}

interface AlertaPersonalizada {
  id: number;
  mensaje: string;
  tipo: 'exito' | 'error' | 'aviso';
  accionEtiqueta?: string;
  onAccion?: () => void;
}

const agruparFacturas = (lista: any[]) => {
  const mapa = new Map();
  lista.forEach(f => mapa.set(f.id, { ...f, hijos: [] }));
  const raices: any[] = [];
  mapa.forEach(f => {
    if (f.ticket_origen_id && mapa.has(f.ticket_origen_id)) {
      mapa.get(f.ticket_origen_id).hijos.push(f);
    } else {
      raices.push(f);
    }
  });
  return raices;
};

const getNombreMesa = (val: string): string => {
  if (!val || val === 'BARRA') return 'BARRA';
  const v = String(val).trim();
  const vUpper = v.toUpperCase();
  if (vUpper === 'BARRA') return 'BARRA';
  if (vUpper.startsWith('TERRAZA NO FUMADORES')) {
    const num = vUpper.replace('TERRAZA NO FUMADORES', '').trim();
    return `TERRAZA NO FUMADORES ${num}`;
  }
  if (vUpper.startsWith('TNF') && /^\d+$/.test(vUpper.slice(3).trim())) {
    return `TERRAZA NO FUMADORES ${vUpper.slice(3).trim()}`;
  }
  if (vUpper.startsWith('TERRAZA FUMADORES')) {
    const num = vUpper.replace('TERRAZA FUMADORES', '').trim();
    return `TERRAZA FUMADORES ${num}`;
  }
  if (vUpper.startsWith('TF') && /^\d+$/.test(vUpper.slice(2).trim())) {
    return `TERRAZA FUMADORES ${vUpper.slice(2).trim()}`;
  }
  if (vUpper.startsWith('TERRAZA')) {
    const num = vUpper.replace('TERRAZA', '').trim();
    return `TERRAZA ${num}`;
  }
  if (vUpper.startsWith('T') && /^\d+$/.test(vUpper.slice(1).trim())) {
    return `TERRAZA ${vUpper.slice(1).trim()}`;
  }
  if (vUpper.startsWith('MESA')) {
    const num = vUpper.replace('MESA', '').trim();
    return `MESA ${num}`;
  }
  if (vUpper.startsWith('M') && /^\d+$/.test(vUpper.slice(1).trim())) {
    return `MESA ${vUpper.slice(1).trim()}`;
  }
  if (/^\d+$/.test(v)) {
    return `MESA ${v}`;
  }
  return vUpper;
};

const mesaCoincide = (a?: string, b?: string): boolean => {
  if (!a || !b) return false;
  return getNombreMesa(a) === getNombreMesa(b);
};

export default function TableWaiter({ onBack }: TableWaiterProps) {
  const [camareroActivo, setCamareroActivo] = useState<{ id: string; nombre: string; rol: string; tolerancia_minutos?: number | null } | null>(null);
  const [fichajeObligatorioTpv, setFichajeObligatorioTpv] = useState<'entrada' | 'fin_descanso' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState(false);
  const [mostrarBackoffice, setMostrarBackoffice] = useState(false);
  const [mostrarEscanerFidelidad, setMostrarEscanerFidelidad] = useState(false);
  const [staffPinFidelidad, setStaffPinFidelidad] = useState<string>('');

  const [configFiscal, setConfigFiscal] = useState<ConfiguracionFiscal | null>(null);
  const [mesaSeleccionada, setMesaSeleccionada] = useState<string>('1');
  const [ticketsBarraAbiertos, setTicketsBarraAbiertos] = useState<TicketBarra[]>([]);
  const [modalCobroMesa, setModalCobroMesa] = useState<{
    mesaNombre: string;
    subtitulo?: string;
    total: number;
    items?: ItemPedido[];
    esExpressConCarrito?: boolean;
    modoFacturaInicial?: boolean;
  } | null>(null);
  const [productosCarta, setProductosCarta] = useState<Producto[]>([]);
  const [categoriasDisponibles, setCategoriasDisponibles] = useState<string[]>([]);
  const [categoriaActiva, setCategoriaActiva] = useState<string>('');
  const [saboresMonster, setSaboresMonster] = useState<SaborMonsterDef[]>(MONSTER_SABORES_DEFAULT);
  const [variedadesRefresco, setVariedadesRefresco] = useState<SaborMonsterDef[]>(REFRESCOS_VARIEDADES_DEFAULT);
  const [variedadesZumoBatido, setVariedadesZumoBatido] = useState<SaborMonsterDef[]>(ZUMOS_BATIDOS_VARIEDADES_DEFAULT);
  const [modalVariedad, setModalVariedad] = useState<{
    prod: Producto;
    tipo: 'monster' | 'refresco' | 'zumo_batido' | 'combinado_refresco' | 'combinado_energetica';
  } | null>(null);
  const [modalLibre, setModalLibre] = useState<{
    nombre: string;
    precio: string;
    destino: 'barra' | 'cocina';
    cantidad: string;
    nota: string;
  } | null>(null);
  const [modalPromocion, setModalPromocion] = useState<{
    importe: string;
    motivo: string;
  } | null>(null);
  const [busquedaCodigoBarras, setBusquedaCodigoBarras] = useState('');
  const [busquedaNombre, setBusquedaNombre] = useState('');
  const [loadingCarta, setLoadingCarta] = useState(true);
  const [cocinaAbierta, setCocinaAbierta] = useState(true);

  const [carritoActual, setCarritoActual] = useState<Array<Producto & { cantidad: number; idCarritoUnico: number }>>([]);
  const [enviarBarraAKds, setEnviarBarraAKds] = useState(true);
  const [mesasAbiertas, setMesasAbiertas] = useState<MesaAbierta[]>([]);
  const [cuentaMesaActual, setCuentaMesaActual] = useState<ItemPedido[]>([]);
  const [platosEnviadosCocina, setPlatosEnviadosCocina] = useState<PlatoCocinaActivo[]>([]);
  const [mesasCuentaSolicitada, setMesasCuentaSolicitada] = useState<string[]>([]);
  const [mesasLocal, setMesasLocal] = useState<Array<{
    id: string | number;
    nombre: string;
    zona: ZonaLocal | 'terraza';
    activa: boolean;
    capacidad?: number;
  }>>([]);
  const [filtroZonaMesas, setFiltroZonaMesas] = useState<'todas' | ZonaLocal>('todas');
  const [reservasHoy, setReservasHoy] = useState<ReservaMesa[]>([]);
  const [reservaACambiarMesa, setReservaACambiarMesa] = useState<ReservaMesa | null>(null);
  const [mostrarBandejaParaLlevar, setMostrarBandejaParaLlevar] = useState<boolean>(false);
  const [procesandoEntregado, setProcesandoEntregado] = useState<string | null>(null);
  const [procesandoLimpiarEntregados, setProcesandoLimpiarEntregados] = useState<boolean>(false);

  const cargarMesasLocal = async () => {
    try {
      const { data, error } = await supabase
        .from('mesas_local')
        .select('*')
        .order('zona', { ascending: true })
        .order('id', { ascending: true });
      if (!error && data) {
        setMesasLocal(data);
        const primeraActiva = data.find((m: any) => m.activa !== false);
        if (primeraActiva) {
          const nom = (primeraActiva.nombre || '').trim();
          const zona = normalizarZona(primeraActiva.zona);
          const numMatch = nom.match(/\d+/);
          const num = numMatch ? numMatch[0] : String(primeraActiva.id);
          const val =
            zona === 'terraza_fumadores'
              ? `TF${num}`
              : zona === 'terraza_no_fumadores'
              ? `TNF${num}`
              : num;
          setMesaSeleccionada((prev) => (prev === 'BARRA' || !prev ? val : prev));
        }
      }
    } catch (err) {
      console.warn('Excepción al cargar mesas_local:', err);
    }
  };

  const cargarTicketsBarra = async () => {
    try {
      const tickets = await cargarTicketsBarraAbiertos();
      setTicketsBarraAbiertos(tickets);
    } catch (err) {
      console.warn('Excepción al cargar tickets de barra:', err);
    }
  };

  const listaBotonesMesas = useMemo<BotonMesaConfig[]>(() => {
    if (mesasLocal.length > 0) {
      const ordenZona = (z?: string | null) => {
        const norm = normalizarZona(z);
        if (norm === 'interior') return 0;
        if (norm === 'terraza_fumadores') return 1;
        return 2;
      };
      const activas = mesasLocal
        .filter((m) => m.activa !== false)
        .sort((a, b) => {
          const zA = ordenZona(a.zona);
          const zB = ordenZona(b.zona);
          if (zA !== zB) return zA - zB;
          const nA = parseInt(((a.nombre || '').match(/\d+/) || [String(a.id)])[0], 10) || 0;
          const nB = parseInt(((b.nombre || '').match(/\d+/) || [String(b.id)])[0], 10) || 0;
          return nA - nB;
        });
      const vistos = new Set<string>();
      const mapeadas: BotonMesaConfig[] = [];
      for (const m of activas) {
        const nom = (m.nombre || '').trim();
        const zona = normalizarZona(m.zona);
        const numMatch = nom.match(/\d+/);
        const num = numMatch ? numMatch[0] : String(m.id);
        const etiqueta =
          zona === 'terraza_fumadores'
            ? `TF${num}`
            : zona === 'terraza_no_fumadores'
            ? `TNF${num}`
            : `M${num}`;
        const val =
          zona === 'terraza_fumadores'
            ? `TF${num}`
            : zona === 'terraza_no_fumadores'
            ? `TNF${num}`
            : num;
        if (vistos.has(val)) continue;
        vistos.add(val);
        const nombreMesaDB =
          nom ||
          (zona === 'terraza_fumadores'
            ? `Terraza Fumadores ${num}`
            : zona === 'terraza_no_fumadores'
            ? `Terraza No Fumadores ${num}`
            : `Mesa ${num}`);
        mapeadas.push({
          val,
          nombreMesaDB,
          etiquetaBoton: etiqueta,
          zona,
          mesaLocalId: String(m.id)
        });
      }

      return mapeadas;
    }

    const interioresFallback: BotonMesaConfig[] = Array.from({ length: 10 }, (_, i) => {
      const num = String(i + 1);
      return {
        val: num,
        nombreMesaDB: `MESA ${num}`,
        etiquetaBoton: `M${num}`,
        zona: 'interior'
      };
    });

    const terrazaFumadoresFallback: BotonMesaConfig[] = Array.from({ length: 4 }, (_, i) => {
      const num = String(i + 1);
      return {
        val: `TF${num}`,
        nombreMesaDB: `TERRAZA FUMADORES ${num}`,
        etiquetaBoton: `TF${num}`,
        zona: 'terraza_fumadores'
      };
    });

    const terrazaNoFumadoresFallback: BotonMesaConfig[] = Array.from({ length: 4 }, (_, i) => {
      const num = String(i + 1);
      return {
        val: `TNF${num}`,
        nombreMesaDB: `TERRAZA NO FUMADORES ${num}`,
        etiquetaBoton: `TNF${num}`,
        zona: 'terraza_no_fumadores'
      };
    });

    return [...interioresFallback, ...terrazaFumadoresFallback, ...terrazaNoFumadoresFallback];
  }, [mesasLocal]);

  const botonesMesasFiltradas = useMemo<BotonMesaConfig[]>(() => {
    if (filtroZonaMesas === 'todas') return listaBotonesMesas;
    return listaBotonesMesas.filter((b: BotonMesaConfig) => b.zona === filtroZonaMesas);
  }, [listaBotonesMesas, filtroZonaMesas]);

  const [descuentosLineas, setDescuentosLineas] = useState<Record<string, number>>({});
  const [descuentoGeneralMesa, setDescuentoGeneralMesa] = useState<Record<string, number>>({});
  const [autorizadorDescuentoMesa, setAutorizadorDescuentoMesa] = useState<Record<string, string>>({});

  const [modalAuthDescuento, setModalAuthDescuento] = useState<{
    abierto: boolean;
    tipo: 'linea' | 'general';
    mesaKey: string;
    itemNombre?: string;
    porcentajePropuesto: string;
    pinAdmin: string;
  } | null>(null);

  const [modalRectificativa, setModalRectificativa] = useState<{
    factura: any;
    motivo: string;
    pinAdmin: string;
    procesando: boolean;
  } | null>(null);

  const [modalFacturaNominativa, setModalFacturaNominativa] = useState<{
    factura: any;
    razonSocial: string;
    nifCif: string;
    direccion: string;
    email: string;
    procesando: boolean;
  } | null>(null);

  const [mostrarFichajeRapido, setMostrarFichajeRapido] = useState<boolean>(false);

  const [comboActivo, setComboActivo] = useState<Producto | null>(null);
  const [pasoComboActual, setPasoComboActual] = useState(0);
  const [seleccionesCombo, setSeleccionesCombo] = useState<Record<number, OpcionCombo>>({});
  const [preciosTostadaCarta, setPreciosTostadaCarta] = useState<PreciosTostadaMap>(PRECIOS_TOSTADA_DEFAULT);
  const [modalTostada, setModalTostada] = useState<{
    prod: Producto;
    tamano: 'Media' | 'Entera';
    tipo: string;
    extras: string[];
    nota: string;
  } | null>(null);
  const [menuHoySemanal, setMenuHoySemanal] = useState<{
    primeros: string[];
    segundos: string[];
    postres: string[];
    precio_menu?: number;
    precio_medio_menu?: number;
  } | null>(null);
  const [bebidasMenuCatalogo, setBebidasMenuCatalogo] = useState<OpcionCombo[]>([]);
  const [menuProductosInfo, setMenuProductosInfo] = useState<{
    menuDia: Producto | null;
    medioMenu: Producto | null;
  }>({ menuDia: null, medioMenu: null });
  const [modalMenu, setModalMenu] = useState<{
    tipo: 'Menú del Día' | 'Medio Menú';
    selecciones: Record<number, OpcionCombo>;
    nota: string;
  } | null>(null);

  const [modalNotaItem, setModalNotaItem] = useState<{ idCarritoUnico: number; nombre: string; notaActual: string } | null>(null);
  const [modalTraspaso, setModalTraspaso] = useState<{
    origen: string;
    destino: string;
    modoSiOcupada: 'fusionar' | 'intercambiar';
    procesando: boolean;
  } | null>(null);
  const [modalCobroParcial, setModalCobroParcial] = useState<{
    mesaNombre: string;
    itemsDisponibles: (ItemPedido & { maxCantidad: number; cantidadSeleccionada: number })[];
    procesando: boolean;
  } | null>(null);

  // NUEVOS ESTADOS: Caja Manual y Cuentas Aparcadas
  const [modalCajaManual, setModalCajaManual] = useState<{ abierto: boolean; tipo: 'ENTRADA' | 'SALIDA' } | null>(null);
  const [cajaImporte, setCajaImporte] = useState('');
  const [cajaConcepto, setCajaConcepto] = useState('');
  const [modalCuentasAparcadas, setModalCuentasAparcadas] = useState(false);
  const [cuentasAparcadas, setCuentasAparcadas] = useState<any[]>([]);
  const [nombreCuentaAparcada, setNombreCuentaAparcada] = useState('');

  const [cajaHoy, setCajaHoy] = useState<CajaDiaria | null>(null);
  const [cajaAtrasada, setCajaAtrasada] = useState<CajaDiaria | null>(null);
  const [facturasHoy, setFacturasHoy] = useState<any[]>([]);
  const [remanenteAperturaInput, setRemanenteAperturaInput] = useState<string>('50.00');
  const [efectivoRealInput, setEfectivoRealInput] = useState<string>('');
  const [remanenteCierreInput, setRemanenteCierreInput] = useState<string>('50.00');
  const [showModalArqueo, setShowModalArqueo] = useState<boolean>(false);
  const [showModalApertura, setShowModalApertura] = useState<boolean>(false);
  const [procesandoApertura, setProcesandoApertura] = useState<boolean>(false);
  const [datosArqueoCaja, setDatosArqueoCaja] = useState<{
    id: number;
    fecha?: string;
    remanente_apertura: number;
    total_efectivo: number;
    total_tarjeta: number;
    entradas_manuales?: number;
    salidas_manuales?: number;
    cambios_metodos?: number;
  } | null>(null);
  const [procesandoArqueo, setProcesandoArqueo] = useState<boolean>(false);
  const [resumenCierreModal, setResumenCierreModal] = useState<{
    cuadrada: boolean;
    efectivo_real: number;
    efectivo_esperado: number;
    total_tarjeta: number;
    descuadre: number;
    remanente_cierre: number;
    efectivo_retirado: number;
  } | null>(null);

  const [enviando, setEnviando] = useState(false);
  const [imprimiendoPreTicket, setImprimiendoPreTicket] = useState(false);
  const [modificandoPreTicket, setModificandoPreTicket] = useState<string | null>(null);
  const [refrescandoMesas, setRefrescandoMesas] = useState(false);
  const [cobrandoMesa, setCobrandoMesa] = useState<string | null>(null);
  const cobroEnCursoRef = useRef(false);
  const [cargandoCierreCaja, setCargandoCierreCaja] = useState(false);
  const [procesandoCajaManual, setProcesandoCajaManual] = useState(false);
  const [procesandoCuentaAparcada, setProcesandoCuentaAparcada] = useState(false);
  const [procesandoDescuento, setProcesandoDescuento] = useState(false);
  const [procesandoLogin, setProcesandoLogin] = useState(false);
  const [procesandoCocina, setProcesandoCocina] = useState(false);
  const [vistaSeccion, setVistaSeccion] = useState<'tomar_nota' | 'barra' | 'mesas_abiertas' | 'reservas' | 'caja'>('tomar_nota');
  const [modoVista, setModoVista] = useState<'normal' | 'pda'>(() => {
    try {
      return localStorage.getItem('nexus_waiter_view_mode') === 'pda' ? 'pda' : 'normal';
    } catch {
      return 'normal';
    }
  });
  const [pdaPaso, setPdaPaso] = useState<'plano' | 'comanda'>('plano');

  const toggleModoVista = () => {
    const siguiente = modoVista === 'pda' ? 'normal' : 'pda';
    setModoVista(siguiente);
    try {
      localStorage.setItem('nexus_waiter_view_mode', siguiente);
    } catch {
      // Ignorar si localStorage no está disponible
    }
    if (siguiente === 'pda') {
      setVistaSeccion('tomar_nota');
      setPdaPaso('plano');
    }
  };
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [colaOfflineCount, setColaOfflineCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('pedidos_offline');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  });

  const [alertaFlotante, setAlertaFlotante] = useState<AlertaPersonalizada | null>(null);
  const alertaTimeoutRef = useRef<number | null>(null);

  const [tpvAuthSession, setTpvAuthSession] = useState<{ email: string; role: string } | null>(null);
  const [mostrarModalLoginTpv, setMostrarModalLoginTpv] = useState(false);
  const [tpvLoginEmail, setTpvLoginEmail] = useState('');
  const [tpvLoginPassword, setTpvLoginPassword] = useState('');
  const [tpvLoginProcesando, setTpvLoginProcesando] = useState(false);
  const [tpvLoginError, setTpvLoginError] = useState('');

  const actualizarContadorColaOffline = () => {
    try {
      const raw = localStorage.getItem('pedidos_offline');
      const parsed = raw ? JSON.parse(raw) : [];
      setColaOfflineCount(Array.isArray(parsed) ? parsed.length : 0);
    } catch {
      setColaOfflineCount(0);
    }
  };

  const guardarEnColaLocalOffline = (nuevoPedidoOffline: any) => {
    try {
      const rawCola = localStorage.getItem('pedidos_offline');
      const colaActual = rawCola ? JSON.parse(rawCola) : [];
      const listaPedidos = Array.isArray(colaActual) ? colaActual : [];
      listaPedidos.push(nuevoPedidoOffline);
      localStorage.setItem('pedidos_offline', JSON.stringify(listaPedidos));
      setColaOfflineCount(listaPedidos.length);
      window.dispatchEvent(new CustomEvent('pedidos-offline-actualizados'));
    } catch (storageErr) {
      console.error('Error guardando en pedidos_offline de localStorage:', storageErr);
    }
  };

  const mostrarAlerta = (
    mensaje: string,
    tipo: 'exito' | 'error' | 'aviso' = 'aviso',
    accion?: { accionEtiqueta: string; onAccion: () => void }
  ) => {
    const id = Date.now();
    setAlertaFlotante({
      id,
      mensaje,
      tipo,
      accionEtiqueta: accion?.accionEtiqueta,
      onAccion: accion?.onAccion
    });
    if (alertaTimeoutRef.current !== null) {
      window.clearTimeout(alertaTimeoutRef.current);
    }
    alertaTimeoutRef.current = window.setTimeout(() => {
      setAlertaFlotante((prev) => (prev?.id === id ? null : prev));
    }, accion ? 8500 : 4500);
  };

  const abrirModalLoginTpv = () => {
    setTpvLoginError('');
    setMostrarModalLoginTpv(true);
  };

  const manejarLoginTpvSupabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tpvLoginProcesando) return;
    setTpvLoginError('');
    setTpvLoginProcesando(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: tpvLoginEmail.trim(),
        password: tpvLoginPassword
      });
      if (error || !data?.session) {
        setTpvLoginError(error?.message || 'Credenciales incorrectas.');
        return;
      }
      setTpvAuthSession({
        email: data.session.user?.email || tpvLoginEmail.trim(),
        role: String(data.session.user?.app_metadata?.role || 'usuario')
      });
      setTpvLoginPassword('');
      setMostrarModalLoginTpv(false);
      mostrarAlerta('Sesión TPV conectada. Sincronizando cola offline...', 'exito');
      if (navigator.onLine) {
        window.dispatchEvent(new CustomEvent('forzar-sincronizacion-offline'));
      }
    } catch (err: any) {
      setTpvLoginError(err?.message || 'Error al iniciar sesión en TPV.');
    } finally {
      setTpvLoginProcesando(false);
    }
  };

  const manejarLogoutTpvSupabase = async () => {
    if (tpvLoginProcesando) return;
    setTpvLoginProcesando(true);
    try {
      await supabase.auth.signOut();
      setTpvAuthSession(null);
      setMostrarModalLoginTpv(false);
      mostrarAlerta('Sesión TPV cerrada.', 'aviso');
    } catch (err: any) {
      setTpvLoginError(err?.message || 'Error al cerrar sesión.');
    } finally {
      setTpvLoginProcesando(false);
    }
  };

  const evaluarFichajeObligatorioTpv = async (usuario: { id: string; rol: string }) => {
    if (usuario.rol === 'admin') {
      setFichajeObligatorioTpv(null);
      return;
    }
    try {
      const ultimo = await consultarUltimoFichajeHoy(usuario.id);
      const requerido = determinarFichajeObligatorio(ultimo?.tipo ?? null);
      setFichajeObligatorioTpv(requerido);
    } catch (err) {
      console.error('Error al comprobar estado de fichaje en TPV:', err);
      if (navigator.onLine) {
        setFichajeObligatorioTpv('entrada');
      }
    }
  };

  useEffect(() => {
    const initSesion = async () => {
      const cfg = await obtenerConfiguracionFiscal();
      setConfigFiscal(cfg);
      await cargarMesasLocal();

      const sesionGuardada = sessionStorage.getItem('nexus_camarero_sesion');
      if (sesionGuardada) {
        try {
          const parsed = JSON.parse(sesionGuardada);
          setCamareroActivo(parsed);
          await evaluarFichajeObligatorioTpv(parsed);
          await Promise.all([
            cargarConfiguracion(),
            cargarProductosCarta(),
            cargarMesasAbiertas(),
            cargarTicketsBarra(),
            cargarCaja(),
            cargarReservasHoy()
          ]);
          if (navigator.onLine) {
            window.dispatchEvent(new CustomEvent('forzar-sincronizacion-offline'));
          }
        } catch (err) {
          console.error('Error al restaurar sesión de camarero:', err);
        }
      }
    };
    initSesion();

    const handleOnlineStatus = () => {
      setIsOnline(true);
      actualizarContadorColaOffline();
    };

    const handleOfflineStatus = () => {
      setIsOnline(false);
      actualizarContadorColaOffline();
    };

    const handleSynced = (ev: Event) => {
      const customEv = ev as CustomEvent<{ cantidad?: number; mensaje?: string }>;
      const cant = customEv.detail?.cantidad ?? 1;
      const msg =
        customEv.detail?.mensaje ||
        `✅ Sincronización completada: ${cant} pedidos offline sincronizados`;
      actualizarContadorColaOffline();
      mostrarAlerta(msg, 'exito');
      cargarMesasAbiertas();
      cargarCaja();
      cargarProductosCarta();
    };

    window.addEventListener('online', handleOnlineStatus);
    window.addEventListener('offline', handleOfflineStatus);
    window.addEventListener('pedidos-offline-actualizados', actualizarContadorColaOffline);
    window.addEventListener('storage', actualizarContadorColaOffline);
    window.addEventListener('pedidos-offline-sincronizados', handleSynced);

    const sincronizarEstadoAuthTpv = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.user) {
          setTpvAuthSession({
            email: data.session.user.email || 'Sesión activa',
            role: String(data.session.user.app_metadata?.role || 'usuario')
          });
        } else {
          setTpvAuthSession(null);
        }
      } catch {
        setTpvAuthSession(null);
      }
    };
    sincronizarEstadoAuthTpv();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setTpvAuthSession({
          email: session.user.email || 'Sesión activa',
          role: String(session.user.app_metadata?.role || 'usuario')
        });
      } else {
        setTpvAuthSession(null);
      }
    });

    const handleAbrirLoginTpv = () => {
      setTpvLoginError('');
      setMostrarModalLoginTpv(true);
    };

    const handleErrorSesionOffline = () => {
      mostrarAlerta('Sesión TPV requerida o sin permisos para sincronizar la cola offline.', 'error', {
        accionEtiqueta: 'Iniciar sesión TPV',
        onAccion: () => {
          setTpvLoginError('');
          setMostrarModalLoginTpv(true);
        }
      });
    };

    window.addEventListener('abrir-login-tpv', handleAbrirLoginTpv);
    window.addEventListener('tpv-error-sesion-offline', handleErrorSesionOffline);

    return () => {
      window.removeEventListener('online', handleOnlineStatus);
      window.removeEventListener('offline', handleOfflineStatus);
      window.removeEventListener('pedidos-offline-actualizados', actualizarContadorColaOffline);
      window.removeEventListener('storage', actualizarContadorColaOffline);
      window.removeEventListener('pedidos-offline-sincronizados', handleSynced);
      window.removeEventListener('abrir-login-tpv', handleAbrirLoginTpv);
      window.removeEventListener('tpv-error-sesion-offline', handleErrorSesionOffline);
      authListener?.subscription?.unsubscribe();
      if (alertaTimeoutRef.current !== null) {
        window.clearTimeout(alertaTimeoutRef.current);
      }
    };
  }, []);

  const loginCamarero = async (e: React.FormEvent) => {
    e.preventDefault();
    if (procesandoLogin) return;
    setLoginError(false);
    setProcesandoLogin(true);

    try {
      const { data, error } = await supabase
        .from('empleados')
        .select('*')
        .eq('pin_acceso', pinInput)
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
        setCamareroActivo(usuario);
        setStaffPinFidelidad(pinInput);
        guardarPinSesionStaff(pinInput);
        setPinInput('');
        sessionStorage.setItem('nexus_camarero_sesion', JSON.stringify(usuario));

        await evaluarFichajeObligatorioTpv(usuario);

        await Promise.all([
          cargarConfiguracion(),
          cargarMesasLocal(),
          cargarProductosCarta(),
          cargarMesasAbiertas(),
          cargarTicketsBarra(),
          cargarCaja(),
          cargarReservasHoy()
        ]);
        if (navigator.onLine) {
          window.dispatchEvent(new CustomEvent('forzar-sincronizacion-offline'));
        }
      } else {
        setLoginError(true);
      }
    } catch (err) {
      console.error('Error en loginCamarero:', err);
      setLoginError(true);
    } finally {
      setProcesandoLogin(false);
    }
  };

  useEffect(() => {
    if (!camareroActivo) return;

    const channel = supabase
      .channel('realtime-waiter-mesas-comandas')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comandas_cocina' }, () => {
        cargarMesasAbiertas();
        cargarCaja();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'comandas_cocina' }, () => {
        cargarMesasAbiertas();
        cargarCaja();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'comandas_cocina' }, () => {
        cargarMesasAbiertas();
        cargarCaja();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'facturas_tickets' }, () => {
        cargarMesasAbiertas();
        cargarCaja();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'caja_diaria' }, () => {
        cargarCaja();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cuentas_abiertas' }, () => {
        cargarCaja();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos_carta' }, () => {
        cargarProductosCarta();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'articulos_cafeteria' }, () => {
        cargarProductosCarta();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categorias_cafeteria' }, () => {
        cargarProductosCarta();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_diario_semanal' }, () => {
        cargarProductosCarta();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracion_local' }, () => {
        cargarConfiguracion();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas_local' }, () => {
        cargarMesasLocal();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets_barra' }, () => {
        cargarTicketsBarra();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservas_mesas' }, () => {
        cargarReservasHoy();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [camareroActivo]);

  useEffect(() => {
    const encontrada = mesasAbiertas.find((m) => mesaCoincide(m.mesa, mesaSeleccionada));
    if (encontrada && encontrada.items) {
      setCuentaMesaActual(encontrada.items);
    } else {
      setCuentaMesaActual([]);
    }
    setCarritoActual([]);
  }, [mesaSeleccionada]);

  useEffect(() => {
    const encontrada = mesasAbiertas.find((m) => mesaCoincide(m.mesa, mesaSeleccionada));
    if (encontrada && encontrada.items) {
      setCuentaMesaActual(encontrada.items);
    } else {
      setCuentaMesaActual([]);
    }
  }, [mesaSeleccionada, mesasAbiertas]);

  const cargarReservasHoy = async () => {
    try {
      const hoy = obtenerFechaHoyISO();
      const { data, error } = await supabase
        .from('reservas_mesas')
        .select('id, fecha, hora, mesa_id, mesa_adicional_id, nombre_cliente, telefono, comensales, origen, tipo_servicio, menus_reservados, grupo_reserva_id, notas, estado, zona')
        .eq('fecha', hoy)
        .in('estado', ['confirmada', 'sentada'])
        .order('hora', { ascending: true });

      if (!error && data) {
        setReservasHoy(data as ReservaMesa[]);
      }
    } catch (err) {
      console.warn('Excepción cargando reservas_mesas:', err);
    }
  };

  const obtenerReservaDeMesa = (btn: BotonMesaConfig): ReservaMesa | undefined => {
    if (!btn.mesaLocalId) return undefined;
    return reservasHoy.find(
      (r) =>
        r.tipo_servicio !== 'llevar' &&
        (String(r.mesa_id || '') === btn.mesaLocalId ||
          String(r.mesa_adicional_id || '') === btn.mesaLocalId)
    );
  };

  const obtenerReservaMesaSeleccionada = (): ReservaMesa | undefined => {
    const btn = listaBotonesMesas.find((b) => mesaCoincide(b.val, mesaSeleccionada));
    if (!btn) return undefined;
    return obtenerReservaDeMesa(btn);
  };

  const reservasParaLlevarHoy = useMemo(
    () => reservasHoy.filter((r) => r.tipo_servicio === 'llevar'),
    [reservasHoy]
  );

  const marcarReservaEstadoWaiter = async (
    reservaId: string,
    nuevoEstado: 'sentada' | 'finalizada' | 'cancelada'
  ) => {
    try {
      const { error } = await supabase
        .from('reservas_mesas')
        .update({ estado: nuevoEstado })
        .eq('id', reservaId);
      if (error) throw error;
      await cargarReservasHoy();
      mostrarAlerta(
        nuevoEstado === 'sentada'
          ? 'Cliente sentado en mesa.'
          : nuevoEstado === 'finalizada'
          ? 'Reserva finalizada.'
          : 'Reserva cancelada.',
        'exito'
      );
    } catch (err: any) {
      mostrarAlerta('Error actualizando reserva: ' + err.message, 'error');
    }
  };

  const volcarMenusReservaAComanda = async (reserva: ReservaMesa, marcarSentada: boolean) => {
    const menus = Array.isArray(reserva.menus_reservados) ? reserva.menus_reservados : [];
    if (menus.length === 0) {
      if (marcarSentada && reserva.estado === 'confirmada') {
        await marcarReservaEstadoWaiter(reserva.id, 'sentada');
      }
      return;
    }

    const normalizar = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    const prodMenuDia =
      menuProductosInfo.menuDia ||
      productosCarta.find((p) => {
        const n = normalizar(p.nombre || '');
        return !n.includes('medio') && (n.includes('menu del dia') || n === 'menu');
      });
    const prodMedioMenu =
      menuProductosInfo.medioMenu ||
      productosCarta.find((p) =>
        normalizar(p.nombre || '').includes('medio menu')
      );

    const itemsNuevos: Array<Producto & { cantidad: number; idCarritoUnico: number }> = [];
    let seq = Date.now();

    menus.forEach((m: MenuReservadoItem) => {
      const esMedio = String(m.tipo || '').toLowerCase().includes('medio');
      const prodBase = (esMedio ? prodMedioMenu : prodMenuDia) || prodMenuDia || prodMedioMenu;
      const baseId = seq++;
      const cant = Math.max(1, Number(m.cantidad || 1));

      itemsNuevos.push({
        id: prodBase?.id || baseId,
        idCarritoUnico: baseId,
        nombre: prodBase?.nombre || m.tipo || 'Menú del Día',
        precio: Number(prodBase?.precio ?? (esMedio ? 8.5 : 12.0)),
        categoria: prodBase?.categoria || 'Menús/Combos',
        destino: prodBase?.destino || 'cocina',
        porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
        tipo_iva: prodBase?.tipo_iva ?? 10,
        articulo_inventario_id: prodBase?.articulo_inventario_id,
        cantidad: cant
      });

      [m.primero, m.segundo, m.postre].filter(Boolean).forEach((plato) => {
        const subId = seq++;
        itemsNuevos.push({
          id: subId,
          idCarritoUnico: subId,
          nombre: ` ├─ ${plato}`,
          precio: 0,
          categoria: prodBase?.categoria || 'Menús/Combos',
          destino: 'cocina',
          porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
          tipo_iva: prodBase?.tipo_iva ?? 10,
          cantidad: cant
        });
      });
    });

    setCarritoActual((prev) => [...prev, ...itemsNuevos]);

    if (marcarSentada && reserva.estado === 'confirmada') {
      await marcarReservaEstadoWaiter(reserva.id, 'sentada');
    }

    mostrarAlerta(
      `Volcados ${menus.length} menú(s) de ${reserva.nombre_cliente} a la comanda actual.`,
      'exito'
    );
  };

  const cargarConfiguracion = async () => {
    try {
      const { data, error } = await supabase.from('configuracion_local').select('*').eq('id', 1).maybeSingle();
      if (error) {
        console.error('Error al cargar configuracion_local:', error);
        return;
      }
      if (data) {
        setCocinaAbierta(Boolean(data.cocina_abierta));
      }
    } catch (err) {
      console.error('Excepción en cargarConfiguracion:', err);
    }
  };

  const toggleCocina = async () => {
    if (procesandoCocina) return;
    setProcesandoCocina(true);
    try {
      const nuevoEstado = !cocinaAbierta;
      const { error } = await supabase.from('configuracion_local').update({ cocina_abierta: nuevoEstado }).eq('id', 1);
      if (error) throw error;
      setCocinaAbierta(nuevoEstado);
    } catch (err: any) {
      mostrarAlerta('Error al cambiar estado de cocina: ' + (err?.message || 'Error de red'), 'error');
    } finally {
      setProcesandoCocina(false);
    }
  };

  const cargarProductosCarta = async () => {
    setLoadingCarta(true);
    try {
      const [{ data, error }, { data: maestroIva }, { data: cats }, { data: menuSemanalDb }] = await Promise.all([
        supabase
          .from('productos_carta')
          .select('*')
          .eq('activo', true)
          .order('id', { ascending: true }),
        supabase
          .from('articulos_cafeteria')
          .select('id, nombre, precio_venta, porcentaje_iva, tipo_iva, destino, categoria, es_combo, opciones_combo, vendible_tpv, stock_actual, controla_stock, unidad_medida, codigo_barras, activo'),
        supabase
          .from('categorias_cafeteria')
          .select('nombre, orden')
          .eq('activo', true)
          .neq('nombre', 'Materia Prima (Interno)')
          .order('orden', { ascending: true }),
        supabase
          .from('menu_diario_semanal')
          .select('dia_semana, orden, primeros, segundos, postres, activo')
          .order('orden', { ascending: true })
      ]);

      if (error) {
        console.error('Error al cargar productos_carta:', error);
      }

      const saboresDb = (maestroIva || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && String(a.nombre || '').toLowerCase().startsWith('monster '))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setSaboresMonster(saboresDb.length > 0 ? saboresDb : MONSTER_SABORES_DEFAULT);

      const refrescosDb = (maestroIva || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && esVariedadRefrescoInterna(a.nombre))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setVariedadesRefresco(refrescosDb.length > 0 ? refrescosDb : REFRESCOS_VARIEDADES_DEFAULT);

      const zumosBatidosDb = (maestroIva || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && esVariedadZumoBatidoInterna(a.nombre))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setVariedadesZumoBatido(zumosBatidosDb.length > 0 ? zumosBatidosDb : ZUMOS_BATIDOS_VARIEDADES_DEFAULT);

      const menuHoy = resolverMenuHoyDesdeFilas(menuSemanalDb || []);

      let enriquecidos: Producto[] = [];
      const preciosTostadaDetectados: PreciosTostadaMap = { ...PRECIOS_TOSTADA_DEFAULT };
      const bebidasCatalogo: OpcionCombo[] = [];
      const bebidasVistas = new Set<string>();

      const registrarBebida = (nombreRaw: string, catRaw?: string, activoFlag?: boolean) => {
        if (activoFlag === false) return;
        const nom = String(nombreRaw || '').trim();
        const catB = String(catRaw || '').trim().toLowerCase();
        if (!nom || !catB.includes('bebida')) return;
        const key = nom.toLowerCase();
        if (bebidasVistas.has(key)) return;
        bebidasVistas.add(key);
        bebidasCatalogo.push({ nombre: nom, destino: 'barra' });
      };

      (data || []).forEach((b: any) => registrarBebida(b.nombre, b.categoria, b.activo));
      (maestroIva || []).forEach((a: any) => {
        if (a.vendible_tpv !== false) registrarBebida(a.nombre, a.categoria, a.activo);
      });

      const mapaMaestroPorId = new Map<string, any>();
      const mapaMaestroPorNombre = new Map<string, any>();
      (maestroIva || []).forEach((m: any) => {
        if (m.id) mapaMaestroPorId.set(String(m.id), m);
        if (m.nombre) mapaMaestroPorNombre.set(String(m.nombre).trim().toLowerCase(), m);
      });

      const construirProductoEnriquecido = (p: any, esDesdeMaestro = false): Producto => {
        const maestro = esDesdeMaestro
          ? p
          : (p.articulo_inventario_id && mapaMaestroPorId.get(String(p.articulo_inventario_id))) ||
            mapaMaestroPorNombre.get(String(p.nombre || '').trim().toLowerCase());

        const ivaFinal = Number(maestro?.porcentaje_iva ?? maestro?.tipo_iva ?? p.porcentaje_iva ?? p.tipo_iva ?? 10) === 21 ? 21 : 10;
        const destRaw = String(maestro?.destino ?? p.destino ?? '').trim().toLowerCase();
        const catFinal = String(maestro?.categoria ?? p.categoria ?? 'General').trim() || 'General';
        const catLower = catFinal.toLowerCase();
        const esCatCocina =
          catLower.includes('cocina') ||
          catLower.includes('tapa') ||
          catLower.includes('comida') ||
          catLower.includes('bocadillo') ||
          catLower.includes('hamburguesa') ||
          catLower.includes('racion') ||
          catLower.includes('ración') ||
          catLower.includes('plato') ||
          catLower.includes('pizza') ||
          catLower.includes('menu') ||
          catLower.includes('menú');
        const destinoFinal: 'cocina' | 'barra' =
          destRaw === 'barra'
            ? 'barra'
            : destRaw === 'cocina' || (!destRaw && esCatCocina)
            ? 'cocina'
            : 'barra';

        let opcionesComboFinal: PasoCombo[] =
          Array.isArray(p.opciones_combo) && p.opciones_combo.length > 0
            ? p.opciones_combo
            : Array.isArray(maestro?.opciones_combo)
            ? maestro.opciones_combo
            : [];

        const nombreNorm = String(p.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        const esMedio = nombreNorm.includes('medio menu');
        const esMenuDia = !esMedio && (nombreNorm.includes('menu del dia') || nombreNorm === 'menu');

        if ((esMenuDia || esMedio) && menuHoy) {
          const dinamicas = construirOpcionesComboDesdeMenu(menuHoy, esMedio, bebidasCatalogo);
          if (dinamicas.length > 0) {
            opcionesComboFinal = dinamicas;
          }
        } else if (
          (esMenuDia || esMedio) &&
          opcionesComboFinal.length > 0 &&
          !opcionesComboFinal.some((paso) => String(paso.titulo || '').toLowerCase().includes('bebida')) &&
          bebidasCatalogo.length > 0
        ) {
          const pasoBebida: PasoCombo = { titulo: 'Bebida', opciones: bebidasCatalogo };
          const idxPostre = opcionesComboFinal.findIndex((paso) =>
            String(paso.titulo || '').toLowerCase().includes('postre')
          );
          if (idxPostre >= 0) {
            opcionesComboFinal = [
              ...opcionesComboFinal.slice(0, idxPostre),
              pasoBebida,
              ...opcionesComboFinal.slice(idxPostre)
            ];
          } else {
            opcionesComboFinal = [...opcionesComboFinal, pasoBebida];
          }
        }

        const precioFinal = esDesdeMaestro
          ? Number(p.precio_venta ?? 0)
          : maestro?.precio_venta !== undefined && maestro?.precio_venta !== null
          ? Number(maestro.precio_venta)
          : Number(p.precio ?? 0);

        if (esProductoTostada(p.nombre) && precioFinal > 0) {
          if (nombreNorm.includes('bacon')) {
            if (nombreNorm.includes('entera')) preciosTostadaDetectados.baconEntera = precioFinal;
            else if (nombreNorm.includes('media')) preciosTostadaDetectados.baconMedia = precioFinal;
          } else if (nombreNorm.includes('jamon')) {
            if (nombreNorm.includes('entera')) preciosTostadaDetectados.jamonEntera = precioFinal;
            else if (nombreNorm.includes('media')) preciosTostadaDetectados.jamonMedia = precioFinal;
          } else {
            if (nombreNorm.includes('entera')) preciosTostadaDetectados.basicaEntera = precioFinal;
            else if (nombreNorm.includes('media')) preciosTostadaDetectados.basicaMedia = precioFinal;
          }
        }

        return {
          ...p,
          id: p.id,
          articulo_inventario_id: esDesdeMaestro ? String(p.id) : p.articulo_inventario_id,
          precio: precioFinal,
          categoria: catFinal,
          destino: destinoFinal,
          porcentaje_iva: ivaFinal,
          tipo_iva: ivaFinal,
          es_combo: Boolean(p.es_combo || maestro?.es_combo || ((esMenuDia || esMedio) && opcionesComboFinal.length > 0)),
          opciones_combo: opcionesComboFinal
        };
      };

      const idsMaestroIncluidos = new Set<string>();
      const nombresIncluidos = new Set<string>();

      (data || []).forEach((p: any) => {
        const maestro =
          (p.articulo_inventario_id && mapaMaestroPorId.get(String(p.articulo_inventario_id))) ||
          mapaMaestroPorNombre.get(String(p.nombre || '').trim().toLowerCase());
        if (maestro && (maestro.activo === false || maestro.vendible_tpv === false)) {
          return;
        }
        const prod = construirProductoEnriquecido(p, false);
        enriquecidos.push(prod);
        if (prod.articulo_inventario_id) idsMaestroIncluidos.add(String(prod.articulo_inventario_id));
        if (prod.nombre) nombresIncluidos.add(String(prod.nombre).trim().toLowerCase());
      });

      // Incorporar artículos dados de alta directamente en articulos_cafeteria (vendible_tpv = true y activo = true)
      (maestroIva || []).forEach((a: any) => {
        if (a.activo === false || a.vendible_tpv !== true) return;
        const idStr = String(a.id || '');
        const nomKey = String(a.nombre || '').trim().toLowerCase();
        if ((idStr && idsMaestroIncluidos.has(idStr)) || (nomKey && nombresIncluidos.has(nomKey))) {
          return;
        }
        const prod = construirProductoEnriquecido(a, true);
        enriquecidos.push(prod);
        if (idStr) idsMaestroIncluidos.add(idStr);
        if (nomKey) nombresIncluidos.add(nomKey);
      });

      setPreciosTostadaCarta(preciosTostadaDetectados);
      setMenuHoySemanal(menuHoy || null);
      setBebidasMenuCatalogo(bebidasCatalogo);

      const prodMenuDiaDetectado =
        enriquecidos.find((p) => {
          const n = String(p.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          return !n.includes('medio') && (n.includes('menu del dia') || n === 'menu');
        }) || null;
      const prodMedioMenuDetectado =
        enriquecidos.find((p) =>
          String(p.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().includes('medio menu')
        ) || null;
      setMenuProductosInfo({ menuDia: prodMenuDiaDetectado, medioMenu: prodMedioMenuDetectado });

      // Unificar las variantes de Tostada en un único producto "Tostada" y Menú del Día/Medio Menú en "Menú"
      let tostadaUnificadaAgregada = false;
      let menuUnificadoAgregado = false;
      const productosUnificados: Producto[] = [];
      for (const prod of enriquecidos) {
        if (esProductoTostada(prod.nombre)) {
          if (!tostadaUnificadaAgregada) {
            tostadaUnificadaAgregada = true;
            productosUnificados.push({
              ...prod,
              nombre: 'Tostada',
              precio: preciosTostadaDetectados.basicaMedia,
              categoria: prod.categoria || 'Desayunos y Cafés',
              destino: prod.destino === 'cocina' ? 'cocina' : 'barra',
              porcentaje_iva: 10,
              tipo_iva: 10
            });
          }
          continue;
        }
        if (esProductoMenu(prod.nombre)) {
          if (!menuUnificadoAgregado) {
            menuUnificadoAgregado = true;
            const prodRef = prodMenuDiaDetectado || prodMedioMenuDetectado || prod;
            productosUnificados.push({
              ...prodRef,
              nombre: 'Menú',
              precio: Number(prodRef.precio ?? 0),
              categoria: prodRef.categoria || 'Menús/Combos',
              destino: prodRef.destino || 'cocina',
              porcentaje_iva: prodRef.porcentaje_iva ?? 10,
              tipo_iva: prodRef.tipo_iva ?? 10
            });
          }
          continue;
        }
        productosUnificados.push(prod);
      }
      enriquecidos = productosUnificados;
      setProductosCarta(enriquecidos);

      const listaCats: string[] = [];
      if (cats && cats.length > 0) {
        cats.forEach((c: any) => {
          const nom = String(c.nombre || '').trim();
          if (nom && !listaCats.includes(nom)) listaCats.push(nom);
        });
      }
      enriquecidos.forEach((p) => {
        const nom = String(p.categoria || '').trim();
        if (nom && !listaCats.includes(nom)) listaCats.push(nom);
      });
      if (!listaCats.some((c) => c.toLowerCase() === 'libre')) {
        listaCats.push('Libre');
      }

      if (listaCats.length > 0) {
        setCategoriasDisponibles(listaCats);
        setCategoriaActiva((prev) => (listaCats.includes(prev) ? prev : listaCats[0]));
      }
    } catch (err) {
      console.error('Excepción en cargarProductosCarta:', err);
    } finally {
      setLoadingCarta(false);
    }
  };

  const cargarCaja = async () => {
    try {
      const fechaHoy = new Date().toISOString().split('T')[0];
      const { data: todasLasCajas, error: errCaja } = await supabase
        .from('caja_diaria')
        .select('*')
        .order('fecha', { ascending: false })
        .order('id', { ascending: false });

      if (errCaja) {
        console.error('Error al cargar caja_diaria:', errCaja);
      }

      if (todasLasCajas && todasLasCajas.length > 0) {
        const cajaAbiertaHoy = todasLasCajas.find((c) => c.fecha === fechaHoy && c.estado === 'abierta');
        const cajaAbiertaGlobal = todasLasCajas.find((c) => c.estado === 'abierta');
        const cajaCerradaHoy = todasLasCajas.find((c) => c.fecha === fechaHoy);
        const cajaDeHoy = cajaAbiertaHoy || cajaAbiertaGlobal || cajaCerradaHoy;
        if (cajaDeHoy) {
          setCajaHoy(cajaDeHoy as CajaDiaria);
        } else {
          setCajaHoy(null);
        }

        const cajaAntiguaAbierta = todasLasCajas.find((c) => c.estado === 'abierta' && c.fecha !== fechaHoy);
        if (cajaAntiguaAbierta) {
          setCajaAtrasada(cajaAntiguaAbierta as CajaDiaria);
        } else {
          setCajaAtrasada(null);
          if (!cajaDeHoy && todasLasCajas[0]) {
            setRemanenteAperturaInput(String(todasLasCajas[0].remanente_cierre ?? '50.00'));
          }
        }
      }

      const { data: fData, error: errFacturas } = await supabase
        .from('facturas_tickets')
        .select('*')
        .gte('fecha_expedicion', fechaHoy + 'T00:00:00Z')
        .order('fecha_expedicion', { ascending: false });

      if (errFacturas) {
        console.error('Error al cargar facturas_tickets:', errFacturas);
      }

      if (fData) {
        setFacturasHoy(fData);
      }
    } catch (err) {
      console.error('Excepción en cargarCaja:', err);
    }
  };

  const cargarMesasAbiertas = async () => {
    try {
      const { data, error } = await supabase
        .from('comandas_cocina')
        .select('*')
        .eq('pagado', false)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Error al cargar comandas_cocina:', error);
        return;
      }

      if (data) {
        const mapMesas: Record<string, MesaAbierta> = {};
        const listaPlatosCocina: PlatoCocinaActivo[] = [];
        const cuentasPedidasSet = new Set<string>();

        data.forEach((row: any) => {
          const mKey = String(row.mesa || '').trim();

          // Las comandas de barra van por su módulo independiente y no deben bloquear mesas del plano
          if (!mKey || mKey.toUpperCase() === 'BARRA' || mKey.toUpperCase().startsWith('BARRA')) {
            return;
          }

          if (row.tipo_destino === 'cuenta') {
            if (row.estado !== 'servido') {
              cuentasPedidasSet.add(mKey);
            }
            return;
          }

          if (!mapMesas[mKey]) {
            mapMesas[mKey] = {
              id: row.id,
              mesa: mKey,
              ticket_number: row.ticket_number,
              items: [],
              total_ticket: 0,
              created_at: row.created_at
            };
          }

          if (row.items && Array.isArray(row.items)) {
            row.items.forEach((it: any, itemIndex: number) => {
              const nombreItem = String(it.nombre || '');
              if (nombreItem.startsWith('🍲 LISTO PARA RECOGER:')) {
                return;
              }
              const esPlatoServido = Boolean(
                it.entregado || it.estado_cocina === 'servido' || row.estado === 'servido'
              );
              const esPlatoListo = Boolean(
                it.listo || it.estado_cocina === 'listo' || row.estado === 'listo'
              );
              const estadoPlato: 'pendiente' | 'en_preparacion' | 'listo' | 'servido' =
                esPlatoServido
                  ? 'servido'
                  : esPlatoListo
                  ? 'listo'
                  : row.estado === 'en_preparacion'
                  ? 'en_preparacion'
                  : 'pendiente';

              if (row.tipo_destino === 'cocina' && !nombreItem.includes('├─')) {
                if (!esPlatoServido) {
                  listaPlatosCocina.push({
                    comandaId: String(row.id),
                    itemIdx: itemIndex,
                    producto_id: it.producto_id ? Number(it.producto_id) : undefined,
                    ticket_number: String(row.ticket_number || ''),
                    mesa: mKey,
                    nombre: nombreItem,
                    cantidad: Number(it.cantidad || 1),
                    comentarios: it.comentarios,
                    estado: estadoPlato,
                    listo: esPlatoListo,
                    entregado: it.entregado,
                    created_at: String(row.created_at || new Date().toISOString())
                  });
                }
              }

              const saborIdItem = it.sabor_articulo_id || it.saborArticuloId || undefined;
              const stockYaDesc = Boolean(it.stock_descontado);
              const existente = mapMesas[mKey].items.find(
                (x) =>
                  x.nombre === it.nombre &&
                  Boolean(x.stock_descontado) === stockYaDesc &&
                  (x.sabor_articulo_id || undefined) === saborIdItem
              );
              if (existente) {
                existente.cantidad += Number(it.cantidad) || 1;
              } else {
                mapMesas[mKey].items.push({
                  producto_id: it.producto_id,
                  articulo_inventario_id: it.articulo_inventario_id,
                  sabor_articulo_id: saborIdItem,
                  nombre: it.nombre,
                  precio: Number(it.precio || 0),
                  cantidad: Number(it.cantidad) || 1,
                  destino: row.tipo_destino,
                  porcentaje_iva: it.porcentaje_iva ?? it.tipo_iva,
                  tipo_iva: it.porcentaje_iva ?? it.tipo_iva,
                  estado_cocina: row.tipo_destino === 'cocina' ? estadoPlato : undefined,
                  listo: row.tipo_destino === 'cocina' ? esPlatoListo : undefined,
                  stock_descontado: stockYaDesc
                });
              }
            });
          }
        });

        setMesasCuentaSolicitada(Array.from(cuentasPedidasSet));
        setPlatosEnviadosCocina(listaPlatosCocina);
        const listado = Object.values(mapMesas).map((m) => {
          const total = Math.max(0, redondearMoneda(m.items.reduce((acc, i) => acc + Number(i.precio) * Number(i.cantidad), 0)));
          return { ...m, total_ticket: total };
        });

        setMesasAbiertas(listado.filter((m) => m.items.length > 0));
      }
    } catch (err) {
      console.error('Excepción en cargarMesasAbiertas:', err);
    }
  };

  const marcarPlatoEntregado = async (plato: PlatoCocinaActivo) => {
    const claveBloqueo = `${plato.comandaId}_${plato.itemIdx}`;
    if (procesandoEntregado === claveBloqueo) return;
    setProcesandoEntregado(claveBloqueo);

    try {
      // 1. Optimista inmediato en interfaz local
      setPlatosEnviadosCocina((prev) =>
        prev.filter(
          (p) =>
            !(
              p.comandaId === plato.comandaId &&
              p.itemIdx === plato.itemIdx &&
              p.nombre === plato.nombre
            )
        )
      );

      // 2. Persistir en Supabase comandas_cocina
      const { data: comanda, error: errFetch } = await supabase
        .from('comandas_cocina')
        .select('*')
        .eq('id', plato.comandaId)
        .maybeSingle();

      if (errFetch) throw errFetch;
      if (comanda && Array.isArray(comanda.items)) {
        let marcarHijos = false;
        const nuevosItems = comanda.items.map((it: any, idx: number) => {
          const esElPlato =
            idx === plato.itemIdx ||
            (it.nombre === plato.nombre && Number(it.producto_id || 0) === Number(plato.producto_id || 0));

          if (esElPlato) {
            marcarHijos = true;
            return {
              ...it,
              listo: true,
              entregado: true,
              estado_cocina: 'servido'
            };
          }

          if (marcarHijos) {
            if (String(it.nombre || '').includes('├─')) {
              return {
                ...it,
                listo: true,
                entregado: true,
                estado_cocina: 'servido'
              };
            } else {
              marcarHijos = false;
            }
          }

          return it;
        });

        const todosEntregados = nuevosItems.every(
          (it: any) => Boolean(it.entregado || it.estado_cocina === 'servido')
        );
        const nuevoEstadoComanda = todosEntregados ? 'servido' : comanda.estado;

        const { error: errUpdate } = await supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstadoComanda
          })
          .eq('id', plato.comandaId);

        if (errUpdate) throw errUpdate;
      }

      mostrarAlerta(`✓ Entregado: ${plato.nombre}`, 'exito');
      await cargarMesasAbiertas();
    } catch (err: any) {
      console.error('Error al marcar plato entregado:', err);
      mostrarAlerta('Error al actualizar plato: ' + (err.message || 'desconocido'), 'error');
      await cargarMesasAbiertas();
    } finally {
      setProcesandoEntregado(null);
    }
  };

  const limpiarPlatosEntregadosMesaActual = async () => {
    const platosMesa = platosEnviadosCocina.filter((p) => mesaCoincide(p.mesa, mesaSeleccionada));
    const targetPlatos = platosMesa.filter((p) => p.listo || p.estado === 'listo' || p.estado === 'servido');
    const platosAFinalizar = targetPlatos.length > 0 ? targetPlatos : platosMesa;
    if (platosAFinalizar.length === 0) return;

    setProcesandoLimpiarEntregados(true);
    try {
      // 1. Optimista inmediato
      setPlatosEnviadosCocina((prev) =>
        prev.filter((p) => !platosAFinalizar.some((af) => af.comandaId === p.comandaId && af.nombre === p.nombre))
      );

      // 2. Persistir en Supabase
      const comandaIds = Array.from(new Set(platosAFinalizar.map((p) => p.comandaId)));
      for (const cId of comandaIds) {
        const { data: comanda } = await supabase
          .from('comandas_cocina')
          .select('*')
          .eq('id', cId)
          .maybeSingle();

        if (comanda && Array.isArray(comanda.items)) {
          const nuevosItems = comanda.items.map((it: any) => {
            const debeEntregar =
              platosAFinalizar.some((af) => af.comandaId === cId && af.nombre === it.nombre) ||
              it.listo ||
              it.estado_cocina === 'listo' ||
              it.estado_cocina === 'servido' ||
              String(it.nombre || '').includes('├─');

            if (debeEntregar) {
              return {
                ...it,
                listo: true,
                entregado: true,
                estado_cocina: 'servido'
              };
            }
            return it;
          });

          const todosEntregados = nuevosItems.every(
            (it: any) => Boolean(it.entregado || it.estado_cocina === 'servido')
          );
          const nuevoEstadoComanda = todosEntregados ? 'servido' : comanda.estado;

          await supabase
            .from('comandas_cocina')
            .update({
              items: nuevosItems,
              estado: nuevoEstadoComanda
            })
            .eq('id', cId);
        }
      }

      mostrarAlerta(`Platos entregados retirados para ${getNombreMesa(mesaSeleccionada)}`, 'exito');
      await cargarMesasAbiertas();
    } catch (err: any) {
      console.error('Error al limpiar platos entregados:', err);
      mostrarAlerta('Error al limpiar platos: ' + (err.message || 'desconocido'), 'error');
      await cargarMesasAbiertas();
    } finally {
      setProcesandoLimpiarEntregados(false);
    }
  };

  const refrescarMesasManual = async () => {
    if (refrescandoMesas) return;
    setRefrescandoMesas(true);
    try {
      await Promise.all([
        cargarMesasAbiertas(),
        cargarCaja(),
        cargarProductosCarta(),
        new Promise((resolve) => setTimeout(resolve, 350))
      ]);
      mostrarAlerta('Mesas, comandas y carta sincronizadas con éxito.', 'exito');
    } catch (err: any) {
      mostrarAlerta('Error al refrescar mesas: ' + (err.message || 'Error de red'), 'error');
    } finally {
      setRefrescandoMesas(false);
    }
  };

  const calcularDesgloseMesa = (mesaKey: string, itemsRaw: ItemPedido[]) => {
    let subtotalBruto = 0;
    let subtotalTrasLineas = 0;

    const lineasCalculadas: LineaTicketFiscal[] = itemsRaw
      .filter((it) => !it.nombre.includes('├─') && Number(it.precio) !== 0)
      .map((it) => {
        const claveLinea = `${mesaKey}__${it.nombre}`;
        const dtoLinea = Number(it.precio) > 0 ? descuentosLineas[claveLinea] || 0 : 0;
        const bruto = redondearMoneda(Number(it.precio) * Number(it.cantidad));
        const netoLinea = redondearMoneda(bruto * (1 - dtoLinea / 100));
        if (bruto > 0) {
          subtotalBruto = redondearMoneda(subtotalBruto + bruto);
        }
        subtotalTrasLineas = redondearMoneda(subtotalTrasLineas + netoLinea);

        const prodCarta = productosCarta.find(
          (p) =>
            (it.producto_id && p.id === it.producto_id) ||
            p.nombre.trim().toLowerCase() === it.nombre.trim().toLowerCase()
        );
        const ivaVal =
          Number(
            it.porcentaje_iva ??
              it.tipo_iva ??
              prodCarta?.porcentaje_iva ??
              prodCarta?.tipo_iva ??
              configFiscal?.iva_defecto ??
              10
          ) === 21
            ? 21
            : 10;

        return {
          articulo_id: it.articulo_inventario_id || prodCarta?.articulo_inventario_id || undefined,
          nombre: it.nombre,
          cantidad: Number(it.cantidad),
          precio_unitario: redondearMoneda(Number(it.precio)),
          descuento_porcentaje: dtoLinea,
          subtotal_linea: netoLinea,
          tipo_iva: ivaVal,
          porcentaje_iva: ivaVal
        };
      });

    const dtoGeneralPorc = descuentoGeneralMesa[mesaKey] || 0;
    const totalFinalObjetivo = Math.max(0, redondearMoneda(subtotalTrasLineas * (1 - dtoGeneralPorc / 100)));
    const desgloseIva = calcularDesgloseImpuestosLineas(lineasCalculadas, dtoGeneralPorc, totalFinalObjetivo);
    const totalFinal = Math.max(0, desgloseIva.totalGeneral);
    const descuentoTotalImporte = Math.max(0, redondearMoneda(subtotalBruto - totalFinal));

    return {
      subtotalBruto: redondearMoneda(subtotalBruto),
      dtoGeneralPorc,
      descuentoTotalImporte,
      totalFinal,
      base_imponible_10: desgloseIva.base_imponible_10,
      iva_10: desgloseIva.iva_10,
      base_imponible_21: desgloseIva.base_imponible_21,
      iva_21: desgloseIva.iva_21,
      baseImponibleTotal: desgloseIva.baseImponibleTotal,
      cuotaIvaTotal: desgloseIva.cuotaIvaTotal,
      lineasCalculadas
    };
  };

  const verificarAutorizacionAdmin = async (pinIntroducido: string): Promise<string | null> => {
    if (camareroActivo?.rol === 'admin') {
      return camareroActivo.nombre;
    }
    const pinLimpio = pinIntroducido.trim();
    if (!pinLimpio) return null;

    try {
      const { data: empAdmin } = await supabase
        .from('empleados')
        .select('nombre, apellidos')
        .eq('pin_acceso', pinLimpio)
        .eq('rol', 'admin')
        .eq('activo', true)
        .maybeSingle();

      if (empAdmin) {
        return `${empAdmin.nombre} ${empAdmin.apellidos || ''}`.trim();
      }
    } catch (err) {
      console.error('Error al verificar PIN de empleado admin:', err);
    }

    const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
    const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;
    if (cfg.pin_administrador === pinLimpio) {
      return 'Administrador Maestro';
    }

    return null;
  };

  const aplicarDescuentoAutorizado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalAuthDescuento || procesandoDescuento) return;

    setProcesandoDescuento(true);
    try {
      const porc = Math.max(0, Math.min(100, parseFloat(modalAuthDescuento.porcentajePropuesto) || 0));
      const nombreAdmin = await verificarAutorizacionAdmin(modalAuthDescuento.pinAdmin);

      if (!nombreAdmin) {
        mostrarAlerta('PIN de Administrador incorrecto o sin permisos de administrador.', 'error');
        return;
      }

      if (modalAuthDescuento.tipo === 'linea' && modalAuthDescuento.itemNombre) {
        const claveLinea = `${modalAuthDescuento.mesaKey}__${modalAuthDescuento.itemNombre}`;
        setDescuentosLineas((prev) => ({ ...prev, [claveLinea]: porc }));
      } else {
        setDescuentoGeneralMesa((prev) => ({ ...prev, [modalAuthDescuento.mesaKey]: porc }));
      }

      setAutorizadorDescuentoMesa((prev) => ({
        ...prev,
        [modalAuthDescuento.mesaKey]: nombreAdmin
      }));

      mostrarAlerta(`Descuento del ${porc}% autorizado por ${nombreAdmin}.`, 'exito');
      setModalAuthDescuento(null);
    } catch (err: any) {
      mostrarAlerta('Error al autorizar descuento: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setProcesandoDescuento(false);
    }
  };

  // --- TRASPASO DE MESAS ---
  const abrirModalTraspaso = (mesaOrigen: string) => {
    const candidatas = listaBotonesMesas.filter((b) => !mesaCoincide(b.val, mesaOrigen));
    const primeraLibre = candidatas.find(
      (b) => !mesasAbiertas.some((m) => mesaCoincide(m.mesa, b.val) && m.items.length > 0)
    );
    const destinoInicial = (primeraLibre || candidatas[0])?.val || '1';
    setModalTraspaso({
      origen: mesaOrigen,
      destino: destinoInicial,
      modoSiOcupada: 'fusionar',
      procesando: false
    });
  };

  const confirmarTraspasoMesa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTraspaso || modalTraspaso.procesando) return;
    const origenFormateado = getNombreMesa(modalTraspaso.origen);
    const destinoFormateado = getNombreMesa(modalTraspaso.destino);
    if (mesaCoincide(origenFormateado, destinoFormateado)) {
      mostrarAlerta('Selecciona una mesa de destino distinta a la de origen.', 'aviso');
      return;
    }

    setModalTraspaso({ ...modalTraspaso, procesando: true });
    try {
      const { data: comandasPendientes, error: errFetch } = await supabase
        .from('comandas_cocina')
        .select('id, mesa')
        .eq('pagado', false);
      if (errFetch) throw errFetch;

      const idsOrigen = (comandasPendientes || [])
        .filter((c: any) => mesaCoincide(c.mesa, origenFormateado))
        .map((c: any) => c.id);
      const idsDestino = (comandasPendientes || [])
        .filter((c: any) => mesaCoincide(c.mesa, destinoFormateado))
        .map((c: any) => c.id);

      if (idsOrigen.length === 0) {
        mostrarAlerta(`No hay líneas abiertas en ${origenFormateado} para mover.`, 'aviso');
        setModalTraspaso(null);
        return;
      }

      const destinoOcupado = idsDestino.length > 0;
      const esIntercambio = destinoOcupado && modalTraspaso.modoSiOcupada === 'intercambiar';

      const { error: errUpdOrigen } = await supabase
        .from('comandas_cocina')
        .update({ mesa: destinoFormateado })
        .in('id', idsOrigen);
      if (errUpdOrigen) throw errUpdOrigen;

      if (esIntercambio) {
        const { error: errUpdDestino } = await supabase
          .from('comandas_cocina')
          .update({ mesa: origenFormateado })
          .in('id', idsDestino);
        if (errUpdDestino) throw errUpdDestino;
      }

      // Transferir descuentos generales / autorizaciones asociados sin perderlos
      setDescuentoGeneralMesa((prev) => {
        const next = { ...prev };
        const dtoOrigen = next[origenFormateado];
        const dtoDestino = next[destinoFormateado];
        if (esIntercambio) {
          if (dtoDestino !== undefined) next[origenFormateado] = dtoDestino;
          else delete next[origenFormateado];
          if (dtoOrigen !== undefined) next[destinoFormateado] = dtoOrigen;
          else delete next[destinoFormateado];
        } else if (dtoOrigen !== undefined) {
          if (next[destinoFormateado] === undefined) next[destinoFormateado] = dtoOrigen;
          delete next[origenFormateado];
        }
        return next;
      });

      setAutorizadorDescuentoMesa((prev) => {
        const next = { ...prev };
        const authOrigen = next[origenFormateado];
        const authDestino = next[destinoFormateado];
        if (esIntercambio) {
          if (authDestino !== undefined) next[origenFormateado] = authDestino;
          else delete next[origenFormateado];
          if (authOrigen !== undefined) next[destinoFormateado] = authOrigen;
          else delete next[destinoFormateado];
        } else if (authOrigen !== undefined) {
          if (next[destinoFormateado] === undefined) next[destinoFormateado] = authOrigen;
          delete next[origenFormateado];
        }
        return next;
      });

      if (mesaCoincide(mesaSeleccionada, origenFormateado)) {
        setMesaSeleccionada(modalTraspaso.destino);
      }

      const msg = esIntercambio
        ? `Tickets intercambiados entre ${origenFormateado} y ${destinoFormateado}.`
        : destinoOcupado
        ? `Ticket de ${origenFormateado} fusionado con ${destinoFormateado} sin perder líneas.`
        : `Ticket movido con éxito de ${origenFormateado} a ${destinoFormateado}.`;

      mostrarAlerta(msg, 'exito');
      setModalTraspaso(null);
      await cargarMesasAbiertas();
    } catch (err: any) {
      mostrarAlerta('Error al mover ticket de mesa: ' + err.message, 'error');
      setModalTraspaso((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const modificarItemPreTicketMesa = async (
    mesaNombre: string,
    itemNombre: string,
    accion: 'sumar' | 'restar' | 'eliminar'
  ) => {
    if (modificandoPreTicket) return;
    setModificandoPreTicket(itemNombre);
    try {
      const { data: comandasPendientes, error: errFetch } = await supabase
        .from('comandas_cocina')
        .select('*')
        .eq('pagado', false)
        .order('created_at', { ascending: false });
      if (errFetch) throw errFetch;

      const comandasMesa = (comandasPendientes || []).filter((c: any) => mesaCoincide(c.mesa, mesaNombre));
      if (comandasMesa.length === 0) return;

      if (accion === 'sumar') {
        const objetivo = comandasMesa.find(
          (c: any) => Array.isArray(c.items) && c.items.some((it: any) => it.nombre === itemNombre)
        );
        if (objetivo) {
          let sumado = false;
          const nuevosItems = objetivo.items.map((it: any) => {
            if (!sumado && it.nombre === itemNombre) {
              sumado = true;
              return { ...it, cantidad: (Number(it.cantidad) || 1) + 1 };
            }
            return it;
          });
          const { error: errUpd } = await supabase
            .from('comandas_cocina')
            .update({ items: nuevosItems })
            .eq('id', objetivo.id);
          if (errUpd) throw errUpd;
        }
      } else if (accion === 'restar') {
        for (const comanda of comandasMesa) {
          if (!Array.isArray(comanda.items)) continue;
          const idx = comanda.items.findIndex((it: any) => it.nombre === itemNombre);
          if (idx === -1) continue;

          const nuevosItems = [...comanda.items];
          const cantActual = Number(nuevosItems[idx].cantidad) || 1;
          if (cantActual > 1) {
            nuevosItems[idx] = { ...nuevosItems[idx], cantidad: cantActual - 1 };
          } else {
            nuevosItems.splice(idx, 1);
          }

          if (nuevosItems.length === 0) {
            const { error: errDel } = await supabase.from('comandas_cocina').delete().eq('id', comanda.id);
            if (errDel) throw errDel;
          } else {
            const { error: errUpd } = await supabase
              .from('comandas_cocina')
              .update({ items: nuevosItems })
              .eq('id', comanda.id);
            if (errUpd) throw errUpd;
          }
          break;
        }
      } else if (accion === 'eliminar') {
        for (const comanda of comandasMesa) {
          if (!Array.isArray(comanda.items)) continue;
          const nuevosItems = comanda.items.filter((it: any) => it.nombre !== itemNombre);
          if (nuevosItems.length === comanda.items.length) continue;

          if (nuevosItems.length === 0) {
            const { error: errDel } = await supabase.from('comandas_cocina').delete().eq('id', comanda.id);
            if (errDel) throw errDel;
          } else {
            const { error: errUpd } = await supabase
              .from('comandas_cocina')
              .update({ items: nuevosItems })
              .eq('id', comanda.id);
            if (errUpd) throw errUpd;
          }
        }
      }

      await cargarMesasAbiertas();
    } catch (err: any) {
      mostrarAlerta('Error al modificar el preticket: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setModificandoPreTicket(null);
    }
  };

  // --- DIVIDIR CUENTA / COBRO PARCIAL ---
  const initCobroParcial = (m: MesaAbierta) => {
    const disponibles = m.items.map(it => ({
      ...it,
      maxCantidad: it.cantidad,
      cantidadSeleccionada: 0
    }));
    setModalCobroParcial({ mesaNombre: m.mesa, itemsDisponibles: disponibles, procesando: false });
  };

  const actualizarCantidadParcial = (idx: number, delta: number) => {
    if (!modalCobroParcial) return;
    const nuevos = [...modalCobroParcial.itemsDisponibles];
    const nuevaCant = nuevos[idx].cantidadSeleccionada + delta;
    if (nuevaCant >= 0 && nuevaCant <= nuevos[idx].maxCantidad) {
      nuevos[idx].cantidadSeleccionada = nuevaCant;
      setModalCobroParcial({ ...modalCobroParcial, itemsDisponibles: nuevos });
    }
  };

  const confirmarCobroParcial = async (metodo: 'efectivo' | 'tarjeta') => {
    if (!modalCobroParcial || !camareroActivo || modalCobroParcial.procesando) return;
    const itemsA_Cobrar = modalCobroParcial.itemsDisponibles.filter(i => i.cantidadSeleccionada > 0);
    if (itemsA_Cobrar.length === 0) {
      mostrarAlerta('Debes seleccionar al menos un artículo para cobrar.', 'aviso');
      return;
    }

    if (cajaAtrasada) { mostrarAlerta('¡ATENCIÓN! Cierra primero la caja del día anterior.', 'aviso'); return; }
    if (!cajaHoy || cajaHoy.estado === 'cerrada') { mostrarAlerta('Abre la caja de hoy primero.', 'aviso'); return; }

    setModalCobroParcial({ ...modalCobroParcial, procesando: true });
    
    const itemsProcesados: ItemPedido[] = itemsA_Cobrar.map(i => ({
      ...i,
      cantidad: i.cantidadSeleccionada
    }));

    const desglose = calcularDesgloseMesa(modalCobroParcial.mesaNombre, itemsProcesados);
    const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
    const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;

    const idColaParcial = `offline_parc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      if (!navigator.onLine) {
        throw new Error('Sin conexión a internet (offline)');
      }

      const { data: docEmitido, error: rpcError } = await emitirDocumentoFiscalConRespaldo(
        {
          p_serie: 'T', p_tipo_documento: 'SIMPLIFICADA', p_mesa: modalCobroParcial.mesaNombre, p_vendedor: camareroActivo.nombre,
          p_metodo_pago: metodo === 'efectivo' ? 'efectivo' : 'tarjeta', p_importe_efectivo: metodo === 'efectivo' ? desglose.totalFinal : 0, p_importe_tarjeta: metodo !== 'efectivo' ? desglose.totalFinal : 0,
          p_subtotal_bruto: desglose.subtotalBruto, p_descuento_general_porc: desglose.dtoGeneralPorc, p_descuento_total_imp: desglose.descuentoTotalImporte,
          p_autorizado_por: autorizadorDescuentoMesa[modalCobroParcial.mesaNombre] || null, p_tipo_iva: cfg.iva_defecto || 10, p_total_final: desglose.totalFinal, p_lineas: desglose.lineasCalculadas
        },
        {
          idempotencyKey: `cola:${idColaParcial}`,
          staffPin: staffPinFidelidad || undefined,
          staffId: camareroActivo.id
        }
      );
      if (rpcError) throw rpcError;

      const { data: comandasPendientes } = await supabase.from('comandas_cocina').select('*').ilike('mesa', modalCobroParcial.mesaNombre).eq('pagado', false);
      
      const itemsRestantesA_Descontar = itemsA_Cobrar.map(i => ({ nombre: i.nombre, pendienteDescontar: i.cantidadSeleccionada }));
      
      if (comandasPendientes) {
        for (const comanda of comandasPendientes) {
          const itemsModificados = [];
          let comandaCambiada = false;

          for (const it of comanda.items) {
            let qty = it.cantidad;
            const matchDescuento = itemsRestantesA_Descontar.find(r => r.nombre === it.nombre && r.pendienteDescontar > 0);
            
            if (matchDescuento) {
              const aDescontarAqui = Math.min(qty, matchDescuento.pendienteDescontar);
              qty -= aDescontarAqui;
              matchDescuento.pendienteDescontar -= aDescontarAqui;
              comandaCambiada = true;
            }
            if (qty > 0) {
              itemsModificados.push({ ...it, cantidad: qty });
            }
          }

          if (comandaCambiada) {
            if (itemsModificados.length === 0) {
              await supabase.from('comandas_cocina').delete().eq('id', comanda.id);
            } else {
              await supabase.from('comandas_cocina').update({ items: itemsModificados }).eq('id', comanda.id);
            }
          }
        }
      }

      await supabase.from('comandas_cocina').insert([{
        ticket_number: 'PARC-' + Math.floor(1000 + Math.random() * 9000),
        mesa: modalCobroParcial.mesaNombre,
        tipo_destino: 'cuenta',
        camarero_nombre: camareroActivo.nombre,
        items: itemsProcesados,
        pagado: true,
        metodo_pago: metodo,
        total_ticket: desglose.totalFinal,
        factura_fiscal_id: docEmitido.id,
        numero_factura_legal: docEmitido.numero_completo
      }]);

      const deltaEfParcial = metodo === 'efectivo' ? desglose.totalFinal : 0;
      const deltaTarParcial = metodo !== 'efectivo' ? desglose.totalFinal : 0;
      await actualizarCajaDiariaAtomica(cajaHoy.id, deltaEfParcial, deltaTarParcial);

      setModalCobroParcial(null);
      if (docEmitido) {
        imprimirDocumentoFiscalHTML({ ...docEmitido, metodo_pago: metodo }, cfg);
      }

      await descontarInventarioSupabase(itemsProcesados);

      mostrarAlerta(`Cobro parcial de ${desglose.totalFinal.toFixed(2)} € registrado y descontado.`, 'exito');
      await Promise.all([cargarMesasAbiertas(), cargarCaja(), cargarProductosCarta()]);
    } catch (err: any) {
      guardarEnColaLocalOffline({
        id_cola: idColaParcial,
        tipo_operacion: 'cobro_parcial',
        mesa: modalCobroParcial.mesaNombre,
        fecha: new Date().toISOString(),
        metodo,
        vendedor: camareroActivo.nombre,
        empleado_id: camareroActivo.id,
        caja_id: cajaHoy.id,
        autorizado_por: autorizadorDescuentoMesa[modalCobroParcial.mesaNombre] || null,
        tipo_iva: cfgFallback.iva_defecto || 10,
        items: itemsProcesados,
        totales: {
          subtotalBruto: desglose.subtotalBruto,
          dtoGeneralPorc: desglose.dtoGeneralPorc,
          descuentoTotalImporte: desglose.descuentoTotalImporte,
          base_imponible_10: desglose.base_imponible_10,
          iva_10: desglose.iva_10,
          base_imponible_21: desglose.base_imponible_21,
          iva_21: desglose.iva_21,
          baseImponibleTotal: desglose.baseImponibleTotal,
          cuotaIvaTotal: desglose.cuotaIvaTotal,
          totalFinal: desglose.totalFinal,
          importeEfectivo: metodo === 'efectivo' ? desglose.totalFinal : 0,
          importeTarjeta: metodo === 'tarjeta' ? desglose.totalFinal : 0
        },
        lineas: desglose.lineasCalculadas
      });
      setModalCobroParcial(null);
      if (!navigator.onLine || esErrorDeRed(err)) {
        mostrarAlerta('📦 Sin conexión: pedido guardado en cola local offline', 'aviso');
        console.warn('Cobro parcial almacenado en cola offline:', err);
      } else if (esErrorSesionOPermisos(err)) {
        console.error('❌ Error de permisos/sesión en cobro parcial:', err);
        mostrarAlerta('Sesión TPV requerida o sin permisos al cobrar. Guardado en cola offline.', 'error', {
          accionEtiqueta: 'Iniciar sesión TPV',
          onAccion: abrirModalLoginTpv
        });
      } else {
        const detalle = formatearErrorSupabase(err);
        console.error('❌ Error Supabase en cobro parcial (emitir_documento_fiscal):', err);
        mostrarAlerta(`❌ Error Supabase: ${detalle}. Guardado en cola offline para sincronizar.`, 'error');
      }
    }
  };

  // --- REGISTRAR MOVIMIENTO MANUAL CAJA ---
  const registrarMovimientoCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalCajaManual || !cajaHoy || procesandoCajaManual) return;
    
    const importe = redondearMoneda(parseFloat(cajaImporte));
    if (importe <= 0 || !cajaConcepto.trim()) return;

    setProcesandoCajaManual(true);
    try {
      const { error: insertErr } = await supabase.from('movimientos_caja_manual').insert([{
        tipo: modalCajaManual.tipo,
        importe: importe,
        concepto: cajaConcepto.trim(),
        empleado: camareroActivo?.nombre || 'Desconocido'
      }]);
      if (insertErr) throw insertErr;

      // Si es salida de caja, restamos del total efectivo. Si es entrada, sumamos de forma atómica.
      const factor = modalCajaManual.tipo === 'ENTRADA' ? 1 : -1;
      const resCaja = await actualizarCajaDiariaAtomica(cajaHoy.id, redondearMoneda(importe * factor), 0);
      if (!resCaja.ok) throw new Error('No se pudo actualizar la caja activa.');
      
      mostrarAlerta(`Registrada ${modalCajaManual.tipo} de caja por ${importe.toFixed(2)}€`, 'exito');
      setModalCajaManual(null);
      setCajaImporte('');
      setCajaConcepto('');
      await cargarCaja();
    } catch (error: any) {
      mostrarAlerta('Error: ' + error.message, 'error');
    } finally {
      setProcesandoCajaManual(false);
    }
  };

  // --- APARCAR Y RECUPERAR CUENTAS ---
  const aparcarCuenta = async () => {
    if (carritoActual.length === 0 || !nombreCuentaAparcada.trim() || procesandoCuentaAparcada) return;

    setProcesandoCuentaAparcada(true);
    try {
      const { error } = await supabase.from('cuentas_abiertas').insert([{
        nombre_mesa: nombreCuentaAparcada.trim(),
        lineas: carritoActual,
        total: totalCarritoActual,
        empleado: camareroActivo?.nombre || 'Desconocido'
      }]);
      if (error) throw error;
      
      mostrarAlerta(`Cuenta aparcada como: ${nombreCuentaAparcada}`, 'exito');
      setCarritoActual([]);
      setNombreCuentaAparcada('');
      setModalCuentasAparcadas(false);
    } catch (error: any) {
      mostrarAlerta('Error al aparcar: ' + error.message, 'error');
    } finally {
      setProcesandoCuentaAparcada(false);
    }
  };

  const cargarCuentaAparcada = async (cuenta: any) => {
    if (procesandoCuentaAparcada) return;
    setProcesandoCuentaAparcada(true);
    try {
      const { error } = await supabase.from('cuentas_abiertas').update({ estado: 'COBRADA' }).eq('id', cuenta.id);
      if (error) throw error;
      setCarritoActual(Array.isArray(cuenta.lineas) ? cuenta.lineas : []);
      setModalCuentasAparcadas(false);
      mostrarAlerta(`Cuenta cargada: ${cuenta.nombre_mesa}`, 'exito');
    } catch (error: any) {
      mostrarAlerta('Error al cargar cuenta aparcada: ' + error.message, 'error');
    } finally {
      setProcesandoCuentaAparcada(false);
    }
  };

  useEffect(() => {
    if (modalCuentasAparcadas) {
      const fetchAparcadas = async () => {
        try {
          const { data, error } = await supabase.from('cuentas_abiertas').select('*').eq('estado', 'ABIERTA');
          if (error) throw error;
          if (data) setCuentasAparcadas(data);
        } catch (err) {
          console.error('Error al cargar cuentas aparcadas:', err);
        }
      };
      fetchAparcadas();
    }
  }, [modalCuentasAparcadas]);

  const clickAgregarAlCarrito = (prod: Producto) => {
    if (prod.controla_stock && Number(prod.stock_actual) <= 0) {
      mostrarAlerta(`Atención: "${prod.nombre}" figura con stock agotado (${prod.stock_actual}).`, 'aviso');
    }

    if (esProductoMonster(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'monster' });
      return;
    }

    if (esProductoRefresco(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'refresco' });
      return;
    }

    if (esProductoZumoBatido(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'zumo_batido' });
      return;
    }

    if (esProductoCombinadoRefresco(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'combinado_refresco' });
      return;
    }

    if (esProductoCombinadoEnergetica(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'combinado_energetica' });
      return;
    }

    if (esProductoPromocion(prod.nombre, prod.categoria)) {
      setModalPromocion({
        importe: '',
        motivo: ''
      });
      return;
    }

    if (esProductoLibre(prod.nombre, prod.categoria)) {
      setModalLibre({
        nombre: '',
        precio: '',
        destino: prod.destino === 'cocina' ? 'cocina' : 'barra',
        cantidad: '1',
        nota: ''
      });
      return;
    }

    if (esProductoTostada(prod.nombre)) {
      setModalTostada({
        prod,
        tamano: 'Media',
        tipo: 'Aceite y tomate',
        extras: [],
        nota: ''
      });
      return;
    }

    if (esProductoMenu(prod.nombre)) {
      const n = String(prod.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      setModalMenu({
        tipo: n.includes('medio') ? 'Medio Menú' : 'Menú del Día',
        selecciones: {},
        nota: ''
      });
      return;
    }

    if (prod.es_combo && prod.opciones_combo && prod.opciones_combo.length > 0) {
      setComboActivo(prod);
      setPasoComboActual(0);
      setSeleccionesCombo({});
    } else {
      setCarritoActual((prev) => {
        const existe = prev.find((p) => p.id === prod.id && p.nombre === prod.nombre && !p.notaExtra && !p.saborMonster);
        if (existe) {
          return prev.map((p) => (p.id === prod.id && p.nombre === prod.nombre && !p.notaExtra && !p.saborMonster ? { ...p, cantidad: p.cantidad + 1 } : p));
        }
        return [...prev, { ...prod, cantidad: 1, idCarritoUnico: Date.now() + Math.random() }];
      });
    }
  };

  const confirmarVariedad = (variedad: SaborMonsterDef) => {
    if (!modalVariedad) return;
    const { prod, tipo } = modalVariedad;
    if (typeof variedad.stock_actual === 'number' && variedad.stock_actual <= 0) {
      mostrarAlerta(`Atención: "${variedad.nombre}" figura sin stock (${variedad.stock_actual}).`, 'aviso');
    }
    const nombreConVariedad =
      tipo === 'monster'
        ? `Monster (${variedad.nombre.replace(/^Monster\s+/i, '')})`
        : tipo === 'refresco'
        ? `Refresco (${variedad.nombre})`
        : tipo === 'zumo_batido'
        ? `Zumo / Batido (${variedad.nombre})`
        : `Combinado (${variedad.nombre})`;
    setCarritoActual((prev) => {
      const existe = prev.find((p) => p.id === prod.id && p.saborMonster === variedad.nombre && !p.notaExtra);
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [
        ...prev,
        {
          ...prod,
          nombre: nombreConVariedad,
          saborMonster: variedad.nombre,
          saborArticuloId: variedad.id,
          cantidad: 1,
          idCarritoUnico: Date.now() + Math.random()
        }
      ];
    });
    setModalVariedad(null);
  };

  const confirmarArticuloLibre = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalLibre) return;
    const nombreLimpio = modalLibre.nombre.trim();
    const precioNum = Number(String(modalLibre.precio).replace(',', '.'));
    const cantNum = Math.max(1, parseInt(modalLibre.cantidad || '1', 10) || 1);
    if (!nombreLimpio) {
      mostrarAlerta('Introduce un nombre para el artículo libre.', 'aviso');
      return;
    }
    if (!Number.isFinite(precioNum) || precioNum <= 0) {
      mostrarAlerta('Introduce un precio válido mayor que 0 €.', 'aviso');
      return;
    }
    const baseId = Date.now();
    setCarritoActual((prev) => [
      ...prev,
      {
        id: baseId,
        idCarritoUnico: baseId + Math.random(),
        nombre: nombreLimpio,
        precio: Number(precioNum.toFixed(2)),
        cantidad: cantNum,
        categoria: 'Libre',
        destino: modalLibre.destino,
        porcentaje_iva: 10,
        tipo_iva: 10,
        controla_stock: false,
        notaExtra: modalLibre.nota.trim() || undefined
      }
    ]);
    setModalLibre(null);
  };

  const confirmarPromocion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPromocion) return;
    const importeNum = Number(String(modalPromocion.importe).replace(',', '.'));
    if (!Number.isFinite(importeNum) || importeNum <= 0) {
      mostrarAlerta('Introduce un importe válido mayor que 0 € para la promoción.', 'aviso');
      return;
    }
    const importeRedondeado = redondearMoneda(importeNum);
    const motivoLimpio = modalPromocion.motivo.trim();
    const nombrePromo = motivoLimpio ? `🎁 Promoción (${motivoLimpio})` : '🎁 Promoción';
    const baseId = Date.now();
    const ivaDef = configFiscal?.iva_defecto === 21 ? 21 : 10;

    setCarritoActual((prev) => [
      ...prev,
      {
        id: baseId,
        idCarritoUnico: baseId + Math.random(),
        nombre: nombrePromo,
        precio: -importeRedondeado,
        cantidad: 1,
        categoria: 'Promoción',
        destino: 'barra',
        porcentaje_iva: ivaDef,
        tipo_iva: ivaDef,
        controla_stock: false
      }
    ]);
    setModalPromocion(null);
    mostrarAlerta(`Promoción de -${importeRedondeado.toFixed(2)} € añadida al pedido.`, 'exito');
  };

  const manejarEscaneoCodigoBarras = (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = busquedaCodigoBarras.trim();
    if (!codigo) return;

    const encontrado = productosCarta.find((p) => (p.codigo_barras || '').trim() === codigo);
    if (encontrado) {
      clickAgregarAlCarrito(encontrado);
      setBusquedaCodigoBarras('');
      mostrarAlerta(`Añadido por código: ${encontrado.nombre}`, 'exito');
    } else {
      mostrarAlerta(`No existe ningún artículo con el código de barras "${codigo}".`, 'aviso');
    }
  };

  const confirmarTostada = () => {
    if (!modalTostada) return;
    const { prod, tamano, tipo, extras, nota } = modalTostada;
    const precioBase = calcularPrecioBaseTostada(tamano, tipo, preciosTostadaCarta);
    const importeExtras = redondearMoneda(calcularImporteExtrasTostada(extras, tamano));
    const precioFinal = redondearMoneda(precioBase + importeExtras);
    const sufijoExtras = extras.length > 0 ? ` (+ ${extras.join(', ')})` : '';
    const nombreCompleto = `Tostada ${tamano} · ${tipo}${sufijoExtras}`;
    const notaLimpia = nota.trim() || undefined;

    setCarritoActual((prev) => {
      const existe = prev.find(
        (p) =>
          p.nombre === nombreCompleto &&
          Number(p.precio) === precioFinal &&
          (p.notaExtra || undefined) === notaLimpia
      );
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [
        ...prev,
        {
          ...prod,
          id: prod.id,
          idCarritoUnico: Date.now() + Math.random(),
          nombre: nombreCompleto,
          precio: precioFinal,
          categoria: prod.categoria || 'Desayunos y Cafés',
          destino: prod.destino === 'cocina' ? 'cocina' : 'barra',
          porcentaje_iva: 10,
          tipo_iva: 10,
          cantidad: 1,
          notaExtra: notaLimpia
        }
      ];
    });
    setModalTostada(null);
  };

  const obtenerPasosMenu = (tipo: 'Menú del Día' | 'Medio Menú'): PasoCombo[] => {
    const esMedio = tipo === 'Medio Menú';
    if (menuHoySemanal) {
      const dinamicas = construirOpcionesComboDesdeMenu(menuHoySemanal, esMedio, bebidasMenuCatalogo);
      if (dinamicas.length > 0) return dinamicas;
    }
    const prodRef = esMedio
      ? menuProductosInfo.medioMenu || menuProductosInfo.menuDia
      : menuProductosInfo.menuDia || menuProductosInfo.medioMenu;
    return Array.isArray(prodRef?.opciones_combo) ? prodRef.opciones_combo : [];
  };

  const obtenerPrecioMenu = (tipo: 'Menú del Día' | 'Medio Menú'): number => {
    const esMedio = tipo === 'Medio Menú';
    if (esMedio) {
      return Number(
        menuProductosInfo.medioMenu?.precio ??
          menuHoySemanal?.precio_medio_menu ??
          menuProductosInfo.menuDia?.precio ??
          0
      );
    }
    return Number(
      menuProductosInfo.menuDia?.precio ??
        menuHoySemanal?.precio_menu ??
        menuProductosInfo.medioMenu?.precio ??
        0
    );
  };

  const confirmarMenu = () => {
    if (!modalMenu) return;
    const pasos = obtenerPasosMenu(modalMenu.tipo);
    for (let i = 0; i < pasos.length; i++) {
      if (!modalMenu.selecciones[i]) {
        mostrarAlerta(`Selecciona una opción en "${pasos[i].titulo}".`, 'aviso');
        return;
      }
    }

    const esMedio = modalMenu.tipo === 'Medio Menú';
    const prodBase =
      (esMedio ? menuProductosInfo.medioMenu : menuProductosInfo.menuDia) ||
      menuProductosInfo.menuDia ||
      menuProductosInfo.medioMenu;
    const precioFinal = redondearMoneda(obtenerPrecioMenu(modalMenu.tipo));
    const notaLimpia = modalMenu.nota.trim() || undefined;
    const baseId = Date.now() + Math.floor(Math.random() * 1000);

    const resumenSelecciones = pasos
      .map((_, idx) => modalMenu.selecciones[idx]?.nombre)
      .filter(Boolean)
      .join(' · ');
    const nombrePadre = resumenSelecciones ? `${modalMenu.tipo} (${resumenSelecciones})` : modalMenu.tipo;

    const itemsNuevos: Array<Producto & { cantidad: number; idCarritoUnico: number }> = [
      {
        ...(prodBase || {
          id: baseId,
          nombre: modalMenu.tipo,
          precio: precioFinal,
          categoria: 'Menús/Combos',
          destino: 'cocina' as const,
          porcentaje_iva: 10,
          tipo_iva: 10
        }),
        nombre: nombrePadre,
        precio: precioFinal,
        categoria: prodBase?.categoria || 'Menús/Combos',
        destino: prodBase?.destino || 'cocina',
        porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
        tipo_iva: prodBase?.tipo_iva ?? 10,
        id: prodBase?.id ?? baseId,
        idCarritoUnico: baseId,
        cantidad: 1,
        notaExtra: notaLimpia
      }
    ];

    pasos.forEach((_, idx) => {
      const sel = modalMenu.selecciones[idx];
      if (sel) {
        itemsNuevos.push({
          id: baseId + idx + 1,
          idCarritoUnico: baseId + idx + 1,
          nombre: ` ├─ ${sel.nombre}`,
          precio: 0,
          categoria: prodBase?.categoria || 'Menús/Combos',
          destino: sel.destino,
          porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
          tipo_iva: prodBase?.tipo_iva ?? 10,
          cantidad: 1
        });
      }
    });

    setCarritoActual((prev) => [...prev, ...itemsNuevos]);
    setModalMenu(null);
  };

  const confirmarCombo = (seleccionesFinales: Record<number, OpcionCombo>) => {
    if (!comboActivo) return;

    const baseId = Date.now();
    const itemsNuevos: Array<Producto & { cantidad: number; idCarritoUnico: number }> = [];
    const resumenSelecciones = (comboActivo.opciones_combo || [])
      .map((_, idx) => seleccionesFinales[idx]?.nombre)
      .filter(Boolean)
      .join(' · ');
    const nombrePadre = resumenSelecciones
      ? `${comboActivo.nombre} (${resumenSelecciones})`
      : comboActivo.nombre;

    itemsNuevos.push({
      ...comboActivo,
      nombre: nombrePadre,
      id: comboActivo.id,
      idCarritoUnico: baseId,
      cantidad: 1
    });

    comboActivo.opciones_combo?.forEach((_, idx) => {
      const seleccion = seleccionesFinales[idx];
      if (seleccion) {
        itemsNuevos.push({
          id: baseId + idx + 1,
          idCarritoUnico: baseId + idx + 1,
          nombre: ` ├─ ${seleccion.nombre}`,
          precio: 0,
          categoria: comboActivo.categoria,
          destino: seleccion.destino,
          porcentaje_iva: comboActivo.porcentaje_iva ?? 10,
          tipo_iva: comboActivo.tipo_iva ?? 10,
          cantidad: 1
        });
      }
    });

    setCarritoActual((prev) => [...prev, ...itemsNuevos]);
    setComboActivo(null);
    setSeleccionesCombo({});
    setPasoComboActual(0);
  };

  const cambiarCantidadCarrito = (idCarritoUnico: number, delta: number) => {
    setCarritoActual((prev) =>
      prev
        .map((p) => {
          if (p.idCarritoUnico === idCarritoUnico) {
            const nuevaCant = p.cantidad + delta;
            return nuevaCant > 0 ? { ...p, cantidad: nuevaCant } : null;
          }
          return p;
        })
        .filter(Boolean) as Array<Producto & { cantidad: number; idCarritoUnico: number }>
    );
  };

  const agregarProductoPdaDirecto = (prod: PdaProducto) => {
    if (prod.controla_stock && Number(prod.stock_actual) <= 0) {
      mostrarAlerta(`Atención: "${prod.nombre}" figura con stock agotado (${prod.stock_actual}).`, 'aviso');
    }
    const prodNormalizado: Producto = {
      ...prod,
      destino: prod.destino === 'cocina' ? 'cocina' : 'barra'
    };
    setCarritoActual((prev) => {
      const existe = prev.find(
        (p) =>
          p.nombre === prodNormalizado.nombre &&
          Number(p.precio) === Number(prodNormalizado.precio) &&
          !p.notaExtra &&
          !p.saborMonster
      );
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [...prev, { ...prodNormalizado, cantidad: 1, idCarritoUnico: Date.now() + Math.random() }];
    });
  };

  const agregarVariedadPdaDirecta = (
    prodBase: PdaProducto,
    variedad: SaborMonsterDef,
    tipo: 'monster' | 'refresco' | 'zumo_batido' | 'combinado_refresco' | 'combinado_energetica',
    precioOverride?: number
  ) => {
    if (typeof variedad.stock_actual === 'number' && variedad.stock_actual <= 0) {
      mostrarAlerta(`Atención: "${variedad.nombre}" figura sin stock (${variedad.stock_actual}).`, 'aviso');
    }
    const nombreConVariedad =
      tipo === 'monster'
        ? `Monster (${variedad.nombre.replace(/^Monster\s+/i, '')})`
        : tipo === 'refresco'
        ? `Refresco (${variedad.nombre})`
        : tipo === 'zumo_batido'
        ? `Zumo / Batido (${variedad.nombre})`
        : `Combinado (${variedad.nombre})`;
    const precioFinal = precioOverride !== undefined ? precioOverride : Number(prodBase.precio || 0);
    setCarritoActual((prev) => {
      const existe = prev.find(
        (p) => p.id === prodBase.id && p.saborMonster === variedad.nombre && Number(p.precio) === precioFinal && !p.notaExtra
      );
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [
        ...prev,
        {
          ...prodBase,
          nombre: nombreConVariedad,
          precio: precioFinal,
          saborMonster: variedad.nombre,
          saborArticuloId: variedad.id,
          cantidad: 1,
          idCarritoUnico: Date.now() + Math.random()
        }
      ];
    });
  };

  const agregarTostadaPdaDirecta = ({
    tamano,
    tipo,
    extras,
    nota
  }: {
    tamano: 'Media' | 'Entera';
    tipo: string;
    extras: string[];
    nota?: string;
  }) => {
    const prodTostada = productosCarta.find((p) => esProductoTostada(p.nombre)) || {
      id: 'tostada-pda',
      nombre: 'Tostada',
      precio: preciosTostadaCarta.basicaMedia,
      categoria: 'Desayunos y Cafés',
      destino: 'barra' as const,
      porcentaje_iva: 10,
      tipo_iva: 10
    };
    const precioBase = calcularPrecioBaseTostada(tamano, tipo, preciosTostadaCarta);
    const importeExtras = redondearMoneda(calcularImporteExtrasTostada(extras, tamano));
    const precioFinal = redondearMoneda(precioBase + importeExtras);
    const sufijoExtras = extras.length > 0 ? ` (+ ${extras.join(', ')})` : '';
    const nombreCompleto = `Tostada ${tamano} · ${tipo}${sufijoExtras}`;
    const notaLimpia = nota?.trim() || undefined;

    setCarritoActual((prev) => {
      const existe = prev.find(
        (p) =>
          p.nombre === nombreCompleto &&
          Number(p.precio) === precioFinal &&
          (p.notaExtra || undefined) === notaLimpia
      );
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [
        ...prev,
        {
          ...prodTostada,
          id: prodTostada.id,
          idCarritoUnico: Date.now() + Math.random(),
          nombre: nombreCompleto,
          precio: precioFinal,
          categoria: prodTostada.categoria || 'Desayunos y Cafés',
          destino: prodTostada.destino === 'cocina' ? 'cocina' : 'barra',
          porcentaje_iva: 10,
          tipo_iva: 10,
          cantidad: 1,
          notaExtra: notaLimpia
        }
      ];
    });
  };

  const agregarArticuloLibrePda = ({
    nombre,
    precio,
    destino,
    cantidad,
    nota
  }: {
    nombre: string;
    precio: number;
    destino: 'barra' | 'cocina';
    cantidad: number;
    nota?: string;
  }) => {
    const baseId = Date.now();
    setCarritoActual((prev) => [
      ...prev,
      {
        id: baseId,
        idCarritoUnico: baseId + Math.random(),
        nombre,
        precio: redondearMoneda(precio),
        cantidad: Math.max(1, cantidad),
        categoria: 'Libre',
        destino,
        porcentaje_iva: 10,
        tipo_iva: 10,
        controla_stock: false,
        notaExtra: nota
      }
    ]);
    mostrarAlerta(`Añadido: ${nombre} (${precio.toFixed(2)} €)`, 'exito');
  };

  const agregarPromocionPda = (importe: number, motivo: string) => {
    const importeRedondeado = redondearMoneda(importe);
    const nombrePromo = motivo ? `🎁 Promoción (${motivo})` : '🎁 Promoción';
    const baseId = Date.now();
    const ivaDef = configFiscal?.iva_defecto === 21 ? 21 : 10;
    setCarritoActual((prev) => [
      ...prev,
      {
        id: baseId,
        idCarritoUnico: baseId + Math.random(),
        nombre: nombrePromo,
        precio: -importeRedondeado,
        cantidad: 1,
        categoria: 'Promoción',
        destino: 'barra',
        porcentaje_iva: ivaDef,
        tipo_iva: ivaDef,
        controla_stock: false
      }
    ]);
    mostrarAlerta(`Promoción de -${importeRedondeado.toFixed(2)} € añadida al pedido.`, 'exito');
  };

  const totalCarritoActual = redondearMoneda(
    carritoActual.reduce((acc, item) => acc + Number(item.precio) * item.cantidad, 0)
  );
  const desgloseMesaSeleccionada = calcularDesgloseMesa(
    getNombreMesa(mesaSeleccionada),
    cuentaMesaActual.concat(
      carritoActual.map((c) => ({
        producto_id: c.id,
        articulo_inventario_id: c.articulo_inventario_id,
        nombre: c.nombre,
        precio: Number(c.precio),
        cantidad: c.cantidad,
        destino: c.destino,
        porcentaje_iva: c.porcentaje_iva ?? c.tipo_iva,
        tipo_iva: c.porcentaje_iva ?? c.tipo_iva
      }))
    )
  );

  const enviarPedidoCamarero = async () => {
    if (carritoActual.length === 0 || !camareroActivo || enviando) return;
    setEnviando(true);

    const esDestinoCocina = (item: Producto) => esDestinoCocinaProducto(item);

    const itemsCocina = carritoActual.filter((i) => esDestinoCocina(i));
    const itemsBarra = carritoActual.filter((i) => !esDestinoCocina(i));
    const ticketNum = Math.floor(1000 + Math.random() * 9000).toString();
    const mesaDestinoFormat = getNombreMesa(mesaSeleccionada);

    const comandasInserts: any[] = [];
    if (itemsCocina.length > 0) {
      comandasInserts.push({
        ticket_number: ticketNum,
        mesa: mesaDestinoFormat,
        tipo_destino: 'cocina',
        estado: 'pendiente',
        pagado: false,
        camarero_nombre: camareroActivo.nombre,
        items: itemsCocina.map((i) => ({
          producto_id: i.id,
          articulo_inventario_id: i.articulo_inventario_id || null,
          sabor_articulo_id: i.saborArticuloId || null,
          nombre: i.nombre,
          precio: Number(i.precio),
          cantidad: i.cantidad,
          porcentaje_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
          tipo_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
          categoria: i.categoria || 'General',
          destino: esDestinoCocina(i) ? 'cocina' : 'barra',
          notas: i.notaExtra || '',
          comentarios: `Anotado por ${camareroActivo.nombre}` + (i.notaExtra ? ` | NOTA: ${i.notaExtra}` : ''),
          es_menu: esCategoriaMenuCocina(i.categoria, i.nombre)
        }))
      });
    }

    if (itemsBarra.length > 0) {
      comandasInserts.push({
        ticket_number: ticketNum,
        mesa: mesaDestinoFormat,
        tipo_destino: 'barra',
        estado: enviarBarraAKds ? 'pendiente' : 'servido',
        pagado: false,
        camarero_nombre: camareroActivo.nombre,
        items: itemsBarra.map((i) => ({
          producto_id: i.id,
          articulo_inventario_id: i.articulo_inventario_id || null,
          sabor_articulo_id: i.saborArticuloId || null,
          nombre: i.nombre,
          precio: Number(i.precio),
          cantidad: i.cantidad,
          porcentaje_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
          tipo_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
          categoria: i.categoria || 'General',
          destino: esDestinoCocina(i) ? 'cocina' : 'barra',
          listo: !enviarBarraAKds,
          entregado: !enviarBarraAKds,
          estado_cocina: enviarBarraAKds ? 'pendiente' : 'servido',
          notas: i.notaExtra || '',
          comentarios: `Anotado por ${camareroActivo.nombre}` + (i.notaExtra ? ` | NOTA: ${i.notaExtra}` : '')
        }))
      });
    }

    try {
      if (!navigator.onLine) {
        throw new Error('Sin conexión a internet (offline)');
      }

      const promesas = comandasInserts.map((payload) =>
        supabase.from('comandas_cocina').insert([payload])
      );

      const resultados = await Promise.all(promesas);
      const errorInsercion = resultados.find((r) => r.error)?.error;
      if (errorInsercion) throw errorInsercion;

      setCarritoActual([]);
      setEnviarBarraAKds(true);
      await cargarMesasAbiertas();
      mostrarAlerta('Comanda enviada a pantallas. Mesa en estado PRETICKET (puedes seguir editando antes de cobrar).', 'exito');
    } catch (err: any) {
      const itemsNormalizadosOffline: ItemPedido[] = carritoActual.map((i) => ({
        producto_id: i.id,
        articulo_inventario_id: i.articulo_inventario_id,
        nombre: i.nombre,
        precio: Number(i.precio),
        cantidad: i.cantidad,
        destino: esDestinoCocina(i) ? 'cocina' : 'barra',
        porcentaje_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
        tipo_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
        stock_descontado: false
      }));

      guardarEnColaLocalOffline({
        id_cola: `offline_cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        tipo_operacion: 'comanda',
        ticket_number: ticketNum,
        mesa: mesaDestinoFormat,
        fecha: new Date().toISOString(),
        vendedor: camareroActivo.nombre,
        items: itemsNormalizadosOffline,
        comandas_inserts: comandasInserts,
        descontar_stock: true
      });

      const itemsParaMesaLocal = itemsNormalizadosOffline.map((it) => ({
        ...it,
        stock_descontado: true
      }));

      setCuentaMesaActual((prev) => {
        const combinados = [...prev];
        itemsParaMesaLocal.forEach((nuevo) => {
          const existente = combinados.find(
            (x) => x.nombre === nuevo.nombre && Number(x.precio) === Number(nuevo.precio)
          );
          if (existente) {
            existente.cantidad += nuevo.cantidad;
          } else {
            combinados.push({ ...nuevo });
          }
        });
        return combinados;
      });

      setMesasAbiertas((prev) => {
        const existeMesa = prev.find((m) => m.mesa === mesaDestinoFormat);
        if (existeMesa) {
          return prev.map((m) => {
            if (m.mesa !== mesaDestinoFormat) return m;
            const nuevosItems = [...m.items];
            itemsParaMesaLocal.forEach((nuevo) => {
              const ex = nuevosItems.find(
                (x) => x.nombre === nuevo.nombre && Number(x.precio) === Number(nuevo.precio)
              );
              if (ex) {
                ex.cantidad += nuevo.cantidad;
              } else {
                nuevosItems.push({ ...nuevo });
              }
            });
            const nuevoTotal = redondearMoneda(
              nuevosItems.reduce((acc, item) => acc + Number(item.precio) * Number(item.cantidad), 0)
            );
            return { ...m, items: nuevosItems, total_ticket: nuevoTotal };
          });
        }
        const nuevoTotal = redondearMoneda(
          itemsParaMesaLocal.reduce((acc, item) => acc + Number(item.precio) * Number(item.cantidad), 0)
        );
        return [
          ...prev,
          {
            id: `offline_${ticketNum}`,
            mesa: mesaDestinoFormat,
            ticket_number: ticketNum,
            items: itemsParaMesaLocal,
            total_ticket: nuevoTotal,
            created_at: new Date().toISOString()
          }
        ];
      });

      setCarritoActual([]);
      setEnviarBarraAKds(true);
      if (!navigator.onLine || esErrorDeRed(err)) {
        mostrarAlerta('📦 Sin conexión: comanda guardada en cola local offline', 'aviso');
        console.warn('Comanda almacenada en cola local offline:', err);
      } else {
        const detalle = formatearErrorSupabase(err);
        console.error('❌ Error Supabase enviando comanda:', err);
        mostrarAlerta(`❌ Error Supabase: ${detalle}. Comanda guardada en cola offline para sincronizar.`, 'error');
      }
    } finally {
      setEnviando(false);
    }
  };

  const enviarPedido = enviarPedidoCamarero;

  const descontarStockPedidoOffline = async (
    itemsCarrito: Array<{
      id?: number | string;
      producto_id?: number | string;
      articulo_id?: string;
      articulo_inventario_id?: string;
      sabor_articulo_id?: string | number;
      saborArticuloId?: string | number;
      nombre: string;
      precio?: number;
      cantidad: number;
      stock_descontado?: boolean;
    }>
  ) => {
    try {
      const res = await descontarStockVenta(
        (itemsCarrito || []).map((it) => ({
          ...it,
          sabor_articulo_id: it.sabor_articulo_id ? String(it.sabor_articulo_id) : it.saborArticuloId ? String(it.saborArticuloId) : null
        })),
        {
          usuario: camareroActivo?.nombre || 'Camarero',
          origen: 'Mesa'
        }
      );
      if (!res.ok) {
        console.error('Errores al descontar inventario en Supabase:', res.errores);
        mostrarAlerta(`⚠️ Aviso de stock al cobrar: ${res.errores.join(' | ')}`, 'aviso');
      }
    } catch (invError: any) {
      console.error('Error al descontar inventario en Supabase:', invError);
      mostrarAlerta(`⚠️ Error al descontar stock en Supabase: ${invError?.message || 'Error desconocido'}`, 'aviso');
    }
  };

  const descontarInventarioSupabase = descontarStockPedidoOffline;

  const cobrarMesaLegal = async (
    mesaNombre: string,
    metodo: 'efectivo' | 'tarjeta' | 'bizum',
    itemsOverride?: ItemPedido[],
    comandasInsertsOffline?: any[],
    datosFiscales?: DatosFiscalesCliente
  ) => {
    if (cobrandoMesa || cobroEnCursoRef.current) return;

    if (cajaAtrasada) {
      mostrarAlerta('¡ATENCIÓN! Cierra primero la caja del día anterior antes de cobrar.', 'aviso');
      return;
    }

    if (!cajaHoy || cajaHoy.estado === 'cerrada') {
      mostrarAlerta('¡ATENCIÓN! Abre la caja de hoy primero en la pestaña Caja.', 'aviso');
      return;
    }

    const mesaObj = mesasAbiertas.find((m) => m.mesa === mesaNombre);
    const itemsACobrar = itemsOverride && itemsOverride.length > 0 ? itemsOverride : mesaObj?.items;
    if (!itemsACobrar || itemsACobrar.length === 0 || !camareroActivo) return;

    cobroEnCursoRef.current = true;
    setCobrandoMesa(mesaNombre);

    const desglose = calcularDesgloseMesa(mesaNombre, itemsACobrar);
    const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
    const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;

    const esFacturaCompleta = Boolean(datosFiscales && datosFiscales.nifCif && datosFiscales.razonSocial);
    const direccionCompleta = datosFiscales
      ? `${datosFiscales.direccion}${datosFiscales.codigoPostal ? ` (CP ${datosFiscales.codigoPostal})` : ''}`.trim()
      : null;

    let docEmitidoYaCreado = false;
    const idColaCobro = `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      if (!navigator.onLine) {
        throw new Error('Sin conexión a internet (offline)');
      }

      // Protección anti-duplicados 1: si es un cobro de mesa ya abierta (sin carrito nuevo), verificar que sigue pendiente en BD
      const esSoloMesaAbierta = !comandasInsertsOffline || comandasInsertsOffline.length === 0;
      if (esSoloMesaAbierta) {
        const { data: pendientesMesa, error: errCheckMesa } = await supabase
          .from('comandas_cocina')
          .select('id')
          .ilike('mesa', mesaNombre)
          .eq('pagado', false)
          .limit(1);
        if (!errCheckMesa && (!pendientesMesa || pendientesMesa.length === 0)) {
          mostrarAlerta(`La mesa ${mesaNombre} ya había sido cobrada.`, 'aviso');
          setCarritoActual([]);
          if (getNombreMesa(mesaSeleccionada) === mesaNombre) setCuentaMesaActual([]);
          setMesasAbiertas((prev) => prev.filter((m) => !mesaCoincide(m.mesa, mesaNombre)));
          await cargarMesasAbiertas();
          return;
        }
      }

      // Protección anti-duplicados 2: evitar emitir dos tickets idénticos en la misma mesa en < 25s
      const hace25s = new Date(Date.now() - 25000).toISOString();
      const { data: recientes } = await supabase
        .from('facturas_tickets')
        .select('id, numero_completo, total_final, lineas')
        .ilike('mesa', mesaNombre)
        .gte('fecha_expedicion', hace25s)
        .order('fecha_expedicion', { ascending: false })
        .limit(3);

      const duplicadoReciente = (recientes || []).find(
        (r: any) =>
          Math.abs(Number(r.total_final || 0) - desglose.totalFinal) < 0.01 &&
          Array.isArray(r.lineas) &&
          r.lineas.length === desglose.lineasCalculadas.length
      );
      if (duplicadoReciente) {
        mostrarAlerta(
          `Cobro duplicado evitado: ${mesaNombre} ya tiene el ticket ${duplicadoReciente.numero_completo} emitido hace unos segundos.`,
          'aviso'
        );
        await cargarMesasAbiertas();
        return;
      }

      const { data: docEmitido, error: rpcError } = await emitirDocumentoFiscalConRespaldo(
        {
          p_serie: esFacturaCompleta ? 'F' : 'T',
          p_tipo_documento: esFacturaCompleta ? 'NOMINATIVA' : 'SIMPLIFICADA',
          p_mesa: mesaNombre,
          p_vendedor: camareroActivo.nombre,
          p_metodo_pago: metodo === 'efectivo' ? 'efectivo' : 'tarjeta',
          p_importe_efectivo: metodo === 'efectivo' ? desglose.totalFinal : 0,
          p_importe_tarjeta: metodo !== 'efectivo' ? desglose.totalFinal : 0,
          p_subtotal_bruto: desglose.subtotalBruto,
          p_descuento_general_porc: desglose.dtoGeneralPorc,
          p_descuento_total_imp: desglose.descuentoTotalImporte,
          p_autorizado_por: autorizadorDescuentoMesa[mesaNombre] || null,
          p_tipo_iva: cfg.iva_defecto || 10,
          p_total_final: desglose.totalFinal,
          p_lineas: desglose.lineasCalculadas,
          p_cliente_nombre: esFacturaCompleta ? datosFiscales!.razonSocial.trim() : null,
          p_cliente_nif: esFacturaCompleta ? datosFiscales!.nifCif.trim().toUpperCase() : null,
          p_cliente_direccion: esFacturaCompleta ? direccionCompleta : null
        },
        {
          idempotencyKey: `cola:${idColaCobro}`,
          staffPin: staffPinFidelidad || undefined,
          staffId: camareroActivo.id
        }
      );

      if (rpcError) throw rpcError;
      if (docEmitido) {
        docEmitidoYaCreado = true;
      }

      await supabase
        .from('comandas_cocina')
        .update({
          pagado: true,
          metodo_pago: metodo,
          camarero_nombre: camareroActivo.nombre,
          total_ticket: desglose.totalFinal,
          factura_fiscal_id: docEmitido.id,
          numero_factura_legal: docEmitido.numero_completo,
          descuento_aplicado: desglose.descuentoTotalImporte
        })
        .ilike('mesa', mesaNombre)
        .eq('pagado', false);

      const deltaEfectivo = metodo === 'efectivo' ? desglose.totalFinal : 0;
      const deltaTarjeta = metodo !== 'efectivo' ? desglose.totalFinal : 0;
      await actualizarCajaDiariaAtomica(cajaHoy.id, deltaEfectivo, deltaTarjeta);

      if (docEmitido) {
        imprimirDocumentoFiscalHTML({
          ...docEmitido,
          metodo_pago: metodo,
          ...(esFacturaCompleta
            ? {
                serie: 'F',
                tipo_documento: 'NOMINATIVA',
                cliente_nombre_razon: datosFiscales!.razonSocial.trim(),
                cliente_nif: datosFiscales!.nifCif.trim().toUpperCase(),
                cliente_direccion: direccionCompleta
              }
            : {})
        }, cfg);
      }

      await descontarInventarioSupabase(itemsACobrar);
      setCobrandoMesa(null);

      setCarritoActual([]);
      if (getNombreMesa(mesaSeleccionada) === mesaNombre) {
        setCuentaMesaActual([]);
      }

      // Liberar instantáneamente la mesa en el plano visual
      setMesasAbiertas((prev) => prev.filter((m) => !mesaCoincide(m.mesa, mesaNombre)));

      setDescuentoGeneralMesa((prev) => {
        const copia = { ...prev };
        delete copia[mesaNombre];
        return copia;
      });

      mostrarAlerta(
        esFacturaCompleta
          ? `¡Factura Nominativa ${docEmitido.numero_completo} emitida a ${datosFiscales!.razonSocial} (${desglose.totalFinal.toFixed(2)} €)!`
          : `¡Ticket Legal ${docEmitido.numero_completo} emitido y cobrado (${desglose.totalFinal.toFixed(2)} €)!`,
        'exito'
      );

      await Promise.all([cargarMesasAbiertas(), cargarCaja(), cargarProductosCarta()]);
    } catch (err: any) {
      if (docEmitidoYaCreado) {
        // El ticket legal ya se emitió en Supabase; no encolar en offline para no duplicar la venta
        console.warn('Ticket emitido pero falló un paso posterior de refresco:', err);
        setCarritoActual([]);
        if (getNombreMesa(mesaSeleccionada) === mesaNombre) {
          setCuentaMesaActual([]);
        }
        setMesasAbiertas((prev) => prev.filter((m) => !mesaCoincide(m.mesa, mesaNombre)));
        mostrarAlerta('Ticket emitido correctamente, pero falló la actualización visual por red. Revisa mesas abiertas.', 'aviso');
        return;
      }

      const pedidoOffline = {
        id_cola: idColaCobro,
        tipo_operacion: 'cobro',
        mesa: mesaNombre,
        fecha: new Date().toISOString(),
        metodo,
        vendedor: camareroActivo.nombre,
        empleado_id: camareroActivo.id,
        caja_id: cajaHoy.id,
        autorizado_por: autorizadorDescuentoMesa[mesaNombre] || null,
        tipo_iva: cfgFallback.iva_defecto || 10,
        items: itemsACobrar,
        comandas_inserts: comandasInsertsOffline || [],
        totales: {
          subtotalBruto: desglose.subtotalBruto,
          dtoGeneralPorc: desglose.dtoGeneralPorc,
          descuentoTotalImporte: desglose.descuentoTotalImporte,
          base_imponible_10: desglose.base_imponible_10,
          iva_10: desglose.iva_10,
          base_imponible_21: desglose.base_imponible_21,
          iva_21: desglose.iva_21,
          baseImponibleTotal: desglose.baseImponibleTotal,
          cuotaIvaTotal: desglose.cuotaIvaTotal,
          totalFinal: desglose.totalFinal,
          importeEfectivo: metodo === 'efectivo' ? desglose.totalFinal : 0,
          importeTarjeta: metodo !== 'efectivo' ? desglose.totalFinal : 0
        },
        lineas: desglose.lineasCalculadas
      };

      guardarEnColaLocalOffline(pedidoOffline);

      // Limpiar carrito y cerrar la mesa visualmente sin bloquear el TPV
      setCarritoActual([]);
      if (getNombreMesa(mesaSeleccionada) === mesaNombre) {
        setCuentaMesaActual([]);
      }
      setMesasAbiertas((prev) => prev.filter((m) => !mesaCoincide(m.mesa, mesaNombre)));
      setDescuentoGeneralMesa((prev) => {
        const copia = { ...prev };
        delete copia[mesaNombre];
        return copia;
      });

      if (!navigator.onLine || esErrorDeRed(err)) {
        mostrarAlerta('📦 Sin conexión: pedido guardado en cola local offline', 'aviso');
        console.warn('Venta almacenada en cola offline:', err);
      } else if (esErrorSesionOPermisos(err)) {
        console.error('❌ Error de permisos/sesión en cobro:', err);
        mostrarAlerta('Sesión TPV requerida o sin permisos al cobrar. Guardado en cola offline.', 'error', {
          accionEtiqueta: 'Iniciar sesión TPV',
          onAccion: abrirModalLoginTpv
        });
      } else {
        const detalle = formatearErrorSupabase(err);
        console.error('❌ Error Supabase en cobro (emitir_documento_fiscal):', err);
        mostrarAlerta(`❌ Error Supabase: ${detalle}. Guardado en cola offline para sincronizar.`, 'error');
      }
    } finally {
      cobroEnCursoRef.current = false;
      setCobrandoMesa(null);
    }
  };

  const enviarYCobrarExpress = async (
    metodo: 'efectivo' | 'tarjeta' | 'bizum',
    datosFiscales?: DatosFiscalesCliente
  ) => {
    if (!camareroActivo || enviando || cobrandoMesa !== null || cobroEnCursoRef.current) return;
    if (cuentaMesaActual.length === 0 && carritoActual.length === 0) return;

    if (cajaAtrasada) {
      mostrarAlerta('¡ATENCIÓN! Cierra primero la caja del día anterior antes de cobrar.', 'aviso');
      return;
    }

    if (!cajaHoy || cajaHoy.estado === 'cerrada') {
      mostrarAlerta('¡ATENCIÓN! Abre la caja de hoy primero en la pestaña Caja.', 'aviso');
      return;
    }

    const mesaDestinoFormat = getNombreMesa(mesaSeleccionada);
    const itemsCarritoNormalizados: ItemPedido[] = carritoActual.map((c) => ({
      producto_id: c.id,
      articulo_inventario_id: c.articulo_inventario_id,
      sabor_articulo_id: c.saborArticuloId,
      nombre: c.nombre,
      precio: Number(c.precio),
      cantidad: c.cantidad,
      destino: c.destino,
      porcentaje_iva: c.porcentaje_iva ?? c.tipo_iva,
      tipo_iva: c.porcentaje_iva ?? c.tipo_iva,
      stock_descontado: false
    }));

    // Combinar cuenta acumulada previa con el carrito actual para el cobro 1-Tap
    const itemsCombinados: ItemPedido[] = [];
    cuentaMesaActual.concat(itemsCarritoNormalizados).forEach((it) => {
      const stockYaDesc = Boolean(it.stock_descontado);
      const saborId = it.sabor_articulo_id || undefined;
      const existente = itemsCombinados.find(
        (x) =>
          x.nombre === it.nombre &&
          Number(x.precio) === Number(it.precio) &&
          Boolean(x.stock_descontado) === stockYaDesc &&
          (x.sabor_articulo_id || undefined) === saborId
      );
      if (existente) {
        existente.cantidad += Number(it.cantidad) || 1;
      } else {
        itemsCombinados.push({ ...it, stock_descontado: stockYaDesc });
      }
    });

    const esDestinoCocina = (item: Producto) => esDestinoCocinaProducto(item);

    let comandasInsertsPendientes: any[] = [];
    if (carritoActual.length > 0) {
      const itemsCocina = carritoActual.filter((i) => esDestinoCocina(i));
      const itemsBarra = carritoActual.filter((i) => !esDestinoCocina(i));
      const ticketNum = Math.floor(1000 + Math.random() * 9000).toString();

      if (itemsCocina.length > 0) {
        comandasInsertsPendientes.push({
          ticket_number: ticketNum,
          mesa: mesaDestinoFormat,
          tipo_destino: 'cocina',
          estado: 'pendiente',
          pagado: false,
          camarero_nombre: camareroActivo.nombre,
          items: itemsCocina.map((i) => ({
            producto_id: i.id,
            articulo_inventario_id: i.articulo_inventario_id || null,
            sabor_articulo_id: i.saborArticuloId || null,
            nombre: i.nombre,
            precio: Number(i.precio),
            cantidad: i.cantidad,
            porcentaje_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
            tipo_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
            categoria: i.categoria || 'General',
            destino: 'cocina',
            notas: i.notaExtra || '',
            comentarios:
              `Anotado por ${camareroActivo.nombre}` + (i.notaExtra ? ` | NOTA: ${i.notaExtra}` : ''),
            es_menu: esCategoriaMenuCocina(i.categoria, i.nombre)
          }))
        });
      }

      if (itemsBarra.length > 0) {
        comandasInsertsPendientes.push({
          ticket_number: ticketNum,
          mesa: mesaDestinoFormat,
          tipo_destino: 'barra',
          estado: 'pendiente',
          pagado: false,
          camarero_nombre: camareroActivo.nombre,
          items: itemsBarra.map((i) => ({
            producto_id: i.id,
            articulo_inventario_id: i.articulo_inventario_id || null,
            sabor_articulo_id: i.saborArticuloId || null,
            nombre: i.nombre,
            precio: Number(i.precio),
            cantidad: i.cantidad,
            porcentaje_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
            tipo_iva: Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10,
            categoria: i.categoria || 'General',
            destino: esDestinoCocina(i) ? 'cocina' : 'barra',
            notas: i.notaExtra || '',
            comentarios:
              `Anotado por ${camareroActivo.nombre}` + (i.notaExtra ? ` | NOTA: ${i.notaExtra}` : '')
          }))
        });
      }
    }

    if (comandasInsertsPendientes.length > 0 && navigator.onLine) {
      setEnviando(true);
      try {
        const promesas = comandasInsertsPendientes.map((payload) =>
          supabase.from('comandas_cocina').insert([payload])
        );
        const resultados = await Promise.all(promesas);
        const huboError = resultados.some((r) => Boolean(r.error));
        if (!huboError) {
          comandasInsertsPendientes = [];
        }
      } catch (err) {
        console.warn('Aviso al registrar comanda previa al cobro express:', err);
      } finally {
        setEnviando(false);
      }
    }

    await cobrarMesaLegal(mesaDestinoFormat, metodo, itemsCombinados, comandasInsertsPendientes, datosFiscales);
  };

  const ejecutarCobroMesaModal = async (
    metodo: 'efectivo' | 'tarjeta' | 'bizum',
    datosFiscales?: DatosFiscalesCliente
  ) => {
    if (!modalCobroMesa || cobrandoMesa !== null || cobroEnCursoRef.current) return;
    const { mesaNombre, esExpressConCarrito } = modalCobroMesa;

    if (esExpressConCarrito || (mesaCoincide(mesaSeleccionada, mesaNombre) && carritoActual.length > 0)) {
      await enviarYCobrarExpress(metodo, datosFiscales);
    } else {
      await cobrarMesaLegal(mesaNombre, metodo, modalCobroMesa.items, undefined, datosFiscales);
    }
    setModalCobroMesa(null);
  };

  const confirmarFacturaRectificativa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRectificativa || !camareroActivo || modalRectificativa.procesando) return;

    if (!modalRectificativa.motivo.trim()) {
      mostrarAlerta('Debes indicar obligatoriamente el motivo de la rectificación/devolución.', 'aviso');
      return;
    }

    const nombreAdmin = await verificarAutorizacionAdmin(modalRectificativa.pinAdmin);
    if (!nombreAdmin) {
      mostrarAlerta('Se requiere autorización por PIN de un Administrador para anular/rectificar un ticket.', 'error');
      return;
    }

    setModalRectificativa({ ...modalRectificativa, procesando: true });

    try {
      const orig = modalRectificativa.factura;
      const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
      const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;
      const importeNegativo = redondearMoneda(-Math.abs(Number(orig.total_final)));
      const brutoNegativo = redondearMoneda(-Math.abs(Number(orig.subtotal_bruto)));

      const lineasNegativas: LineaTicketFiscal[] = (orig.lineas || []).map((l: any) => ({
        ...l,
        cantidad: -Math.abs(Number(l.cantidad)),
        subtotal_linea: redondearMoneda(-Math.abs(Number(l.subtotal_linea))),
        porcentaje_iva: Number(l.porcentaje_iva ?? l.tipo_iva ?? orig.tipo_iva_aplicado ?? 10) === 21 ? 21 : 10,
        tipo_iva: Number(l.porcentaje_iva ?? l.tipo_iva ?? orig.tipo_iva_aplicado ?? 10) === 21 ? 21 : 10
      }));

      const esEfectivoOrig = String(orig.metodo_pago || '').toLowerCase() === 'efectivo';
      const { data: docRect, error: rpcError } = await emitirDocumentoFiscalConRespaldo(
        {
          p_serie: 'R',
          p_tipo_documento: 'RECTIFICATIVA',
          p_mesa: orig.mesa,
          p_vendedor: camareroActivo.nombre,
          p_metodo_pago: esEfectivoOrig ? 'efectivo' : 'tarjeta',
          p_importe_efectivo: esEfectivoOrig ? importeNegativo : 0,
          p_importe_tarjeta: !esEfectivoOrig ? importeNegativo : 0,
          p_subtotal_bruto: brutoNegativo,
          p_descuento_general_porc: orig.descuento_general_porcentaje || 0,
          p_descuento_total_imp: redondearMoneda(-Math.abs(Number(orig.descuento_total_importe || 0))),
          p_autorizado_por: nombreAdmin,
          p_tipo_iva: orig.tipo_iva_aplicado || cfg.iva_defecto || 10,
          p_total_final: importeNegativo,
          p_lineas: lineasNegativas,
          p_ticket_origen_id: orig.id,
          p_ticket_origen_numero: orig.numero_completo,
          p_motivo_rectificacion: modalRectificativa.motivo.trim()
        },
        {
          idempotencyKey: `rect:${orig.id}`,
          staffPin: staffPinFidelidad || undefined,
          staffId: camareroActivo.id
        }
      );

      if (rpcError) throw rpcError;

      // Devolver stock al inventario de forma secuencial
      for (const l of orig.lineas || []) {
        const cantDevuelta = Math.abs(Number(l.cantidad || 0));
        if (cantDevuelta <= 0 || String(l.nombre || '').includes('├─')) continue;
        const prodMatch = productosCarta.find(
          (p) =>
            (l.articulo_id && p.articulo_inventario_id === l.articulo_id) ||
            p.nombre.trim().toLowerCase() === String(l.nombre || '').trim().toLowerCase()
        );
        if (prodMatch) {
          const { data: prodDB } = await supabase
            .from('productos_carta')
            .select('id, stock_actual, articulo_inventario_id')
            .eq('id', prodMatch.id)
            .maybeSingle();
          if (prodDB) {
            const nuevoStock = Number(prodDB.stock_actual ?? 0) + cantDevuelta;
            await supabase.from('productos_carta').update({ stock_actual: nuevoStock }).eq('id', prodDB.id);
            const artId = l.articulo_id || prodDB.articulo_inventario_id;
            if (artId) {
              await supabase.from('articulos_cafeteria').update({ stock_actual: nuevoStock }).eq('id', artId);
            }
          }
        }
      }

      if (cajaHoy && cajaHoy.estado === 'abierta') {
        const deltaEfRect = esEfectivoOrig ? importeNegativo : 0;
        const deltaTarRect = !esEfectivoOrig ? importeNegativo : 0;
        await actualizarCajaDiariaAtomica(cajaHoy.id, deltaEfRect, deltaTarRect);
      }

      setModalRectificativa(null);
      if (docRect) {
        imprimirDocumentoFiscalHTML(docRect, cfg);
      }

      mostrarAlerta(`Factura Rectificativa ${docRect.numero_completo} emitida e impresa.`, 'exito');
      await Promise.all([cargarCaja(), cargarProductosCarta()]);
    } catch (err: any) {
      mostrarAlerta('Error al emitir factura rectificativa: ' + err.message, 'error');
      setModalRectificativa((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const confirmarFacturaNominativa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFacturaNominativa || !camareroActivo || modalFacturaNominativa.procesando) return;

    if (!modalFacturaNominativa.razonSocial.trim() || !modalFacturaNominativa.nifCif.trim()) {
      mostrarAlerta('Nombre/Razón Social y NIF/CIF del cliente son obligatorios por ley.', 'aviso');
      return;
    }

    setModalFacturaNominativa({ ...modalFacturaNominativa, procesando: true });

    try {
      const orig = modalFacturaNominativa.factura;
      const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
      const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;

      const esEfectivoOrig = String(orig.metodo_pago || '').toLowerCase() === 'efectivo';
      const { data: docNom, error: rpcError } = await emitirDocumentoFiscalConRespaldo(
        {
          p_serie: 'F',
          p_tipo_documento: 'NOMINATIVA',
          p_mesa: orig.mesa,
          p_vendedor: camareroActivo.nombre,
          p_metodo_pago: esEfectivoOrig ? 'efectivo' : 'tarjeta',
          p_importe_efectivo: orig.importe_efectivo,
          p_importe_tarjeta: orig.importe_tarjeta,
          p_subtotal_bruto: orig.subtotal_bruto,
          p_descuento_general_porc: orig.descuento_general_porcentaje || 0,
          p_descuento_total_imp: orig.descuento_total_importe || 0,
          p_autorizado_por: orig.autorizado_por || camareroActivo.nombre,
          p_tipo_iva: orig.tipo_iva_aplicado || cfg.iva_defecto || 10,
          p_total_final: orig.total_final,
          p_lineas: orig.lineas,
          p_ticket_origen_id: orig.id,
          p_ticket_origen_numero: orig.numero_completo,
          p_motivo_rectificacion: null,
          p_cliente_nombre: modalFacturaNominativa.razonSocial.trim(),
          p_cliente_nif: modalFacturaNominativa.nifCif.trim().toUpperCase(),
          p_cliente_direccion: modalFacturaNominativa.direccion.trim()
        },
        {
          idempotencyKey: `nom:${orig.id}`,
          staffPin: staffPinFidelidad || undefined,
          staffId: camareroActivo.id
        }
      );

      if (rpcError) throw rpcError;

      const emailContacto = modalFacturaNominativa.email?.trim() || null;
      if (emailContacto && docNom?.id) {
        await supabase
          .from('facturas_tickets')
          .update({ cliente_email: emailContacto })
          .eq('id', docNom.id);
      }

      setModalFacturaNominativa(null);
      if (docNom) {
        imprimirDocumentoFiscalHTML({ ...docNom, cliente_email: emailContacto }, cfg);
      }

      setFacturasHoy((prev) => [
        { ...docNom, cliente_email: emailContacto },
        ...prev.map((f) =>
          f.id === orig.id
            ? {
                ...f,
                estado_fiscal: 'CANJEADO_FACTURA',
                factura_asociada_id: docNom.id,
                factura_asociada_numero: docNom.numero_completo
              }
            : f
        )
      ]);

      // Guardar en el historial de clientes frecuentes
      try {
        const raw = localStorage.getItem('nexus_clientes_fiscales');
        const lista: DatosFiscalesCliente[] = raw ? JSON.parse(raw) : [];
        const nif = modalFacturaNominativa.nifCif.trim().toUpperCase();
        const filtrada = lista.filter((c) => c.nifCif.toUpperCase() !== nif);
        filtrada.unshift({
          nifCif: nif,
          razonSocial: modalFacturaNominativa.razonSocial.trim(),
          direccion: modalFacturaNominativa.direccion.trim()
        });
        localStorage.setItem('nexus_clientes_fiscales', JSON.stringify(filtrada.slice(0, 50)));
      } catch (e) {
        console.error('Error guardando cliente en localStorage:', e);
      }

      mostrarAlerta(`Factura Nominativa ${docNom.numero_completo} generada e impresa correctamente.`, 'exito');
      await cargarCaja();
    } catch (err: any) {
      mostrarAlerta('Error al generar factura nominativa: ' + err.message, 'error');
      setModalFacturaNominativa((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const imprimirPreTicketCuenta = async (mesaOverride?: string, itemsOverride?: ItemPedido[]) => {
    const mesaObjetivo = mesaOverride || getNombreMesa(mesaSeleccionada);
    const desgloseObjetivo =
      mesaOverride && itemsOverride
        ? calcularDesgloseMesa(mesaOverride, itemsOverride)
        : desgloseMesaSeleccionada;

    if (desgloseObjetivo.lineasCalculadas.length === 0 || imprimiendoPreTicket) {
      if (desgloseObjetivo.lineasCalculadas.length === 0) {
        mostrarAlerta('La mesa está vacía, no hay cuenta para imprimir.', 'aviso');
      }
      return;
    }
    setImprimiendoPreTicket(true);
    try {
      const cfgFallback = configFiscal || { razon_social: 'NEXUS CORDOBA S.L.', nombre_comercial: 'Café Bar Nexus', nif_cif: 'B93887990', direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba', telefono: '', iva_defecto: 10, pin_administrador: '1234' };
      const cfg = configFiscal || (navigator.onLine ? await obtenerConfiguracionFiscal().catch(() => cfgFallback) : cfgFallback) || cfgFallback;
      const ivaPorc = cfg.iva_defecto || 10;

      imprimirDocumentoFiscalHTML(
        {
          serie: 'PROFORMA',
          tipo_documento: 'PRE-TICKET / CUENTA MESA (NO VÁLIDO COMO TICKET DEFINITIVO)',
          numero_completo: `PRETICKET-${mesaObjetivo.replace(/\s+/g, '-')}`,
          fecha_expedicion: new Date().toISOString(),
          mesa: mesaObjetivo,
          vendedor_nombre: camareroActivo?.nombre || 'Camarero',
          metodo_pago: 'PENDIENTE',
          subtotal_bruto: desgloseObjetivo.subtotalBruto,
          descuento_general_porcentaje: desgloseObjetivo.dtoGeneralPorc,
          descuento_total_importe: desgloseObjetivo.descuentoTotalImporte,
          base_imponible_10: desgloseObjetivo.base_imponible_10,
          iva_10: desgloseObjetivo.iva_10,
          base_imponible_21: desgloseObjetivo.base_imponible_21,
          iva_21: desgloseObjetivo.iva_21,
          base_imponible: desgloseObjetivo.baseImponibleTotal,
          cuota_iva: desgloseObjetivo.cuotaIvaTotal,
          tipo_iva_aplicado: ivaPorc,
          total_final: desgloseObjetivo.totalFinal,
          lineas: desgloseObjetivo.lineasCalculadas,
          hash_actual: 'PENDIENTE_DE_COBRO_DEFINITIVO'
        },
        cfg,
        () => setImprimiendoPreTicket(false)
      );
    } catch (err) {
      console.error(err);
      setImprimiendoPreTicket(false);
    } finally {
      setImprimiendoPreTicket(false);
    }
  };

  const abrirModalAperturaCaja = () => {
    const actual = parseFloat(remanenteAperturaInput);
    if (isNaN(actual) || actual < 0) {
      setRemanenteAperturaInput('50.00');
    }
    setShowModalApertura(true);
  };

  const confirmarAperturaCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (procesandoApertura) return;
    const remanenteNum = parseFloat(remanenteAperturaInput);
    if (isNaN(remanenteNum) || remanenteNum < 0) {
      mostrarAlerta('Por favor, introduce un fondo de caja inicial válido.', 'error');
      return;
    }

    setProcesandoApertura(true);
    try {
      // Caja única compartida ("misma bolsa"): si ya hay una caja abierta en otro terminal/empleado, conectarse a ella
      const cajaYaAbierta = await obtenerCajaAbiertaUnica();
      if (cajaYaAbierta) {
        setShowModalApertura(false);
        setCajaHoy(cajaYaAbierta as CajaDiaria);
        mostrarAlerta(
          `Ya existe una caja abierta activa (#${cajaYaAbierta.id} · fondo ${Number(cajaYaAbierta.remanente_apertura || 0).toFixed(2)} €). Conectado a la caja compartida.`,
          'aviso'
        );
        await cargarCaja();
        return;
      }

      const fechaHoy = new Date().toISOString().split('T')[0];
      const remanente_apertura = redondearMoneda(remanenteNum);

      const { data: nuevaCaja, error } = await supabase
        .from('caja_diaria')
        .insert([
          {
            fecha: fechaHoy,
            estado: 'abierta',
            remanente_apertura,
            total_efectivo: 0.00,
            total_tarjeta: 0.00,
            efectivo_real: 0.00,
            descuadre: 0.00
          }
        ])
        .select()
        .single();

      if (error) throw error;

      setShowModalApertura(false);
      setCajaHoy(nuevaCaja as CajaDiaria);
      mostrarAlerta(`¡Caja / Turno abierto con éxito! Fondo inicial: ${remanente_apertura.toFixed(2)} €.`, 'exito');
      await cargarCaja();
    } catch (err: any) {
      mostrarAlerta('Error al abrir la caja: ' + err.message, 'error');
    } finally {
      setProcesandoApertura(false);
    }
  };

  const abrirModalCierreCaja = async () => {
    if (cargandoCierreCaja || procesandoArqueo) return;
    setCargandoCierreCaja(true);
    try {
      const { data, error } = await supabase
        .from('caja_diaria')
        .select('*')
        .eq('estado', 'abierta')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        mostrarAlerta('No hay ninguna caja abierta actualmente en el sistema.', 'aviso');
        return;
      }

      const {
        id,
        remanente_apertura,
        total_efectivo,
        total_tarjeta,
        entradas_manuales,
        salidas_manuales,
        cambios_metodos
      } = data;
      setEfectivoRealInput('');
      setDatosArqueoCaja({
        id,
        fecha: data.fecha,
        remanente_apertura: redondearMoneda(Number(remanente_apertura || 0)),
        total_efectivo: redondearMoneda(Number(total_efectivo || 0)),
        total_tarjeta: redondearMoneda(Number(total_tarjeta || 0)),
        entradas_manuales: redondearMoneda(Number(entradas_manuales || 0)),
        salidas_manuales: redondearMoneda(Number(salidas_manuales || 0)),
        cambios_metodos: redondearMoneda(Number(cambios_metodos || 0))
      });
      setShowModalArqueo(true);
    } catch (err: any) {
      mostrarAlerta('Error al obtener el estado actual de la caja: ' + err.message, 'error');
    } finally {
      setCargandoCierreCaja(false);
    }
  };

  const confirmarCierreCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!datosArqueoCaja || procesandoArqueo) return;

    const efectivo_real = redondearMoneda(parseFloat(efectivoRealInput));
    if (isNaN(efectivo_real) || efectivo_real < 0) {
      mostrarAlerta('Por favor, introduce el dinero físico contado en el cajón.', 'error');
      return;
    }

    setProcesandoArqueo(true);

    try {
      const {
        id,
        remanente_apertura,
        total_efectivo,
        total_tarjeta,
        entradas_manuales = 0,
        salidas_manuales = 0,
        cambios_metodos = 0
      } = datosArqueoCaja;
      const efectivoEsperado = redondearMoneda(
        remanente_apertura + total_efectivo + entradas_manuales + cambios_metodos - salidas_manuales
      );
      const descuadre = redondearMoneda(efectivo_real - efectivoEsperado);
      const remanente_cierre = redondearMoneda(remanente_apertura);
      const efectivo_retirado = redondearMoneda(efectivo_real - remanente_cierre);

      const { error: updateError } = await supabase
        .from('caja_diaria')
        .update({
          estado: 'cerrada',
          efectivo_real,
          descuadre,
          remanente_cierre,
          efectivo_retirado
        })
        .eq('id', id);

      if (updateError) throw updateError;

      if (camareroActivo) {
        try {
          await supabase.from('cierres_caja').insert([
            {
              usuario_nombre: camareroActivo.nombre,
              fondo_inicial: remanente_apertura,
              ventas_efectivo_sistema: total_efectivo,
              ventas_tarjeta_sistema: total_tarjeta,
              efectivo_esperado_caja: efectivoEsperado,
              efectivo_contado_trabajador: efectivo_real,
              tarjeta_contada_trabajador: total_tarjeta,
              descuadre_efectivo: descuadre,
              descuadre_tarjeta: 0,
              observaciones: `Cierre de Caja - Arqueo Ciego (${datosArqueoCaja.fecha || new Date().toISOString().split('T')[0]})`
            }
          ]);
        } catch (histErr) {
          console.warn('No se pudo registrar histórico en cierres_caja:', histErr);
        }
      }

      setShowModalArqueo(false);
      setDatosArqueoCaja(null);
      setEfectivoRealInput('');

      // Actualizar estado local de React inmediatamente para reflejar que el turno actual ha finalizado
      setCajaHoy((prev) =>
        prev && prev.id === id
          ? {
              ...prev,
              efectivo_real,
              descuadre,
              remanente_cierre,
              efectivo_retirado,
              estado: 'cerrada'
            }
          : prev
      );
      setCajaAtrasada((prev) => (prev && prev.id === id ? null : prev));

      const cuadrada = Math.abs(descuadre) < 0.01;
      setResumenCierreModal({
        cuadrada,
        efectivo_real,
        efectivo_esperado: efectivoEsperado,
        total_tarjeta,
        descuadre,
        remanente_cierre,
        efectivo_retirado
      });

      const msgResumen = cuadrada
        ? `¡Cierre de caja completado! La caja ha cuadrado a cero (0.00 €). Retirado: ${efectivo_retirado.toFixed(2)} €.`
        : `Cierre completado con descuadre de ${descuadre > 0 ? '+' : ''}${descuadre.toFixed(2)} €. Retirado: ${efectivo_retirado.toFixed(2)} €.`;

      mostrarAlerta(msgResumen, cuadrada ? 'exito' : 'aviso');
      await cargarCaja();
    } catch (err: any) {
      mostrarAlerta('Error al cerrar la caja: ' + err.message, 'error');
    } finally {
      setProcesandoArqueo(false);
    }
  };

  const salirSesion = () => {
    setCamareroActivo(null);
    setFichajeObligatorioTpv(null);
    setPinInput('');
    sessionStorage.removeItem('nexus_camarero_sesion');
  };

  const renderTicket = (f: any, nivel: number = 0) => (
    <div key={f.id} className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-black/40 border border-white/10 text-xs shadow-sm`}>
      <div className="space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          {nivel > 0 && <CornerDownRight className="h-4 w-4 text-slate-500" />}
          <span className="font-mono font-black text-cyan-400 text-sm">{f.numero_completo}</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${f.serie === 'R' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : f.serie === 'F' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'}`}>
            {f.tipo_documento}
          </span>
          <span className="text-slate-300 font-bold">{f.mesa}</span>
          {f.estado_fiscal !== 'EMITIDO' && (
            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold">{f.estado_fiscal}</span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          {new Date(f.fecha_expedicion).toLocaleTimeString('es-ES')} · Atendido por: <strong>{f.vendedor_nombre}</strong> · Pago: <strong>{String(f.metodo_pago || '').toUpperCase()}</strong>
          {f.cliente_nif && ` · Cliente: ${f.cliente_nombre_razon} (${f.cliente_nif})`}
        </p>
        {f.serie === 'F' && f.ticket_origen_numero && (
          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold text-[10px]">
            📄 Generada desde Ticket #{f.ticket_origen_numero}
          </span>
        )}
        {f.serie === 'T' && f.factura_asociada_numero && (
          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold text-[10px]">
            🏢 Factura asociada #{f.factura_asociada_numero}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center">
        <span className={`font-mono font-black text-sm mr-2 ${Number(f.total_final) < 0 ? 'text-rose-400' : 'text-white'}`}>
          {Number(f.total_final).toFixed(2)} €
        </span>
        <button type="button" title="Reimprimir documento fiscal" onClick={async () => { const cfg = configFiscal || (await obtenerConfiguracionFiscal()); imprimirDocumentoFiscalHTML(f, cfg); }} className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1 cursor-pointer">
          <Printer className="h-3.5 w-3.5" /> Ticket
        </button>
        {f.serie === 'T' && f.estado_fiscal === 'EMITIDO' && (
          f.factura_asociada_numero ? (
            <span className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-400 font-bold text-xs border border-white/10">
              ✓ Facturada
            </span>
          ) : (
            <button type="button" title="Convertir en Factura Nominativa para cliente" onClick={() => setModalFacturaNominativa({ factura: f, razonSocial: '', nifCif: '', direccion: '', email: '', procesando: false })} className="px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 border border-cyan-500/30 font-bold flex items-center gap-1 cursor-pointer transition-all">
              <FileText className="h-3.5 w-3.5" /> Factura
            </button>
          )
        )}
        {(f.serie === 'T' || f.serie === 'F') && f.estado_fiscal === 'EMITIDO' && (
          <button type="button" title="Anular / Devolver (Factura Rectificativa Simplificada)" onClick={() => setModalRectificativa({ factura: f, motivo: '', pinAdmin: '', procesando: false })} className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-600 hover:text-white text-rose-300 border border-rose-500/30 font-bold flex items-center gap-1 cursor-pointer transition-all">
            <RotateCcw className="h-3.5 w-3.5" /> Devolver
          </button>
        )}
      </div>
    </div>
  );

  if (mostrarBackoffice && camareroActivo?.rol === 'admin') {
    return (
      <LoyverseDashboard
        onBack={() => {
          setMostrarBackoffice(false);
          cargarProductosCarta();
          cargarCaja();
        }}
      />
    );
  }

  if (!camareroActivo) {
    return (
      <div className="min-h-screen bg-[#050609] flex items-center justify-center p-4">
        <div className="w-full max-w-sm p-8 rounded-3xl bg-[#0d0f17] border border-white/10 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="h-16 w-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-4">
              <User className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-black text-white">Cafetería · Acceso TPV</h2>
            <p className="text-sm text-slate-400">Introduce tu PIN de empleado o administrador.</p>
          </div>
          <form onSubmit={loginCamarero} className="space-y-4 pt-4">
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
            {loginError && <p className="text-xs text-rose-400 text-center font-bold">PIN incorrecto o usuario inactivo.</p>}
            <button
              type="submit"
              disabled={procesandoLogin}
              className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all disabled:opacity-50"
            >
              {procesandoLogin ? 'Verificando...' : 'Entrar a Cafetería'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full text-xs text-slate-500 hover:text-white pt-3 cursor-pointer transition-colors"
            >
              Cancelar y volver a la web
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (fichajeObligatorioTpv && camareroActivo.rol !== 'admin') {
    return (
      <FichajeObligatorioModal
        empleado={camareroActivo}
        tipoRequerido={fichajeObligatorioTpv}
        pantalla="TPV"
        notasOrigen="Fichaje obligatorio al iniciar sesión en TPV"
        onCompletado={() => setFichajeObligatorioTpv(null)}
        onCancelar={salirSesion}
      />
    );
  }

  const facturasAgrupadas = agruparFacturas(facturasHoy);

  return (
    <div
      className={
        modoVista === 'pda' && vistaSeccion === 'tomar_nota'
          ? 'h-[100dvh] bg-[#050609] text-slate-100 flex flex-col overflow-hidden selection:bg-cyan-500 selection:text-black relative'
          : 'min-h-screen bg-[#050609] text-slate-100 p-4 sm:p-6 flex flex-col justify-between selection:bg-cyan-500 selection:text-black relative'
      }
    >
      {!isOnline && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[10000] px-5 py-2.5 rounded-full bg-rose-600/95 border border-rose-400/50 text-white text-xs sm:text-sm font-black shadow-[0_0_25px_rgba(225,29,72,0.6)] backdrop-blur-md flex items-center gap-2.5 animate-pulse print:hidden">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>🔴 Sin conexión · Modo Offline activo</span>
          {colaOfflineCount > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-black/30 text-[11px] font-mono">
              {colaOfflineCount} en cola
            </span>
          )}
        </div>
      )}

      {alertaFlotante && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] animate-slide-down">
          <div
            className={`flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md ${
              alertaFlotante.tipo === 'exito'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-100'
                : alertaFlotante.tipo === 'error'
                ? 'bg-rose-950/90 border-rose-500/50 text-rose-100'
                : 'bg-amber-950/90 border-amber-500/50 text-amber-100'
            }`}
          >
            {alertaFlotante.tipo === 'exito' && <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />}
            {alertaFlotante.tipo === 'error' && <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />}
            {alertaFlotante.tipo === 'aviso' && <Info className="h-5 w-5 text-amber-400 shrink-0" />}
            <p className="text-sm font-semibold max-w-xs sm:max-w-md">{alertaFlotante.mensaje}</p>
            {alertaFlotante.accionEtiqueta && alertaFlotante.onAccion && (
              <button
                type="button"
                onClick={() => {
                  const fn = alertaFlotante.onAccion;
                  setAlertaFlotante(null);
                  fn?.();
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow cursor-pointer transition-colors shrink-0"
              >
                {alertaFlotante.accionEtiqueta}
              </button>
            )}
            <button
              onClick={() => setAlertaFlotante(null)}
              className="ml-2 p-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4 opacity-70 hover:opacity-100" />
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE INICIO DE SESIÓN DEL TPV */}
      {mostrarModalLoginTpv && (
        <div className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    tpvAuthSession ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-rose-400'
                  }`}
                />
                <h3 className="text-lg font-black text-white">Inicio de sesión del TPV</h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalLoginTpv(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {tpvAuthSession ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5">
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-400">Sesión TPV conectada</p>
                  <p className="text-sm font-bold text-white break-all">{tpvAuthSession.email}</p>
                  <p className="text-xs text-slate-400">
                    Rol: <span className="font-semibold text-emerald-300">{tpvAuthSession.role}</span>
                  </p>
                </div>

                {tpvLoginError && (
                  <p className="text-xs font-bold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                    {tpvLoginError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMostrarModalLoginTpv(false)}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cerrar
                  </button>
                  <button
                    type="button"
                    disabled={tpvLoginProcesando}
                    onClick={manejarLogoutTpvSupabase}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black cursor-pointer transition-colors"
                  >
                    {tpvLoginProcesando ? 'Cerrando...' : 'Cerrar sesión'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={manejarLoginTpvSupabase} className="space-y-4">
                <p className="text-xs text-slate-400">
                  Inicia sesión para conectar el TPV y sincronizar automáticamente los tickets pendientes sin salir de esta pantalla.
                </p>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">Email</label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={tpvLoginEmail}
                    onChange={(e) => setTpvLoginEmail(e.target.value)}
                    placeholder="tpv@nexusgamingcenter.es"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">Contraseña</label>
                  <input
                    type="password"
                    required
                    value={tpvLoginPassword}
                    onChange={(e) => setTpvLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {tpvLoginError && (
                  <p className="text-xs font-bold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                    {tpvLoginError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMostrarModalLoginTpv(false)}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={tpvLoginProcesando}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer transition-colors"
                  >
                    {tpvLoginProcesando ? 'Conectando...' : 'Iniciar sesión'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE APERTURA DE CAJA / TURNO */}
      {showModalApertura && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarAperturaCaja}
            className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <LockOpen className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Apertura de Caja / Turno</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModalApertura(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Confirma el fondo de caja inicial (remanente de apertura) en efectivo con el que se inicia el turno de hoy.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-bold text-emerald-400 uppercase block">
                Fondo de Caja Inicial (Remanente de Apertura) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  autoFocus
                  value={remanenteAperturaInput}
                  onChange={(e) => setRemanenteAperturaInput(e.target.value)}
                  className="w-full bg-black/70 border-2 border-emerald-500/50 focus:border-emerald-400 rounded-2xl px-4 py-4 text-3xl font-mono font-black text-emerald-400 text-center outline-none shadow-inner"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xl font-mono font-bold text-slate-500">
                  €
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowModalApertura(false)}
                className="py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={procesandoApertura}
                className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50"
              >
                <LockOpen className="h-4 w-4" />
                {procesandoApertura ? 'Abriendo...' : 'Confirmar Apertura'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL DE ARQUEO CIEGO - CIERRE DE CAJA */}
      {showModalArqueo && datosArqueoCaja && (() => {
        const fondoIni = Number(datosArqueoCaja.remanente_apertura || 0);
        const ventasEf = Number(datosArqueoCaja.total_efectivo || 0);
        const entradasMan = Number(datosArqueoCaja.entradas_manuales || 0);
        const salidasMan = Number(datosArqueoCaja.salidas_manuales || 0);
        const cambiosMet = Number(datosArqueoCaja.cambios_metodos || 0);
        const efectivoTeoricoTotal = redondearMoneda(
          fondoIni + ventasEf + entradasMan + cambiosMet - salidasMan
        );
        const efectivoContadoNum = parseFloat(efectivoRealInput);
        const tieneContadoValido = !isNaN(efectivoContadoNum) && efectivoContadoNum >= 0;
        const descuadrePrevisto = tieneContadoValido
          ? redondearMoneda(efectivoContadoNum - efectivoTeoricoTotal)
          : null;
        const posibleOlvidoFondo =
          tieneContadoValido && fondoIni > 0 && efectivoContadoNum < fondoIni;

        return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarCierreCaja}
            className="w-full max-w-md bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <Calculator className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">Cierre de Caja #{datosArqueoCaja.id}</h3>
                  <p className="text-[10px] text-slate-400">Caja única compartida · Cuadre del día</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModalArqueo(false);
                  setDatosArqueoCaja(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-black/50 border border-white/10 rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Fondo inicial en cajón:</span>
                <span className="font-mono font-bold text-white">{fondoIni.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Ventas en efectivo:</span>
                <span className="font-mono font-bold text-emerald-400">+{ventasEf.toFixed(2)} €</span>
              </div>
              {(entradasMan !== 0 || salidasMan !== 0 || cambiosMet !== 0) && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Entradas / Salidas manuales:</span>
                  <span className="font-mono font-bold text-slate-200">
                    +{(entradasMan + cambiosMet).toFixed(2)} € / -{salidasMan.toFixed(2)} €
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center border-t border-white/10 pt-2 text-sm font-black text-amber-400">
                <span>Efectivo teórico total (Fondo + Ventas):</span>
                <span className="font-mono">{efectivoTeoricoTotal.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between items-center border-t border-white/10 pt-2">
                <span className="text-sky-400 font-bold flex items-center gap-1">
                  <CreditCard className="h-3.5 w-3.5" /> Ventas en tarjeta:
                </span>
                <span className="font-mono font-bold text-sky-300">
                  {Number(datosArqueoCaja.total_tarjeta).toFixed(2)} €
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-amber-400 uppercase block">
                Efectivo Real Contado en Cajón (TOTAL físico) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  autoFocus
                  placeholder={efectivoTeoricoTotal.toFixed(2)}
                  value={efectivoRealInput}
                  onChange={(e) => setEfectivoRealInput(e.target.value)}
                  className="w-full bg-black/70 border-2 border-amber-500/50 focus:border-amber-400 rounded-2xl px-4 py-3.5 text-3xl font-mono font-black text-amber-400 text-center outline-none shadow-inner"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xl font-mono font-bold text-slate-500">
                  €
                </span>
              </div>

              {tieneContadoValido && descuadrePrevisto !== null && (
                <div className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Efectivo real contado:</span>
                    <span className="font-mono font-bold text-white">{efectivoContadoNum.toFixed(2)} €</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Descuadre estimado:</span>
                    <span
                      className={`font-mono font-black ${
                        descuadrePrevisto === 0
                          ? 'text-emerald-400'
                          : descuadrePrevisto < 0
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {descuadrePrevisto > 0 ? '+' : ''}
                      {descuadrePrevisto.toFixed(2)} €
                    </span>
                  </div>
                </div>
              )}

              {posibleOlvidoFondo && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-[11px] text-rose-200">
                  <strong>Atención:</strong> El importe introducido ({efectivoContadoNum.toFixed(2)} €) es inferior al fondo inicial ({fondoIni.toFixed(2)} €). Recuerda contar el <strong>total físico del cajón</strong> (fondo inicial + ventas en efectivo), no solo las ventas.
                </div>
              )}

              <p className="text-[11px] text-slate-400 text-center">
                Incluye los <strong className="text-white">{fondoIni.toFixed(2)} €</strong> del fondo inicial más las ventas en efectivo.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowModalArqueo(false);
                  setDatosArqueoCaja(null);
                }}
                className="py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={procesandoArqueo}
                className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                {procesandoArqueo ? 'Cerrando...' : 'Confirmar Cierre'}
              </button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* ALERTA VISUAL / RESUMEN DE CIERRE DE CAJA */}
      {resumenCierreModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5 text-center">
            <div
              className={`h-16 w-16 mx-auto rounded-2xl flex items-center justify-center border ${
                resumenCierreModal.cuadrada
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/40 text-amber-400'
              }`}
            >
              {resumenCierreModal.cuadrada ? (
                <CheckCircle2 className="h-9 w-9" />
              ) : (
                <AlertTriangle className="h-9 w-9" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-white">
                {resumenCierreModal.cuadrada ? '¡Caja Cuadrada a Cero!' : 'Cierre Registrado con Descuadre'}
              </h3>
              <p className="text-xs text-slate-400">
                El turno actual ha finalizado y la caja ha quedado en estado <strong className="text-rose-400">CERRADA</strong>.
              </p>
            </div>

            <div className="bg-black/50 border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs text-left">
              <div className="flex justify-between">
                <span className="text-slate-400">Efectivo Físico Contado:</span>
                <span className="font-mono font-bold text-white">{resumenCierreModal.efectivo_real.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Efectivo Teórico Esperado:</span>
                <span className="font-mono font-bold text-slate-300">{resumenCierreModal.efectivo_esperado.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Total Ventas Tarjeta:</span>
                <span className="font-mono font-bold text-sky-400">{resumenCierreModal.total_tarjeta.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2">
                <span className="font-bold text-slate-300">Descuadre:</span>
                <span
                  className={`font-mono font-black text-sm ${
                    resumenCierreModal.cuadrada ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {resumenCierreModal.descuadre > 0 ? '+' : ''}
                  {resumenCierreModal.descuadre.toFixed(2)} €
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2">
                <span className="text-slate-400">Remanente Cierre (Fondo en Caja):</span>
                <span className="font-mono font-bold text-amber-400">{resumenCierreModal.remanente_cierre.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Efectivo Retirado:</span>
                <span className="font-mono font-bold text-cyan-400">{resumenCierreModal.efectivo_retirado.toFixed(2)} €</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setResumenCierreModal(null)}
              className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer shadow-lg"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* MODAL ENTRADAS Y SALIDAS MANUALES DE CAJA */}
      {modalCajaManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form onSubmit={registrarMovimientoCaja} className="w-full max-w-sm bg-[#0d0f17] border border-white/10 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className={`flex items-center gap-2 ${modalCajaManual.tipo === 'ENTRADA' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {modalCajaManual.tipo === 'ENTRADA' ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
                <h3 className="font-black text-white text-base">Registrar {modalCajaManual.tipo}</h3>
              </div>
              <button type="button" onClick={() => setModalCajaManual(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">Importe (€) *</label>
              <input type="number" step="0.01" required value={cajaImporte} onChange={(e) => setCajaImporte(e.target.value)} className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-white font-mono text-lg font-bold" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">Concepto / Motivo *</label>
              <input type="text" required placeholder="Ej: Pago a proveedor, cambio, hielo..." value={cajaConcepto} onChange={(e) => setCajaConcepto(e.target.value)} className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-white" />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setModalCajaManual(null)} className="flex-1 py-3 bg-white/5 hover:bg-white/10 rounded-xl font-bold text-slate-300 text-xs cursor-pointer">Cancelar</button>
              <button type="submit" disabled={procesandoCajaManual} className={`flex-1 py-3 rounded-xl font-black text-xs uppercase text-slate-950 cursor-pointer disabled:opacity-50 ${modalCajaManual.tipo === 'ENTRADA' ? 'bg-emerald-500 hover:bg-emerald-400' : 'bg-rose-500 hover:bg-rose-400'}`}>{procesandoCajaManual ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CUENTAS APARCADAS */}
      {modalCuentasAparcadas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-lg bg-[#0d0f17] border border-purple-500/30 rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div className="flex items-center gap-2 text-purple-400">
                <FolderOpen className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Cuentas Aparcadas (Libres)</h3>
              </div>
              <button type="button" onClick={() => setModalCuentasAparcadas(false)} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            
            {/* Guardar carrito actual */}
            {carritoActual.length > 0 && (
              <div className="bg-purple-950/20 p-4 rounded-2xl border border-purple-500/30 flex gap-2 mb-4">
                <input type="text" placeholder="Asigna un nombre a esta cuenta (Ej: Chicos del fondo)" value={nombreCuentaAparcada} onChange={(e) => setNombreCuentaAparcada(e.target.value)} className="flex-1 bg-black/60 border border-white/20 rounded-xl px-4 py-2 text-white text-xs" />
                <button onClick={aparcarCuenta} disabled={procesandoCuentaAparcada} className="px-5 py-2 bg-purple-600 hover:bg-purple-500 font-bold text-white rounded-xl text-xs whitespace-nowrap flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"><Save className="h-4 w-4" /> {procesandoCuentaAparcada ? 'Guardando...' : 'Aparcar Ticket'}</button>
              </div>
            )}

            {/* Lista de mesas */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {cuentasAparcadas.length === 0 ? (
                <p className="text-slate-500 text-xs text-center py-6 italic bg-black/20 rounded-xl">No hay cuentas aparcadas actualmente.</p>
              ) : (
                cuentasAparcadas.map(cuenta => (
                  <div key={cuenta.id} className="bg-black/40 border border-white/10 p-3.5 rounded-xl flex justify-between items-center shadow-sm">
                    <div>
                      <div className="font-bold text-white text-sm">{cuenta.nombre_mesa}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{new Date(cuenta.fecha_apertura).toLocaleTimeString()} · {cuenta.empleado}</div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-mono font-bold text-amber-400">{Number(cuenta.total).toFixed(2)} €</span>
                      <button onClick={() => cargarCuentaAparcada(cuenta)} disabled={procesandoCuentaAparcada} className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs shadow-md cursor-pointer transition-colors disabled:opacity-50">Cargar</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL NOTAS LIBRES */}
      {modalNotaItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCarritoActual((prev) => prev.map((p) => p.idCarritoUnico === modalNotaItem.idCarritoUnico ? { ...p, notaExtra: modalNotaItem.notaActual } : p));
              setModalNotaItem(null);
            }}
            className="w-full max-w-md bg-[#0d0f17] border border-cyan-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-cyan-400">
                <PenLine className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Añadir Nota para Cocina/Barra</h3>
              </div>
              <button type="button" onClick={() => setModalNotaItem(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-300">Nota para: <strong className="text-white">{modalNotaItem.nombre}</strong></label>
              <div className="flex flex-wrap gap-1.5">
                {['Sin cebolla', 'Bien hecho', 'Poco picante', 'Sin gluten', 'Sin tomate', 'Sin queso', 'Con lechuga y tomate'].map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() =>
                      setModalNotaItem((prev) =>
                        prev
                          ? {
                              ...prev,
                              notaActual: prev.notaActual.trim()
                                ? `${prev.notaActual.trim()}, ${sug.toLowerCase()}`
                                : sug
                            }
                          : null
                      )
                    }
                    className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/50 text-[11px] font-semibold text-slate-200 cursor-pointer transition-colors"
                  >
                    + {sug}
                  </button>
                ))}
              </div>
              <input
                type="text"
                autoFocus
                placeholder="Ej: Sin cebolla, bien hecho, sin gluten..."
                value={modalNotaItem.notaActual}
                onChange={(e) => setModalNotaItem({ ...modalNotaItem, notaActual: e.target.value })}
                className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-white focus:border-cyan-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button type="button" onClick={() => setModalNotaItem(null)} className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer">Cancelar</button>
              <button type="submit" className="py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer">Guardar Nota</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL ARTÍCULO LIBRE (FUERA DE CARTA) */}
      {modalLibre && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarArticuloLibre}
            className="w-full max-w-md bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <PenLine className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">Artículo Libre (Fuera de Carta)</h3>
                  <p className="text-[11px] text-slate-400">IVA 10% incluido · Sin control de stock</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalLibre(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Nombre del artículo *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ej: Dulces, Chuchería, Bolsa patatas..."
                  value={modalLibre.nombre}
                  onChange={(e) => setModalLibre({ ...modalLibre, nombre: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Precio (€ IVA incl.) *</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    placeholder="Ej: 1.50"
                    value={modalLibre.precio}
                    onChange={(e) => setModalLibre({ ...modalLibre, precio: e.target.value })}
                    className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:border-amber-400 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={modalLibre.cantidad}
                    onChange={(e) => setModalLibre({ ...modalLibre, cantidad: e.target.value })}
                    className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:border-amber-400 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Destino</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['barra', 'cocina'] as const).map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => setModalLibre({ ...modalLibre, destino: dest })}
                      className={`py-2 rounded-xl text-xs font-black uppercase border cursor-pointer transition-all ${
                        modalLibre.destino === dest
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-black/40 border-white/10 text-slate-400'
                      }`}
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Nota opcional</label>
                <input
                  type="text"
                  placeholder="Opcional..."
                  value={modalLibre.nota}
                  onChange={(e) => setModalLibre({ ...modalLibre, nota: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2 text-xs text-white focus:border-amber-400 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalLibre(null)}
                className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
              >
                Añadir a la Cuenta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL PROMOCIÓN (DESCUENTO CON IMPORTE MANUAL) */}
      {modalPromocion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarPromocion}
            className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-black text-white text-base">🎁 Aplicar Promoción</h3>
                <p className="text-[11px] text-slate-400">
                  Resta el importe elegido del total de la cuenta (ej. flyers café gratis).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPromocion(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">
                Importe a descontar (€) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                placeholder="Ej. 1.50"
                value={modalPromocion.importe}
                onChange={(e) => setModalPromocion({ ...modalPromocion, importe: e.target.value })}
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-emerald-300 outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1.5">
                Concepto / Motivo (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {['Flyer Café Gratis', 'Campaña 200 Flyers', 'Invitación'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setModalPromocion({ ...modalPromocion, motivo: preset })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                      modalPromocion.motivo === preset
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Ej. Flyer Café Gratis"
                value={modalPromocion.motivo}
                onChange={(e) => setModalPromocion({ ...modalPromocion, motivo: e.target.value })}
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalPromocion(null)}
                className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
              >
                Restar Promoción
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL SELECTOR DE SABOR MONSTER / VARIEDAD REFRESCO */}
      {modalVariedad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Zap className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">
                    {modalVariedad.tipo === 'monster'
                      ? 'Seleccionar Sabor de Monster'
                      : modalVariedad.tipo === 'refresco'
                      ? 'Seleccionar Variedad de Refresco'
                      : modalVariedad.tipo === 'zumo_batido'
                      ? 'Seleccionar Zumo o Batido'
                      : modalVariedad.tipo === 'combinado_refresco'
                      ? 'Elegir Refresco del Combinado'
                      : 'Elegir Monster del Combinado'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {Number(modalVariedad.prod.precio).toFixed(2)} € · Elige variedad disponible
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setModalVariedad(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 max-h-80 overflow-y-auto pr-1">
              {(modalVariedad.tipo === 'monster' || modalVariedad.tipo === 'combinado_energetica'
                ? saboresMonster
                : modalVariedad.tipo === 'zumo_batido'
                ? variedadesZumoBatido
                : modalVariedad.tipo === 'combinado_refresco'
                ? variedadesRefresco.filter((v) => esVariedadCombinadoRefresco(v.nombre))
                : variedadesRefresco
              ).map((variedad) => {
                const sinStock = typeof variedad.stock_actual === 'number' && variedad.stock_actual <= 0;
                return (
                  <button
                    key={variedad.nombre}
                    type="button"
                    onClick={() => confirmarVariedad(variedad)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
                      sinStock
                        ? 'bg-rose-950/20 border-rose-500/30 text-slate-300 hover:border-rose-400'
                        : 'bg-black/50 border-white/15 hover:border-emerald-400 hover:bg-emerald-950/30 text-white'
                    }`}
                  >
                    <span className="font-bold text-sm">{variedad.nombre}</span>
                    {typeof variedad.stock_actual === 'number' && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded-lg ${sinStock ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {sinStock ? 'Sin stock' : `${variedad.stock_actual} uds`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL TRASPASO DE MESA */}
      {modalTraspaso && (() => {
        const mesaDestinoObj = mesasAbiertas.find((ma) => mesaCoincide(ma.mesa, modalTraspaso.destino) && ma.total_ticket > 0);
        const desgloseDestino = mesaDestinoObj ? calcularDesgloseMesa(mesaDestinoObj.mesa, mesaDestinoObj.items) : null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
            <form onSubmit={confirmarTraspasoMesa} className="w-full max-w-2xl bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 text-amber-400">
                  <ArrowRightLeft className="h-5 w-5" />
                  <div>
                    <h3 className="font-black text-white text-base">Mover Ticket / Mesa</h3>
                    <p className="text-[11px] text-slate-400">Origen: <strong className="text-amber-300">{modalTraspaso.origen}</strong></p>
                  </div>
                </div>
                <button type="button" onClick={() => setModalTraspaso(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 block">Selecciona la mesa de destino:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {listaBotonesMesas
                    .filter((btn) => !mesaCoincide(btn.val, modalTraspaso.origen))
                    .map((btn) => {
                      const ocupadaObj = mesasAbiertas.find((ma) => mesaCoincide(ma.mesa, btn.val) && ma.total_ticket > 0);
                      const importeOcupada = ocupadaObj ? calcularDesgloseMesa(ocupadaObj.mesa, ocupadaObj.items).totalFinal : 0;
                      const seleccionada = mesaCoincide(modalTraspaso.destino, btn.val);
                      return (
                        <button
                          key={btn.val}
                          type="button"
                          onClick={() => setModalTraspaso({ ...modalTraspaso, destino: btn.val })}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            seleccionada
                              ? 'bg-amber-500/20 border-amber-400 text-white ring-2 ring-amber-400/50'
                              : ocupadaObj
                              ? 'bg-amber-950/20 border-amber-500/30 text-amber-200 hover:border-amber-400/60'
                              : 'bg-black/50 border-white/10 text-slate-200 hover:border-emerald-400/50'
                          }`}
                        >
                          <span className="font-black text-sm leading-snug break-words">{btn.nombreMesaDB}</span>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                ocupadaObj
                                  ? 'bg-amber-500/25 text-amber-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {ocupadaObj ? 'Ocupada' : 'Libre'}
                            </span>
                            {ocupadaObj && (
                              <span className="text-[11px] font-mono text-amber-400 font-bold">
                                {importeOcupada.toFixed(2)} € · {ocupadaObj.items.reduce((a, i) => a + i.cantidad, 0)} uds
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {mesaDestinoObj && desgloseDestino && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-2.5">
                  <p className="text-xs text-amber-200 font-semibold">
                    ⚠️ <strong>{getNombreMesa(modalTraspaso.destino)}</strong> está ocupada ({desgloseDestino.totalFinal.toFixed(2)} €). Elige cómo proceder sin perder líneas ni comandas:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModalTraspaso({ ...modalTraspaso, modoSiOcupada: 'fusionar' })}
                      className={`py-2 px-3 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                        modalTraspaso.modoSiOcupada === 'fusionar'
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-black/40 text-slate-300 border-white/10 hover:border-white/30'
                      }`}
                    >
                      Fusionar / Añadir
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalTraspaso({ ...modalTraspaso, modoSiOcupada: 'intercambiar' })}
                      className={`py-2 px-3 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                        modalTraspaso.modoSiOcupada === 'intercambiar'
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                          : 'bg-black/40 text-slate-300 border-white/10 hover:border-white/30'
                      }`}
                    >
                      Intercambiar mesas
                    </button>
                  </div>
                </div>
              )}

              <div className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-400">Destino seleccionado:</span>
                <span className="text-sm font-black text-amber-300 text-right">
                  {modalTraspaso.destino ? getNombreMesa(modalTraspaso.destino) : 'Ninguna'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button type="button" onClick={() => setModalTraspaso(null)} className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={modalTraspaso.procesando} className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer disabled:opacity-50">
                  {modalTraspaso.procesando
                    ? 'Moviendo...'
                    : mesaDestinoObj
                    ? modalTraspaso.modoSiOcupada === 'intercambiar'
                      ? 'Confirmar Intercambio'
                      : 'Fusionar Ticket'
                    : 'Confirmar Movimiento'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* MODAL COBRO UNIFICADO MESA */}
      {modalCobroMesa && (
        <CobroModal
          identificador={
            modalCobroMesa.modoFacturaInicial
              ? `FACTURA DE MESA ${modalCobroMesa.mesaNombre.toUpperCase().replace('MESA ', '')}`
              : `COBRO DE MESA ${modalCobroMesa.mesaNombre.toUpperCase().replace('MESA ', '')}`
          }
          subtitulo={modalCobroMesa.subtitulo || `Mesa ${modalCobroMesa.mesaNombre}`}
          total={modalCobroMesa.total}
          procesando={cobrandoMesa !== null || enviando}
          modoFacturaInicial={modalCobroMesa.modoFacturaInicial}
          onConfirmarCobro={async (metodo, _entregado, _cambio, datosFiscales) => {
            await ejecutarCobroMesaModal(metodo, datosFiscales);
          }}
          onCerrar={() => setModalCobroMesa(null)}
        />
      )}

      {/* MODAL COBRO PARCIAL */}
      {modalCobroParcial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-cyan-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-cyan-400">
                <Split className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Dividir Cuenta: {modalCobroParcial.mesaNombre}</h3>
              </div>
              <button type="button" onClick={() => setModalCobroParcial(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-slate-400">Selecciona cuántas unidades de cada artículo vas a cobrar ahora mismo.</p>
            
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {modalCobroParcial.itemsDisponibles.map((it, idx) => (
                <div key={idx} className={`flex items-center justify-between p-3.5 rounded-xl border ${it.cantidadSeleccionada > 0 ? 'bg-cyan-950/30 border-cyan-500/30' : 'bg-black/40 border-white/10'}`}>
                  <div className="flex-1">
                    <span className="text-white text-xs font-bold">{it.nombre}</span>
                    <div className="text-[10px] text-slate-400">{it.precio.toFixed(2)} €/ud</div>
                  </div>
                  <div className="flex gap-2 items-center bg-white/5 rounded-lg p-1.5 border border-white/10">
                    <button type="button" onClick={() => actualizarCantidadParcial(idx, -1)} className="px-2.5 py-1.5 bg-black/40 text-slate-400 hover:text-white rounded-md cursor-pointer"><Minus className="h-3 w-3" /></button>
                    <span className="text-sm font-mono font-bold w-6 text-center text-cyan-400">{it.cantidadSeleccionada}</span>
                    <button type="button" onClick={() => actualizarCantidadParcial(idx, 1)} className="px-2.5 py-1.5 bg-black/40 text-slate-400 hover:text-white rounded-md cursor-pointer"><Plus className="h-3 w-3" /></button>
                    <span className="text-xs font-mono w-6 text-center text-slate-500">/ {it.maxCantidad}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-white/10">
              <div className="flex justify-between items-center mb-4">
                <span className="text-xs font-bold text-slate-400 uppercase">Subtotal Seleccionado:</span>
                <span className="text-xl font-black text-white font-mono">
                  {redondearMoneda(modalCobroParcial.itemsDisponibles.reduce((acc, i) => acc + (i.precio * i.cantidadSeleccionada), 0)).toFixed(2)} €
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => confirmarCobroParcial('efectivo')} disabled={modalCobroParcial.procesando} className="py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"><DollarSign className="h-4 w-4" /> Efectivo</button>
                <button onClick={() => confirmarCobroParcial('tarjeta')} disabled={modalCobroParcial.procesando} className="py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"><CreditCard className="h-4 w-4" /> Tarjeta</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AUTORIZACION DESCUENTO */}
      {modalAuthDescuento && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={aplicarDescuentoAutorizado}
            className="w-full max-w-md bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="font-black text-white text-base">
                  {modalAuthDescuento.tipo === 'linea'
                    ? `Descuento en: ${modalAuthDescuento.itemNombre}`
                    : `Descuento General (${modalAuthDescuento.mesaKey})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalAuthDescuento(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300 uppercase">Porcentaje de Descuento (%)</label>
              <div className="flex gap-2">
                {[5, 10, 15, 20, 50, 100].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setModalAuthDescuento({ ...modalAuthDescuento, porcentajePropuesto: String(p) })}
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold border border-white/10 cursor-pointer transition-colors"
                  >
                    {p}%
                  </button>
                ))}
              </div>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                required
                value={modalAuthDescuento.porcentajePropuesto}
                onChange={(e) =>
                  setModalAuthDescuento({ ...modalAuthDescuento, porcentajePropuesto: e.target.value })
                }
                className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-white font-mono font-bold"
              />
            </div>

            {camareroActivo.rol !== 'admin' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-amber-400 uppercase">
                  PIN de Autorización (Solo Administradores)
                </label>
                <input
                  type="password"
                  required
                  placeholder="Introduce PIN de Administrador"
                  value={modalAuthDescuento.pinAdmin}
                  onChange={(e) => setModalAuthDescuento({ ...modalAuthDescuento, pinAdmin: e.target.value })}
                  className="w-full bg-black/60 border border-amber-500/40 rounded-xl px-4 py-3 text-white font-mono"
                />
              </div>
            ) : (
              <p className="text-xs text-emerald-400 bg-emerald-950/30 border border-emerald-500/30 p-3 rounded-xl">
                ✓ Sesión activa como Administrador ({camareroActivo.nombre}). Autorización directa.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalAuthDescuento(null)}
                className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={procesandoDescuento}
                className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                {procesandoDescuento ? 'Verificando...' : 'Aplicar Descuento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL FACTURA RECTIFICATIVA */}
      {modalRectificativa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarFacturaRectificativa}
            className="w-full max-w-md bg-[#0d0f17] border border-rose-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-rose-400">
                <RotateCcw className="h-5 w-5" />
                <h3 className="font-black text-white text-base">
                  Emitir Factura Rectificativa
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalRectificativa(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs text-slate-300 bg-black/40 p-3 rounded-xl border border-white/10 space-y-1">
              <div>
                <strong>Ticket a rectificar:</strong> {modalRectificativa.factura.numero_completo}
              </div>
              <div>
                <strong>Importe a devolver:</strong>{' '}
                <span className="text-rose-400 font-mono font-bold">
                  -{Number(modalRectificativa.factura.total_final).toFixed(2)} € ({modalRectificativa.factura.metodo_pago})
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300 uppercase">
                Motivo legal de la rectificación / devolución *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Devolución de producto / Error en método de cobro"
                value={modalRectificativa.motivo}
                onChange={(e) => setModalRectificativa({ ...modalRectificativa, motivo: e.target.value })}
                className="w-full bg-black/60 border border-white/20 rounded-xl px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            {camareroActivo?.rol !== 'admin' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-rose-400 uppercase">PIN de Administrador *</label>
                <input
                  type="password"
                  required
                  placeholder="PIN de Administrador"
                  value={modalRectificativa.pinAdmin}
                  onChange={(e) => setModalRectificativa({ ...modalRectificativa, pinAdmin: e.target.value })}
                  className="w-full bg-black/60 border border-rose-500/40 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalRectificativa(null)}
                className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalRectificativa.procesando}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                {modalRectificativa.procesando ? 'Emitiendo...' : 'Emitir y Devolver'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL FACTURA NOMINATIVA */}
      {modalFacturaNominativa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarFacturaNominativa}
            className="w-full max-w-md bg-[#0d0f17] border border-cyan-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-cyan-400">
                <FileText className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Convertir en Factura Nominativa</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalFacturaNominativa(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs text-slate-300 bg-black/40 p-3 rounded-xl border border-white/10">
              Canje del Ticket Simplificado <strong>{modalFacturaNominativa.factura.numero_completo}</strong> por importe
              de <strong>{Number(modalFacturaNominativa.factura.total_final).toFixed(2)} €</strong>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Nombre Completo o Razón Social *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Empresa Cliente S.L. o Juan Pérez"
                  value={modalFacturaNominativa.razonSocial}
                  onChange={(e) => setModalFacturaNominativa({ ...modalFacturaNominativa, razonSocial: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">NIF / CIF / NIE *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: B14000000 o 30000000A"
                  value={modalFacturaNominativa.nifCif}
                  onChange={(e) => setModalFacturaNominativa({ ...modalFacturaNominativa, nifCif: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-xs text-white uppercase font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Dirección Fiscal Completa *</label>
                <input
                  type="text"
                  required
                  placeholder="Calle, Número, CP, Ciudad, Provincia"
                  value={modalFacturaNominativa.direccion}
                  onChange={(e) => setModalFacturaNominativa({ ...modalFacturaNominativa, direccion: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Correo Electrónico del Cliente (Opcional)</label>
                <input
                  type="email"
                  placeholder="cliente@empresa.com"
                  value={modalFacturaNominativa.email || ''}
                  onChange={(e) => setModalFacturaNominativa({ ...modalFacturaNominativa, email: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalFacturaNominativa(null)}
                className="py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalFacturaNominativa.procesando}
                className="py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer disabled:opacity-50"
              >
                {modalFacturaNominativa.procesando ? 'Generando...' : 'Emitir e Imprimir'}
              </button>
            </div>
          </form>
        </div>
      )}

      {modalTostada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4 print:hidden">
          <div className="w-full max-w-lg bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl animate-slide-up max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-400">Desayunos y Cafés</span>
                <h3 className="text-xl font-black text-white">Configurar Tostada</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalTostada(null)}
                className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">1. Tamaño</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['Media', 'Entera'] as const).map((tam) => {
                  const precioTam = calcularPrecioBaseTostada(tam, modalTostada.tipo, preciosTostadaCarta);
                  const activo = modalTostada.tamano === tam;
                  return (
                    <button
                      key={tam}
                      type="button"
                      onClick={() => setModalTostada((prev) => (prev ? { ...prev, tamano: tam } : null))}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        activo
                          ? 'bg-amber-500/20 border-amber-400 text-white shadow-md'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      <span className="font-black text-sm">{tam}</span>
                      <span className="font-mono text-xs font-bold text-amber-400">
                        {precioTam.toFixed(2)} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">2. Tipo de Tostada</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TOSTADA_TIPOS.map((tipoOp) => {
                  const activo = modalTostada.tipo === tipoOp;
                  const precioOp = calcularPrecioBaseTostada(modalTostada.tamano, tipoOp, preciosTostadaCarta);
                  return (
                    <button
                      key={tipoOp}
                      type="button"
                      onClick={() => setModalTostada((prev) => (prev ? { ...prev, tipo: tipoOp } : null))}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        activo
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                      }`}
                    >
                      <span className="text-xs">{tipoOp}</span>
                      <span className="font-mono text-[11px] text-amber-400 shrink-0">
                        {precioOp.toFixed(2)} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">
                3. Extras opcionales
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TOSTADA_EXTRAS.map((extraOp) => {
                  const marcado = modalTostada.extras.includes(extraOp);
                  const precioExtra = obtenerPrecioExtraTostada(extraOp, modalTostada.tamano);
                  return (
                    <button
                      key={extraOp}
                      type="button"
                      onClick={() =>
                        setModalTostada((prev) => {
                          if (!prev) return null;
                          const ya = prev.extras.includes(extraOp);
                          return {
                            ...prev,
                            extras: ya
                              ? prev.extras.filter((x) => x !== extraOp)
                              : [...prev.extras, extraOp]
                          };
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        marcado
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-black'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                      }`}
                    >
                      <span className="text-xs">{marcado ? '✓ ' : '+ '} {extraOp}</span>
                      <span className="font-mono text-[11px] text-emerald-400">
                        +{precioExtra.toFixed(2).replace('.', ',')} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase text-slate-400 block">
                Nota adicional (opcional)
              </label>
              <input
                type="text"
                value={modalTostada.nota}
                onChange={(e) => setModalTostada((prev) => (prev ? { ...prev, nota: e.target.value } : null))}
                placeholder="Ej: Muy tostada, pan sin gluten, tomate aparte..."
                className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-xs text-white focus:border-amber-400 outline-none"
              />
            </div>

            {(() => {
              const precioBaseTostada = calcularPrecioBaseTostada(
                modalTostada.tamano,
                modalTostada.tipo,
                preciosTostadaCarta
              );
              const importeExtrasTostada = redondearMoneda(
                calcularImporteExtrasTostada(modalTostada.extras, modalTostada.tamano)
              );
              const precioFinalTostada = redondearMoneda(precioBaseTostada + importeExtrasTostada);
              const resumenTostada = `Tostada ${modalTostada.tamano} · ${modalTostada.tipo}${
                modalTostada.extras.length > 0 ? ` (+ ${modalTostada.extras.join(', ')})` : ''
              }`;

              return (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-slate-200 flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{resumenTostada}</span>
                    {modalTostada.extras.length > 0 && (
                      <span className="font-mono text-[11px] text-emerald-400 shrink-0">
                        {precioBaseTostada.toFixed(2)} + {importeExtrasTostada.toFixed(2)} €
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 block font-bold">Precio Final</span>
                      <span className="text-2xl font-black font-mono text-amber-400">
                        {precioFinalTostada.toFixed(2)} €
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={confirmarTostada}
                      className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg transition-all"
                    >
                      Añadir a Comanda
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {modalMenu && (() => {
        const pasosMenu = obtenerPasosMenu(modalMenu.tipo);
        const precioFinalMenu = obtenerPrecioMenu(modalMenu.tipo);
        const todosSeleccionados = pasosMenu.every((_, idx) => Boolean(modalMenu.selecciones[idx]));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4 print:hidden">
            <div className="w-full max-w-lg bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl animate-slide-up max-h-[90vh] overflow-y-auto space-y-5">
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-amber-400">Menú Semanal</span>
                  <h3 className="text-xl font-black text-white">Configurar Menú</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMenu(null)}
                  className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-slate-400 block">1. Tipo de Menú</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Menú del Día', 'Medio Menú'] as const).map((tipoMenuOp) => {
                    const precioOp = obtenerPrecioMenu(tipoMenuOp);
                    const activo = modalMenu.tipo === tipoMenuOp;
                    return (
                      <button
                        key={tipoMenuOp}
                        type="button"
                        onClick={() =>
                          setModalMenu((prev) =>
                            prev ? { ...prev, tipo: tipoMenuOp, selecciones: {} } : null
                          )
                        }
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          activo
                            ? 'bg-amber-500/20 border-amber-400 text-white shadow-md'
                            : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span className="font-black text-sm">{tipoMenuOp}</span>
                        <span className="font-mono text-xs font-bold text-amber-400 shrink-0">
                          {precioOp.toFixed(2)} €
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {pasosMenu.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200">
                  No hay platos configurados para hoy en el menú semanal. Configura el menú semanal para ver los platos aquí.
                </div>
              ) : (
                pasosMenu.map((paso, pasoIdx) => (
                  <div key={`${modalMenu.tipo}_${pasoIdx}`} className="space-y-2">
                    <label className="text-xs font-black uppercase text-slate-400 block">
                      {pasoIdx + 2}. {paso.titulo}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {paso.opciones.map((opcion, opIdx) => {
                        const activo = modalMenu.selecciones[pasoIdx]?.nombre === opcion.nombre;
                        return (
                          <button
                            key={opIdx}
                            type="button"
                            onClick={() =>
                              setModalMenu((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      selecciones: { ...prev.selecciones, [pasoIdx]: opcion }
                                    }
                                  : null
                              )
                            }
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              activo
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                                : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                            }`}
                          >
                            <span className="text-xs">{opcion.nombre}</span>
                            {activo && <Check className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-slate-400 block">
                  Nota adicional (opcional)
                </label>
                <input
                  type="text"
                  value={modalMenu.nota}
                  onChange={(e) => setModalMenu((prev) => (prev ? { ...prev, nota: e.target.value } : null))}
                  placeholder="Ej: Sin sal, muy hecho, postre para llevar..."
                  className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-xs text-white focus:border-amber-400 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block font-bold">Precio Final</span>
                  <span className="text-2xl font-black font-mono text-amber-400">
                    {precioFinalMenu.toFixed(2)} €
                  </span>
                </div>
                <button
                  type="button"
                  disabled={pasosMenu.length > 0 && !todosSeleccionados}
                  onClick={confirmarMenu}
                  className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Añadir a Comanda
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {comboActivo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4 print:hidden">
          <div className="w-full max-w-md bg-[#0d0f17] border border-amber-500/30 rounded-3xl p-6 shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center mb-5 border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-500">Configurando:</span>
                <h3 className="text-xl font-black text-white">{comboActivo.nombre}</h3>
              </div>
              <button
                onClick={() => {
                  setComboActivo(null);
                  setPasoComboActual(0);
                  setSeleccionesCombo({});
                }}
                className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <h4 className="text-amber-400 font-bold text-sm bg-amber-950/30 p-3 rounded-xl border border-amber-500/20">
                Paso {pasoComboActual + 1} de {comboActivo.opciones_combo?.length}:{' '}
                {comboActivo.opciones_combo?.[pasoComboActual].titulo}
              </h4>

              <div className="grid grid-cols-1 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {comboActivo.opciones_combo?.[pasoComboActual].opciones.map((opcion, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      const nuevasSel = { ...seleccionesCombo, [pasoComboActual]: opcion };
                      setSeleccionesCombo(nuevasSel);

                      if (pasoComboActual < (comboActivo.opciones_combo?.length || 0) - 1) {
                        setPasoComboActual((prev) => prev + 1);
                      } else {
                        confirmarCombo(nuevasSel);
                      }
                    }}
                    className="p-4 rounded-xl border border-white/10 bg-black/60 hover:border-amber-400 hover:bg-amber-950/40 text-left transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <span className="font-bold text-slate-200 text-sm group-hover:text-amber-400">{opcion.nombre}</span>
                    <Plus className="h-4 w-4 text-slate-600 group-hover:text-amber-400" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {modoVista === 'pda' ? (
        <header className="shrink-0 border-b border-white/10 px-3 sm:px-4 py-2 bg-[#050609] flex items-center justify-between gap-2 z-30 print:hidden">
          {vistaSeccion !== 'tomar_nota' ? (
            <button
              type="button"
              onClick={() => setVistaSeccion('tomar_nota')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-black cursor-pointer transition-all"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Volver al Modo PDA</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={toggleModoVista}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all shadow-md border cursor-pointer bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400"
            title="Cambiar a Vista Normal de escritorio"
          >
            <Monitor className="h-4 w-4" />
            <span>Vista Normal</span>
          </button>
        </header>
      ) : (
      <header className="border-b border-white/10 pb-4 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 sticky top-0 bg-[#050609]/90 backdrop-blur-md z-30 print:hidden">
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Utensils className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-wide text-white">NEXUS · TPV CAFETERÍA</h1>
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black border transition-all ${
                    isOnline
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/20 border-rose-500/50 text-rose-200 animate-pulse'
                  }`}
                >
                  {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-rose-400" />}
                  <span>{isOnline ? 'En línea' : '🔴 Sin conexión · Modo Offline activo'}</span>
                </div>
                {colaOfflineCount > 0 && (
                  isOnline ? (
                    <button
                      type="button"
                      onClick={() => {
                        mostrarAlerta('🔄 Sincronizando cola offline con Supabase...', 'aviso');
                        window.dispatchEvent(new CustomEvent('forzar-sincronizacion-offline'));
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-200 text-[11px] font-black cursor-pointer transition-all"
                      title="Pulsa para sincronizar ahora los pedidos pendientes con Supabase"
                    >
                      <Package className="h-3.5 w-3.5" />
                      <span>🔄 Sincronizar {colaOfflineCount} en cola</span>
                    </button>
                  ) : (
                    <div
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-black"
                      title="Pedidos pendientes en cola local offline"
                    >
                      <Package className="h-3.5 w-3.5" />
                      <span>📦 {colaOfflineCount} en cola offline</span>
                    </div>
                  )
                )}
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1">
                Sesión: <strong className="text-amber-400">{camareroActivo.nombre}</strong>
                {camareroActivo.rol === 'admin' && (
                  <span className="ml-1.5 px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-black uppercase">
                    Admin
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={salirSesion}
            className="sm:hidden flex items-center gap-1 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 text-xs text-slate-300 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Salir
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap justify-center">
          {(!cajaHoy || cajaHoy.estado !== 'abierta') && !cajaAtrasada && (
            <button
              type="button"
              onClick={abrirModalAperturaCaja}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.4)] cursor-pointer transition-all"
            >
              <LockOpen className="h-4 w-4" />
              <span>Abrir Caja / Turno</span>
            </button>
          )}
          {camareroActivo.rol === 'admin' && (
            <button
              type="button"
              onClick={() => setMostrarBackoffice(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950 font-black text-xs shadow-lg cursor-pointer transition-all"
            >
              <Settings className="h-4 w-4" />
              <span>Backoffice</span>
            </button>
          )}

          <button
            onClick={toggleCocina}
            disabled={procesandoCocina}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md border cursor-pointer disabled:opacity-50 ${
              cocinaAbierta
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500 hover:text-slate-950'
                : 'bg-rose-500/20 text-rose-400 border-rose-500/40 hover:bg-rose-500 hover:text-slate-950'
            }`}
          >
            <Power className="h-4 w-4" />
            {cocinaAbierta ? 'Cocina Abierta' : 'Cocina CERRADA'}
          </button>

          <button
            type="button"
            onClick={refrescarMesasManual}
            disabled={refrescandoMesas}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`h-4 w-4 ${refrescandoMesas ? 'animate-spin' : ''}`} />
            <span>{refrescandoMesas ? 'Sincronizando...' : 'Refrescar Mesas'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMostrarEscanerFidelidad(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg transition-all cursor-pointer"
            title="Escanear tarjeta QR de fidelización de Menú del Día"
          >
            <QrCode className="h-4 w-4" />
            <span>Escanear Tarjeta Menú</span>
          </button>

          <button
            type="button"
            onClick={() => setMostrarFichajeRapido(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold shadow-md transition-all cursor-pointer"
            title="Fichaje Rápido de Jornada (Entrada, Pausa, Salida)"
          >
            <Clock className="h-4 w-4 text-cyan-400" />
            <span>⏱️ Fichar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              abrirCajonPortamonedasRawBT();
              mostrarAlerta('Pulso de apertura enviado al cajón portamonedas.', 'exito');
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold shadow-md transition-all cursor-pointer"
            title="Abrir cajón portamonedas (ESC/POS Raw Print)"
          >
            <DollarSign className="h-4 w-4 text-amber-400" />
            <span>Abrir cajón</span>
          </button>

          <button
            type="button"
            onClick={abrirModalLoginTpv}
            className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold shadow-md border transition-all cursor-pointer ${
              tpvAuthSession
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300'
            }`}
            title={
              tpvAuthSession
                ? `TPV conectado: ${tpvAuthSession.email} (${tpvAuthSession.role})`
                : 'Sin sesión TPV · Pulsa para iniciar sesión'
            }
          >
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                tpvAuthSession ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-rose-400 animate-pulse'
              }`}
            />
            {!tpvAuthSession && <Lock className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
            <span>{tpvAuthSession ? 'TPV conectado' : 'Sin sesión'}</span>
          </button>

          <button
            type="button"
            onClick={toggleModoVista}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black transition-all shadow-md border cursor-pointer bg-white/10 hover:bg-white/15 text-slate-200 border-white/15"
            title="Alternar entre Vista Normal y Modo PDA / Comandero Visual"
          >
            <Smartphone className="h-4 w-4 text-emerald-400" />
            <span>Modo PDA</span>
          </button>

          <div className="flex gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => setVistaSeccion('tomar_nota')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                vistaSeccion === 'tomar_nota' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              📝 Toma Notas
            </button>
            <button
              onClick={() => setVistaSeccion('barra')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all relative cursor-pointer ${
                vistaSeccion === 'barra' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              🍺 Barra {ticketsBarraAbiertos.length > 0 && `(${ticketsBarraAbiertos.length})`}
            </button>
            <button
              onClick={() => setVistaSeccion('mesas_abiertas')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all relative cursor-pointer ${
                vistaSeccion === 'mesas_abiertas' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              📋 Mesas ({mesasAbiertas.length})
            </button>
            <button
              onClick={() => setVistaSeccion('reservas')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                vistaSeccion === 'reservas' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              🪑 Reservas
            </button>
            <button
              onClick={() => setVistaSeccion('caja')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                vistaSeccion === 'caja' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              💰 Caja y Tickets
            </button>
          </div>

          <button
            type="button"
            onClick={salirSesion}
            className="hidden sm:flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white transition-all cursor-pointer text-xs font-bold"
          >
            Salir
          </button>
        </div>
      </header>
      )}

      {vistaSeccion === 'tomar_nota' && modoVista === 'pda' && (
        <TableWaiterPdaMode
          paso={pdaPaso}
          setPaso={setPdaPaso}
          mesaSeleccionada={mesaSeleccionada}
          onSeleccionarMesa={(val) => setMesaSeleccionada(val)}
          listaBotonesMesas={listaBotonesMesas}
          mesasAbiertas={mesasAbiertas}
          platosEnviadosCocina={platosEnviadosCocina}
          mesasCuentaSolicitada={mesasCuentaSolicitada}
          ticketsBarraCount={ticketsBarraAbiertos.length}
          onIrABarra={() => setVistaSeccion('barra')}
          mesaCoincide={mesaCoincide}
          getNombreMesa={getNombreMesa}
          calcularImporteMesa={(nombreMesa, items) => calcularDesgloseMesa(nombreMesa, items).totalFinal}
          obtenerReservaDeMesa={obtenerReservaDeMesa}
          productosCarta={productosCarta}
          saboresMonster={saboresMonster}
          variedadesRefresco={variedadesRefresco}
          variedadesZumoBatido={variedadesZumoBatido}
          preciosTostadaCarta={preciosTostadaCarta}
          carritoActual={carritoActual}
          cuentaMesaActual={cuentaMesaActual}
          totalCarritoActual={totalCarritoActual}
          totalMesaFinal={desgloseMesaSeleccionada.totalFinal}
          enviando={enviando}
          imprimiendoPreTicket={imprimiendoPreTicket}
          cobrandoMesa={cobrandoMesa}
          onAgregarProductoDirecto={agregarProductoPdaDirecto}
          onAgregarVariedadDirecta={agregarVariedadPdaDirecta}
          onAgregarTostadaDirecta={agregarTostadaPdaDirecta}
          onAbrirMenuDia={() =>
            setModalMenu({
              tipo: 'Menú del Día',
              selecciones: {},
              nota: ''
            })
          }
          onAgregarArticuloLibre={agregarArticuloLibrePda}
          onAgregarPromocion={agregarPromocionPda}
          onCambiarCantidadCarrito={cambiarCantidadCarrito}
          onEliminarLineaCarrito={(idCarritoUnico) =>
            setCarritoActual((prev) => prev.filter((p) => p.idCarritoUnico !== idCarritoUnico))
          }
          onActualizarNotaCarrito={(idCarritoUnico, nota) =>
            setCarritoActual((prev) =>
              prev.map((p) =>
                p.idCarritoUnico === idCarritoUnico ? { ...p, notaExtra: nota || undefined } : p
              )
            )
          }
          onEnviarComanda={enviarPedido}
          onImprimirPreTicket={() => imprimirPreTicketCuenta()}
          onCobrarMesa={() =>
            setModalCobroMesa({
              mesaNombre: getNombreMesa(mesaSeleccionada),
              subtitulo: `Mesa ${getNombreMesa(mesaSeleccionada)} · ${cuentaMesaActual.length + carritoActual.length} artículos`,
              total: desgloseMesaSeleccionada.totalFinal,
              items: cuentaMesaActual,
              esExpressConCarrito: carritoActual.length > 0
            })
          }
        />
      )}

      {vistaSeccion === 'tomar_nota' && modoVista === 'normal' && (
        <main className="flex-1 max-w-5xl w-full mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 pb-24">
          <div className="md:col-span-2 space-y-4">
            <div className="bg-[#0d0f17] p-4 rounded-2xl border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-amber-400" />
                  <span className="text-xs font-bold uppercase text-slate-300">Origen:</span>
                  <select
                    value={mesaSeleccionada}
                    onChange={(e) => setMesaSeleccionada(e.target.value)}
                    className="bg-black/80 border border-amber-500/50 rounded-xl px-3 py-2 text-sm font-black text-amber-400 outline-none cursor-pointer"
                  >
                    {listaBotonesMesas.map((m: BotonMesaConfig) => (
                      <option key={m.val} value={m.val}>
                        {m.nombreMesaDB}
                      </option>
                    ))}
                  </select>
                </div>

                <form onSubmit={manejarEscaneoCodigoBarras} className="flex items-center gap-1.5 flex-1 max-w-xs">
                  <div className="relative flex-1">
                    <Barcode className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Código de barras..."
                      value={busquedaCodigoBarras}
                      onChange={(e) => setBusquedaCodigoBarras(e.target.value)}
                      className="w-full bg-black/60 border border-white/15 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                </form>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVistaSeccion('barra')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs shadow-lg transition-all cursor-pointer"
                    title="Ir a TPV de Barra"
                  >
                    <Beer className="h-4 w-4" />
                    <span className="hidden sm:inline">Barra</span>
                    {ticketsBarraAbiertos.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                        {ticketsBarraAbiertos.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalCuentasAparcadas(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg transition-all cursor-pointer"
                  >
                    <FolderOpen className="h-4 w-4" />
                    <span className="hidden sm:inline">Aparcadas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => imprimirPreTicketCuenta()}
                    disabled={imprimiendoPreTicket || (cuentaMesaActual.length === 0 && carritoActual.length === 0)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="h-4 w-4" />
                    <span className="hidden sm:inline">Pre-Ticket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalCobroMesa({
                        mesaNombre: getNombreMesa(mesaSeleccionada),
                        subtitulo: `Mesa ${getNombreMesa(mesaSeleccionada)} · ${cuentaMesaActual.length + carritoActual.length} artículos`,
                        total: desgloseMesaSeleccionada.totalFinal,
                        items: cuentaMesaActual,
                        esExpressConCarrito: carritoActual.length > 0
                      });
                    }}
                    disabled={cobrandoMesa !== null || (cuentaMesaActual.length === 0 && carritoActual.length === 0)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-bold text-xs shadow-lg transition-all cursor-pointer disabled:opacity-50"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span className="hidden sm:inline">Cobrar Mesa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalCobroMesa({
                        mesaNombre: getNombreMesa(mesaSeleccionada),
                        subtitulo: `Mesa ${getNombreMesa(mesaSeleccionada)} · ${cuentaMesaActual.length + carritoActual.length} artículos · Factura`,
                        total: desgloseMesaSeleccionada.totalFinal,
                        items: cuentaMesaActual,
                        esExpressConCarrito: carritoActual.length > 0,
                        modoFacturaInicial: true
                      });
                    }}
                    disabled={cobrandoMesa !== null || (cuentaMesaActual.length === 0 && carritoActual.length === 0)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600/30 hover:bg-cyan-600 text-cyan-200 hover:text-slate-950 border border-cyan-500/40 font-bold text-xs shadow-lg transition-all cursor-pointer disabled:opacity-50"
                    title="Emitir Factura Completa con NIF para el cliente"
                  >
                    <FileText className="h-4 w-4" />
                    <span className="hidden sm:inline">Facturar</span>
                  </button>
                </div>
              </div>

              {/* MAPA RÁPIDO DE MESAS (DISTRIBUCIÓN EN 2 FILAS SIN SCROLL HORIZONTAL) */}
              <div className="pt-2 border-t border-white/5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap text-[10px] font-bold text-slate-400">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="uppercase tracking-wider">Mapa Rápido de Mesas:</span>
                    {/* Píldoras de filtro rápido sincronizadas con mesas_local */}
                    <div className="inline-flex items-center bg-black/40 p-0.5 rounded-lg border border-white/10 gap-1">
                      <button
                        type="button"
                        onClick={() => setFiltroZonaMesas('todas')}
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          filtroZonaMesas === 'todas'
                            ? 'bg-cyan-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroZonaMesas('interior')}
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          filtroZonaMesas === 'interior'
                            ? 'bg-cyan-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        🏠 Interior
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroZonaMesas('terraza_fumadores')}
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          filtroZonaMesas === 'terraza_fumadores'
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        🚬 T. Fumadores
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroZonaMesas('terraza_no_fumadores')}
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                          filtroZonaMesas === 'terraza_no_fumadores'
                            ? 'bg-emerald-500 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        ☀️ T. No Fumadores
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-slate-500 inline-block" /> Libre
                    </span>
                    <span className="flex items-center gap-1 text-amber-300">
                      <span className="h-2 w-2 rounded-full bg-amber-400 inline-block" /> Ocupada
                    </span>
                    <span className="flex items-center gap-1 text-emerald-300">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block" /> Plato Listo
                    </span>
                    <span className="flex items-center gap-1 text-rose-300">
                      <span className="h-2 w-2 rounded-full bg-rose-500 inline-block" /> Pide Cuenta
                    </span>
                    <button
                      type="button"
                      onClick={() => setMostrarBandejaParaLlevar((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer transition-all ${
                        mostrarBandejaParaLlevar || reservasParaLlevarHoy.length > 0
                          ? 'bg-purple-500/20 border-purple-400/50 text-purple-200 hover:bg-purple-500/30'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>🥡 PARA LLEVAR ({reservasParaLlevarHoy.length})</span>
                    </button>
                  </div>
                </div>

                {mostrarBandejaParaLlevar && (
                  <div className="mt-2 p-3 rounded-2xl bg-purple-950/20 border border-purple-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-purple-300">
                        🥡 Bandeja de Pedidos PARA LLEVAR (Hoy)
                      </span>
                      <button
                        type="button"
                        onClick={() => setMostrarBandejaParaLlevar(false)}
                        className="text-slate-400 hover:text-white text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    {reservasParaLlevarHoy.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No hay pedidos para llevar activos hoy.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {reservasParaLlevarHoy.map((r) => {
                          const menus = Array.isArray(r.menus_reservados) ? r.menus_reservados : [];
                          return (
                            <div
                              key={r.id}
                              className="p-3 rounded-xl bg-black/40 border border-purple-500/25 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-black text-white">
                                  {r.origen === 'web' ? '🌐 ' : ''}
                                  {r.nombre_cliente}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono font-bold text-[10px]">
                                  {r.hora}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">Tel: {r.telefono}</div>
                              {menus.length > 0 && (
                                <div className="text-[11px] text-slate-300 space-y-0.5">
                                  {menus.map((m, idx) => (
                                    <div key={idx}>
                                      • <strong>{m.tipo}</strong>:{' '}
                                      {[m.primero, m.segundo, m.postre].filter(Boolean).join(' · ')}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex gap-1.5 pt-1">
                                {menus.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => volcarMenusReservaAComanda(r, false)}
                                    className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase cursor-pointer"
                                  >
                                    Volcar a Comanda
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => marcarReservaEstadoWaiter(r.id, 'finalizada')}
                                  className="py-1.5 px-2.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white font-bold text-[10px] uppercase cursor-pointer"
                                >
                                  Entregado
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1 pb-1">
                  {botonesMesasFiltradas.map((btn: BotonMesaConfig) => {
                    const nombreMesa = btn.nombreMesaDB;
                    const activa = mesaCoincide(mesaSeleccionada, btn.val);
                    const mesaAbiertaObj = mesasAbiertas.find((m) => mesaCoincide(m.mesa, btn.val));
                    const importeMesa = mesaAbiertaObj
                      ? calcularDesgloseMesa(nombreMesa, mesaAbiertaObj.items).totalFinal
                      : 0;
                    const estaOcupada = Boolean(mesaAbiertaObj && importeMesa > 0);
                    const platosListosCount = platosEnviadosCocina.filter(
                      (p) =>
                        mesaCoincide(p.mesa, btn.val) &&
                        (p.listo || p.estado === 'listo') &&
                        p.estado !== 'servido'
                    ).reduce((acc, p) => acc + (p.cantidad || 1), 0);
                    const tienePlatoListo = platosListosCount > 0;
                    const pideCuentaQR = mesasCuentaSolicitada.some((m) => mesaCoincide(m, btn.val));
                    const reservaMesa = obtenerReservaDeMesa(btn);

                    let colorClasses =
                      'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10';
                    if (pideCuentaQR) {
                      colorClasses =
                        'bg-rose-600/30 border-rose-500 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.35)]';
                    } else if (tienePlatoListo) {
                      colorClasses =
                        'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.35)] animate-pulse';
                    } else if (estaOcupada) {
                      colorClasses =
                        'bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.15)]';
                    } else if (reservaMesa) {
                      colorClasses =
                        'bg-cyan-500/15 border-cyan-400/60 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.15)]';
                    }

                    return (
                      <button
                        key={btn.val}
                        type="button"
                        onClick={() => setMesaSeleccionada(btn.val)}
                        title={
                          reservaMesa
                            ? `${reservaMesa.origen === 'web' ? 'Reserva WEB' : 'Reserva'}: ${reservaMesa.nombre_cliente} (${reservaMesa.telefono}) · ${reservaMesa.comensales}p · ${reservaMesa.hora}`
                            : undefined
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-black shrink-0 flex items-center gap-1.5 transition-all cursor-pointer ${colorClasses} ${
                          activa ? 'ring-2 ring-cyan-400 scale-[1.03]' : ''
                        }`}
                      >
                        <span>{btn.etiquetaBoton}</span>
                        {reservaMesa && (
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold flex items-center gap-1">
                            <span>{reservaMesa.origen === 'web' ? '🌐' : '📅'}</span>
                            <span>{reservaMesa.hora}</span>
                            <span className="max-w-[70px] truncate">{reservaMesa.nombre_cliente}</span>
                            <span>({reservaMesa.comensales}p)</span>
                            {reservaMesa.mesa_adicional_id && <span>+M</span>}
                          </span>
                        )}
                        {tienePlatoListo && (
                          <span
                            className="px-1.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 border border-emerald-400/50 text-[10px] font-black"
                            title="¡Plato listo en cocina para llevar a mesa!"
                          >
                            🟢{platosListosCount}
                          </span>
                        )}
                        {pideCuentaQR && <span title="¡Cuenta solicitada desde el QR!">🔔 Cuenta</span>}
                        {estaOcupada && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-white">
                            {importeMesa.toFixed(2)}€
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 w-full">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Buscar producto por nombre (Ignora la categoría)..."
                    value={busquedaNombre}
                    onChange={(e) => setBusquedaNombre(e.target.value)}
                    className="w-full bg-black/60 border border-white/15 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setModalPromocion({ importe: '', motivo: '' })}
                  title="Aplicar promoción que resta importe al total"
                  className="px-3 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-black text-emerald-300 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <span>🎁 Promoción</span>
                </button>
                <button
                  type="button"
                  onClick={() => cargarProductosCarta()}
                  disabled={loadingCarta}
                  title="Actualizar catálogo de artículos desde Supabase sin perder mesas ni comanda"
                  className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingCarta ? 'animate-spin' : ''}`} />
                  <span>Carta</span>
                </button>
              </div>
              <div className="flex gap-2 flex-wrap w-full">
                {categoriasDisponibles.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setCategoriaActiva(cat);
                      setBusquedaNombre('');
                    }}
                    className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                      categoriaActiva === cat && !busquedaNombre.trim() ? 'bg-amber-500 text-slate-950 shadow-md' : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {loadingCarta ? (
              <div className="text-center py-20 text-slate-500 text-sm">Cargando artículos...</div>
            ) : (
              <div className="space-y-3">
                {categoriaActiva.trim().toLowerCase() === 'libre' && !busquedaNombre.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      setModalLibre({
                        nombre: '',
                        precio: '',
                        destino: 'barra',
                        cantidad: '1',
                        nota: ''
                      })
                    }
                    className="w-full p-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 flex items-center justify-center gap-2 font-black text-sm cursor-pointer transition-all"
                  >
                    <Plus className="h-5 w-5" />
                    <span>Añadir Artículo Libre (Nombre y Precio al Momento)</span>
                  </button>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(busquedaNombre.trim()
                  ? obtenerCatalogoCompletoUnificado(productosCarta, categoriasDisponibles).filter((p) =>
                      p.nombre.toLowerCase().includes(busquedaNombre.trim().toLowerCase())
                    )
                  : obtenerProductosUnificadosPorCategoria(productosCarta, categoriaActiva)
                ).map((prod) => (
                    <div
                      key={`${prod.id}-${prod.nombre}`}
                      className={`p-3 rounded-2xl bg-[#0d0f17] border flex items-center justify-between gap-3 shadow-md transition-colors hover:bg-white/[0.02] ${
                        prod.es_combo ? 'border-amber-500/40 bg-amber-950/10' : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {prod.imagen_url ? (
                          <img
                            src={prod.imagen_url}
                            alt={prod.nombre}
                            className="h-12 w-12 rounded-xl object-cover border border-white/10 shrink-0"
                          />
                        ) : null}
                        <div>
                          <h4 className="font-bold text-white text-sm leading-tight">{prod.nombre}</h4>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-mono text-amber-400 font-bold text-xs">
                              {esProductoTostada(prod.nombre)
                                ? `Desde ${Number(prod.precio).toFixed(2)} €`
                                : `${Number(prod.precio).toFixed(2)} €`}
                            </span>
                            {esProductoTostada(prod.nombre) && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Media / Entera
                              </span>
                            )}
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                (prod.destino || 'barra').toLowerCase() === 'cocina'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                              }`}
                            >
                              {prod.destino || 'barra'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => clickAgregarAlCarrito(prod)}
                        className="h-10 w-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center cursor-pointer active:scale-95 transition-transform font-bold shrink-0 shadow-sm"
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="p-5 rounded-3xl bg-[#0d0f17] border border-white/10 space-y-4 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Resumen Mesa</span>
                  <h3 className="text-lg font-black text-white">{getNombreMesa(mesaSeleccionada)}</h3>
                </div>
                <div className="text-right">
                  {desgloseMesaSeleccionada.descuentoTotalImporte > 0 && (
                    <span className="text-xs line-through text-slate-500 font-mono block">
                      {desgloseMesaSeleccionada.subtotalBruto.toFixed(2)} €
                    </span>
                  )}
                  <span className="font-mono font-bold text-amber-400 text-base">
                    {desgloseMesaSeleccionada.totalFinal.toFixed(2)} €
                  </span>
                </div>
              </div>

              {desgloseMesaSeleccionada.totalFinal > 0 && (
                <div className="text-[11px] bg-black/30 p-2.5 rounded-xl border border-white/5 space-y-1">
                  {desgloseMesaSeleccionada.base_imponible_10 > 0 && (
                    <div className="flex justify-between text-slate-400 font-mono">
                      <span>IVA 10% (Base {desgloseMesaSeleccionada.base_imponible_10.toFixed(2)} €):</span>
                      <span className="text-slate-300">{desgloseMesaSeleccionada.iva_10.toFixed(2)} €</span>
                    </div>
                  )}
                  {desgloseMesaSeleccionada.base_imponible_21 > 0 && (
                    <div className="flex justify-between text-slate-400 font-mono">
                      <span>IVA 21% (Base {desgloseMesaSeleccionada.base_imponible_21.toFixed(2)} €):</span>
                      <span className="text-slate-300">{desgloseMesaSeleccionada.iva_21.toFixed(2)} €</span>
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const reservaActiva = obtenerReservaMesaSeleccionada();
                if (!reservaActiva) return null;
                const menus = Array.isArray(reservaActiva.menus_reservados)
                  ? reservaActiva.menus_reservados
                  : [];
                const mesaAdic = reservaActiva.mesa_adicional_id
                  ? mesasLocal.find((m) => String(m.id) === String(reservaActiva.mesa_adicional_id))
                  : null;
                const mesaPrinc = reservaActiva.mesa_id
                  ? mesasLocal.find((m) => String(m.id) === String(reservaActiva.mesa_id))
                  : null;
                return (
                  <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-cyan-300 flex items-center gap-1.5">
                        {reservaActiva.origen === 'web' ? '🌐 Reserva Web' : '📅 Reserva Mesa'} · {reservaActiva.hora}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          reservaActiva.estado === 'sentada'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {reservaActiva.estado}
                      </span>
                    </div>
                    <div className="text-slate-200">
                      <strong>{reservaActiva.nombre_cliente}</strong> · {reservaActiva.telefono} ·{' '}
                      <strong>{reservaActiva.comensales} pers.</strong>
                    </div>
                    {mesaAdic && (
                      <div className="text-[11px] text-amber-300 font-bold">
                        Grupo unido (&gt;4p): {mesaPrinc?.nombre || 'Mesa 1'} + {mesaAdic.nombre}
                      </div>
                    )}
                    {reservaActiva.notas && (
                      <div className="text-[11px] text-slate-400 italic">Notas: {reservaActiva.notas}</div>
                    )}
                    {menus.length > 0 && (
                      <div className="bg-black/40 border border-white/10 rounded-xl p-2 space-y-1 text-[11px]">
                        <div className="font-black text-amber-300">
                          🍽️ Menús pre-reservados ({menus.length}):
                        </div>
                        {menus.map((m, idx) => (
                          <div key={idx} className="text-slate-300">
                            • <strong>{m.tipo}</strong>:{' '}
                            {[m.primero, m.segundo, m.postre].filter(Boolean).join(' · ')}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {menus.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => volcarMenusReservaAComanda(reservaActiva, true)}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase cursor-pointer"
                        >
                          {reservaActiva.estado === 'confirmada'
                            ? 'Sentar y Volcar Menús a Comanda'
                            : 'Volcar Menús a Comanda'}
                        </button>
                      ) : reservaActiva.estado === 'confirmada' ? (
                        <button
                          type="button"
                          onClick={() => marcarReservaEstadoWaiter(reservaActiva.id, 'sentada')}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase cursor-pointer"
                        >
                          Sentar Cliente
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setReservaACambiarMesa(reservaActiva)}
                        className="py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 font-black text-[11px] uppercase cursor-pointer"
                      >
                        Cambiar mesa
                      </button>
                      <button
                        type="button"
                        onClick={() => marcarReservaEstadoWaiter(reservaActiva.id, 'finalizada')}
                        className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-[11px] uppercase cursor-pointer"
                      >
                        Finalizar
                      </button>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2 mt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">Artículos en Preticket:</span>
                    {cuentaMesaActual.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[9px] font-black uppercase">
                        Preticket · Sin cobrar
                      </span>
                    )}
                  </div>
                  {cuentaMesaActual.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalAuthDescuento({
                          abierto: true,
                          tipo: 'general',
                          mesaKey: getNombreMesa(mesaSeleccionada),
                          porcentajePropuesto: String(descuentoGeneralMesa[getNombreMesa(mesaSeleccionada)] || 10),
                          pinAdmin: ''
                        })
                      }
                      className="text-[11px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/30 cursor-pointer"
                    >
                      <Percent className="h-3 w-3" /> Dto. General
                    </button>
                  )}
                </div>

                {cuentaMesaActual.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Mesa vacía.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {cuentaMesaActual.map((item, idx) => {
                      const claveLinea = `${getNombreMesa(mesaSeleccionada)}__${item.nombre}`;
                      const dto = descuentosLineas[claveLinea] || 0;
                      const importeBruto = item.precio * item.cantidad;
                      const importeNeto = redondearMoneda(importeBruto * (1 - dto / 100));

                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-xs bg-black/40 px-3 py-2 rounded-xl border border-white/5 gap-2"
                        >
                          <div className="flex-1">
                            <span className="text-white">
                              <span className="text-amber-400 font-mono font-bold mr-2">{item.cantidad}x</span>
                              {item.nombre}
                            </span>
                            {dto > 0 && (
                              <span className="ml-2 text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-bold">
                                -{dto}%
                              </span>
                            )}
                          </div>
                          {!item.nombre.includes('├─') && (
                            <div className="flex items-center gap-1.5">
                              {item.precio !== 0 && (
                                <span className={`font-mono mr-1 ${importeNeto < 0 ? 'text-emerald-400 font-bold' : 'text-slate-300'}`}>
                                  {importeNeto.toFixed(2)} €
                                </span>
                              )}
                              <div className="flex items-center gap-0.5 bg-white/5 px-1 py-0.5 rounded-lg">
                                <button
                                  type="button"
                                  disabled={modificandoPreTicket !== null}
                                  onClick={() => modificarItemPreTicketMesa(getNombreMesa(mesaSeleccionada), item.nombre, 'restar')}
                                  className="text-slate-400 hover:text-white cursor-pointer px-1 py-0.5 bg-black/40 rounded disabled:opacity-40"
                                  title="Restar 1 unidad del preticket"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={modificandoPreTicket !== null}
                                  onClick={() => modificarItemPreTicketMesa(getNombreMesa(mesaSeleccionada), item.nombre, 'sumar')}
                                  className="text-slate-400 hover:text-white cursor-pointer px-1 py-0.5 bg-black/40 rounded disabled:opacity-40"
                                  title="Añadir 1 unidad al preticket"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={modificandoPreTicket !== null}
                                  onClick={() => modificarItemPreTicketMesa(getNombreMesa(mesaSeleccionada), item.nombre, 'eliminar')}
                                  className="text-rose-400 hover:text-rose-300 cursor-pointer px-1 py-0.5 bg-black/40 rounded disabled:opacity-40"
                                  title="Eliminar línea del preticket"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                              {item.precio > 0 && (
                                <button
                                  type="button"
                                  title="Aplicar descuento a este artículo (Requiere Admin)"
                                  onClick={() =>
                                    setModalAuthDescuento({
                                      abierto: true,
                                      tipo: 'linea',
                                      mesaKey: getNombreMesa(mesaSeleccionada),
                                      itemNombre: item.nombre,
                                      porcentajePropuesto: String(dto || 10),
                                      pinAdmin: ''
                                    })
                                  }
                                  className="p-1 rounded-lg bg-white/5 hover:bg-amber-500 hover:text-slate-950 text-slate-400 cursor-pointer"
                                >
                                  <Percent className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* BLOQUE DIVIDIDO: ENVIADO A COCINA (ESTADO EN TIEMPO REAL - EXCLUSIVO MESA SELECCIONADA) */}
              <div className="pt-4 mt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
                    <ChefHat className="h-4 w-4" /> Enviado a Cocina ({getNombreMesa(mesaSeleccionada)})
                  </span>
                  <div className="flex items-center gap-2">
                    {platosEnviadosCocina.some((p) => mesaCoincide(p.mesa, mesaSeleccionada) && (p.listo || p.estado === 'listo' || p.estado === 'servido')) && (
                      <button
                        type="button"
                        onClick={limpiarPlatosEntregadosMesaActual}
                        disabled={procesandoLimpiarEntregados}
                        className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-[10px] font-bold transition-all cursor-pointer shadow-sm flex items-center gap-1 disabled:opacity-50"
                        title="Limpiar platos entregados / listos de esta mesa"
                      >
                        <Check className="h-3 w-3" />
                        <span>{procesandoLimpiarEntregados ? 'Limpiando...' : 'Limpiar entregados'}</span>
                      </button>
                    )}
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                      {platosEnviadosCocina.filter((p) => mesaCoincide(p.mesa, mesaSeleccionada)).length} plato(s)
                    </span>
                  </div>
                </div>

                {platosEnviadosCocina.filter((p) => mesaCoincide(p.mesa, mesaSeleccionada)).length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic bg-black/30 px-3 py-2 rounded-xl border border-white/5">
                    No hay platos enviados a cocina en esta mesa.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {platosEnviadosCocina
                      .filter((p) => mesaCoincide(p.mesa, mesaSeleccionada))
                      .map((plato, pIdx) => {
                        const estaListo = plato.listo || plato.estado === 'listo';
                        const estaServido = plato.estado === 'servido';
                        const claveBloqueo = `${plato.comandaId}_${plato.itemIdx}`;
                        const estaProcesando = procesandoEntregado === claveBloqueo;

                        return (
                          <div
                            key={`${plato.comandaId}_${pIdx}`}
                            className={`flex items-center justify-between text-xs px-3 py-2 rounded-xl border transition-colors gap-2 ${
                              estaListo
                                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                                : estaServido
                                ? 'bg-emerald-950/20 border-emerald-500/20 text-emerald-300/80'
                                : 'bg-amber-950/20 border-amber-500/30 text-slate-200'
                            }`}
                          >
                            <div className="flex items-start gap-1.5 min-w-0 flex-1">
                              <span className="font-mono font-black text-amber-400 shrink-0">{plato.cantidad}x</span>
                              <span className="font-semibold break-words">{plato.nombre}</span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 border ${
                                  estaListo
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    : estaServido
                                    ? 'bg-emerald-500/10 text-emerald-300/70 border-emerald-500/20'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                }`}
                              >
                                {estaListo ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> ¡Listo!
                                  </>
                                ) : estaServido ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> Servido
                                  </>
                                ) : (
                                  <>
                                    <Clock className="h-3 w-3 animate-pulse" /> En Cocina
                                  </>
                                )}
                              </span>

                              <button
                                type="button"
                                disabled={estaProcesando}
                                onClick={() => marcarPlatoEntregado(plato)}
                                className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 shadow-sm disabled:opacity-50"
                                title="Marcar plato como entregado al cliente (retirar de cocina)"
                              >
                                <Check className="h-3 w-3" />
                                <span>{estaProcesando ? '...' : '✓ Entregado / Quitar'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {carritoActual.length > 0 && (
                <div className="pt-4 mt-4 border-t border-white/10 space-y-3">
                  <span className="text-xs font-bold text-cyan-400 block">
                    Nuevos a enviar al KDS ({totalCarritoActual.toFixed(2)} €):
                  </span>

                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {carritoActual.map((item) => (
                      <div
                        key={item.idCarritoUnico}
                        className="flex flex-col gap-2 text-xs bg-cyan-950/20 p-2.5 rounded-xl border border-cyan-500/20"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <span className="font-bold text-white break-words min-w-0 flex-1">{item.nombre}</span>
                          <div className="flex items-center gap-2">
                            <span className={`font-mono font-bold ${Number(item.precio) < 0 ? 'text-emerald-400' : 'text-cyan-400'}`}>
                              {item.nombre.includes('├─') ? '' : `${redondearMoneda(Number(item.precio) * item.cantidad).toFixed(2)} €`}
                            </span>
                            
                            <div className="flex gap-1 bg-white/5 px-1 py-0.5 rounded-lg items-center">
                              {!item.nombre.includes('├─') && (
                                <button
                                  type="button"
                                  onClick={() => setModalNotaItem({ idCarritoUnico: item.idCarritoUnico, nombre: item.nombre, notaActual: item.notaExtra || '' })}
                                  className="text-cyan-400 hover:text-cyan-300 mr-1 p-1 rounded hover:bg-cyan-950/50 cursor-pointer"
                                >
                                  <PenLine className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => cambiarCantidadCarrito(item.idCarritoUnico, -1)}
                                className="text-slate-400 hover:text-white cursor-pointer px-1.5 py-1 bg-black/40 rounded-md"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="font-mono font-bold text-white w-4 text-center">{item.cantidad}</span>
                              <button
                                onClick={() => cambiarCantidadCarrito(item.idCarritoUnico, 1)}
                                className="text-slate-400 hover:text-white cursor-pointer px-1.5 py-1 bg-black/40 rounded-md"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                        {item.notaExtra && (
                          <div className="text-[10px] text-cyan-200 bg-cyan-900/40 p-1.5 rounded-lg border border-cyan-500/20">
                            ✏️ Nota: {item.notaExtra}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-cyan-500/40 cursor-pointer select-none text-xs text-slate-200 transition-colors">
                    <input
                      type="checkbox"
                      checked={enviarBarraAKds}
                      onChange={(e) => setEnviarBarraAKds(e.target.checked)}
                      className="h-4 w-4 rounded accent-cyan-500 cursor-pointer"
                    />
                    <span className="font-semibold">Enviar barra a pantalla KDS</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setModalCuentasAparcadas(true)}
                      className="py-3 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-400 hover:bg-purple-600 hover:text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-colors"
                    >
                      <Save className="h-4 w-4" /> Aparcar
                    </button>
                    <button
                      disabled={enviando}
                      onClick={enviarPedido}
                      className="py-3 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-95 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" /> {enviando ? 'Enviando...' : 'Enviar'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* COBRO UNIFICADO Y FACTURACIÓN DE MESA */}
            <div className="p-4 rounded-3xl bg-[#0d0f17] border border-amber-500/30 space-y-2.5 shadow-xl">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-400">
                <span>Cobro & Facturación ({getNombreMesa(mesaSeleccionada)})</span>
                <span className="font-mono text-white font-bold text-sm">{desgloseMesaSeleccionada.totalFinal.toFixed(2)} €</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={
                    enviando ||
                    cobrandoMesa !== null ||
                    (cuentaMesaActual.length === 0 && carritoActual.length === 0)
                  }
                  onClick={() => {
                    setModalCobroMesa({
                      mesaNombre: getNombreMesa(mesaSeleccionada),
                      subtitulo: `Mesa ${getNombreMesa(mesaSeleccionada)} · ${cuentaMesaActual.length + carritoActual.length} artículos`,
                      total: desgloseMesaSeleccionada.totalFinal,
                      items: cuentaMesaActual,
                      esExpressConCarrito: carritoActual.length > 0,
                      modoFacturaInicial: false
                    });
                  }}
                  className="sm:col-span-2 py-3.5 px-3 rounded-2xl bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>🖨️ 💳 Cobrar Mesa ({desgloseMesaSeleccionada.totalFinal.toFixed(2)} €)</span>
                </button>
                <button
                  type="button"
                  disabled={
                    enviando ||
                    cobrandoMesa !== null ||
                    (cuentaMesaActual.length === 0 && carritoActual.length === 0)
                  }
                  onClick={() => {
                    setModalCobroMesa({
                      mesaNombre: getNombreMesa(mesaSeleccionada),
                      subtitulo: `Mesa ${getNombreMesa(mesaSeleccionada)} · ${cuentaMesaActual.length + carritoActual.length} artículos · Factura`,
                      total: desgloseMesaSeleccionada.totalFinal,
                      items: cuentaMesaActual,
                      esExpressConCarrito: carritoActual.length > 0,
                      modoFacturaInicial: true
                    });
                  }}
                  className="py-3.5 px-2 rounded-2xl bg-cyan-600/30 hover:bg-cyan-600 text-cyan-200 hover:text-slate-950 border border-cyan-500/40 font-black text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Emitir Factura Completa con NIF para el cliente"
                >
                  <FileText className="h-4 w-4" />
                  <span>📄 Facturar</span>
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* VISTA COMPLETA DEDICADA DE BARRA */}
      {vistaSeccion === 'barra' && (
        <main className="flex-1 max-w-7xl w-full mx-auto pb-24">
          <BarraView
            productos={productosCarta}
            camareroNombre={camareroActivo?.nombre || 'Barra'}
            configFiscal={configFiscal}
            cajaHoyId={cajaHoy?.estado === 'abierta' ? cajaHoy.id : undefined}
            onAlerta={mostrarAlerta}
            modoIncrustado={true}
            preciosTostadaCarta={preciosTostadaCarta}
            menuHoySemanal={menuHoySemanal}
            bebidasMenuCatalogo={bebidasMenuCatalogo}
            menuProductosInfo={menuProductosInfo}
          />
        </main>
      )}

      {vistaSeccion === 'mesas_abiertas' && (
        <main className="flex-1 max-w-5xl w-full mx-auto space-y-6 pb-24">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-xl font-bold text-white">📋 Mesas Activas sin cobrar</h2>
            <button
              type="button"
              onClick={refrescarMesasManual}
              disabled={refrescandoMesas}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-4 w-4 ${refrescandoMesas ? 'animate-spin' : ''}`} />
              <span>{refrescandoMesas ? 'Sincronizando...' : 'Refrescar Mesas'}</span>
            </button>
          </div>

          {mesasAbiertas.length === 0 ? (
            <div className="text-center py-20 text-slate-500">
              <p className="font-semibold">No hay mesas abiertas por cobrar.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mesasAbiertas.map((m) => {
                const desglose = calcularDesgloseMesa(m.mesa, m.items);
                const estaCobrandoEstaMesa = cobrandoMesa === m.mesa;
                return (
                  <div key={m.id} className="p-5 rounded-3xl bg-[#0d0f17] border border-white/10 space-y-4 shadow-xl">
                    <div className="flex justify-between items-center border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm px-3 py-1 rounded-xl bg-amber-500 text-slate-950 uppercase">
                          {m.mesa}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[9px] font-black uppercase">
                          Preticket
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={imprimiendoPreTicket}
                          onClick={() => imprimirPreTicketCuenta(m.mesa, m.items)}
                          className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-cyan-500 hover:text-slate-950 transition-colors disabled:opacity-50"
                          title="Imprimir Preticket (no válido como ticket definitivo)"
                        >
                          <Printer className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={cobrandoMesa !== null}
                          onClick={() => abrirModalTraspaso(m.mesa)}
                          title="Mover ticket a otra mesa"
                          className="px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-sky-500 hover:text-slate-950 transition-colors disabled:opacity-50"
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={cobrandoMesa !== null}
                          onClick={() =>
                            setModalAuthDescuento({
                              abierto: true,
                              tipo: 'general',
                              mesaKey: m.mesa,
                              porcentajePropuesto: String(descuentoGeneralMesa[m.mesa] || 10),
                              pinAdmin: ''
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-amber-500 hover:text-slate-950 transition-colors disabled:opacity-50"
                        >
                          <Percent className="h-3 w-3" />
                        </button>
                        <div className="text-right ml-2">
                          {desglose.descuentoTotalImporte > 0 && (
                            <span className="text-[11px] line-through text-slate-500 font-mono block">
                              {desglose.subtotalBruto.toFixed(2)} €
                            </span>
                          )}
                          <span className="font-mono text-xl font-black text-amber-400">
                            {desglose.totalFinal.toFixed(2)} €
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {m.items.map((it, iIdx) => {
                        const claveLinea = `${m.mesa}__${it.nombre}`;
                        const dto = descuentosLineas[claveLinea] || 0;
                        const neto = redondearMoneda(it.precio * it.cantidad * (1 - dto / 100));
                        return (
                          <div
                            key={iIdx}
                            className="flex items-center justify-between text-xs bg-black/40 px-3 py-2 rounded-xl"
                          >
                            <span className="text-slate-200">
                              <span className="text-amber-400 font-mono font-bold mr-1.5">{it.cantidad}x</span>
                              {it.nombre}
                              {dto > 0 && (
                                <span className="ml-1.5 text-[10px] text-amber-400 font-bold">(-{dto}%)</span>
                              )}
                            </span>
                            {!it.nombre.includes('├─') && it.precio !== 0 && (
                              <div className="flex items-center gap-2">
                                <span className={`font-mono ${neto < 0 ? 'text-emerald-400 font-bold' : 'text-slate-300'}`}>
                                  {neto.toFixed(2)} €
                                </span>
                                {it.precio > 0 && (
                                  <button
                                    type="button"
                                    disabled={cobrandoMesa !== null}
                                    onClick={() =>
                                      setModalAuthDescuento({
                                        abierto: true,
                                        tipo: 'linea',
                                        mesaKey: m.mesa,
                                        itemNombre: it.nombre,
                                        porcentajePropuesto: String(dto || 10),
                                        pinAdmin: ''
                                      })
                                    }
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-500 hover:text-slate-950 text-slate-400 cursor-pointer transition-colors disabled:opacity-50"
                                  >
                                    <Percent className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Desglose rápido de IVA (10% / 21%) */}
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono text-slate-400 pt-1">
                      {desglose.base_imponible_10 > 0 && (
                        <span className="bg-black/40 px-2 py-1 rounded-lg border border-white/5">
                          Base 10%: {desglose.base_imponible_10.toFixed(2)} € | IVA 10%: {desglose.iva_10.toFixed(2)} €
                        </span>
                      )}
                      {desglose.base_imponible_21 > 0 && (
                        <span className="bg-black/40 px-2 py-1 rounded-lg border border-white/5">
                          Base 21%: {desglose.base_imponible_21.toFixed(2)} € | IVA 21%: {desglose.iva_21.toFixed(2)} €
                        </span>
                      )}
                    </div>

                    {/* Sub-bloque dividido: Enviado a Cocina de esta mesa */}
                    {platosEnviadosCocina.some((p) => p.mesa === m.mesa) && (
                      <div className="pt-2.5 border-t border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase text-orange-400 flex items-center gap-1">
                            <ChefHat className="h-3.5 w-3.5" /> Enviado a Cocina
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {platosEnviadosCocina.filter((p) => p.mesa === m.mesa && (p.listo || p.estado === 'listo' || p.estado === 'servido')).length}/
                            {platosEnviadosCocina.filter((p) => p.mesa === m.mesa).length} listos
                          </span>
                        </div>
                        <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                          {platosEnviadosCocina
                            .filter((p) => p.mesa === m.mesa)
                            .map((plato, pIdx) => {
                              const estaListo = plato.listo || plato.estado === 'listo' || plato.estado === 'servido';
                              return (
                                <div
                                  key={`mesa_kds_${plato.comandaId}_${pIdx}`}
                                  className={`flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg border ${
                                    estaListo
                                      ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                                      : 'bg-amber-950/20 border-amber-500/30 text-slate-200'
                                  }`}
                                >
                                  <span className="truncate">
                                    <strong className="font-mono text-amber-400 mr-1.5">{plato.cantidad}x</strong>
                                    {plato.nombre}
                                  </span>
                                  <span
                                    className={`shrink-0 ml-2 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 ${
                                      estaListo
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    }`}
                                  >
                                    {estaListo ? (
                                      <>
                                        <CheckCircle2 className="h-3 w-3" /> {plato.estado === 'servido' ? 'Servido' : '¡Listo!'}
                                      </>
                                    ) : (
                                      <>
                                        <Clock className="h-3 w-3 animate-pulse" /> En Cocina
                                      </>
                                    )}
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-white/10">
                      <button
                        type="button"
                        disabled={cobrandoMesa !== null}
                        onClick={() => {
                          setModalCobroMesa({
                            mesaNombre: m.mesa,
                            subtitulo: `${m.mesa} · ${m.items.length} artículos`,
                            total: desglose.totalFinal,
                            items: m.items,
                            esExpressConCarrito: false,
                            modoFacturaInicial: false
                          });
                        }}
                        className="col-span-2 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>{estaCobrandoEstaMesa ? 'Cobrando...' : `Cobrar Mesa (${desglose.totalFinal.toFixed(2)} €)`}</span>
                      </button>
                      <button
                        type="button"
                        disabled={cobrandoMesa !== null}
                        onClick={() => {
                          setModalCobroMesa({
                            mesaNombre: m.mesa,
                            subtitulo: `${m.mesa} · ${m.items.length} artículos · Factura`,
                            total: desglose.totalFinal,
                            items: m.items,
                            esExpressConCarrito: false,
                            modoFacturaInicial: true
                          });
                        }}
                        className="py-3 rounded-xl bg-cyan-600/30 hover:bg-cyan-600 text-cyan-200 hover:text-slate-950 border border-cyan-500/40 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Emitir Factura Completa con NIF para el cliente"
                      >
                        <FileText className="h-4 w-4" /> Facturar
                      </button>
                      <button
                        type="button"
                        disabled={cobrandoMesa !== null}
                        onClick={() => initCobroParcial(m)}
                        className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Split className="h-4 w-4" /> Dividir
                      </button>
                      <button
                        type="button"
                        disabled={cobrandoMesa !== null}
                        onClick={() => abrirModalTraspaso(m.mesa)}
                        className="py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Mover ticket a otra mesa (libre u ocupada)"
                      >
                        <ArrowRightLeft className="h-4 w-4" /> Mover
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {vistaSeccion === 'caja' && (
        <main className="flex-1 max-w-4xl w-full mx-auto space-y-6 pb-24">
          {cajaAtrasada && (
            <div className="p-6 rounded-3xl bg-rose-950/40 border border-rose-500/50 space-y-5 shadow-xl">
              <div className="flex items-center gap-3 text-rose-400 border-b border-rose-500/30 pb-4">
                <AlertTriangle className="h-6 w-6" />
                <h2 className="text-xl font-bold text-white">¡Caja anterior abierta!</h2>
              </div>
              <p className="text-sm text-slate-300">
                Tienes que cerrar la caja del día <strong className="text-rose-400">{cajaAtrasada.fecha}</strong> antes
                de poder cobrar nada hoy.
              </p>
              <button
                type="button"
                disabled={cargandoCierreCaja || procesandoArqueo}
                onClick={abrirModalCierreCaja}
                className="w-full py-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {cargandoCierreCaja ? 'Cargando datos de caja...' : 'Forzar Cierre de Caja Atrasada'}
              </button>
            </div>
          )}

          {!cajaHoy && !cajaAtrasada ? (
            <div className="p-6 rounded-3xl bg-[#0d0f17] border border-amber-500/40 space-y-5 shadow-xl">
              <div className="flex items-center gap-3 text-amber-400 border-b border-white/10 pb-4">
                <LockOpen className="h-6 w-6" />
                <h2 className="text-xl font-bold text-white">Apertura de Turno</h2>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300 uppercase">Fondo Inicial / Remanente (€)</label>
                <input
                  type="number"
                  step="0.01"
                  value={remanenteAperturaInput}
                  onChange={(e) => setRemanenteAperturaInput(e.target.value)}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-lg font-mono font-bold text-white focus:border-amber-400"
                />
              </div>
              <button
                type="button"
                disabled={procesandoApertura}
                onClick={abrirModalAperturaCaja}
                className="w-full py-4 rounded-xl bg-amber-500 text-slate-950 font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
              >
                <LockOpen className="h-5 w-5" /> Abrir Caja / Turno
              </button>
            </div>
          ) : cajaHoy ? (
            <div className="p-6 rounded-3xl bg-[#0d0f17] border border-cyan-500/40 space-y-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-3 text-cyan-400">
                  <Calculator className="h-6 w-6" />
                  <h2 className="text-xl font-bold text-white">Arqueo, Tickets Legales y Facturación (Hoy)</h2>
                </div>
                <span
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    cajaHoy.estado === 'abierta'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-rose-500/20 text-rose-400'
                  }`}
                >
                  {cajaHoy.estado === 'abierta' ? 'Turno Abierto' : 'Caja Cerrada'}
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div className="bg-black/40 p-4 rounded-2xl border border-white/5 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase">Fondo Inicial:</span>
                  <p className="font-mono text-lg font-black text-white">
                    {Number(cajaHoy.remanente_apertura).toFixed(2)} €
                  </p>
                </div>
                <div className="bg-black/40 p-4 rounded-2xl border border-white/5 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase">Total Tarjeta:</span>
                  <p className="font-mono text-lg font-black text-cyan-400">
                    {Number(cajaHoy.total_tarjeta).toFixed(2)} €
                  </p>
                </div>
                <div className="bg-black/40 p-4 rounded-2xl border border-white/5 space-y-1">
                  <span className="text-xs text-slate-400 font-bold uppercase">Total Efectivo:</span>
                  <p className="font-mono text-lg font-black text-emerald-400">
                    {Number(cajaHoy.total_efectivo).toFixed(2)} €
                  </p>
                </div>
                <div className="bg-sky-950/20 p-4 rounded-2xl border border-sky-500/30">
                  <span className="text-xs font-bold text-sky-400 uppercase">Teórico en Cajón:</span>
                  <p className="font-mono text-2xl font-black text-white mt-1">
                    {redondearMoneda(Number(cajaHoy.remanente_apertura) + Number(cajaHoy.total_efectivo)).toFixed(2)} €
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setModalCajaManual({ abierto: true, tipo: 'ENTRADA' })}
                  disabled={cajaHoy.estado === 'cerrada' || procesandoCajaManual}
                  className="flex-1 py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/30 font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  <TrendingUp className="h-4 w-4" /> Entrada Manual
                </button>
                <button
                  onClick={() => setModalCajaManual({ abierto: true, tipo: 'SALIDA' })}
                  disabled={cajaHoy.estado === 'cerrada' || procesandoCajaManual}
                  className="flex-1 py-3 rounded-xl bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  <TrendingDown className="h-4 w-4" /> Salida / Pago
                </button>
              </div>

              <div className="space-y-3 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-cyan-400" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      Tickets y Facturas Emitidos Hoy ({facturasHoy.length})
                    </h4>
                  </div>
                </div>

                {facturasAgrupadas.length === 0 ? (
                  <p className="text-xs text-slate-500 italic text-center py-8 bg-black/20 rounded-2xl border border-white/5">
                    Aún no se han emitido tickets fiscales hoy.
                  </p>
                ) : (
                  <div className="max-h-96 overflow-y-auto space-y-3 pr-1">
                    {facturasAgrupadas.map((fRaiz) => (
                      <div key={fRaiz.id} className="bg-white/[0.02] p-2 rounded-2xl border border-white/5 shadow-sm">
                        {renderTicket(fRaiz, 0)}
                        {fRaiz.hijos && fRaiz.hijos.length > 0 && (
                          <div className="pl-4 sm:pl-8 border-l-2 border-white/10 ml-4 sm:ml-6 relative mt-2 space-y-2">
                            {fRaiz.hijos.map((hijo1: any) => (
                              <React.Fragment key={hijo1.id}>
                                {renderTicket(hijo1, 1)}
                                {hijo1.hijos && hijo1.hijos.length > 0 && (
                                  <div className="pl-4 sm:pl-8 border-l-2 border-white/10 ml-4 sm:ml-6 relative mt-2 space-y-2">
                                    {hijo1.hijos.map((hijo2: any) => renderTicket(hijo2, 2))}
                                  </div>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {cajaHoy.estado !== 'abierta' && (
                <button
                  type="button"
                  disabled={procesandoApertura}
                  onClick={abrirModalAperturaCaja}
                  className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[0_0_25px_rgba(16,185,129,0.4)] disabled:opacity-50"
                >
                  <LockOpen className="h-5 w-5" /> Abrir Caja / Turno
                </button>
              )}

              {cajaHoy.estado === 'abierta' && (
                <>
                  <div className="hidden">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-amber-400">Efectivo Real Contado en Cajón (€)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={efectivoRealInput}
                        onChange={(e) => setEfectivoRealInput(e.target.value)}
                        className="w-full bg-black/60 border border-amber-500/40 rounded-xl px-4 py-4 text-lg font-mono font-bold text-amber-400 focus:border-amber-400"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-300">Fondo a dejar para mañana (€)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={remanenteCierreInput}
                        onChange={(e) => setRemanenteCierreInput(e.target.value)}
                        className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-4 text-lg font-mono font-bold text-white focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={cargandoCierreCaja || procesandoArqueo}
                    onClick={abrirModalCierreCaja}
                    className="w-full py-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg disabled:opacity-50"
                  >
                    <Lock className="h-5 w-5" /> {cargandoCierreCaja ? 'Cargando...' : 'Cerrar Caja y Terminar Turno'}
                  </button>
                </>
              )}
            </div>
          ) : null}
        </main>
      )}

      {vistaSeccion === 'reservas' && (
        <main className="flex-1 max-w-5xl w-full mx-auto pb-24">
          <MesasReservasPanel notificar={(txt, tipo) => mostrarAlerta(txt, tipo === 'ok' ? 'exito' : tipo === 'error' ? 'error' : 'aviso')} />
        </main>
      )}

      {/* ACCESO RÁPIDO DE FICHAJE PARA PERSONAL DE SALA / CAMAREROS */}
      <QuickClockInModal
        isOpen={mostrarFichajeRapido}
        onClose={() => setMostrarFichajeRapido(false)}
        pantallaOrigen="camarero"
      />

      <FidelidadScannerModal
        open={mostrarEscanerFidelidad}
        onClose={() => setMostrarEscanerFidelidad(false)}
        staffPin={staffPinFidelidad || undefined}
      />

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
          mesasPreload={mesasLocal.map((m) => ({
            id: String(m.id),
            nombre: m.nombre,
            zona: m.zona,
            activa: m.activa,
            capacidad: m.capacidad ?? 4
          }))}
          excluirReservaMesaId={reservaACambiarMesa.id}
          excluirReservaGuisoId={
            (reservaACambiarMesa as any).reserva_guiso_id || null
          }
          onConfirmar={async (nuevaMesaId, nuevaMesaAdicionalId) => {
            const res = await cambiarMesaReservaMesa({
              reservaId: reservaACambiarMesa.id,
              nuevaMesaId,
              nuevaMesaAdicionalId,
              mesas: mesasLocal.map((m) => ({
                id: String(m.id),
                nombre: m.nombre,
                zona: m.zona,
                activa: m.activa,
                capacidad: m.capacidad ?? 4
              }))
            });
            if (res.ok) {
              await cargarReservasHoy();
              mostrarAlerta(res.mensaje || 'Mesa actualizada.', 'exito');
            } else if (res.error) {
              mostrarAlerta(res.error, 'error');
            }
            return res;
          }}
        />
      )}
    </div>
  );
}
