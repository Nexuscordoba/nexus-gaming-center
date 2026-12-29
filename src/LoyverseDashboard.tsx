// src/LoyverseDashboard.tsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import JSZip from 'jszip';
import { supabase } from './supabase';
import { obtenerCajaAbiertaUnica } from './concurrencyHelpers';
import HistorialCajas from './HistorialCajas';
import {
  FiltroFechaVentasBar,
  type ModoFiltroFecha,
  formatearFechaLocalYMD,
  obtenerRangoSemanaLunesADomingo,
  obtenerRangoMes,
  obtenerEtiquetaPeriodoVentas
} from './FiltroFechaVentasBar';
import GuisosAdminPanel from './GuisosAdminPanel';
import MesasReservasPanel from './MesasReservasPanel';
import ComidasNavidadBackofficePanel from './ComidasNavidadBackofficePanel';
import EventosBackofficePanel from './EventosBackofficePanel';
import EscapeLabBackofficePanel from './EscapeLabBackofficePanel';
import MenuDiarioSemanalPanel from './MenuDiarioSemanalPanel';
import CalculadoraEscandallos from './CalculadoraEscandallos';
import FidelidadBackofficePanel from './FidelidadBackofficePanel';
import ProyectosBackofficePanel from './ProyectosBackofficePanel';
import BackupBackofficePanel from './BackupBackofficePanel';
import { VentasPorHorasModal } from './VentasPorHorasModal';
import { guardarPinSesionStaff } from './fidelidadService';
import { SelectorAlergenosChips } from './AlergenosUI';
import { normalizarListaAlergenos } from './alergenos';
import { esCategoriaCocinaPorNombre, esCategoriaMenuCocina } from './catalogoTpvUnificado';
import './backofficeLight.css';
import {
  CornerDownRight,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  Edit,
  Trash2,
  Clock,
  Printer,
  Download,
  Calendar,
  FileText,
  ExternalLink,
  RefreshCw,
  X,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  FolderArchive,
  Upload,
  MapPin,
  Phone,
  CalendarPlus,
  UserCheck,
  KeyRound,
  Palmtree,
  AlertTriangle,
  CheckCircle2,
  Database,
  Mail,
  Menu,
  ChevronDown,
  Sun,
  Moon,
  Lock
} from 'lucide-react';
import {
  BUCKET_EMPLEADO_DOCUMENTOS,
  abrirDocumentoEmpleadoFirmado,
  calcularPuntualidadFichaje,
  extraerRutaEmpleadoDocumento,
  obtenerBadgePuntualidad,
  sanitizarNombreArchivo,
  type TurnoSemanal
} from './personalUtils';
import { imprimirInformeInspeccionLaboral } from './InspectionReportPrint';
import {
  obtenerConfiguracionFiscal,
  calcularDesgloseImpuestosLineas,
  imprimirDocumentoFiscalHTML,
  exportarTicketsAExcelCSV,
  exportarTicketsAPDF,
  calcularCosteIngredienteEscandallo,
  obtenerFactorConversion,
  redondearMoneda,
  type ConfiguracionFiscal,
  type LineaTicketFiscal,
  type UnidadMedida
} from './fiscalService';

interface BackofficeProps {
  onBack?: () => void;
  initialTab?: 'resumen' | 'tickets' | 'articulos' | 'inventario' | 'guisos' | 'mesas' | 'navidad' | 'eventos' | 'escape' | 'fidelidad' | 'proyectos' | 'empleados' | 'configuracion' | 'gastos';
}

const LIMITE_SUPABASE_DB_MB = 500;
const LIMITE_RESEND_MENSUAL = 3000;
const SUPABASE_PANEL_USAGE_URL = 'https://supabase.com/dashboard/project/buwzeodmfhagcrvqjuim/reports/database';

const TABLAS_CUOTA_LABELS: Array<{ key: string; label: string }> = [
  { key: 'facturas_tickets', label: 'Facturas / Tickets' },
  { key: 'comandas_cocina', label: 'Comandas Cocina' },
  { key: 'tickets_barra', label: 'Tickets Barra' },
  { key: 'reservas_mesas', label: 'Reservas Mesas' },
  { key: 'fichajes', label: 'Fichajes' },
  { key: 'movimientos_stock', label: 'Movimientos Stock' }
];

const obtenerEstiloCuota = (porcentaje: number) => {
  if (porcentaje >= 85) {
    return {
      nivel: 'critico' as const,
      etiqueta: 'Crítico (≥ 85%)',
      barraClass: 'bg-rose-500',
      textoClass: 'text-rose-400',
      badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      alertaClass: 'bg-rose-500/10 border-rose-500/30 text-rose-200'
    };
  }
  if (porcentaje >= 70) {
    return {
      nivel: 'aviso' as const,
      etiqueta: 'Atención (70%-84%)',
      barraClass: 'bg-amber-500',
      textoClass: 'text-amber-400',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      alertaClass: 'bg-amber-500/10 border-amber-500/30 text-amber-200'
    };
  }
  return {
    nivel: 'ok' as const,
    etiqueta: 'Óptimo (< 70%)',
    barraClass: 'bg-emerald-500',
    textoClass: 'text-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    alertaClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
  };
};

interface MetricasBdCuota {
  db_bytes: number;
  tablas: Record<string, number>;
  medido_en?: string;
}

interface MetricasResendCuota {
  enviadosHoy: number;
  enviadosMes: number;
  erroresMes: number;
  limiteMensual?: number;
  fuente?: 'resend_live' | 'log_local';
  avisoLive?: string | null;
  medido_en?: string;
}

interface IngredienteEscandalloUI {
  ingrediente_id: string;
  nombre_ingrediente: string;
  ingrediente_activo?: boolean;
  cantidad: number;
  unidad_uso: UnidadMedida;
  unidad_base: UnidadMedida;
  coste_base: number;
  merma_porcentaje: number;
  coste_calculado: number;
}

interface IngredienteElaboracionUI {
  ingrediente_id: string;
  nombre: string;
  cantidad: number;
  unidad_uso: UnidadMedida;
  unidad_base: UnidadMedida;
  coste_calculado: number;
}

interface OpcionComboUI {
  nombre: string;
  destino: 'barra' | 'cocina';
}

interface PasoComboUI {
  titulo: string;
  opciones: OpcionComboUI[];
}

const factorConversionUnidades = (unidadUso: UnidadMedida, unidadBase: UnidadMedida): number => {
  if (unidadUso === unidadBase) return 1;
  if (unidadUso === 'g' && unidadBase === 'kg') return 0.001;
  if (unidadUso === 'kg' && unidadBase === 'g') return 1000;
  if (unidadUso === 'ml' && unidadBase === 'l') return 0.001;
  if (unidadUso === 'l' && unidadBase === 'ml') return 1000;
  if (unidadUso === 'cl' && unidadBase === 'l') return 0.01;
  if (unidadUso === 'l' && unidadBase === 'cl') return 100;
  if (unidadUso === 'cl' && unidadBase === 'ml') return 10;
  if (unidadUso === 'ml' && unidadBase === 'cl') return 0.1;
  return obtenerFactorConversion(unidadBase, unidadUso);
};

const CATEGORIAS_INGRESO_MOV = [
  { value: 'VENTAS_TPV', label: 'Ventas TPV / Cafetería' },
  { value: 'EVENTOS_EXTRAS', label: 'Eventos / Escape Rooms / Extras' },
  { value: 'APORTACIONES_CAPITAL', label: 'Aportaciones / Capital' },
  { value: 'PATROCINIOS_OTROS', label: 'Patrocinios / Otros Ingresos' }
] as const;

const CATEGORIAS_GASTO_MOV = [
  { value: 'MATERIA_PRIMA', label: 'Materia Prima / Mercancía / Bebidas' },
  { value: 'SUMINISTROS', label: 'Suministros (Luz, Agua, Red)' },
  { value: 'CANON_ALQUILER', label: 'Canon / Alquiler Local' },
  { value: 'PERSONAL', label: 'Nóminas / Personal' },
  { value: 'EQUIPAMIENTO', label: 'Equipamiento / Reparaciones' },
  { value: 'MARKETING_VARIOS', label: 'Marketing / Software / Varios' }
] as const;

const ETIQUETAS_CATEGORIA_MOV: Record<string, string> = {
  VENTAS_TPV: 'Ventas TPV / Cafetería',
  EVENTOS_EXTRAS: 'Eventos / Extras',
  APORTACIONES_CAPITAL: 'Aportaciones / Capital',
  PATROCINIOS_OTROS: 'Patrocinios / Otros',
  MATERIA_PRIMA: 'Materia Prima / Mercancía',
  SUMINISTROS: 'Suministros (Luz, Agua, Red)',
  CANON_ALQUILER: 'Canon / Alquiler Local',
  PERSONAL: 'Nóminas / Personal',
  EQUIPAMIENTO: 'Equipamiento / Reparaciones',
  MARKETING_VARIOS: 'Marketing / Varios'
};

const normalizarCategoriaMovimiento = (cat: string, tipo: 'INGRESO' | 'GASTO'): string => {
  const codigosValidos = new Set(Object.keys(ETIQUETAS_CATEGORIA_MOV));
  if (codigosValidos.has(cat)) return cat;

  const lower = String(cat || '').toLowerCase();
  if (tipo === 'INGRESO') {
    if (lower.includes('venta') || lower.includes('tpv')) return 'VENTAS_TPV';
    if (lower.includes('evento') || lower.includes('escape') || lower.includes('guiso') || lower.includes('extra')) {
      return 'EVENTOS_EXTRAS';
    }
    if (lower.includes('aporta') || lower.includes('capital')) return 'APORTACIONES_CAPITAL';
    return 'PATROCINIOS_OTROS';
  }
  if (lower.includes('materia') || lower.includes('mercanc') || lower.includes('bebida') || lower.includes('aliment')) {
    return 'MATERIA_PRIMA';
  }
  if (lower.includes('suministro') || lower.includes('luz') || lower.includes('agua')) return 'SUMINISTROS';
  if (lower.includes('alquiler') || lower.includes('canon')) return 'CANON_ALQUILER';
  if (lower.includes('personal') || lower.includes('nómina') || lower.includes('nomina')) return 'PERSONAL';
  if (lower.includes('equip') || lower.includes('reparac') || lower.includes('mantenimiento')) return 'EQUIPAMIENTO';
  return 'MARKETING_VARIOS';
};

const METODOS_PAGO_MOV = [
  { value: 'TRANSFERENCIA', label: 'Transferencia Bancaria' },
  { value: 'TARJETA', label: 'Tarjeta Bancaria' },
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'DOMICILIACION', label: 'Domiciliación Recibo' },
  { value: 'BIZUM', label: 'Bizum' },
  { value: 'PAGARE_CHEQUE', label: 'Pagaré / Cheque' }
] as const;

const ETIQUETAS_METODO_PAGO_MOV: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta Bancaria',
  TRANSFERENCIA: 'Transferencia Bancaria',
  DOMICILIACION: 'Domiciliación Recibo',
  BIZUM: 'Bizum',
  PAGARE_CHEQUE: 'Pagaré / Cheque'
};

const normalizarMetodoPagoMovimiento = (metodo: string): string => {
  const codigosValidos = new Set(Object.keys(ETIQUETAS_METODO_PAGO_MOV));
  const upper = String(metodo || '').trim().toUpperCase();
  if (codigosValidos.has(upper)) return upper;

  const lower = String(metodo || '').toLowerCase();
  if (lower.includes('efectivo') || lower.includes('caja')) return 'EFECTIVO';
  if (lower.includes('tarjeta') || lower.includes('tpv') || lower.includes('visa')) return 'TARJETA';
  if (lower.includes('domicili')) return 'DOMICILIACION';
  if (lower.includes('bizum')) return 'BIZUM';
  if (lower.includes('pagar') || lower.includes('cheque')) return 'PAGARE_CHEQUE';
  return 'TRANSFERENCIA';
};

type ClaveTramoIva = '0' | '4' | '10' | '21';

const BUCKET_FACTURAS_GASTOS = 'facturas_gastos';

interface AdjuntoMovimiento {
  nombre: string;
  path: string;
  url: string;
}

const redondear4Decimales = (valor: number): number => {
  if (!Number.isFinite(valor)) return 0;
  const eps = valor >= 0 ? Number.EPSILON : -Number.EPSILON;
  const res = Math.round((valor + eps) * 10000) / 10000;
  return Object.is(res, -0) ? 0 : res;
};

const parsearImporteOpcional = (valor: string): number | null => {
  const limpio = String(valor || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!limpio || limpio === '-' || limpio === '.' || limpio === '-.') return null;
  const num = parseFloat(limpio);
  return Number.isFinite(num) ? num : null;
};

const parsearImporteInput = (valor: string): number => {
  return parsearImporteOpcional(valor) ?? 0;
};

const sanitizarInputDecimal = (valor: string): string => {
  const limpio = String(valor || '').replace(/\s+/g, '');
  if (/^-?\d*[.,]?\d*$/.test(limpio)) return limpio;
  return limpio.replace(/[^0-9.,-]/g, '');
};

const formatearImporte4Dec = (valor: number): string => {
  const num = redondear4Decimales(Number(valor || 0));
  return num.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  });
};

const extraerRutaBucketFacturasGastos = (rawUrlOrPath: string): string => {
  const raw = String(rawUrlOrPath || '').trim();
  if (!raw) return '';
  const match = /\/object\/(?:public|sign|authenticated)\/[^/]+\/(.+?)(?:\?.*)?$/i.exec(raw);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  if (/^https?:\/\//i.test(raw)) {
    const idx = raw.toLowerCase().indexOf(`/${BUCKET_FACTURAS_GASTOS}/`);
    if (idx !== -1) {
      const extracted = raw.slice(idx + BUCKET_FACTURAS_GASTOS.length + 2).split('?')[0];
      try {
        return decodeURIComponent(extracted);
      } catch {
        return extracted;
      }
    }
    return '';
  }
  return raw.replace(/^\/+/, '');
};

const obtenerAdjuntosMovimiento = (m: any): AdjuntoMovimiento[] => {
  const resultado: AdjuntoMovimiento[] = [];
  const vistos = new Set<string>();

  const agregarItem = (nombreRaw: string, pathRaw: string, urlRaw: string) => {
    const path = extraerRutaBucketFacturasGastos(pathRaw) || extraerRutaBucketFacturasGastos(urlRaw);
    const url = path || String(urlRaw || '').trim();
    const clave = (path || url).toLowerCase();
    if (!clave || vistos.has(clave)) return;
    vistos.add(clave);
    const nombreFallback = (path || url).split('/').pop()?.split('?')[0] || 'Documento';
    resultado.push({
      nombre: (nombreRaw || nombreFallback).trim(),
      path,
      url
    });
  };

  if (Array.isArray(m?.adjuntos)) {
    for (const item of m.adjuntos) {
      if (!item) continue;
      if (typeof item === 'string') {
        agregarItem('', '', item);
      } else if (typeof item === 'object') {
        agregarItem(
          String(item.nombre || item.name || ''),
          String(item.path || ''),
          String(item.url || item.publicUrl || '')
        );
      }
    }
  }

  if (m?.adjunto_url && typeof m.adjunto_url === 'string') {
    agregarItem('', '', m.adjunto_url);
  }

  return resultado;
};

const TRAMOS_IVA_VACIOS = (): Record<ClaveTramoIva, { base: string; total: string }> => ({
  '0': { base: '', total: '' },
  '4': { base: '', total: '' },
  '10': { base: '', total: '' },
  '21': { base: '', total: '' }
});

const obtenerResumenIvaMovimiento = (m: any) => {
  const b0 = Number(m?.base_0 || 0);
  const b4 = Number(m?.base_4 || 0);
  const b10 = Number(m?.base_10 || 0);
  const b21 = Number(m?.base_21 || 0);
  const i4 = Number(m?.iva_4 || 0);
  const i10 = Number(m?.iva_10 || 0);
  const i21 = Number(m?.iva_21 || 0);

  const tramosRaw = [
    { tipo: 0, base: b0, cuota: 0 },
    { tipo: 4, base: b4, cuota: i4 },
    { tipo: 10, base: b10, cuota: i10 },
    { tipo: 21, base: b21, cuota: i21 }
  ].filter((t) => Math.abs(t.base) > 0 || Math.abs(t.cuota) > 0);

  const tieneDesgloseTramos = tramosRaw.length > 0;
  const esMultiIva =
    Boolean(m?.desglose_iva?.multi_iva) ||
    tramosRaw.length >= 2 ||
    (m?.desglose_iva && typeof m.desglose_iva === 'object' && Object.keys(m.desglose_iva.tramos || m.desglose_iva).length >= 2);

  // Siempre sumar las cuotas reales por tramo (iva_4 + iva_10 + iva_21) cuando exista desglose;
  // usar cuota_iva únicamente como respaldo en registros antiguos sin desglose por tramos.
  if (tieneDesgloseTramos) {
    const baseTotal = redondear4Decimales(b0 + b4 + b10 + b21);
    const cuotaIvaTotal = redondear4Decimales(i4 + i10 + i21);
    const totalDocumento = redondear4Decimales(baseTotal + cuotaIvaTotal);
    return {
      esMultiIva,
      baseTotal,
      cuotaIvaTotal,
      totalDocumento,
      tramos: tramosRaw.map((t) => ({ ...t, total: redondear4Decimales(t.base + t.cuota) }))
    };
  }

  const baseTotal = redondear4Decimales(Number(m?.base_imponible || 0));
  const tipoIva = Number(m?.tipo_iva || 0);
  const cuotaIvaTotal =
    m?.cuota_iva !== undefined && m?.cuota_iva !== null
      ? redondear4Decimales(Number(m.cuota_iva))
      : redondear4Decimales(baseTotal * (tipoIva / 100));
  const totalDocumento =
    m?.total !== undefined && m?.total !== null
      ? redondear4Decimales(Number(m.total))
      : redondear4Decimales(baseTotal + cuotaIvaTotal);

  return {
    esMultiIva: false,
    baseTotal,
    cuotaIvaTotal,
    totalDocumento,
    tramos: [{ tipo: tipoIva, base: baseTotal, cuota: cuotaIvaTotal, total: totalDocumento }]
  };
};

interface PagoParcialRegistro {
  fecha: string;
  importe: number;
  metodo?: string;
}

const obtenerResumenPagoYRetencion = (m: any) => {
  const rIva = obtenerResumenIvaMovimiento(m);
  const totalBruto = rIva.totalDocumento;
  const esGasto = m?.tipo !== 'INGRESO';

  const retencionPorcRaw = Number(
    m?.retencion_porcentaje ?? m?.desglose_iva?.retencion_porcentaje ?? 0
  );
  const retencionImpRaw = Number(
    m?.retencion_importe ?? m?.desglose_iva?.retencion_importe ?? 0
  );
  const retencionPorcentaje = esGasto && Number.isFinite(retencionPorcRaw) ? Math.max(0, retencionPorcRaw) : 0;
  const retencionImporte =
    esGasto && Number.isFinite(retencionImpRaw) ? redondear4Decimales(retencionImpRaw) : 0;

  const netoAPagar =
    totalBruto >= 0
      ? redondear4Decimales(Math.max(0, totalBruto - retencionImporte))
      : redondear4Decimales(Math.min(0, totalBruto - retencionImporte));

  const impPagadoFuente =
    m?.importe_pagado !== undefined && m?.importe_pagado !== null
      ? Number(m.importe_pagado)
      : m?.desglose_iva?.importe_pagado !== undefined && m?.desglose_iva?.importe_pagado !== null
      ? Number(m.desglose_iva.importe_pagado)
      : m?.pagado
      ? netoAPagar
      : 0;

  const pagadoSeguro = Number.isFinite(impPagadoFuente) ? impPagadoFuente : 0;
  const importePagado = redondear4Decimales(
    netoAPagar >= 0
      ? Math.min(netoAPagar, Math.max(0, pagadoSeguro))
      : Math.max(netoAPagar, Math.min(0, pagadoSeguro))
  );
  const importePendiente = redondear4Decimales(
    netoAPagar >= 0
      ? Math.max(0, netoAPagar - importePagado)
      : Math.min(0, netoAPagar - importePagado)
  );
  const estaPagado = Math.abs(importePendiente) <= 0.005;
  const esParcial = Math.abs(importePagado) > 0.005 && Math.abs(importePendiente) > 0.005;

  const historialPagos: PagoParcialRegistro[] = Array.isArray(m?.historial_pagos)
    ? m.historial_pagos
    : Array.isArray(m?.desglose_iva?.historial_pagos)
    ? m.desglose_iva.historial_pagos
    : [];

  return {
    totalBruto,
    retencionPorcentaje,
    retencionImporte,
    netoAPagar,
    importePagado,
    importePendiente,
    estaPagado,
    esParcial,
    historialPagos
  };
};

const esErrorColumnaFaltanteSupabase = (err: any): boolean => {
  const msg = String(err?.message || err?.details || err?.hint || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
};

type BackofficeTabId =
  | 'resumen'
  | 'tickets'
  | 'articulos'
  | 'inventario'
  | 'guisos'
  | 'mesas'
  | 'navidad'
  | 'eventos'
  | 'escape'
  | 'fidelidad'
  | 'proyectos'
  | 'empleados'
  | 'configuracion'
  | 'gastos';

interface NavItemConfig {
  id: BackofficeTabId;
  label: string;
  emoji: string;
}

interface NavGroupConfig {
  id: string;
  label: string;
  emoji: string;
  items: NavItemConfig[];
}

const NAV_RESUMEN_ITEM: NavItemConfig = { id: 'resumen', label: 'Resumen', emoji: '📊' };

const NAV_GRUPOS: NavGroupConfig[] = [
  {
    id: 'operativa',
    label: 'Operativa',
    emoji: '🍽️',
    items: [
      { id: 'articulos', label: 'Artículos', emoji: '🍔' },
      { id: 'inventario', label: 'Stock', emoji: '📦' },
      { id: 'guisos', label: 'Guisos', emoji: '🍲' },
      { id: 'mesas', label: 'Mesas', emoji: '🪑' }
    ]
  },
  {
    id: 'finanzas',
    label: 'Finanzas',
    emoji: '💶',
    items: [
      { id: 'tickets', label: 'Facturas', emoji: '🧾' },
      { id: 'gastos', label: 'Ingresos y Gastos', emoji: '💶' },
      { id: 'configuracion', label: 'Fiscal y Backup', emoji: '⚙️' }
    ]
  },
  {
    id: 'ocio',
    label: 'Eventos & Ocio',
    emoji: '🎟️',
    items: [
      { id: 'navidad', label: 'Navidad', emoji: '🎄' },
      { id: 'eventos', label: 'Eventos', emoji: '🎲' },
      { id: 'escape', label: 'Escape Lab', emoji: '🔐' },
      { id: 'fidelidad', label: 'Fidelidad', emoji: '🎁' }
    ]
  },
  {
    id: 'gestion',
    label: 'Gestión',
    emoji: '📋',
    items: [
      { id: 'proyectos', label: 'Proyectos', emoji: '📋' },
      { id: 'empleados', label: 'Empleados', emoji: '👥' }
    ]
  }
];

export default function LoyverseDashboard({ onBack, initialTab = 'resumen' }: BackofficeProps) {
  const [adminVerificado, setAdminVerificado] = useState<{ nombre: string; rol: string } | null>(null);
  const [pinAcceso, setPinAcceso] = useState('');
  const [errorPin, setErrorPin] = useState('');

  const [tabActiva, setTabActiva] = useState<BackofficeTabId>(initialTab);
  const [dropdownAbierto, setDropdownAbierto] = useState<string | null>(null);
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setDropdownAbierto(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownAbierto(null);
        setMenuMovilAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const seccionActivaInfo = useMemo(() => {
    if (tabActiva === NAV_RESUMEN_ITEM.id) {
      return { ...NAV_RESUMEN_ITEM, grupoId: null as string | null };
    }
    for (const grupo of NAV_GRUPOS) {
      const found = grupo.items.find((item) => item.id === tabActiva);
      if (found) {
        return { ...found, grupoId: grupo.id };
      }
    }
    return { ...NAV_RESUMEN_ITEM, grupoId: null as string | null };
  }, [tabActiva]);

  const seleccionarSeccion = (id: BackofficeTabId) => {
    setTabActiva(id);
    setDropdownAbierto(null);
    setMenuMovilAbierto(false);
  };

  const [temaBackoffice, setTemaBackoffice] = useState<'claro' | 'oscuro'>(() => {
    try {
      const saved = localStorage.getItem('nexus_backoffice_tema');
      return saved === 'oscuro' ? 'oscuro' : 'claro';
    } catch {
      return 'claro';
    }
  });

  const toggleTemaBackoffice = () => {
    setTemaBackoffice((prev) => {
      const next = prev === 'claro' ? 'oscuro' : 'claro';
      try {
        localStorage.setItem('nexus_backoffice_tema', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    setTabActiva(initialTab);
  }, [initialTab]);

  const [configFiscal, setConfigFiscal] = useState<ConfiguracionFiscal>({
    razon_social: 'NEXUS CORDOBA S.L.',
    nombre_comercial: 'Café Bar Nexus',
    nif_cif: 'B93887990',
    direccion_fiscal: 'Avda. Chinales, 45, 14007 Córdoba',
    telefono: '',
    iva_defecto: 10,
    pin_administrador: '1234'
  });

  const [mensajeToast, setMensajeToast] = useState<{ texto: string; tipo: 'ok' | 'error' | 'info' } | null>(null);
  const alertaTimeoutRef = useRef<number | null>(null);

  const [ticketsHistorico, setTicketsHistorico] = useState<any[]>([]);
  const [modoFiltroFecha, setModoFiltroFecha] = useState<ModoFiltroFecha>('dia');
  const [fechaDiaFiltro, setFechaDiaFiltro] = useState<string>(() => formatearFechaLocalYMD(new Date()));
  const [fechaSemanaRefFiltro, setFechaSemanaRefFiltro] = useState<string>(() => formatearFechaLocalYMD(new Date()));
  const [mesFiltro, setMesFiltro] = useState<string>(() => formatearFechaLocalYMD(new Date()).slice(0, 7));
  const [filtroFechaInicio, setFiltroFechaInicio] = useState<string>(() => formatearFechaLocalYMD(new Date()));
  const [filtroFechaFin, setFiltroFechaFin] = useState<string>(() => formatearFechaLocalYMD(new Date()));
  const [busquedaTicket, setBusquedaTicket] = useState('');
  const [busquedaArticuloTicket, setBusquedaArticuloTicket] = useState('');
  const [filtroSerieTicket, setFiltroSerieTicket] = useState<'TODAS' | 'T' | 'R' | 'F'>('TODAS');
  const [cajaHoy, setCajaHoy] = useState<any | null>(null);
  const [cajasPeriodoResumen, setCajasPeriodoResumen] = useState<any[]>([]);

  const aplicarFiltroDia = (ymd: string) => {
    setModoFiltroFecha('dia');
    setFechaDiaFiltro(ymd);
    setFiltroFechaInicio(ymd);
    setFiltroFechaFin(ymd);
  };

  const aplicarFiltroSemana = (ymdRef: string) => {
    const rango = obtenerRangoSemanaLunesADomingo(ymdRef);
    setModoFiltroFecha('semana');
    setFechaSemanaRefFiltro(ymdRef);
    setFiltroFechaInicio(rango.inicio);
    setFiltroFechaFin(rango.fin);
  };

  const aplicarFiltroMes = (ym: string) => {
    const rango = obtenerRangoMes(ym);
    setModoFiltroFecha('mes');
    setMesFiltro(ym);
    setFiltroFechaInicio(rango.inicio);
    setFiltroFechaFin(rango.fin);
  };

  const seleccionarModoFiltroFecha = (nuevoModo: ModoFiltroFecha) => {
    if (nuevoModo === 'dia') {
      aplicarFiltroDia(fechaDiaFiltro || formatearFechaLocalYMD(new Date()));
    } else if (nuevoModo === 'semana') {
      aplicarFiltroSemana(fechaSemanaRefFiltro || formatearFechaLocalYMD(new Date()));
    } else if (nuevoModo === 'mes') {
      aplicarFiltroMes(mesFiltro || formatearFechaLocalYMD(new Date()).slice(0, 7));
    } else if (nuevoModo === 'rango') {
      setModoFiltroFecha('rango');
      if (!filtroFechaInicio || !filtroFechaFin) {
        const hoy = formatearFechaLocalYMD(new Date());
        setFiltroFechaInicio(hoy);
        setFiltroFechaFin(hoy);
      }
    } else {
      setModoFiltroFecha('todo');
      setFiltroFechaInicio('');
      setFiltroFechaFin('');
    }
  };

  const restablecerFiltroFecha = () => {
    const hoy = formatearFechaLocalYMD(new Date());
    setFechaDiaFiltro(hoy);
    setFechaSemanaRefFiltro(hoy);
    setMesFiltro(hoy.slice(0, 7));
    setModoFiltroFecha('dia');
    setFiltroFechaInicio(hoy);
    setFiltroFechaFin(hoy);
    setBusquedaTicket('');
    setBusquedaArticuloTicket('');
    setFiltroSerieTicket('TODAS');
  };

  const etiquetaPeriodoVentas = useMemo(
    () =>
      obtenerEtiquetaPeriodoVentas(
        modoFiltroFecha,
        fechaDiaFiltro,
        fechaSemanaRefFiltro,
        mesFiltro,
        filtroFechaInicio,
        filtroFechaFin
      ),
    [modoFiltroFecha, fechaDiaFiltro, fechaSemanaRefFiltro, mesFiltro, filtroFechaInicio, filtroFechaFin]
  );

  const etiquetaFiltrosVentasActivos = useMemo(() => {
    const partes = [etiquetaPeriodoVentas];
    if (filtroSerieTicket !== 'TODAS') partes.push(`Serie ${filtroSerieTicket}`);
    if (busquedaTicket.trim()) partes.push(`Ticket: "${busquedaTicket.trim()}"`);
    if (busquedaArticuloTicket.trim()) partes.push(`Art: "${busquedaArticuloTicket.trim()}"`);
    return partes.join(' · ');
  }, [etiquetaPeriodoVentas, filtroSerieTicket, busquedaTicket, busquedaArticuloTicket]);

  const filtroFechaBarProps = {
    modo: modoFiltroFecha,
    fechaDia: fechaDiaFiltro,
    fechaSemanaRef: fechaSemanaRefFiltro,
    mes: mesFiltro,
    fechaInicio: filtroFechaInicio,
    fechaFin: filtroFechaFin,
    etiquetaPeriodo: etiquetaPeriodoVentas,
    onSeleccionarModo: seleccionarModoFiltroFecha,
    onCambiarDia: aplicarFiltroDia,
    onCambiarSemanaRef: aplicarFiltroSemana,
    onCambiarMes: aplicarFiltroMes,
    onCambiarRangoInicio: (ymd: string) => {
      setModoFiltroFecha('rango');
      setFiltroFechaInicio(ymd);
    },
    onCambiarRangoFin: (ymd: string) => {
      setModoFiltroFecha('rango');
      setFiltroFechaFin(ymd);
    },
    onAtajoHoy: () => aplicarFiltroDia(formatearFechaLocalYMD(new Date())),
    onAtajoEstaSemana: () => aplicarFiltroSemana(formatearFechaLocalYMD(new Date())),
    onAtajoEsteMes: () => aplicarFiltroMes(formatearFechaLocalYMD(new Date()).slice(0, 7)),
    onAtajoVerTodo: () => seleccionarModoFiltroFecha('todo'),
    onLimpiar: restablecerFiltroFecha
  };

  const [articulosMaestro, setArticulosMaestro] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<string[]>([
    'Cafetería',
    'Tapas',
    'Menús/Combos',
    'Bebidas',
    'Materia Prima (Interno)'
  ]);
  const [nuevaCategoriaInput, setNuevaCategoriaInput] = useState('');
  const [busquedaArticulo, setBusquedaArticulo] = useState('');
  const [filtroEstadoArticulo, setFiltroEstadoArticulo] = useState<'activos' | 'inactivos' | 'todos'>('activos');
  const [articulosConIngredienteInactivo, setArticulosConIngredienteInactivo] = useState<Record<string, string[]>>({});
  const [reactivandoArticuloId, setReactivandoArticuloId] = useState<string | null>(null);
  const [subtabArticulos, setSubtabArticulos] = useState<'catalogo' | 'menu_semanal' | 'escandallos'>('catalogo');
  const [modalArticuloOpen, setModalArticuloOpen] = useState(false);

  const [editandoArticuloId, setEditandoArticuloId] = useState<string | null>(null);
  const [artNombre, setArtNombre] = useState('');
  const [artCategoria, setArtCategoria] = useState('Cafetería');
  const [artDestino, setArtDestino] = useState<'barra' | 'cocina'>('barra');
  const [artImagenUrl, setArtImagenUrl] = useState('');
  const [artCodigoBarras, setArtCodigoBarras] = useState('');
  const [artPrecioVenta, setArtPrecioVenta] = useState('0.00');
  const [artCosteUnitario, setArtCosteUnitario] = useState('0.0000');
  const [artTipoIva, setArtTipoIva] = useState('10');
  const [artUnidadMedida, setArtUnidadMedida] = useState<UnidadMedida>('ud');
  const [artControlaStock, setArtControlaStock] = useState(true);
  const [artStockInicial, setArtStockInicial] = useState('0');
  const [artStockMinimo, setArtStockMinimo] = useState('5');
  const [artVendibleTpv, setArtVendibleTpv] = useState(true);
  const [artActivo, setArtActivo] = useState(true);
  const [artEsCompuesto, setArtEsCompuesto] = useState(false);
  const [lineasEscandallo, setLineasEscandallo] = useState<IngredienteEscandalloUI[]>([]);

  const [artEsCombo, setArtEsCombo] = useState(false);
  const [pasosCombo, setPasosCombo] = useState<PasoComboUI[]>([]);
  const [artAlergenos, setArtAlergenos] = useState<string[]>([]);
  const [artTrazas, setArtTrazas] = useState<string[]>([]);

  const [ingredienteSelId, setIngredienteSelId] = useState('');
  const [ingredienteCantidad, setIngredienteCantidad] = useState('1');
  const [ingredienteUnidadUso, setIngredienteUnidadUso] = useState<UnidadMedida>('g');
  const [ingredienteMerma, setIngredienteMerma] = useState('0');

  const [movimientosStock, setMovimientosStock] = useState<any[]>([]);
  const [pageMovimientos, setPageMovimientos] = useState(0);
  const ITEMS_PER_PAGE = 40;
  const hayMasMovimientos = movimientosStock.length >= ITEMS_PER_PAGE;

  const [compraArticuloId, setCompraArticuloId] = useState('');
  const [compraCantidad, setCompraCantidad] = useState('');
  const [compraCosteUnitario, setCompraCosteUnitario] = useState('');
  const [compraProveedor, setCompraProveedor] = useState('');
  const [compraAlbaran, setCompraAlbaran] = useState('');

  // Estados para Proveedores
  const [listaProveedores, setListaProveedores] = useState<any[]>([]);
  const proveedoresSugeridos: string[] = useMemo(() => {
    return Array.from(
      new Set(
        listaProveedores
          .map((p: any) => String(typeof p === 'string' ? p : p?.nombre || '').trim())
          .filter(Boolean)
      )
    );
  }, [listaProveedores]);

  const [isImportingCSV, setIsImportingCSV] = useState(false);
  const [refrescandoStock, setRefrescandoStock] = useState<boolean>(false);
  const [procesandoLoginAdmin, setProcesandoLoginAdmin] = useState<boolean>(false);
  const [cargandoCierreCaja, setCargandoCierreCaja] = useState<boolean>(false);
  const [guardandoArticulo, setGuardandoArticulo] = useState<boolean>(false);
  const [registrandoCompra, setRegistrandoCompra] = useState<boolean>(false);
  const [guardandoEmpleado, setGuardandoEmpleado] = useState<boolean>(false);
  const [guardandoConfigFiscal, setGuardandoConfigFiscal] = useState<boolean>(false);
  const [cargandoCuotas, setCargandoCuotas] = useState<boolean>(false);
  const [errorCuotaBd, setErrorCuotaBd] = useState<string | null>(null);
  const [errorCuotaResend, setErrorCuotaResend] = useState<string | null>(null);
  const [metricasBdCuota, setMetricasBdCuota] = useState<MetricasBdCuota | null>(null);
  const [metricasResendCuota, setMetricasResendCuota] = useState<MetricasResendCuota>({
    enviadosHoy: 0,
    enviadosMes: 0,
    erroresMes: 0
  });
  const [creandoCategoria, setCreandoCategoria] = useState<boolean>(false);

  const [empleados, setEmpleados] = useState<any[]>([]);
  const [empNombre, setEmpNombre] = useState<string>('');
  const [empApellidos, setEmpApellidos] = useState<string>('');
  const [empDniNie, setEmpDniNie] = useState<string>('');
  const [empTelefono, setEmpTelefono] = useState<string>('');
  const [empEmail, setEmpEmail] = useState<string>('');
  const [empFechaAlta, setEmpFechaAlta] = useState<string>(new Date().toISOString().split('T')[0]);
  const [empPin, setEmpPin] = useState<string>('');
  const [empRol, setEmpRol] = useState<'empleado' | 'admin'>('empleado');
  const [empHorarioAsignado, setEmpHorarioAsignado] = useState<string>('08:00 - 16:00');
  const [empDiasTrabajo, setEmpDiasTrabajo] = useState<string>('Lunes a Viernes');
  const [empHorasSemanales, setEmpHorasSemanales] = useState<number>(40);
  const [empToleranciaMinutos, setEmpToleranciaMinutos] = useState<number>(5);
  const [editandoEmpleado, setEditandoEmpleado] = useState<any | null>(null);
  const [modalEmpleadoOpen, setModalEmpleadoOpen] = useState<boolean>(false);

  const [subtabEmpleados, setSubtabEmpleados] = useState<'plantilla' | 'fichajes' | 'permisos' | 'escapes'>('plantilla');
  const [turnosSemanales, setTurnosSemanales] = useState<TurnoSemanal[]>([]);
  const [empleadoDocumentos, setEmpleadoDocumentos] = useState<any[]>([]);
  const [solicitudesPermisos, setSolicitudesPermisos] = useState<any[]>([]);
  const [cargandoPermisos, setCargandoPermisos] = useState<boolean>(false);
  const [reservasEscape, setReservasEscape] = useState<any[]>([]);
  const [cargandoEscapes, setCargandoEscapes] = useState<boolean>(false);

  const [modalFichaEmpleado, setModalFichaEmpleado] = useState<any | null>(null);
  const [nuevoTurnoDia, setNuevoTurnoDia] = useState<string>('Lunes a Viernes');
  const [nuevoTurnoInicio, setNuevoTurnoInicio] = useState<string>('08:00');
  const [nuevoTurnoFin, setNuevoTurnoFin] = useState<string>('16:00');
  const [nuevoTurnoPuesto, setNuevoTurnoPuesto] = useState<string>('camarero');
  const [guardandoTurno, setGuardandoTurno] = useState<boolean>(false);

  const [docTitulo, setDocTitulo] = useState<string>('');
  const [docTipo, setDocTipo] = useState<'contrato' | 'nomina' | 'otro'>('nomina');
  const [docPeriodo, setDocPeriodo] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [docArchivos, setDocArchivos] = useState<File[]>([]);
  const [subiendoDocs, setSubiendoDocs] = useState<boolean>(false);

  const [fichajesHistorico, setFichajesHistorico] = useState<any[]>([]);
  const [cargandoFichajes, setCargandoFichajes] = useState<boolean>(false);
  const [filtroFichajeEmpleado, setFiltroFichajeEmpleado] = useState<string>('TODOS');
  const [filtroFichajeDesde, setFiltroFichajeDesde] = useState<string>(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [filtroFichajeHasta, setFiltroFichajeHasta] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [soloIncidenciasFichajes, setSoloIncidenciasFichajes] = useState<boolean>(false);

  const [modalFichajeManual, setModalFichajeManual] = useState<boolean>(false);
  const [manualEmpId, setManualEmpId] = useState<string>('');
  const [manualFecha, setManualFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [manualHora, setManualHora] = useState<string>('09:00');
  const [manualTipo, setManualTipo] = useState<'entrada' | 'inicio_descanso' | 'fin_descanso' | 'salida'>('entrada');
  const [manualMotivo, setManualMotivo] = useState<string>('');
  const [guardandoFichajeManual, setGuardandoFichajeManual] = useState<boolean>(false);

  const [modalEditarFichaje, setModalEditarFichaje] = useState<{
    fichaje: any;
    fecha: string;
    hora: string;
    tipo: string;
    motivo: string;
    procesando: boolean;
  } | null>(null);

  const [modalEliminarFichaje, setModalEliminarFichaje] = useState<{
    fichaje: any;
    motivo: string;
    procesando: boolean;
  } | null>(null);

  // Estados Módulo Ingresos y Gastos Generales
  const [movimientosGenerales, setMovimientosGenerales] = useState<any[]>([]);
  const [cargandoMovimientos, setCargandoMovimientos] = useState<boolean>(false);
  const [mesGastos, setMesGastos] = useState<string>('TODOS');
  const [mesSeleccionadoMov, setMesSeleccionadoMov] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [filtroTipoMov, setFiltroTipoMov] = useState<'TODOS' | 'INGRESO' | 'GASTO'>('TODOS');
  const [filtroCategoriaMov, setFiltroCategoriaMov] = useState<string>('TODAS');
  const [filtroEstadoMov, setFiltroEstadoMov] = useState<'TODOS' | 'pagado' | 'parcial' | 'pendiente'>('TODOS');
  const [filtroConciliacionMov, setFiltroConciliacionMov] = useState<'TODOS' | 'conciliados' | 'pendientes'>('TODOS');
  const [busquedaMov, setBusquedaMov] = useState<string>('');

  const [movTipo, setMovTipo] = useState<'GASTO' | 'INGRESO'>('GASTO');
  const [movFecha, setMovFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [movCategoria, setMovCategoria] = useState<string>('MATERIA_PRIMA');
  const [movTercero, setMovTercero] = useState<string>('');
  const [tercerosHistoricos, setTercerosHistoricos] = useState<Array<{ tercero: string; tipo: string }>>([]);
  const [tercerosCatalogoLocal, setTercerosCatalogoLocal] = useState<Array<{ nombre: string; tipo: 'GASTO' | 'INGRESO' }>>(() => {
    try {
      const raw = localStorage.getItem('nexus_catalogo_terceros_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [mostrarSugerenciasTercero, setMostrarSugerenciasTercero] = useState<boolean>(false);
  const [movConcepto, setMovConcepto] = useState<string>('');
  const [movNumeroFactura, setMovNumeroFactura] = useState<string>('');
  const [movModoCalculo, setMovModoCalculo] = useState<'directo' | 'inverso'>('directo');
  const [movTipoIva, setMovTipoIva] = useState<number>(21);
  const [movBase, setMovBase] = useState<string>('');
  const [movCuotaIva, setMovCuotaIva] = useState<string>('');
  const [movTotal, setMovTotal] = useState<string>('');
  const [movMultiIva, setMovMultiIva] = useState<boolean>(false);
  const [movTramosIva, setMovTramosIva] = useState<Record<ClaveTramoIva, { base: string; total: string }>>(
    TRAMOS_IVA_VACIOS
  );
  const [movMetodoPago, setMovMetodoPago] = useState<string>('TRANSFERENCIA');
  const [movEstadoPagoModo, setMovEstadoPagoModo] = useState<'completo' | 'parcial' | 'pendiente'>('completo');
  const [movImportePagadoInput, setMovImportePagadoInput] = useState<string>('');
  const [movRetencionModo, setMovRetencionModo] = useState<'porcentaje' | 'importe'>('porcentaje');
  const [movRetencionPorc, setMovRetencionPorc] = useState<string>('');
  const [movRetencionImporte, setMovRetencionImporte] = useState<string>('');
  const [movFechaConciliacion, setMovFechaConciliacion] = useState<string>('');
  const [movArchivosNuevos, setMovArchivosNuevos] = useState<File[]>([]);
  const [movAdjuntosExistentes, setMovAdjuntosExistentes] = useState<AdjuntoMovimiento[]>([]);
  const [editandoMovimiento, setEditandoMovimiento] = useState<any | null>(null);
  const [guardandoMovimiento, setGuardandoMovimiento] = useState<boolean>(false);
  const [sincronizandoCierres, setSincronizandoCierres] = useState<boolean>(false);
  const [paginaMovimientos, setPaginaMovimientos] = useState<number>(1);
  const [registrosPorPaginaMov, setRegistrosPorPaginaMov] = useState<number>(25);
  const [anioTrimestreExport, setAnioTrimestreExport] = useState<number>(() => new Date().getFullYear());
  const [fechaDesdeExport, setFechaDesdeExport] = useState<string>(() => {
    const hoy = new Date();
    const q = Math.floor(hoy.getMonth() / 3);
    const mesInicio = String(q * 3 + 1).padStart(2, '0');
    return `${hoy.getFullYear()}-${mesInicio}-01`;
  });
  const [fechaHastaExport, setFechaHastaExport] = useState<string>(() => {
    const hoy = new Date();
    const q = Math.floor(hoy.getMonth() / 3);
    const mesFin = q * 3 + 3;
    const ultimoDia = new Date(hoy.getFullYear(), mesFin, 0).getDate();
    return `${hoy.getFullYear()}-${String(mesFin).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`;
  });
  const [exportandoCsv, setExportandoCsv] = useState<boolean>(false);
  const [exportandoZip, setExportandoZip] = useState<boolean>(false);
  const [fechasConciliacionBorrador, setFechasConciliacionBorrador] = useState<Record<string, string>>({});
  const [modalMarcarPagado, setModalMarcarPagado] = useState<{
    mov: any;
    fechaPago: string;
    metodoPago: string;
    modoPago: 'abono' | 'ajustar';
    importeInput: string;
    conciliado: boolean;
    procesando: boolean;
  } | null>(null);

  const [modalElaboracion, setModalElaboracion] = useState<{
    articuloDestinoId: string;
    cantidadResultante: string;
    ingredientesUsados: IngredienteElaboracionUI[];
    observaciones?: string;
    procesando: boolean;
  } | null>(null);
  const [elabIngSelId, setElabIngSelId] = useState<string>('');
  const [elabIngCant, setElabIngCant] = useState<string>('1');
  const [elabIngUnidad, setElabIngUnidad] = useState<UnidadMedida>('g');

  const [modalAjusteStock, setModalAjusteStock] = useState<{
    articulo: any;
    tipo: 'MERMA' | 'RECUENTO_FISICO';
    cantidad: string;
    motivo: string;
    procesando: boolean;
  } | null>(null);
  const [modalAlertasStock, setModalAlertasStock] = useState(false);
  const [soloAlertasStock, setSoloAlertasStock] = useState(false);
  const [refrescandoResumen, setRefrescandoResumen] = useState(false);
  const [modalVentasPorHorasAbierto, setModalVentasPorHorasAbierto] = useState(false);

  const [modalRectificativa, setModalRectificativa] = useState<{
    factura: any;
    motivo: string;
    procesando: boolean;
  } | null>(null);

  const [modalFacturaNominativa, setModalFacturaNominativa] = useState<{
    factura: any;
    razonSocial: string;
    nifCif: string;
    direccion: string;
    email?: string;
    procesando: boolean;
  } | null>(null);

  const [modalCierreZ, setModalCierreZ] = useState<{
    id: number | string;
    fecha?: string;
    fondoInicial: number;
    ventasEfectivo: number;
    ventasTarjeta: number;
    entradasManuales: number;
    salidasManuales: number;
    cambiosMetodos: number;
    efectivoEsperado: number;
    efectivoRealInput: string;
    procesando: boolean;
  } | null>(null);
  const [fondoInicialInput, setFondoInicialInput] = useState<string>('50.00');
  const [procesandoApertura, setProcesandoApertura] = useState<boolean>(false);

  const notificar = (texto: string, tipo: 'ok' | 'error' | 'info' = 'ok') => {
    setMensajeToast({ texto, tipo });
    if (alertaTimeoutRef.current !== null) {
      window.clearTimeout(alertaTimeoutRef.current);
    }
    alertaTimeoutRef.current = window.setTimeout(() => setMensajeToast(null), 4500);
  };

  const obtenerDesgloseTicketSeguro = (t: any) => {
    const desgloseCalc = calcularDesgloseImpuestosLineas(
      Array.isArray(t.lineas) ? t.lineas : [],
      Number(t.descuento_general_porcentaje || 0),
      t.total_final !== undefined ? Number(t.total_final) : undefined
    );
    const base_imponible_10 = redondearMoneda(Number(t.base_imponible_10 ?? desgloseCalc.base_imponible_10));
    const iva_10 = redondearMoneda(Number(t.iva_10 ?? desgloseCalc.iva_10));
    const base_imponible_21 = redondearMoneda(Number(t.base_imponible_21 ?? desgloseCalc.base_imponible_21));
    const iva_21 = redondearMoneda(Number(t.iva_21 ?? desgloseCalc.iva_21));
    const baseImponibleTotal = redondearMoneda(
      Number(t.base_imponible ?? (base_imponible_10 + base_imponible_21))
    );
    const cuotaIvaTotal = redondearMoneda(Number(t.cuota_iva ?? (iva_10 + iva_21)));
    return {
      base_imponible_10,
      iva_10,
      base_imponible_21,
      iva_21,
      baseImponibleTotal,
      cuotaIvaTotal
    };
  };

  const ticketsFiltrados = useMemo(() => {
    const qArt = busquedaArticuloTicket.trim().toLowerCase();
    return ticketsHistorico.filter((t: any) => {
      if (filtroSerieTicket !== 'TODAS' && t.serie !== filtroSerieTicket) return false;
      if (qArt !== '') {
        const lineasArr = Array.isArray(t.lineas) ? t.lineas : [];
        const tieneArt = lineasArr.some((l: any) =>
          String(l?.nombre || '').toLowerCase().includes(qArt)
        );
        if (!tieneArt) return false;
      }
      if (busquedaTicket.trim() !== '') {
        const q = busquedaTicket.toLowerCase();
        const matchNum = String(t.numero_completo || '').toLowerCase().includes(q);
        const matchNif = String(t.cliente_nif || '').toLowerCase().includes(q);
        const matchNom = String(t.cliente_nombre || t.cliente_nombre_razon || '').toLowerCase().includes(q);
        const matchMesa = String(t.mesa || '').toLowerCase().includes(q);
        const matchOrig = String(t.ticket_origen_numero || '').toLowerCase().includes(q);
        const matchLinea =
          Array.isArray(t.lineas) &&
          t.lineas.some((l: any) => String(l?.nombre || '').toLowerCase().includes(q));
        return matchNum || matchNif || matchNom || matchMesa || matchOrig || matchLinea;
      }
      return true;
    });
  }, [ticketsHistorico, filtroSerieTicket, busquedaTicket, busquedaArticuloTicket]);

  // Reorganizar documentos para que las rectificativas (R-) cuelguen siempre justo debajo de su documento padre (T- o F-)
  const ticketsJerarquicos = useMemo(() => {
    if (filtroSerieTicket === 'R') {
      return ticketsFiltrados.map((t: any) => ({ ...t, esRectificativaHija: false }));
    }

    const rectificativasPorPadre = new Map<string, any[]>();

    ticketsHistorico.forEach((t: any) => {
      if (t.serie === 'R') {
        const claveId = t.ticket_origen_id ? String(t.ticket_origen_id) : '';
        const claveNum = t.ticket_origen_numero ? String(t.ticket_origen_numero).trim().toUpperCase() : '';

        if (claveId) {
          if (!rectificativasPorPadre.has(claveId)) rectificativasPorPadre.set(claveId, []);
          rectificativasPorPadre.get(claveId)!.push(t);
        }
        if (claveNum && claveNum !== claveId) {
          if (!rectificativasPorPadre.has(claveNum)) rectificativasPorPadre.set(claveNum, []);
          rectificativasPorPadre.get(claveNum)!.push(t);
        }
      }
    });

    const resultado: any[] = [];
    const idsAgregados = new Set<string | number>();

    ticketsFiltrados.forEach((t: any) => {
      if (t.serie === 'R') {
        const tienePadreEnLista =
          (t.ticket_origen_id && ticketsFiltrados.some((p: any) => p.id === t.ticket_origen_id)) ||
          (t.ticket_origen_numero && ticketsFiltrados.some((p: any) => p.numero_completo === t.ticket_origen_numero));
        if (tienePadreEnLista) {
          return;
        }
      }

      resultado.push({ ...t, esRectificativaHija: false });
      idsAgregados.add(t.id);

      const hijosPorId = t.id ? rectificativasPorPadre.get(String(t.id)) || [] : [];
      const hijosPorNum = t.numero_completo ? rectificativasPorPadre.get(String(t.numero_completo).trim().toUpperCase()) || [] : [];
      const todosHijos = [...hijosPorId];
      hijosPorNum.forEach((hn) => {
        if (!todosHijos.some((th) => th.id === hn.id)) {
          todosHijos.push(hn);
        }
      });

      todosHijos.sort((a, b) => new Date(a.fecha_expedicion).getTime() - new Date(b.fecha_expedicion).getTime());

      todosHijos.forEach((hijo) => {
        if (!idsAgregados.has(hijo.id)) {
          resultado.push({
            ...hijo,
            esRectificativaHija: true,
            padreDocumento: t
          });
          idsAgregados.add(hijo.id);
        }
      });
    });

    ticketsFiltrados.forEach((t: any) => {
      if (t.serie === 'R' && !idsAgregados.has(t.id)) {
        resultado.push({ ...t, esRectificativaHija: false });
        idsAgregados.add(t.id);
      }
    });

    return resultado;
  }, [ticketsFiltrados, ticketsHistorico, filtroSerieTicket]);

  const resumenVentasTickets = useMemo(() => {
    const mapaCatPorId = new Map<string, string>();
    const mapaCatPorNombre = new Map<string, string>();
    (articulosMaestro || []).forEach((a: any) => {
      const cat = String(a.categoria || '').trim();
      if (!cat) return;
      if (a.id) mapaCatPorId.set(String(a.id), cat);
      if (a.nombre) mapaCatPorNombre.set(String(a.nombre).trim().toLowerCase(), cat);
    });

    const resolverCategoriaLinea = (linea: any): string => {
      const idStr = linea?.articulo_id ? String(linea.articulo_id) : '';
      if (idStr && mapaCatPorId.has(idStr)) return mapaCatPorId.get(idStr)!;
      const nomRaw = String(linea?.nombre || '').trim();
      const nomLow = nomRaw.toLowerCase();
      if (mapaCatPorNombre.has(nomLow)) return mapaCatPorNombre.get(nomLow)!;
      if (nomLow.startsWith('tostada')) return 'Desayunos y Cafés';
      if (nomLow.startsWith('menú') || nomLow.startsWith('menu') || nomLow.startsWith('medio menú') || nomLow.startsWith('medio menu')) {
        return 'Menú del Día';
      }
      if (nomLow.startsWith('monster') || nomLow.startsWith('refresco')) return 'Bebidas';
      if (nomLow.startsWith('café') || nomLow.startsWith('cafe')) return 'Desayunos y Cafés';
      return String(linea?.categoria || 'Otros / Libre').trim() || 'Otros / Libre';
    };

    const qArt = busquedaArticuloTicket.trim().toLowerCase();
    const categoriasMap = new Map<
      string,
      {
        categoria: string;
        unidades: number;
        importe: number;
        articulosMap: Map<string, { nombre: string; unidades: number; importe: number }>;
      }
    >();

    for (const t of ticketsFiltrados) {
      if (t.serie === 'F' && t.ticket_origen_id) continue;
      const factorDto = 1 - Math.min(100, Math.max(0, Number(t.descuento_general_porcentaje || 0))) / 100;
      const lineasArr = Array.isArray(t.lineas) ? t.lineas : [];

      for (const l of lineasArr) {
        const nombreArt = String(l?.nombre || '').trim();
        if (!nombreArt || nombreArt.includes('├─')) continue;
        if (qArt && !nombreArt.toLowerCase().includes(qArt)) continue;

        const cant = Number(l?.cantidad || 0);
        const subtotal = redondearMoneda(Number(l?.subtotal_linea || 0) * factorDto);
        const cat = resolverCategoriaLinea(l);

        if (!categoriasMap.has(cat)) {
          categoriasMap.set(cat, {
            categoria: cat,
            unidades: 0,
            importe: 0,
            articulosMap: new Map()
          });
        }
        const entryCat = categoriasMap.get(cat)!;
        entryCat.unidades = Number((entryCat.unidades + cant).toFixed(2));
        entryCat.importe = redondearMoneda(entryCat.importe + subtotal);

        const prevArt = entryCat.articulosMap.get(nombreArt) || {
          nombre: nombreArt,
          unidades: 0,
          importe: 0
        };
        prevArt.unidades = Number((prevArt.unidades + cant).toFixed(2));
        prevArt.importe = redondearMoneda(prevArt.importe + subtotal);
        entryCat.articulosMap.set(nombreArt, prevArt);
      }
    }

    const porCategoria = Array.from(categoriasMap.values())
      .map((c) => ({
        categoria: c.categoria,
        unidades: c.unidades,
        importe: c.importe,
        articulos: Array.from(c.articulosMap.values()).sort((a, b) => b.importe - a.importe)
      }))
      .sort((a, b) => b.importe - a.importe);

    const totalUnidades = porCategoria.reduce((acc, c) => acc + c.unidades, 0);
    const totalImporte = redondearMoneda(porCategoria.reduce((acc, c) => acc + c.importe, 0));

    return { porCategoria, totalUnidades, totalImporte };
  }, [ticketsFiltrados, articulosMaestro, busquedaArticuloTicket]);

  const metricasResumen = useMemo(() => {
    let ventasBrutas = 0;
    let baseImponible = 0;
    let cuotaIva = 0;
    let base10 = 0;
    let iva10 = 0;
    let base21 = 0;
    let iva21 = 0;
    let totalEfectivo = 0;
    let totalTarjeta = 0;

    for (const t of ticketsHistorico) {
      if (t.serie === 'F' && t.ticket_origen_id) continue;
      const total = Number(t.total_final || 0);
      const d = obtenerDesgloseTicketSeguro(t);
      ventasBrutas = redondearMoneda(ventasBrutas + total);
      baseImponible = redondearMoneda(baseImponible + d.baseImponibleTotal);
      cuotaIva = redondearMoneda(cuotaIva + d.cuotaIvaTotal);
      base10 = redondearMoneda(base10 + d.base_imponible_10);
      iva10 = redondearMoneda(iva10 + d.iva_10);
      base21 = redondearMoneda(base21 + d.base_imponible_21);
      iva21 = redondearMoneda(iva21 + d.iva_21);

      if (t.metodo_pago === 'efectivo') {
        totalEfectivo = redondearMoneda(totalEfectivo + total);
      } else if (t.metodo_pago === 'tarjeta') {
        totalTarjeta = redondearMoneda(totalTarjeta + total);
      } else {
        totalEfectivo = redondearMoneda(totalEfectivo + Number(t.importe_efectivo || 0));
        totalTarjeta = redondearMoneda(totalTarjeta + Number(t.importe_tarjeta || 0));
      }
    }

    let valorInventarioCoste = 0;
    let valorInventarioVenta = 0;
    const alertasStock: any[] = [];

    for (const art of articulosMaestro) {
      if (art.activo === false) continue;
      const stockActualNum = Number(art.stock_actual ?? 0);
      const stockMinimoNum = Number(art.stock_minimo ?? 0);
      const stockPositivo = Math.max(0, stockActualNum);

      valorInventarioCoste = redondearMoneda(
        valorInventarioCoste + stockPositivo * Number(art.coste_unitario ?? 0)
      );
      valorInventarioVenta = redondearMoneda(
        valorInventarioVenta + stockPositivo * Number(art.precio_venta ?? 0)
      );

      if (stockActualNum < 0 || stockActualNum <= stockMinimoNum) {
        alertasStock.push(art);
      }
    }

    return {
      ventasBrutas,
      baseImponible,
      cuotaIva,
      base10,
      iva10,
      base21,
      iva21,
      totalEfectivo,
      totalTarjeta,
      valorInventarioCoste,
      valorInventarioVenta,
      alertasStock
    };
  }, [ticketsHistorico, articulosMaestro]);

  const resumenTurnosPeriodo = useMemo(() => {
    let ventasCierresZ = 0;
    let cantidadCierresZ = 0;
    let ventasTurnoAbierto = 0;
    let efectivoTurnoAbierto = 0;
    let tarjetaTurnoAbierto = 0;
    const turnosAbiertosConVentas: Array<{
      id: number | string;
      fecha: string;
      efectivo: number;
      tarjeta: number;
      total: number;
    }> = [];

    for (const c of cajasPeriodoResumen) {
      const ef = redondearMoneda(Number(c.total_efectivo || 0));
      const tar = redondearMoneda(Number(c.total_tarjeta || 0));
      const totalTurno = redondearMoneda(ef + tar);

      if (String(c.estado).toLowerCase() === 'abierta') {
        if (totalTurno > 0) {
          ventasTurnoAbierto = redondearMoneda(ventasTurnoAbierto + totalTurno);
          efectivoTurnoAbierto = redondearMoneda(efectivoTurnoAbierto + ef);
          tarjetaTurnoAbierto = redondearMoneda(tarjetaTurnoAbierto + tar);
          turnosAbiertosConVentas.push({
            id: c.id,
            fecha: c.fecha,
            efectivo: ef,
            tarjeta: tar,
            total: totalTurno
          });
        }
      } else if (String(c.estado).toLowerCase() === 'cerrada') {
        ventasCierresZ = redondearMoneda(ventasCierresZ + totalTurno);
        cantidadCierresZ += 1;
      }
    }

    return {
      ventasCierresZ,
      cantidadCierresZ,
      ventasTurnoAbierto,
      efectivoTurnoAbierto,
      tarjetaTurnoAbierto,
      turnosAbiertosConVentas
    };
  }, [cajasPeriodoResumen]);

  const resumenGastos = useMemo(() => {
    let baseIngresos = 0;
    let cuotaIvaIngresos = 0;
    let totalIngresos = 0;

    let baseGastos = 0;
    let cuotaIvaGastos = 0;
    let totalGastos = 0;

    for (const mov of movimientosGenerales) {
      const { baseTotal: b, cuotaIvaTotal: iva, totalDocumento: tot } = obtenerResumenIvaMovimiento(mov);

      if (mov.tipo === 'INGRESO') {
        baseIngresos = redondear4Decimales(baseIngresos + b);
        cuotaIvaIngresos = redondear4Decimales(cuotaIvaIngresos + iva);
        totalIngresos = redondear4Decimales(totalIngresos + tot);
      } else {
        baseGastos = redondear4Decimales(baseGastos + b);
        cuotaIvaGastos = redondear4Decimales(cuotaIvaGastos + iva);
        totalGastos = redondear4Decimales(totalGastos + tot);
      }
    }

    const beneficioOperativoNeto = redondear4Decimales(baseIngresos - baseGastos);
    const previsionTrimestralIva = redondear4Decimales(cuotaIvaIngresos - cuotaIvaGastos);

    return {
      baseIngresos,
      cuotaIvaIngresos,
      totalIngresos,
      baseGastos,
      cuotaIvaGastos,
      totalGastos,
      beneficioOperativoNeto,
      previsionTrimestralIva
    };
  }, [movimientosGenerales]);

  const resumenPendientes = useMemo(() => {
    let cantidad = 0;
    let total = 0;
    for (const mov of movimientosGenerales) {
      const rp = obtenerResumenPagoYRetencion(mov);
      if (!rp.estaPagado) {
        cantidad++;
        total = redondear4Decimales(total + rp.importePendiente);
      }
    }
    return { cantidad, total };
  }, [movimientosGenerales]);

  const movimientosFiltrados = useMemo(() => {
    return movimientosGenerales
      .filter((m) => {
        if (filtroTipoMov !== 'TODOS' && m.tipo !== filtroTipoMov) return false;
        if (filtroCategoriaMov !== 'TODAS' && m.categoria !== filtroCategoriaMov) return false;
        const rp = obtenerResumenPagoYRetencion(m);
        if (filtroEstadoMov === 'pagado' && !rp.estaPagado) return false;
        if (filtroEstadoMov === 'parcial' && !rp.esParcial) return false;
        if (filtroEstadoMov === 'pendiente' && (rp.estaPagado || rp.esParcial)) return false;
        if (filtroConciliacionMov === 'conciliados' && !m.conciliado) return false;
        if (filtroConciliacionMov === 'pendientes' && m.conciliado) return false;
        if (busquedaMov.trim()) {
          const q = busquedaMov.trim().toLowerCase();
          const qImporte = q.replace(/,/g, '.').replace(/\s+/g, '');
          const rIva = obtenerResumenIvaMovimiento(m);
          const candidatosImporte = [
            m.total,
            m.base_imponible,
            rIva.totalDocumento,
            rIva.baseTotal,
            rIva.totalDocumento.toFixed(2),
            rIva.baseTotal.toFixed(2),
            rIva.totalDocumento.toFixed(4),
            rIva.baseTotal.toFixed(4)
          ]
            .filter((v) => v !== null && v !== undefined)
            .map((v) => String(v).replace(/,/g, '.').toLowerCase());

          const coincideTexto =
            String(m.concepto || '').toLowerCase().includes(q) ||
            String(m.tercero || '').toLowerCase().includes(q) ||
            String(m.numero_factura || '').toLowerCase().includes(q) ||
            String(m.categoria || '').toLowerCase().includes(q);
          const coincideImporte =
            qImporte.length > 0 && candidatosImporte.some((imp) => imp.includes(qImporte));

          if (!coincideTexto && !coincideImporte) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpFecha = String(b.fecha || '').localeCompare(String(a.fecha || ''));
        if (cmpFecha !== 0) return cmpFecha;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });
  }, [
    movimientosGenerales,
    filtroTipoMov,
    filtroCategoriaMov,
    filtroEstadoMov,
    filtroConciliacionMov,
    busquedaMov
  ]);

  const totalPaginasMov = Math.max(1, Math.ceil(movimientosFiltrados.length / registrosPorPaginaMov));
  const paginaMovSegura = Math.min(Math.max(1, paginaMovimientos), totalPaginasMov);
  const movimientosPaginados = useMemo(() => {
    const inicio = (paginaMovSegura - 1) * registrosPorPaginaMov;
    return movimientosFiltrados.slice(inicio, inicio + registrosPorPaginaMov);
  }, [movimientosFiltrados, paginaMovSegura, registrosPorPaginaMov]);

  useEffect(() => {
    setPaginaMovimientos(1);
  }, [
    mesGastos,
    filtroTipoMov,
    filtroCategoriaMov,
    filtroEstadoMov,
    filtroConciliacionMov,
    busquedaMov,
    registrosPorPaginaMov
  ]);

  const etiquetaPeriodoMov = useMemo(() => {
    if (mesGastos === 'TODOS' || !mesGastos.includes('-')) return null;
    const [anioStr, mesStr] = mesGastos.split('-');
    const fecha = new Date(Number(anioStr), Number(mesStr) - 1, 1);
    const texto = fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }, [mesGastos]);

  const normalizarClaveTercero = (valor: string): string =>
    valor
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[.]/g, '')
      .replace(/[,_\-/()"']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const catalogoTercerosDeduplicado = useMemo(() => {
    const mapa = new Map<
      string,
      {
        clave: string;
        nombre: string;
        conteo: number;
        esGasto: boolean;
        esIngreso: boolean;
        enProveedores: boolean;
      }
    >();

    const registrar = (
      nombreRaw: string,
      opts: { tipo?: 'GASTO' | 'INGRESO'; peso?: number; enProveedores?: boolean }
    ) => {
      const nombreLimpio = String(nombreRaw || '').trim();
      if (!nombreLimpio) return;
      const clave = normalizarClaveTercero(nombreLimpio);
      if (!clave) return;

      const existente = mapa.get(clave);
      const peso = opts.peso ?? 1;
      if (!existente) {
        mapa.set(clave, {
          clave,
          nombre: nombreLimpio,
          conteo: peso,
          esGasto: opts.tipo === 'GASTO' || Boolean(opts.enProveedores),
          esIngreso: opts.tipo === 'INGRESO',
          enProveedores: Boolean(opts.enProveedores)
        });
      } else {
        existente.conteo += peso;
        if (opts.tipo === 'GASTO' || opts.enProveedores) existente.esGasto = true;
        if (opts.tipo === 'INGRESO') existente.esIngreso = true;
        if (opts.enProveedores) existente.enProveedores = true;
        // Preferir variantes con mayúsculas/minúsculas mixtas frente a todo minúsculas o todo mayúsculas
        const esMixtoNuevo = /[a-z]/.test(nombreLimpio) && /[A-Z]/.test(nombreLimpio);
        const esMixtoActual = /[a-z]/.test(existente.nombre) && /[A-Z]/.test(existente.nombre);
        if (esMixtoNuevo && !esMixtoActual) {
          existente.nombre = nombreLimpio;
        }
      }
    };

    for (const p of listaProveedores) {
      const nombre = typeof p === 'string' ? p : p?.nombre || '';
      registrar(nombre, { tipo: 'GASTO', peso: 0, enProveedores: true });
    }
    for (const loc of tercerosCatalogoLocal) {
      registrar(loc.nombre, { tipo: loc.tipo, peso: 0 });
    }
    for (const item of tercerosHistoricos) {
      registrar(item.tercero, {
        tipo: item.tipo === 'INGRESO' ? 'INGRESO' : 'GASTO',
        peso: 1
      });
    }
    for (const mov of movimientosGenerales) {
      registrar(mov.tercero, {
        tipo: mov.tipo === 'INGRESO' ? 'INGRESO' : 'GASTO',
        peso: tercerosHistoricos.length > 0 ? 0 : 1
      });
    }

    return Array.from(mapa.values()).sort((a, b) => {
      const aCoincideTipo = movTipo === 'GASTO' ? a.esGasto : a.esIngreso;
      const bCoincideTipo = movTipo === 'GASTO' ? b.esGasto : b.esIngreso;
      if (aCoincideTipo !== bCoincideTipo) return aCoincideTipo ? -1 : 1;
      if (b.conteo !== a.conteo) return b.conteo - a.conteo;
      return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
    });
  }, [listaProveedores, tercerosCatalogoLocal, tercerosHistoricos, movimientosGenerales, movTipo]);

  const sugerenciasTerceroFiltradas = useMemo(() => {
    const qClave = normalizarClaveTercero(movTercero);
    if (!qClave) return catalogoTercerosDeduplicado.slice(0, 30);
    return catalogoTercerosDeduplicado
      .filter((item) => item.clave.includes(qClave))
      .slice(0, 30);
  }, [catalogoTercerosDeduplicado, movTercero]);

  const coincidenciaExactaTercero = useMemo(() => {
    const qClave = normalizarClaveTercero(movTercero);
    if (!qClave) return null;
    return catalogoTercerosDeduplicado.find((item) => item.clave === qClave) || null;
  }, [catalogoTercerosDeduplicado, movTercero]);

  const cargarTurnosSemanales = async () => {
    try {
      const { data, error } = await supabase
        .from('turnos_semanales')
        .select('*')
        .order('dia_semana', { ascending: true });
      if (error) throw error;
      if (data) setTurnosSemanales(data as TurnoSemanal[]);
    } catch (err) {
      console.error('Error al cargar turnos_semanales:', err);
    }
  };

  const cargarEmpleadoDocumentos = async () => {
    try {
      const { data, error } = await supabase
        .from('empleado_documentos')
        .select('*')
        .order('fecha_subida', { ascending: false });
      if (error) throw error;
      if (data) setEmpleadoDocumentos(data);
    } catch (err) {
      console.error('Error al cargar empleado_documentos:', err);
    }
  };

  const cargarSolicitudesPermisos = async () => {
    setCargandoPermisos(true);
    try {
      const { data, error } = await supabase
        .from('solicitudes_permisos')
        .select(`
          id,
          empleado_id,
          tipo,
          fecha_inicio,
          fecha_fin,
          motivo,
          estado,
          fecha_solicitud,
          empleados (
            nombre,
            apellidos,
            dni_nie
          )
        `)
        .order('fecha_solicitud', { ascending: false });
      if (error) throw error;
      setSolicitudesPermisos(data || []);
    } catch (err) {
      console.error('Error al cargar solicitudes_permisos:', err);
    } finally {
      setCargandoPermisos(false);
    }
  };

  const resolverSolicitudPermiso = async (id: string, nuevoEstado: 'aprobado' | 'rechazado') => {
    try {
      const { error } = await supabase
        .from('solicitudes_permisos')
        .update({ estado: nuevoEstado })
        .eq('id', id);
      if (error) throw error;

      setSolicitudesPermisos((prev) =>
        prev.map((s) => (s.id === id ? { ...s, estado: nuevoEstado } : s))
      );
      notificar(
        `Solicitud ${nuevoEstado === 'aprobado' ? 'aprobada' : 'rechazada'} correctamente.`,
        'ok'
      );
    } catch (err: any) {
      notificar('Error al actualizar solicitud: ' + err.message, 'error');
    }
  };

  const obtenerSolapamientosPermiso = (solicitudActual: any) => {
    const inicioA = new Date(solicitudActual.fecha_inicio).getTime();
    const finA = new Date(solicitudActual.fecha_fin).getTime();
    return solicitudesPermisos.filter((s) => {
      if (
        s.id === solicitudActual.id ||
        s.empleado_id === solicitudActual.empleado_id ||
        s.estado === 'rechazado'
      ) {
        return false;
      }
      const inicioB = new Date(s.fecha_inicio).getTime();
      const finB = new Date(s.fecha_fin).getTime();
      return inicioA <= finB && finA >= inicioB;
    });
  };

  const cargarReservasEscape = async () => {
    setCargandoEscapes(true);
    try {
      const hoy = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('reservas_escape_room')
        .select('*, empleados(nombre, apellidos)')
        .gte('fecha_evento', hoy)
        .order('fecha_evento', { ascending: true });
      if (error) throw error;
      setReservasEscape(data || []);
    } catch (err) {
      console.error('Error al cargar reservas_escape_room:', err);
    } finally {
      setCargandoEscapes(false);
    }
  };

  const asignarEmpleadoAReservaEscape = async (reservaId: string, empId: string) => {
    try {
      const { error } = await supabase
        .from('reservas_escape_room')
        .update({ empleado_asignado_id: empId || null })
        .eq('id', reservaId);
      if (error) throw error;

      notificar('Monitor asignado a la salida de Escape Room.', 'ok');
      await cargarReservasEscape();
    } catch (err: any) {
      notificar('No se pudo asignar el monitor: ' + err.message, 'error');
    }
  };

  const generarLinkGoogleCalendar = (reserva: any) => {
    const fechaLimpia = String(reserva.fecha_evento || '').replace(/-/g, '');
    const [h, m] = String(reserva.hora_preferente || '17:00').split(':');
    const horaInicioNum = parseInt(h, 10) || 17;
    const duracionHoras = reserva.modalidad === 'colegio' ? 7 : Number(reserva.num_sesiones || 1);
    const horaFinNum = Math.min(horaInicioNum + duracionHoras, 23);
    const pad = (n: number) => String(n).padStart(2, '0');
    const startIso = `${fechaLimpia}T${pad(horaInicioNum)}${m || '00'}00`;
    const endIso = `${fechaLimpia}T${pad(horaFinNum)}${m || '00'}00`;
    const titulo = encodeURIComponent(
      `Escape Room Nexus: ${reserva.nombre_contacto} (${String(reserva.modalidad || '').toUpperCase()})`
    );
    const ubicacion = encodeURIComponent(reserva.lugar_celebracion || 'Córdoba');
    const detalles = encodeURIComponent(
      `Contacto: ${reserva.nombre_contacto} (Tel: ${reserva.telefono_contacto})\n` +
        `Temática: ${reserva.tematica || 'General'}\n` +
        `Sesiones/Duración: ${duracionHoras} hora/s\n` +
        `Detalles: ${reserva.observaciones || ''}`
    );
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${titulo}&dates=${startIso}/${endIso}&details=${detalles}&location=${ubicacion}`;
  };

  const cargarEmpleados = async () => {
    try {
      const { data, error } = await supabase.from('empleados').select('*').order('nombre', { ascending: true });
      if (error) throw error;
      if (data) setEmpleados(data);
      await Promise.all([
        cargarTurnosSemanales(),
        cargarEmpleadoDocumentos(),
        cargarSolicitudesPermisos(),
        cargarReservasEscape()
      ]);
    } catch (err) {
      console.error('Error al cargar empleados:', err);
    }
  };

  const limpiarFormEmpleado = () => {
    setEmpNombre('');
    setEmpApellidos('');
    setEmpDniNie('');
    setEmpTelefono('');
    setEmpEmail('');
    setEmpFechaAlta(new Date().toISOString().split('T')[0]);
    setEmpPin('');
    setEmpRol('empleado');
    setEmpHorarioAsignado('08:00 - 16:00');
    setEmpDiasTrabajo('Lunes a Viernes');
    setEmpHorasSemanales(40);
    setEmpToleranciaMinutos(5);
    setEditandoEmpleado(null);
    setModalEmpleadoOpen(false);
  };

  const abrirNuevoEmpleado = () => {
    limpiarFormEmpleado();
    setModalEmpleadoOpen(true);
  };

  const parsearFranjaHoraria = (
    franja: string
  ): { horaInicio: string; horaFin: string; normalizada: string } | null => {
    const matches = franja.match(/\b(\d{1,2}):(\d{2})\b/g);
    if (!matches || matches.length < 2) return null;
    const normalizarHora = (h: string): string | null => {
      const [hhStr, mmStr] = h.split(':');
      const hh = Number(hhStr);
      const mm = Number(mmStr);
      if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    };
    const inicio = normalizarHora(matches[0]);
    const fin = normalizarHora(matches[1]);
    if (!inicio || !fin) return null;
    return {
      horaInicio: `${inicio}:00`,
      horaFin: `${fin}:00`,
      normalizada: `${inicio} - ${fin}`
    };
  };

  const iniciarEdicionEmpleado = (emp: any) => {
    setEditandoEmpleado(emp);
    setEmpNombre(emp.nombre || '');
    setEmpApellidos(emp.apellidos || '');
    setEmpDniNie(emp.dni_nie || '');
    setEmpTelefono(emp.telefono || '');
    setEmpEmail(emp.email || '');
    setEmpFechaAlta(emp.fecha_alta ? emp.fecha_alta.split('T')[0] : new Date().toISOString().split('T')[0]);
    setEmpPin(emp.pin_acceso || '');
    const rolNormalizado = String(emp.rol || '').trim().toLowerCase();
    setEmpRol(rolNormalizado === 'admin' ? 'admin' : 'empleado');
    const turnoPrincipal = turnosSemanales.find((t) => t.empleado_id === emp.id && t.activo !== false);
    const horarioDesdeTurno = turnoPrincipal
      ? `${String(turnoPrincipal.hora_inicio).slice(0, 5)} - ${String(turnoPrincipal.hora_fin).slice(0, 5)}`
      : null;
    setEmpHorarioAsignado(emp.horario_asignado || horarioDesdeTurno || '08:00 - 16:00');
    setEmpDiasTrabajo(emp.dias_trabajo || turnoPrincipal?.dia_semana || 'Lunes a Viernes');
    setEmpHorasSemanales(Number(emp.horas_semanales) || 40);
    setEmpToleranciaMinutos(Number(emp.tolerancia_minutos ?? 5));
    setSubtabEmpleados('plantilla');
    setModalEmpleadoOpen(true);
  };

  const guardarEmpleado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empNombre.trim() || !empPin.trim() || guardandoEmpleado) return;

    // Validación de PIN de 4 dígitos
    const pinLimpio = empPin.trim();
    if (!/^\d{4}$/.test(pinLimpio)) {
      notificar('El PIN debe componerse exactamente de 4 dígitos numéricos.', 'error');
      return;
    }

    // Comprobar colisión de PIN con otros empleados activos
    const pinDuplicado = empleados.find(
      (emp) =>
        emp.activo &&
        (!editandoEmpleado || emp.id !== editandoEmpleado.id) &&
        emp.pin_acceso === pinLimpio
    );
    if (pinDuplicado) {
      notificar(`El PIN ${pinLimpio} ya está asignado a ${pinDuplicado.nombre}. Elige otro PIN.`, 'error');
      return;
    }

    setGuardandoEmpleado(true);
    try {
      // Columnas reales confirmadas en public.empleados:
      // id, nombre, apellidos, dni_nie, pin_acceso, rol, activo, creado_el
      const payloadBase: any = {
        nombre: empNombre.trim(),
        apellidos: empApellidos.trim(),
        dni_nie: empDniNie.trim().toUpperCase(),
        pin_acceso: pinLimpio,
        rol: empRol === 'admin' ? 'admin' : 'empleado'
      };

      let empleadoIdGuardado: string | null = editandoEmpleado?.id || null;

      if (editandoEmpleado) {
        const { data: updatedRows, error } = await supabase
          .from('empleados')
          .update(payloadBase)
          .eq('id', editandoEmpleado.id)
          .select();

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('No se pudo actualizar el empleado en Supabase (revisa política RLS de UPDATE en public.empleados).');
        }
        setEmpleados((prev) =>
          prev.map((emp) => (emp.id === editandoEmpleado.id ? updatedRows[0] : emp))
        );
        notificar(`Empleado ${empNombre} actualizado con éxito.`, 'ok');
      } else {
        payloadBase.activo = true;
        const { data: insertedRows, error } = await supabase
          .from('empleados')
          .insert([payloadBase])
          .select();

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('No se pudo insertar el empleado en Supabase (revisa política RLS de INSERT en public.empleados).');
        }
        empleadoIdGuardado = insertedRows[0].id;
        setEmpleados((prev) => [...prev, insertedRows[0]]);
        notificar(`Empleado ${empNombre} registrado correctamente.`, 'ok');
      }

      // Guardar campos extendidos (contacto, horario previsto, horas semanales, tolerancia)
      if (empleadoIdGuardado) {
        const horarioLimpio = empHorarioAsignado.trim();
        const diasLimpios = empDiasTrabajo.trim();
        const franjaParseada = parsearFranjaHoraria(horarioLimpio);

        const payloadExtendido: Record<string, any> = {
          telefono: empTelefono.trim() || null,
          email: empEmail.trim() ? empEmail.trim().toLowerCase() : null,
          fecha_alta: empFechaAlta || null,
          horario_asignado: franjaParseada ? franjaParseada.normalizada : horarioLimpio || null,
          dias_trabajo: diasLimpios || null,
          horas_semanales: empHorasSemanales ? Number(empHorasSemanales) : null,
          tolerancia_minutos: Math.max(0, Number(empToleranciaMinutos ?? 5))
        };

        let { data: extRows, error: extError } = await supabase
          .from('empleados')
          .update(payloadExtendido)
          .eq('id', empleadoIdGuardado)
          .select();

        // Fallback si alguna columna opcional (ej. tolerancia_minutos) no existe en la BD
        if (extError && /column/i.test(extError.message || '')) {
          const { tolerancia_minutos: _omit, ...payloadSinTolerancia } = payloadExtendido;
          const retry = await supabase
            .from('empleados')
            .update(payloadSinTolerancia)
            .eq('id', empleadoIdGuardado)
            .select();
          extRows = retry.data;
          extError = retry.error;
        }

        if (extError) {
          throw new Error('No se pudieron guardar los datos de horario y contacto: ' + extError.message);
        }

        if (extRows && extRows.length > 0) {
          setEmpleados((prev) =>
            prev.map((emp) => (emp.id === empleadoIdGuardado ? { ...emp, ...extRows![0] } : emp))
          );
        }

        // Sincronizar la franja horaria y días previstos con turnos_semanales
        if (franjaParseada) {
          const turnosDelEmpleado = turnosSemanales.filter((t) => t.empleado_id === empleadoIdGuardado);
          const diaTurno = diasLimpios || 'Lunes a Viernes';

          if (turnosDelEmpleado.length === 0) {
            const { error: turnoError } = await supabase.from('turnos_semanales').insert([
              {
                empleado_id: empleadoIdGuardado,
                dia_semana: diaTurno,
                hora_inicio: franjaParseada.horaInicio,
                hora_fin: franjaParseada.horaFin,
                puesto: empRol === 'admin' ? 'admin' : 'empleado',
                activo: true
              }
            ]);
            if (turnoError) {
              console.error('Error al crear turno en turnos_semanales:', turnoError);
            }
          } else {
            const turnosActivosEmp = turnosDelEmpleado.filter((t) => t.activo !== false);
            const diasPrevios = (editandoEmpleado?.dias_trabajo || diaTurno).trim().toLowerCase();
            const turnoObjetivo =
              turnosDelEmpleado.length === 1
                ? turnosDelEmpleado[0]
                : turnosActivosEmp.find((t) => String(t.dia_semana || '').trim().toLowerCase() === diasPrevios) ||
                  (turnosActivosEmp.length === 1 ? turnosActivosEmp[0] : null);

            if (turnoObjetivo) {
              const { error: turnoUpdateError } = await supabase
                .from('turnos_semanales')
                .update({
                  dia_semana: diaTurno,
                  hora_inicio: franjaParseada.horaInicio,
                  hora_fin: franjaParseada.horaFin,
                  activo: true
                })
                .eq('id', turnoObjetivo.id);
              if (turnoUpdateError) {
                console.error('Error al actualizar turno en turnos_semanales:', turnoUpdateError);
              }
            }
          }
        }
      }

      limpiarFormEmpleado();
      await cargarEmpleados();
    } catch (err: any) {
      notificar('Error al guardar empleado: ' + err.message, 'error');
    } finally {
      setGuardandoEmpleado(false);
    }
  };

  const alternarEstadoEmpleado = async (emp: any) => {
    try {
      const nuevoEstado = !emp.activo;

      const { data, error } = await supabase
        .from('empleados')
        .update({ activo: nuevoEstado })
        .eq('id', emp.id)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error(
          'Supabase no devolvió la fila actualizada. Verifica la política RLS de UPDATE en public.empleados.'
        );
      }

      const filaActualizada = data[0];

      // Solo actualizamos el estado visual de la tarjeta cuando la BD confirma el cambio
      setEmpleados((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, ...filaActualizada } : e))
      );

      notificar(
        `Estado de ${emp.nombre} actualizado a ${filaActualizada.activo ? 'Activo' : 'Inactivo'}.`,
        filaActualizada.activo ? 'ok' : 'info'
      );
    } catch (err: any) {
      notificar('No se pudo cambiar el estado en BD: ' + err.message, 'error');
    }
  };

  const guardarNuevoTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFichaEmpleado || !nuevoTurnoDia.trim() || !nuevoTurnoInicio || !nuevoTurnoFin || guardandoTurno) return;
    setGuardandoTurno(true);
    try {
      const { error } = await supabase.from('turnos_semanales').insert([
        {
          empleado_id: modalFichaEmpleado.id,
          dia_semana: nuevoTurnoDia.trim(),
          hora_inicio: nuevoTurnoInicio.length === 5 ? `${nuevoTurnoInicio}:00` : nuevoTurnoInicio,
          hora_fin: nuevoTurnoFin.length === 5 ? `${nuevoTurnoFin}:00` : nuevoTurnoFin,
          puesto: nuevoTurnoPuesto.trim() || modalFichaEmpleado.rol || 'general',
          activo: true
        }
      ]);
      if (error) throw error;
      notificar('Turno semanal añadido correctamente.', 'ok');
      await cargarTurnosSemanales();
    } catch (err: any) {
      notificar('Error al guardar turno: ' + err.message, 'error');
    } finally {
      setGuardandoTurno(false);
    }
  };

  const alternarEstadoTurno = async (turno: TurnoSemanal) => {
    try {
      const nuevoActivo = turno.activo === false;
      const { error } = await supabase
        .from('turnos_semanales')
        .update({ activo: nuevoActivo })
        .eq('id', turno.id);
      if (error) throw error;
      setTurnosSemanales((prev) =>
        prev.map((t) => (t.id === turno.id ? { ...t, activo: nuevoActivo } : t))
      );
      notificar(`Turno ${nuevoActivo ? 'activado' : 'desactivado'}.`, 'info');
    } catch (err: any) {
      notificar('Error al cambiar estado del turno: ' + err.message, 'error');
    }
  };

  const eliminarTurno = async (turnoId: string) => {
    try {
      const { error } = await supabase.from('turnos_semanales').delete().eq('id', turnoId);
      if (error) throw error;
      setTurnosSemanales((prev) => prev.filter((t) => t.id !== turnoId));
      notificar('Turno eliminado.', 'info');
    } catch (err: any) {
      notificar('Error al eliminar turno: ' + err.message, 'error');
    }
  };

  const subirDocumentosEmpleado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFichaEmpleado || docArchivos.length === 0 || subiendoDocs) return;
    setSubiendoDocs(true);
    try {
      let subidos = 0;
      for (const file of docArchivos) {
        const nombreLimpio = sanitizarNombreArchivo(file.name);
        const rutaStorage = `${modalFichaEmpleado.id}/${docTipo}/${Date.now()}_${nombreLimpio}`;

        const { error: uploadErr } = await supabase.storage
          .from(BUCKET_EMPLEADO_DOCUMENTOS)
          .upload(rutaStorage, file, { upsert: false });

        if (uploadErr) throw uploadErr;

        const tituloFinal =
          docTitulo.trim() && docArchivos.length === 1
            ? docTitulo.trim()
            : docTitulo.trim()
            ? `${docTitulo.trim()} - ${file.name}`
            : file.name;

        const { error: dbErr } = await supabase.from('empleado_documentos').insert([
          {
            empleado_id: modalFichaEmpleado.id,
            titulo: tituloFinal,
            tipo: docTipo,
            periodo: docPeriodo.trim() || null,
            archivo_url: rutaStorage
          }
        ]);

        if (dbErr) throw dbErr;
        subidos++;
      }

      notificar(
        subidos === 1
          ? 'Documento subido y registrado correctamente.'
          : `${subidos} documentos subidos y registrados correctamente.`,
        'ok'
      );
      setDocTitulo('');
      setDocArchivos([]);
      await cargarEmpleadoDocumentos();
    } catch (err: any) {
      notificar('Error al subir documento(s): ' + err.message, 'error');
    } finally {
      setSubiendoDocs(false);
    }
  };

  const eliminarDocumentoEmpleado = async (doc: any) => {
    try {
      const path = extraerRutaEmpleadoDocumento(doc.archivo_url);
      if (path) {
        await supabase.storage.from(BUCKET_EMPLEADO_DOCUMENTOS).remove([path]);
      }
      const { error } = await supabase.from('empleado_documentos').delete().eq('id', doc.id);
      if (error) throw error;
      setEmpleadoDocumentos((prev) => prev.filter((d) => d.id !== doc.id));
      notificar('Documento eliminado correctamente.', 'info');
    } catch (err: any) {
      notificar('Error al eliminar documento: ' + err.message, 'error');
    }
  };

  const cargarFichajes = async () => {
    setCargandoFichajes(true);
    try {
      let turnosActuales = turnosSemanales;
      if (turnosActuales.length === 0) {
        const { data: tData } = await supabase.from('turnos_semanales').select('*');
        if (tData) {
          turnosActuales = tData as TurnoSemanal[];
          setTurnosSemanales(turnosActuales);
        }
      }

      let query = supabase
        .from('fichajes')
        .select('*, empleados(nombre, apellidos, dni_nie, rol, tolerancia_minutos)')
        .order('timestamp_fichaje', { ascending: false });

      if (filtroFichajeEmpleado !== 'TODOS') {
        query = query.eq('empleado_id', filtroFichajeEmpleado);
      }
      if (filtroFichajeDesde) {
        query = query.gte('timestamp_fichaje', `${filtroFichajeDesde}T00:00:00`);
      }
      if (filtroFichajeHasta) {
        query = query.lte('timestamp_fichaje', `${filtroFichajeHasta}T23:59:59`);
      }

      const { data, error } = await query;
      if (error) throw error;

      const registros = (data || []).filter((f) => !f.eliminado).map((f) => {
        const tipoNorm = String(f.tipo || '').trim().toLowerCase();
        if ((tipoNorm === 'entrada' || tipoNorm === 'salida') && !f.estado_puntualidad) {
          const turnosEmp = turnosActuales.filter((t) => t.empleado_id === f.empleado_id);
          const empObj = empleados.find((e) => e.id === f.empleado_id);
          const calc = calcularPuntualidadFichaje({
            timestampIso: f.timestamp_fichaje,
            tipo: f.tipo,
            turnos: turnosEmp,
            toleranciaMinutos: f.empleados?.tolerancia_minutos ?? empObj?.tolerancia_minutos ?? 5
          });
          return {
            ...f,
            hora_prevista: f.hora_prevista ?? calc.hora_prevista,
            diferencia_minutos: f.diferencia_minutos ?? calc.diferencia_minutos,
            estado_puntualidad: calc.estado_puntualidad
          };
        }
        return f;
      });

      setFichajesHistorico(registros);
    } catch (err: any) {
      console.error('Error al cargar fichajes:', err);
    } finally {
      setCargandoFichajes(false);
    }
  };

  const guardarFichajeManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualEmpId || !manualFecha || !manualHora || !manualMotivo.trim() || guardandoFichajeManual) return;
    setGuardandoFichajeManual(true);
    try {
      const timestamp = new Date(`${manualFecha}T${manualHora}:00`).toISOString();
      const empObj = empleados.find((emp) => emp.id === manualEmpId);
      const turnosEmp = turnosSemanales.filter((t) => t.empleado_id === manualEmpId);
      const puntualidad = calcularPuntualidadFichaje({
        timestampIso: timestamp,
        tipo: manualTipo,
        turnos: turnosEmp,
        toleranciaMinutos: empObj?.tolerancia_minutos ?? 5
      });

      const payloadBase: Record<string, any> = {
        empleado_id: manualEmpId,
        tipo: manualTipo,
        timestamp_fichaje: timestamp,
        notas: `[MANUAL por ${adminVerificado?.nombre || 'Admin'}] ${manualMotivo.trim()}`,
        modificado_por: adminVerificado?.nombre || 'Admin',
        modificado_el: new Date().toISOString(),
        motivo_modificacion: `Alta manual por olvido: ${manualMotivo.trim()}`
      };

      const payloadConPuntualidad: Record<string, any> = { ...payloadBase };
      if (puntualidad.hora_prevista !== null) payloadConPuntualidad.hora_prevista = puntualidad.hora_prevista;
      if (puntualidad.diferencia_minutos !== null) payloadConPuntualidad.diferencia_minutos = puntualidad.diferencia_minutos;
      if (puntualidad.estado_puntualidad !== null) payloadConPuntualidad.estado_puntualidad = puntualidad.estado_puntualidad;

      let { error } = await supabase.from('fichajes').insert([payloadConPuntualidad]);
      if (error && /column|hora_prevista|diferencia_minutos|estado_puntualidad/i.test(error.message || '')) {
        const resFallback = await supabase.from('fichajes').insert([payloadBase]);
        error = resFallback.error;
      }
      if (error) throw error;

      notificar('Fichaje manual registrado correctamente con auditoría.', 'ok');
      setModalFichajeManual(false);
      setManualMotivo('');
      await cargarFichajes();
    } catch (err: any) {
      notificar('Error al guardar fichaje manual: ' + err.message, 'error');
    } finally {
      setGuardandoFichajeManual(false);
    }
  };

  const confirmarEditarFichaje = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalEditarFichaje || !modalEditarFichaje.motivo.trim() || modalEditarFichaje.procesando) return;
    setModalEditarFichaje({ ...modalEditarFichaje, procesando: true });
    try {
      const timestamp = new Date(`${modalEditarFichaje.fecha}T${modalEditarFichaje.hora}:00`).toISOString();
      const empId = modalEditarFichaje.fichaje.empleado_id;
      const empObj = empleados.find((emp) => emp.id === empId);
      const turnosEmp = turnosSemanales.filter((t) => t.empleado_id === empId);
      const puntualidad = calcularPuntualidadFichaje({
        timestampIso: timestamp,
        tipo: modalEditarFichaje.tipo,
        turnos: turnosEmp,
        toleranciaMinutos: modalEditarFichaje.fichaje.empleados?.tolerancia_minutos ?? empObj?.tolerancia_minutos ?? 5
      });

      const updateBase: Record<string, any> = {
        tipo: modalEditarFichaje.tipo,
        timestamp_fichaje: timestamp,
        modificado_por: adminVerificado?.nombre || 'Admin',
        modificado_el: new Date().toISOString(),
        motivo_modificacion: modalEditarFichaje.motivo.trim()
      };

      const updateConPuntualidad: Record<string, any> = {
        ...updateBase,
        hora_prevista: puntualidad.hora_prevista,
        diferencia_minutos: puntualidad.diferencia_minutos,
        estado_puntualidad: puntualidad.estado_puntualidad
      };

      let { error } = await supabase
        .from('fichajes')
        .update(updateConPuntualidad)
        .eq('id', modalEditarFichaje.fichaje.id);

      if (error && /column|hora_prevista|diferencia_minutos|estado_puntualidad/i.test(error.message || '')) {
        const resFallback = await supabase
          .from('fichajes')
          .update(updateBase)
          .eq('id', modalEditarFichaje.fichaje.id);
        error = resFallback.error;
      }

      if (error) throw error;

      notificar('Fichaje modificado correctamente con traza de auditoría.', 'ok');
      setModalEditarFichaje(null);
      await cargarFichajes();
    } catch (err: any) {
      notificar('Error al editar fichaje: ' + err.message, 'error');
      setModalEditarFichaje((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const confirmarEliminarFichaje = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalEliminarFichaje || !modalEliminarFichaje.motivo.trim() || modalEliminarFichaje.procesando) return;
    setModalEliminarFichaje({ ...modalEliminarFichaje, procesando: true });
    try {
      // Soft-delete con traza de auditoría
      const { error } = await supabase
        .from('fichajes')
        .update({
          eliminado: true,
          modificado_por: adminVerificado?.nombre || 'Admin',
          modificado_el: new Date().toISOString(),
          motivo_modificacion: `ELIMINADO: ${modalEliminarFichaje.motivo.trim()}`
        })
        .eq('id', modalEliminarFichaje.fichaje.id);

      if (error) {
        // Fallback si la columna eliminado no estuviese creada en la base de datos
        await supabase.from('fichajes').delete().eq('id', modalEliminarFichaje.fichaje.id);
      }

      notificar('Fichaje eliminado correctamente con registro de auditoría.', 'ok');
      setModalEliminarFichaje(null);
      await cargarFichajes();
    } catch (err: any) {
      notificar('Error al eliminar fichaje: ' + err.message, 'error');
      setModalEliminarFichaje((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  useEffect(() => {
    if (tabActiva === 'empleados' && subtabEmpleados === 'fichajes') {
      cargarFichajes();
    }
  }, [tabActiva, subtabEmpleados, filtroFichajeEmpleado, filtroFichajeDesde, filtroFichajeHasta]);

  const exportarFichajesCsv = () => {
    const listaExportar = soloIncidenciasFichajes
      ? fichajesHistorico.filter((f) => f.estado_puntualidad && f.estado_puntualidad !== 'EN_HORA')
      : fichajesHistorico;

    if (listaExportar.length === 0) {
      notificar('No hay fichajes en el periodo para exportar.', 'info');
      return;
    }

    const headers = [
      'Fecha',
      'Hora Real',
      'Hora Prevista',
      'Diferencia (min)',
      'Estado Puntualidad',
      'Empleado',
      'DNI/NIE',
      'Rol',
      'Tipo Registro',
      'Observaciones / Notas',
      'Modificado Por',
      'Motivo Modificación'
    ];
    const filas = listaExportar.map((f) => {
      const d = new Date(f.timestamp_fichaje);
      return [
        d.toLocaleDateString('es-ES'),
        d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        f.hora_prevista ? String(f.hora_prevista).slice(0, 5) : '',
        f.diferencia_minutos !== null && f.diferencia_minutos !== undefined ? String(f.diferencia_minutos) : '',
        f.estado_puntualidad || '',
        `"${f.empleados?.nombre || ''} ${f.empleados?.apellidos || ''}"`,
        `"${f.empleados?.dni_nie || ''}"`,
        f.empleados?.rol || '',
        f.tipo,
        `"${(f.notas || '').replace(/"/g, '""')}"`,
        `"${(f.modificado_por || '').replace(/"/g, '""')}"`,
        `"${(f.motivo_modificacion || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...filas.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Nexus_Registro_Jornada_${filtroFichajeDesde}_${filtroFichajeHasta}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notificar('CSV de control horario generado con éxito.', 'ok');
  };

  const lanzarInformeInspeccionLaboral = () => {
    if (fichajesHistorico.length === 0) {
      notificar('No hay registros de fichajes en el periodo para emitir el informe laboral.', 'info');
      return;
    }

    const empSeleccionado = empleados.find((e) => e.id === filtroFichajeEmpleado);
    const nombre = empSeleccionado
      ? `${empSeleccionado.nombre} ${empSeleccionado.apellidos || ''}`
      : filtroFichajeEmpleado === 'TODOS'
      ? 'Toda la Plantilla'
      : 'Empleado';
    const dni = empSeleccionado?.dni_nie || 'Todos';

    imprimirInformeInspeccionLaboral({
      empleadoNombre: nombre,
      empleadoDni: dni,
      empleadoRol: empSeleccionado?.rol,
      fechaDesde: filtroFichajeDesde,
      fechaHasta: filtroFichajeHasta,
      registros: fichajesHistorico
    });
  };

  // Métodos Módulo Ingresos y Gastos Generales
  const cargarTercerosHistoricos = async () => {
    try {
      const { data, error } = await supabase
        .from('movimientos_generales')
        .select('tercero, tipo')
        .not('tercero', 'is', null);
      if (!error && data) {
        setTercerosHistoricos(data);
      }
    } catch (err) {
      console.warn('No se pudo cargar catálogo histórico de terceros:', err);
    }
  };

  const registrarTerceroEnCatalogo = async (nombreRaw: string, tipo: 'GASTO' | 'INGRESO') => {
    const nombreLimpio = nombreRaw.trim();
    if (!nombreLimpio) return;
    const claveNueva = normalizarClaveTercero(nombreLimpio);
    if (!claveNueva) return;

    setTercerosCatalogoLocal((prev) => {
      const yaExiste = prev.some((p) => normalizarClaveTercero(p.nombre) === claveNueva && p.tipo === tipo);
      if (yaExiste) return prev;
      const actualizado = [{ nombre: nombreLimpio, tipo }, ...prev].slice(0, 300);
      try {
        localStorage.setItem('nexus_catalogo_terceros_v1', JSON.stringify(actualizado));
      } catch {
        // Ignorar errores de cuota de almacenamiento
      }
      return actualizado;
    });

    if (tipo === 'GASTO') {
      try {
        const { data: provExistente } = await supabase
          .from('proveedores')
          .select('id')
          .ilike('nombre', nombreLimpio)
          .limit(1);
        if (!provExistente || provExistente.length === 0) {
          await supabase.from('proveedores').insert([{ nombre: nombreLimpio }]);
          await cargarProveedores();
        }
      } catch {
        // No bloquear si la tabla proveedores o su RLS no permite escritura directa
      }
    }
  };

  const cargarMovimientosGenerales = async (mesOverride?: string) => {
    setCargandoMovimientos(true);
    try {
      const periodo = mesOverride ?? mesGastos;
      let query = supabase
        .from('movimientos_generales')
        .select('*')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (periodo && periodo !== 'TODOS' && periodo.includes('-')) {
        const primerDia = `${periodo}-01`;
        const [anio, mes] = periodo.split('-').map(Number);
        const ultimoDiaMes = new Date(anio, mes, 0).getDate();
        const ultimoDia = `${periodo}-${String(ultimoDiaMes).padStart(2, '0')}`;
        query = query.gte('fecha', primerDia).lte('fecha', ultimoDia);
      }

      const { data, error } = await query;

      if (error) {
        console.warn('Tabla movimientos_generales:', error.message);
      }
      setMovimientosGenerales(data || []);
    } catch (err) {
      console.error('Error al cargar movimientos generales:', err);
    } finally {
      setCargandoMovimientos(false);
    }
  };

  const handleCalculoMonto = (
    campo: 'base' | 'total',
    valorStr: string,
    tipoIva: number,
    modo: 'directo' | 'inverso'
  ) => {
    const limpio = sanitizarInputDecimal(valorStr);
    const valOpt = parsearImporteOpcional(limpio);
    if (modo === 'inverso' || campo === 'total') {
      setMovTotal(limpio);
      if (valOpt === null) {
        setMovBase('');
        setMovCuotaIva('');
        return;
      }
      const factor = 1 + tipoIva / 100;
      const baseCalc = redondear4Decimales(valOpt / factor);
      const cuotaCalc = redondear4Decimales(valOpt - baseCalc);
      setMovBase(baseCalc !== 0 ? baseCalc.toFixed(4) : '0.0000');
      setMovCuotaIva(cuotaCalc !== 0 ? cuotaCalc.toFixed(4) : '');
    } else {
      setMovBase(limpio);
      if (valOpt === null) {
        setMovCuotaIva('');
        setMovTotal('');
        return;
      }
      const cuotaCalc = redondear4Decimales(valOpt * (tipoIva / 100));
      const totalCalc = redondear4Decimales(valOpt + cuotaCalc);
      setMovCuotaIva(cuotaCalc !== 0 ? cuotaCalc.toFixed(4) : '');
      setMovTotal(totalCalc !== 0 ? totalCalc.toFixed(4) : '0.0000');
    }
  };

  const handleCalculoTramoMultiIva = (
    tramo: ClaveTramoIva,
    campo: 'base' | 'total',
    valorStr: string
  ) => {
    const limpio = sanitizarInputDecimal(valorStr);
    const valOpt = parsearImporteOpcional(limpio);
    const tasa = Number(tramo);
    const factor = 1 + tasa / 100;

    setMovTramosIva((prev) => {
      if (campo === 'total') {
        if (valOpt === null) {
          return {
            ...prev,
            [tramo]: { base: '', total: limpio }
          };
        }
        const baseCalc = redondear4Decimales(valOpt / factor);
        return {
          ...prev,
          [tramo]: {
            base: valOpt !== 0 ? baseCalc.toFixed(4) : '',
            total: limpio
          }
        };
      }
      if (valOpt === null) {
        return {
          ...prev,
          [tramo]: { base: limpio, total: '' }
        };
      }
      const totalCalc = redondear4Decimales(valOpt * factor);
      return {
        ...prev,
        [tramo]: {
          base: limpio,
          total: valOpt !== 0 ? totalCalc.toFixed(4) : ''
        }
      };
    });
  };

  const limpiarFormMovimiento = () => {
    setMovTipo('GASTO');
    setMovFecha(new Date().toISOString().split('T')[0]);
    setMovCategoria('MATERIA_PRIMA');
    setMovConcepto('');
    setMovTercero('');
    setMovNumeroFactura('');
    setMovBase('');
    setMovCuotaIva('');
    setMovTotal('');
    setMovMultiIva(false);
    setMovTramosIva(TRAMOS_IVA_VACIOS());
    setMovMetodoPago('TRANSFERENCIA');
    setMovEstadoPagoModo('completo');
    setMovImportePagadoInput('');
    setMovRetencionModo('porcentaje');
    setMovRetencionPorc('');
    setMovRetencionImporte('');
    setMovFechaConciliacion('');
    setMovArchivosNuevos([]);
    setMovAdjuntosExistentes([]);
    setEditandoMovimiento(null);
  };

  const iniciarEdicionMovimiento = (mov: any) => {
    setEditandoMovimiento(mov);
    setMovTipo(mov.tipo === 'INGRESO' ? 'INGRESO' : 'GASTO');
    setMovFecha(mov.fecha || new Date().toISOString().split('T')[0]);
    setMovCategoria(normalizarCategoriaMovimiento(mov.categoria || '', mov.tipo === 'INGRESO' ? 'INGRESO' : 'GASTO'));
    setMovTercero(mov.tercero || '');
    setMovConcepto(mov.concepto || '');
    setMovNumeroFactura(mov.numero_factura || '');
    setMovMetodoPago(normalizarMetodoPagoMovimiento(mov.metodo_pago || 'TRANSFERENCIA'));

    const rp = obtenerResumenPagoYRetencion(mov);
    if (rp.estaPagado) {
      setMovEstadoPagoModo('completo');
      setMovImportePagadoInput(rp.netoAPagar !== 0 ? rp.netoAPagar.toFixed(2) : '');
    } else if (rp.esParcial) {
      setMovEstadoPagoModo('parcial');
      setMovImportePagadoInput(rp.importePagado.toFixed(2));
    } else {
      setMovEstadoPagoModo('pendiente');
      setMovImportePagadoInput('0');
    }

    if (mov.tipo !== 'INGRESO' && (rp.retencionImporte !== 0 || rp.retencionPorcentaje > 0)) {
      setMovRetencionModo(rp.retencionPorcentaje > 0 ? 'porcentaje' : 'importe');
      setMovRetencionPorc(rp.retencionPorcentaje > 0 ? String(rp.retencionPorcentaje) : '');
      setMovRetencionImporte(rp.retencionImporte !== 0 ? rp.retencionImporte.toFixed(2) : '');
    } else {
      setMovRetencionModo('porcentaje');
      setMovRetencionPorc('');
      setMovRetencionImporte('');
    }

    setMovFechaConciliacion(mov.fecha_conciliacion || '');
    setMovArchivosNuevos([]);
    setMovAdjuntosExistentes(obtenerAdjuntosMovimiento(mov));

    const resumenIva = obtenerResumenIvaMovimiento(mov);
    if (resumenIva.esMultiIva) {
      setMovMultiIva(true);
      const nuevosTramos = TRAMOS_IVA_VACIOS();
      (['0', '4', '10', '21'] as ClaveTramoIva[]).forEach((clave) => {
        const b = Number(mov[`base_${clave}`] || 0);
        const cuota = clave === '0' ? 0 : Number(mov[`iva_${clave}`] || redondear4Decimales(b * (Number(clave) / 100)));
        if (b !== 0) {
          nuevosTramos[clave] = {
            base: redondear4Decimales(b).toFixed(4),
            total: redondear4Decimales(b + cuota).toFixed(4)
          };
        }
      });
      setMovTramosIva(nuevosTramos);
      setMovBase('');
      setMovCuotaIva('');
      setMovTotal('');
    } else {
      setMovMultiIva(false);
      setMovTramosIva(TRAMOS_IVA_VACIOS());
      const tasa = Number(mov.tipo_iva ?? 21);
      setMovTipoIva(tasa);
      setMovBase(resumenIva.baseTotal !== 0 ? resumenIva.baseTotal.toFixed(4) : '');
      setMovCuotaIva(resumenIva.cuotaIvaTotal !== 0 ? resumenIva.cuotaIvaTotal.toFixed(4) : '');
      setMovTotal(resumenIva.totalDocumento !== 0 ? resumenIva.totalDocumento.toFixed(4) : '');
    }

    document.getElementById('form-movimiento-general')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const guardarMovimientoGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movConcepto.trim() || !movTercero.trim() || guardandoMovimiento) return;

    // Validar formato y año razonable (4 dígitos entre 2020 y 2100) para evitar errores como "0206"
    const matchFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(movFecha.trim());
    const anioFecha = matchFecha ? Number(matchFecha[1]) : 0;
    if (!matchFecha || anioFecha < 2020 || anioFecha > 2100) {
      notificar('La fecha introducida no es válida. El año debe estar entre 2020 y 2100 (ej. 2026).', 'error');
      return;
    }

    const fechaConciliacionLimpia = movFechaConciliacion.trim() ? movFechaConciliacion.trim() : null;
    if (fechaConciliacionLimpia) {
      const matchConc = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaConciliacionLimpia);
      const anioConc = matchConc ? Number(matchConc[1]) : 0;
      if (!matchConc || anioConc < 2020 || anioConc > 2100) {
        notificar('La fecha de conciliación bancaria debe tener un año entre 2020 y 2100.', 'error');
        return;
      }
    }

    // Calcular importes según modo simple o multi-IVA a 4 decimales
    let baseVal = 0;
    let tipoIvaPrincipal = movTipoIva;
    let b0 = 0;
    let b4 = 0;
    let b10 = 0;
    let b21 = 0;
    let i4 = 0;
    let i10 = 0;
    let i21 = 0;
    let desgloseJson: any = null;

    if (movMultiIva) {
      b0 = redondear4Decimales(parsearImporteInput(movTramosIva['0'].base));
      b4 = redondear4Decimales(parsearImporteInput(movTramosIva['4'].base));
      b10 = redondear4Decimales(parsearImporteInput(movTramosIva['10'].base));
      b21 = redondear4Decimales(parsearImporteInput(movTramosIva['21'].base));

      i4 = redondear4Decimales(b4 * 0.04);
      i10 = redondear4Decimales(b10 * 0.1);
      i21 = redondear4Decimales(b21 * 0.21);

      baseVal = redondear4Decimales(b0 + b4 + b10 + b21);
      const cuotaTotal = redondear4Decimales(i4 + i10 + i21);
      const totalGeneral = redondear4Decimales(baseVal + cuotaTotal);

      if (totalGeneral === 0) {
        notificar('Introduce al menos un importe distinto de 0 en alguno de los tramos de IVA.', 'error');
        return;
      }

      // tipo_iva en PostgreSQL solo admite 0, 4, 10 o 21; elegimos el tramo con mayor base imponible en valor absoluto
      const candidatos = [
        { tipo: 21, base: b21 },
        { tipo: 10, base: b10 },
        { tipo: 4, base: b4 },
        { tipo: 0, base: b0 }
      ].sort((a, b) => Math.abs(b.base) - Math.abs(a.base));
      tipoIvaPrincipal = candidatos[0].tipo;

      const tramosObj: Record<string, { base: number; cuota: number; total: number }> = {};
      if (b0 !== 0) tramosObj['0'] = { base: b0, cuota: 0, total: b0 };
      if (b4 !== 0) tramosObj['4'] = { base: b4, cuota: i4, total: redondear4Decimales(b4 + i4) };
      if (b10 !== 0) tramosObj['10'] = { base: b10, cuota: i10, total: redondear4Decimales(b10 + i10) };
      if (b21 !== 0) tramosObj['21'] = { base: b21, cuota: i21, total: redondear4Decimales(b21 + i21) };

      desgloseJson = {
        multi_iva: Object.keys(tramosObj).length >= 2,
        tramos: tramosObj,
        cuota_total: cuotaTotal,
        total_general: totalGeneral
      };
    } else {
      const totalOpt = parsearImporteOpcional(movTotal);
      const totalVal = totalOpt !== null ? redondear4Decimales(totalOpt) : 0;
      if (totalOpt === null || totalVal === 0) {
        notificar('Introduce un importe total válido distinto de 0.', 'error');
        return;
      }
      const baseOpt = parsearImporteOpcional(movBase);
      baseVal =
        baseOpt !== null
          ? redondear4Decimales(baseOpt)
          : redondear4Decimales(totalVal / (1 + movTipoIva / 100));
      const cuotaSimple = redondear4Decimales(totalVal - baseVal);
      if (movTipoIva === 0) b0 = baseVal;
      if (movTipoIva === 4) {
        b4 = baseVal;
        i4 = cuotaSimple;
      }
      if (movTipoIva === 10) {
        b10 = baseVal;
        i10 = cuotaSimple;
      }
      if (movTipoIva === 21) {
        b21 = baseVal;
        i21 = cuotaSimple;
      }
    }

    setGuardandoMovimiento(true);

    try {
      const adjuntosFinales: AdjuntoMovimiento[] = [...movAdjuntosExistentes];
      const mesDelMovimiento = movFecha.slice(0, 7);
      let erroresSubida = 0;

      // Subir todos los archivos nuevos al bucket facturas_gastos en Supabase Storage
      for (const archivo of movArchivosNuevos) {
        try {
          const extension = archivo.name.split('.').pop() || 'bin';
          const nombreArchivo = `${movTipo.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${extension}`;
          const ruta = `${mesDelMovimiento}/${nombreArchivo}`;

          const { error: uploadError } = await supabase.storage
            .from(BUCKET_FACTURAS_GASTOS)
            .upload(ruta, archivo, { cacheControl: '3600', upsert: true });

          if (!uploadError) {
            adjuntosFinales.push({
              nombre: archivo.name,
              path: ruta,
              url: ruta
            });
          } else {
            erroresSubida++;
            console.warn(`No se pudo subir ${archivo.name} a ${BUCKET_FACTURAS_GASTOS}:`, uploadError);
          }
        } catch (storageErr) {
          erroresSubida++;
          console.warn('Excepción en storage upload:', storageErr);
        }
      }

      if (erroresSubida > 0) {
        notificar(
          `No se pudieron subir ${erroresSubida} archivo(s) al bucket ${BUCKET_FACTURAS_GASTOS}.`,
          'error'
        );
      }

      const totalBrutoDoc = movMultiIva
        ? redondear4Decimales(b0 + b4 + b10 + b21 + i4 + i10 + i21)
        : redondear4Decimales(parsearImporteInput(movTotal));

      let retencionPorcVal = 0;
      let retencionImporteVal = 0;
      if (movTipo === 'GASTO') {
        if (movRetencionModo === 'porcentaje') {
          const pRaw = parsearImporteInput(movRetencionPorc);
          retencionPorcVal = Math.max(0, Math.min(100, Number(pRaw.toFixed(2))));
          retencionImporteVal = redondear4Decimales(baseVal * (retencionPorcVal / 100));
        } else {
          const iRaw = parsearImporteInput(movRetencionImporte);
          retencionImporteVal =
            totalBrutoDoc >= 0
              ? redondear4Decimales(Math.max(0, Math.min(totalBrutoDoc, iRaw)))
              : redondear4Decimales(Math.min(0, Math.max(totalBrutoDoc, iRaw)));
          retencionPorcVal = baseVal !== 0 ? Number(((retencionImporteVal / baseVal) * 100).toFixed(2)) : 0;
        }
      }

      const netoAPagarDoc =
        totalBrutoDoc >= 0
          ? redondear4Decimales(Math.max(0, totalBrutoDoc - retencionImporteVal))
          : redondear4Decimales(Math.min(0, totalBrutoDoc - retencionImporteVal));
      let importePagadoVal = netoAPagarDoc;
      if (movEstadoPagoModo === 'pendiente') {
        importePagadoVal = 0;
      } else if (movEstadoPagoModo === 'parcial') {
        const abonoNum = parsearImporteInput(movImportePagadoInput);
        importePagadoVal =
          netoAPagarDoc >= 0
            ? redondear4Decimales(Math.max(0, Math.min(netoAPagarDoc, abonoNum)))
            : redondear4Decimales(Math.max(netoAPagarDoc, Math.min(0, abonoNum)));
      }
      const estaPagadoFinal = Math.abs(netoAPagarDoc - importePagadoVal) <= 0.005;

      const historialPrevio: PagoParcialRegistro[] = editandoMovimiento
        ? obtenerResumenPagoYRetencion(editandoMovimiento).historialPagos
        : [];
      const historialFinal: PagoParcialRegistro[] =
        !editandoMovimiento && Math.abs(importePagadoVal) > 0
          ? [
              {
                fecha: movFecha,
                importe: importePagadoVal,
                metodo: normalizarMetodoPagoMovimiento(movMetodoPago)
              }
            ]
          : historialPrevio;

      const desgloseConExtras = {
        ...(desgloseJson || {}),
        retencion_porcentaje: retencionPorcVal,
        retencion_importe: retencionImporteVal,
        importe_pagado: importePagadoVal,
        historial_pagos: historialFinal
      };

      // Nota: cuota_iva y total son columnas GENERATED ALWAYS AS ... STORED a 4 decimales en PostgreSQL;
      // se omiten del payload para que PostgreSQL las calcule automáticamente.
      const payloadBase = {
        fecha: movFecha,
        tipo: movTipo,
        categoria: normalizarCategoriaMovimiento(movCategoria, movTipo),
        tercero: movTercero.trim(),
        concepto: movConcepto.trim(),
        numero_factura: movNumeroFactura.trim() || null,
        base_imponible: baseVal,
        tipo_iva: tipoIvaPrincipal,
        base_0: b0,
        base_4: b4,
        base_10: b10,
        base_21: b21,
        iva_4: i4,
        iva_10: i10,
        iva_21: i21,
        desglose_iva: desgloseConExtras,
        metodo_pago: normalizarMetodoPagoMovimiento(movMetodoPago),
        pagado: estaPagadoFinal,
        fecha_conciliacion: fechaConciliacionLimpia,
        conciliado: Boolean(fechaConciliacionLimpia),
        adjuntos: adjuntosFinales,
        adjunto_url: adjuntosFinales[0]?.url || null
      };

      const payloadExtendido = {
        ...payloadBase,
        retencion_porcentaje: retencionPorcVal,
        retencion_importe: retencionImporteVal,
        importe_pagado: importePagadoVal,
        historial_pagos: historialFinal
      };

      const estabaEditando = Boolean(editandoMovimiento);

      if (editandoMovimiento) {
        let { data: updatedRows, error } = await supabase
          .from('movimientos_generales')
          .update(payloadExtendido)
          .eq('id', editandoMovimiento.id)
          .select();

        if (error && esErrorColumnaFaltanteSupabase(error)) {
          const retry = await supabase
            .from('movimientos_generales')
            .update(payloadBase)
            .eq('id', editandoMovimiento.id)
            .select();
          updatedRows = retry.data;
          error = retry.error;
        }

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('No se pudo actualizar el apunte en Supabase (revisa política RLS de UPDATE).');
        }
      } else {
        let { error } = await supabase.from('movimientos_generales').insert([payloadExtendido]).select();
        if (error && esErrorColumnaFaltanteSupabase(error)) {
          const retry = await supabase.from('movimientos_generales').insert([payloadBase]).select();
          error = retry.error;
        }
        if (error) throw error;
      }

      await registrarTerceroEnCatalogo(movTercero.trim(), movTipo);
      await cargarTercerosHistoricos();
      limpiarFormMovimiento();

      // Si el usuario tiene un mes distinto seleccionado, cambiar automáticamente al mes del apunte para mostrarlo
      if (mesGastos !== 'TODOS' && mesGastos !== mesDelMovimiento) {
        setMesSeleccionadoMov(mesDelMovimiento);
        setMesGastos(mesDelMovimiento);
        await cargarMovimientosGenerales(mesDelMovimiento);
        notificar(
          `${estabaEditando ? 'Cambios guardados' : 'Registro guardado'} en ${mesDelMovimiento}. Filtro cambiado automáticamente a ${mesDelMovimiento}.`,
          'ok'
        );
      } else {
        await cargarMovimientosGenerales(mesGastos);
        notificar(
          estabaEditando
            ? 'Apunte contable actualizado con éxito.'
            : `Registro de ${movTipo === 'INGRESO' ? 'ingreso' : 'gasto'} guardado con éxito.`,
          'ok'
        );
      }
    } catch (err: any) {
      notificar('Error al guardar movimiento: ' + err.message, 'error');
    } finally {
      setGuardandoMovimiento(false);
    }
  };

  const sincronizarCierresCaja = async () => {
    if (sincronizandoCierres) return;
    setSincronizandoCierres(true);
    try {
      // 1. Obtener cierres_caja (del mes seleccionado o todo el histórico si está en TODOS)
      let queryCierres = supabase.from('cierres_caja').select('*');
      if (mesGastos !== 'TODOS' && mesGastos.includes('-')) {
        const primerDia = `${mesGastos}-01`;
        const [anio, mes] = mesGastos.split('-').map(Number);
        const ultimoDiaMes = new Date(anio, mes, 0).getDate();
        const ultimoDia = `${mesGastos}-${String(ultimoDiaMes).padStart(2, '0')}`;
        queryCierres = queryCierres
          .gte('fecha_cierre', `${primerDia}T00:00:00`)
          .lte('fecha_cierre', `${ultimoDia}T23:59:59`);
      }

      const { data: cierres, error: errCierres } = await queryCierres;

      if (errCierres) throw errCierres;
      if (!cierres || cierres.length === 0) {
        notificar(
          mesGastos === 'TODOS'
            ? 'No hay cierres de caja (Z) registrados en el sistema.'
            : `No hay cierres de caja (Z) registrados en el periodo ${mesGastos}.`,
          'info'
        );
        return;
      }

      // 2. Comprobar cuáles ya existen en movimientos_generales para no duplicar
      const { data: existentes } = await supabase
        .from('movimientos_generales')
        .select('numero_factura')
        .eq('tipo', 'INGRESO')
        .eq('categoria', 'VENTAS_TPV');

      const setFacturasExistentes = new Set((existentes || []).map((e) => e.numero_factura));

      const nuevosParaInsertar: any[] = [];
      for (const c of cierres) {
        const numFacturaZ = `Z-${String(c.id).slice(0, 8).toUpperCase()}`;
        if (!setFacturasExistentes.has(numFacturaZ)) {
          const totalVentas = redondearMoneda(
            Number(c.ventas_efectivo_sistema || 0) +
              Number(c.ventas_tarjeta_sistema || 0) -
              Number(c.devoluciones_efectivo || 0)
          );
          if (totalVentas > 0) {
            const baseImponible = redondearMoneda(totalVentas / 1.1);
            const fechaCierreStr = c.fecha_cierre
              ? c.fecha_cierre.split('T')[0]
              : new Date().toISOString().split('T')[0];

            nuevosParaInsertar.push({
              fecha: fechaCierreStr,
              tipo: 'INGRESO',
              categoria: 'VENTAS_TPV',
              tercero: 'Clientes Cafetería (Cierre Caja TPV)',
              concepto: `Cierre Diario Z (${fechaCierreStr}) - Turno ${c.usuario_nombre || 'TPV'}`,
              numero_factura: numFacturaZ,
              base_imponible: baseImponible,
              tipo_iva: 10,
              metodo_pago:
                Number(c.ventas_tarjeta_sistema || 0) >= Number(c.ventas_efectivo_sistema || 0)
                  ? 'TARJETA'
                  : 'EFECTIVO',
              pagado: true,
              fecha_conciliacion: null,
              conciliado: false,
              adjunto_url: null
            });
          }
        }
      }

      if (nuevosParaInsertar.length === 0) {
        notificar('Todos los cierres de caja de este periodo ya están sincronizados.', 'info');
      } else {
        const { error: insertErr } = await supabase.from('movimientos_generales').insert(nuevosParaInsertar);
        if (insertErr) throw insertErr;
        notificar(`¡Sincronizados ${nuevosParaInsertar.length} cierres de caja como ingresos sin duplicados!`, 'ok');
        await cargarMovimientosGenerales();
      }
    } catch (err: any) {
      notificar('Error al sincronizar cierres de caja: ' + err.message, 'error');
    } finally {
      setSincronizandoCierres(false);
    }
  };

  const alternarEstadoPagoMovimiento = async (mov: any) => {
    abrirModalMarcarPagado(mov);
  };

  const actualizarConciliacionMovimiento = async (movId: string, nuevaFecha: string | null) => {
    try {
      const fechaLimpia = nuevaFecha && nuevaFecha.trim() ? nuevaFecha.trim() : null;
      if (fechaLimpia) {
        const matchFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaLimpia);
        const anio = matchFecha ? Number(matchFecha[1]) : 0;
        if (!matchFecha || anio < 2000 || anio > 2100) {
          notificar('La fecha de conciliación debe tener un año válido (entre 2000 y 2100).', 'error');
          return;
        }
      }
      const conciliado = Boolean(fechaLimpia);

      const { data, error } = await supabase
        .from('movimientos_generales')
        .update({
          fecha_conciliacion: fechaLimpia,
          conciliado
        })
        .eq('id', movId)
        .select();

      if (error) throw error;

      setFechasConciliacionBorrador((prev) => {
        if (!(movId in prev)) return prev;
        const next = { ...prev };
        delete next[movId];
        return next;
      });

      if (data && data.length > 0) {
        setMovimientosGenerales((prev) => prev.map((m) => (m.id === movId ? data[0] : m)));
      } else {
        setMovimientosGenerales((prev) =>
          prev.map((m) =>
            m.id === movId ? { ...m, fecha_conciliacion: fechaLimpia, conciliado } : m
          )
        );
      }

      notificar(
        conciliado
          ? `Movimiento conciliado con fecha ${fechaLimpia}.`
          : 'Conciliación bancaria desmarcada.',
        'ok'
      );
    } catch (err: any) {
      notificar('Error al actualizar conciliación bancaria: ' + err.message, 'error');
    }
  };

  const confirmarFechaConciliacionInline = (movId: string) => {
    const fecha = (fechasConciliacionBorrador[movId] || '').trim();
    if (!fecha) return;
    const matchFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
    const anio = matchFecha ? Number(matchFecha[1]) : 0;
    if (!matchFecha || anio < 2000 || anio > 2100) {
      notificar('Introduce una fecha válida con año entre 2000 y 2100.', 'error');
      return;
    }
    actualizarConciliacionMovimiento(movId, fecha);
  };

  const abrirModalMarcarPagado = (mov: any) => {
    const rp = obtenerResumenPagoYRetencion(mov);
    setModalMarcarPagado({
      mov,
      fechaPago: mov.fecha_conciliacion || new Date().toISOString().split('T')[0],
      metodoPago: normalizarMetodoPagoMovimiento(mov.metodo_pago || 'TRANSFERENCIA'),
      modoPago: rp.estaPagado ? 'ajustar' : 'abono',
      importeInput: rp.estaPagado ? rp.importePagado.toFixed(2) : rp.importePendiente.toFixed(2),
      conciliado: Boolean(mov.conciliado),
      procesando: false
    });
  };

  const confirmarMarcarPagado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMarcarPagado || modalMarcarPagado.procesando) return;

    const fechaLimpia = modalMarcarPagado.fechaPago.trim();
    const matchFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaLimpia);
    const anio = matchFecha ? Number(matchFecha[1]) : 0;
    if (!matchFecha || anio < 2020 || anio > 2100) {
      notificar('La fecha de pago debe tener un formato válido (año entre 2020 y 2100).', 'error');
      return;
    }

    const rp = obtenerResumenPagoYRetencion(modalMarcarPagado.mov);
    const valorNum = parsearImporteOpcional(modalMarcarPagado.importeInput);
    if (valorNum === null || (rp.netoAPagar >= 0 ? valorNum < 0 : valorNum > 0)) {
      notificar(
        rp.netoAPagar < 0
          ? 'Introduce un importe negativo o 0 válido para este apunte.'
          : 'Introduce un importe válido.',
        'error'
      );
      return;
    }

    const nuevoImportePagado =
      rp.netoAPagar >= 0
        ? modalMarcarPagado.modoPago === 'abono'
          ? redondear4Decimales(Math.min(rp.netoAPagar, rp.importePagado + valorNum))
          : redondear4Decimales(Math.min(rp.netoAPagar, Math.max(0, valorNum)))
        : modalMarcarPagado.modoPago === 'abono'
        ? redondear4Decimales(Math.max(rp.netoAPagar, rp.importePagado + valorNum))
        : redondear4Decimales(Math.max(rp.netoAPagar, Math.min(0, valorNum)));

    const nuevoPendiente = redondear4Decimales(
      rp.netoAPagar >= 0
        ? Math.max(0, rp.netoAPagar - nuevoImportePagado)
        : Math.min(0, rp.netoAPagar - nuevoImportePagado)
    );
    const pagadoCompleto = Math.abs(nuevoPendiente) <= 0.005;
    const metodoNorm = normalizarMetodoPagoMovimiento(modalMarcarPagado.metodoPago);

    const historialPrevio = rp.historialPagos || [];
    const historialNuevo: PagoParcialRegistro[] =
      modalMarcarPagado.modoPago === 'abono' && Math.abs(valorNum) > 0
        ? [...historialPrevio, { fecha: fechaLimpia, importe: redondear4Decimales(valorNum), metodo: metodoNorm }]
        : [
            {
              fecha: fechaLimpia,
              importe: nuevoImportePagado,
              metodo: metodoNorm
            }
          ];

    const desgloseActualizado = {
      ...(modalMarcarPagado.mov.desglose_iva && typeof modalMarcarPagado.mov.desglose_iva === 'object'
        ? modalMarcarPagado.mov.desglose_iva
        : {}),
      retencion_porcentaje: rp.retencionPorcentaje,
      retencion_importe: rp.retencionImporte,
      importe_pagado: nuevoImportePagado,
      historial_pagos: historialNuevo
    };

    setModalMarcarPagado((prev) => (prev ? { ...prev, procesando: true } : null));
    try {
      const updateBase: any = {
        pagado: pagadoCompleto,
        metodo_pago: metodoNorm,
        conciliado: modalMarcarPagado.conciliado,
        fecha_conciliacion: modalMarcarPagado.conciliado ? fechaLimpia : modalMarcarPagado.mov.fecha_conciliacion || null,
        desglose_iva: desgloseActualizado
      };
      const updateExtendido: any = {
        ...updateBase,
        importe_pagado: nuevoImportePagado,
        historial_pagos: historialNuevo
      };

      let { data, error } = await supabase
        .from('movimientos_generales')
        .update(updateExtendido)
        .eq('id', modalMarcarPagado.mov.id)
        .select();

      if (error && esErrorColumnaFaltanteSupabase(error)) {
        const retry = await supabase
          .from('movimientos_generales')
          .update(updateBase)
          .eq('id', modalMarcarPagado.mov.id)
          .select();
        data = retry.data;
        error = retry.error;
      }

      if (error) throw error;

      const actualizado =
        data && data.length > 0
          ? data[0]
          : {
              ...modalMarcarPagado.mov,
              ...updateExtendido
            };

      setMovimientosGenerales((prev) =>
        prev.map((m) => (m.id === modalMarcarPagado.mov.id ? actualizado : m))
      );
      setModalMarcarPagado(null);
      const esIngresoModal = modalMarcarPagado.mov.tipo === 'INGRESO';
      notificar(
        pagadoCompleto
          ? `${esIngresoModal ? 'Cobro' : 'Pago'} completado (${nuevoImportePagado.toFixed(2)} € · ${fechaLimpia}).`
          : `${esIngresoModal ? 'Cobro parcial' : 'Abono'} registrado: ${esIngresoModal ? 'cobrado' : 'pagado'} ${nuevoImportePagado.toFixed(2)} € · pendiente ${nuevoPendiente.toFixed(2)} €.`,
        'ok'
      );
    } catch (err: any) {
      notificar(`Error al registrar el ${modalMarcarPagado?.mov?.tipo === 'INGRESO' ? 'cobro' : 'pago'}: ` + err.message, 'error');
      setModalMarcarPagado((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const eliminarMovimientoGeneral = async (movId: string) => {
    if (!window.confirm('¿Seguro que deseas eliminar este apunte contable?')) return;
    try {
      setMovimientosGenerales((prev) => prev.filter((m) => m.id !== movId));
      await supabase.from('movimientos_generales').delete().eq('id', movId);
      notificar('Apunte eliminado correctamente.', 'ok');
    } catch (err: any) {
      notificar('Error al eliminar apunte: ' + err.message, 'error');
    }
  };

  const aplicarTrimestreExport = (trimestre: 1 | 2 | 3 | 4, anioParam?: number) => {
    const anio = anioParam ?? anioTrimestreExport;
    const mesInicio = (trimestre - 1) * 3 + 1;
    const mesFin = trimestre * 3;
    const ultimoDia = new Date(anio, mesFin, 0).getDate();
    setFechaDesdeExport(`${anio}-${String(mesInicio).padStart(2, '0')}-01`);
    setFechaHastaExport(`${anio}-${String(mesFin).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`);
  };

  const exportarCsvGestoria = async () => {
    if (!fechaDesdeExport || !fechaHastaExport || fechaDesdeExport > fechaHastaExport) {
      notificar('Selecciona un rango de fechas válido (Fecha desde ≤ Fecha hasta).', 'error');
      return;
    }

    setExportandoCsv(true);
    try {
      const { data: movimientosRango, error } = await supabase
        .from('movimientos_generales')
        .select('*')
        .gte('fecha', fechaDesdeExport)
        .lte('fecha', fechaHastaExport)
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!movimientosRango || movimientosRango.length === 0) {
        notificar('No hay movimientos en el rango de fechas seleccionado para exportar.', 'info');
        return;
      }

      const headers = [
        'Fecha',
        'Tipo Operación',
        'Nº Factura / Ticket',
        'Tercero / Razón Social',
        'Concepto',
        'Categoría Contable',
        'Base Imponible Total (€)',
        '% IVA',
        'Cuota IVA Total (€)',
        'Total Documento (€)',
        'Base 0% (€)',
        'Base 4% (€)',
        'IVA 4% (€)',
        'Base 10% (€)',
        'IVA 10% (€)',
        'Base 21% (€)',
        'IVA 21% (€)',
        'Método de Pago',
        'Estado de Pago',
        'Conciliado',
        'Fecha Conciliación',
        'Nº Adjuntos'
      ];

      const filas = movimientosRango.map((m) => {
        const { esMultiIva, baseTotal, cuotaIvaTotal, totalDocumento } = obtenerResumenIvaMovimiento(m);
        const b0 = redondear4Decimales(Number(m.base_0 || (Number(m.tipo_iva) === 0 ? baseTotal : 0)));
        const b4 = redondear4Decimales(Number(m.base_4 || (Number(m.tipo_iva) === 4 ? baseTotal : 0)));
        const i4 = redondear4Decimales(Number(m.iva_4 || (Number(m.tipo_iva) === 4 ? cuotaIvaTotal : 0)));
        const b10 = redondear4Decimales(Number(m.base_10 || (Number(m.tipo_iva) === 10 ? baseTotal : 0)));
        const i10 = redondear4Decimales(Number(m.iva_10 || (Number(m.tipo_iva) === 10 ? cuotaIvaTotal : 0)));
        const b21 = redondear4Decimales(Number(m.base_21 || (Number(m.tipo_iva) === 21 ? baseTotal : 0)));
        const i21 = redondear4Decimales(Number(m.iva_21 || (Number(m.tipo_iva) === 21 ? cuotaIvaTotal : 0)));
        const numAdjuntos = obtenerAdjuntosMovimiento(m).length;

        return [
          m.fecha,
          m.tipo,
          `"${(m.numero_factura || '').replace(/"/g, '""')}"`,
          `"${(m.tercero || '').replace(/"/g, '""')}"`,
          `"${(m.concepto || '').replace(/"/g, '""')}"`,
          `"${(ETIQUETAS_CATEGORIA_MOV[m.categoria] || m.categoria || '').replace(/"/g, '""')}"`,
          baseTotal.toFixed(4),
          esMultiIva ? 'MIXTO' : Number(m.tipo_iva || 0).toFixed(0) + '%',
          cuotaIvaTotal.toFixed(4),
          totalDocumento.toFixed(4),
          b0.toFixed(4),
          b4.toFixed(4),
          i4.toFixed(4),
          b10.toFixed(4),
          i10.toFixed(4),
          b21.toFixed(4),
          i21.toFixed(4),
          ETIQUETAS_METODO_PAGO_MOV[m.metodo_pago] || m.metodo_pago || '',
          m.pagado ? 'PAGADO' : 'PENDIENTE',
          m.conciliado ? 'SI' : 'NO',
          m.fecha_conciliacion || '',
          String(numAdjuntos)
        ];
      });

      const csvContent = '\uFEFF' + [headers.join(';'), ...filas.map((f) => f.join(';'))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Nexus_Libro_Ingresos_Gastos_${fechaDesdeExport}_a_${fechaHastaExport}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notificar(`CSV para gestoría generado (${movimientosRango.length} registros).`, 'ok');
    } catch (err: any) {
      notificar('Error al exportar CSV: ' + err.message, 'error');
    } finally {
      setExportandoCsv(false);
    }
  };

  const abrirAdjuntoMovimiento = async (adj: AdjuntoMovimiento) => {
    const storagePath = adj.path || extraerRutaBucketFacturasGastos(adj.url);
    if (!storagePath) {
      if (adj.url && /^https?:\/\//i.test(adj.url)) {
        window.open(adj.url, '_blank', 'noopener,noreferrer');
      } else {
        notificar('No se encontró la ruta del documento adjunto.', 'error');
      }
      return;
    }

    const nuevaPestana = window.open('about:blank', '_blank');
    if (nuevaPestana) {
      try {
        nuevaPestana.opener = null;
      } catch {
        // ignorar si el navegador restringe opener
      }
    }

    try {
      const { data, error } = await supabase.storage
        .from(BUCKET_FACTURAS_GASTOS)
        .createSignedUrl(storagePath, 3600);

      if (error || !data?.signedUrl) {
        if (nuevaPestana) nuevaPestana.close();
        notificar(
          `No se pudo abrir el documento en ${BUCKET_FACTURAS_GASTOS}: ${error?.message || 'URL firmada no disponible'}`,
          'error'
        );
        return;
      }

      if (nuevaPestana) {
        nuevaPestana.location.href = data.signedUrl;
      } else {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      if (nuevaPestana) nuevaPestana.close();
      notificar('Error al generar enlace firmado del documento: ' + err.message, 'error');
    }
  };

  const exportarZipAdjuntos = async () => {
    if (!fechaDesdeExport || !fechaHastaExport || fechaDesdeExport > fechaHastaExport) {
      notificar('Selecciona un rango de fechas válido (Fecha desde ≤ Fecha hasta).', 'error');
      return;
    }

    setExportandoZip(true);
    try {
      const { data: movimientosRango, error } = await supabase
        .from('movimientos_generales')
        .select('*')
        .gte('fecha', fechaDesdeExport)
        .lte('fecha', fechaHastaExport)
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!movimientosRango || movimientosRango.length === 0) {
        notificar('No hay movimientos en el rango de fechas seleccionado.', 'info');
        return;
      }

      const itemsDescarga: Array<{ mov: any; adj: AdjuntoMovimiento; idx: number }> = [];
      for (const mov of movimientosRango) {
        const adjuntos = obtenerAdjuntosMovimiento(mov);
        adjuntos.forEach((adj, idx) => {
          itemsDescarga.push({ mov, adj, idx: idx + 1 });
        });
      }

      if (itemsDescarga.length === 0) {
        notificar('No hay documentos adjuntos en el rango de fechas seleccionado.', 'info');
        return;
      }

      const zip = new JSZip();
      let descargados = 0;
      let fallidos = 0;
      const nombresUsados = new Set<string>();

      const limpiarNombreSegmento = (txt: string) =>
        String(txt || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9._-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);

      for (const { mov, adj, idx } of itemsDescarga) {
        let fileBlob: Blob | null = null;
        const storagePath = adj.path || extraerRutaBucketFacturasGastos(adj.url);

        if (storagePath) {
          const { data: storageData, error: storageErr } = await supabase.storage
            .from(BUCKET_FACTURAS_GASTOS)
            .download(storagePath);
          if (!storageErr && storageData) {
            fileBlob = storageData;
          }
        }

        if (!fileBlob) {
          fallidos++;
          continue;
        }

        const terceroClean = limpiarNombreSegmento(mov.tercero || 'Tercero');
        const facturaClean = limpiarNombreSegmento(mov.numero_factura || '');
        const nombreOriginal = limpiarNombreSegmento(adj.nombre || `doc_${idx}`);
        let nombreZip = [
          mov.fecha || 'sin-fecha',
          mov.tipo || 'MOV',
          terceroClean,
          facturaClean,
          `${idx}_${nombreOriginal}`
        ]
          .filter(Boolean)
          .join('_');

        if (nombresUsados.has(nombreZip.toLowerCase())) {
          const dotIdx = nombreZip.lastIndexOf('.');
          const suffix = `_${descargados + 1}`;
          nombreZip =
            dotIdx > 0
              ? `${nombreZip.slice(0, dotIdx)}${suffix}${nombreZip.slice(dotIdx)}`
              : `${nombreZip}${suffix}`;
        }
        nombresUsados.add(nombreZip.toLowerCase());

        zip.file(nombreZip, fileBlob);
        descargados++;
      }

      if (descargados === 0) {
        notificar(`No se pudo descargar ningún documento del bucket ${BUCKET_FACTURAS_GASTOS}.`, 'error');
        return;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Nexus_Documentos_${fechaDesdeExport}_a_${fechaHastaExport}.zip`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      if (fallidos > 0) {
        notificar(`ZIP descargado con ${descargados} documento(s). ${fallidos} no pudieron descargarse.`, 'info');
      } else {
        notificar(`ZIP descargado con ${descargados} documento(s) del rango seleccionado.`, 'ok');
      }
    } catch (err: any) {
      notificar('Error al generar ZIP de documentos: ' + err.message, 'error');
    } finally {
      setExportandoZip(false);
    }
  };

  const cargarProveedores = async () => {
    try {
      const { data } = await supabase.from('proveedores').select('*').order('nombre', { ascending: true });
      if (data && data.length > 0) {
        setListaProveedores(data);
      } else {
        const { data: movs } = await supabase.from('movimientos_stock').select('proveedor').not('proveedor', 'is', null);
        if (movs) {
          const unicos = Array.from(new Set(movs.map((m) => m.proveedor))).filter(Boolean).map((p) => ({ id: p, nombre: p }));
          setListaProveedores(unicos);
        }
      }
    } catch (err) {
      console.error('Error al cargar proveedores:', err);
    }
  };

  const cargarMetricasCuotas = async () => {
    setCargandoCuotas(true);
    setErrorCuotaBd(null);
    setErrorCuotaResend(null);

    try {
      const ahora = new Date();
      const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).toISOString();
      const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString();

      const consultarResendLive = async (): Promise<{
        ok: boolean;
        enviadosHoy?: number;
        enviadosMes?: number;
        limiteMensual?: number | null;
        medido_en?: string;
        error?: string;
      }> => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData.session?.access_token;
          const resp = await fetch('/api/resend-quota', {
            method: 'GET',
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined
          });
          const contentType = resp.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            return {
              ok: false,
              error: `HTTP ${resp.status} sin respuesta JSON en /api/resend-quota.`
            };
          }
          const json = await resp.json();
          const motivoCorto = typeof json?.error === 'string'
            ? json.error.trim().slice(0, 180)
            : '';
          if (!resp.ok || json?.ok === false) {
            return {
              ok: false,
              error: motivoCorto || `HTTP ${resp.status} consultando /api/resend-quota.`
            };
          }
          return json;
        } catch (fetchErr: any) {
          return {
            ok: false,
            error: fetchErr?.message || 'No se pudo conectar con /api/resend-quota.'
          };
        }
      };

      const [bdRes, liveRes, hoyRes, mesRes, erroresRes] = await Promise.all([
        supabase.rpc('obtener_metricas_bd_cuota'),
        consultarResendLive(),
        supabase
          .from('log_envios_email')
          .select('id', { count: 'exact', head: true })
          .eq('estado', 'enviado')
          .gte('created_at', inicioHoy),
        supabase
          .from('log_envios_email')
          .select('id', { count: 'exact', head: true })
          .eq('estado', 'enviado')
          .gte('created_at', inicioMes),
        supabase
          .from('log_envios_email')
          .select('id', { count: 'exact', head: true })
          .eq('estado', 'error')
          .gte('created_at', inicioMes)
      ]);

      if (bdRes.error) {
        setErrorCuotaBd(bdRes.error.message || 'No se pudo consultar la cuota de base de datos.');
      } else if (bdRes.data) {
        setMetricasBdCuota({
          db_bytes: Number(bdRes.data.db_bytes || 0),
          tablas: (bdRes.data.tablas || {}) as Record<string, number>,
          medido_en: bdRes.data.medido_en
        });
      }

      const primerErrorEmail = hoyRes.error || mesRes.error || erroresRes.error;
      if (liveRes?.ok) {
        setMetricasResendCuota({
          enviadosHoy: Number(liveRes.enviadosHoy ?? 0),
          enviadosMes: Number(liveRes.enviadosMes ?? 0),
          erroresMes: erroresRes.error ? 0 : (erroresRes.count ?? 0),
          limiteMensual: Number(liveRes.limiteMensual || LIMITE_RESEND_MENSUAL),
          fuente: 'resend_live',
          avisoLive: null,
          medido_en: liveRes.medido_en || ahora.toISOString()
        });
      } else if (primerErrorEmail) {
        const motivoLive = liveRes?.error ? `${liveRes.error} · ` : '';
        setErrorCuotaResend(
          `${motivoLive}${primerErrorEmail.message || 'No se pudo consultar el registro de envíos de email.'}`
        );
      } else {
        setMetricasResendCuota({
          enviadosHoy: hoyRes.count ?? 0,
          enviadosMes: mesRes.count ?? 0,
          erroresMes: erroresRes.count ?? 0,
          limiteMensual: LIMITE_RESEND_MENSUAL,
          fuente: 'log_local',
          avisoLive: liveRes?.error || 'No se pudo leer la cuota en vivo desde Resend.',
          medido_en: ahora.toISOString()
        });
      }
    } catch (err: any) {
      console.error('Error cargando métricas de cuotas:', err);
      setErrorCuotaBd((prev) => prev || err?.message || 'Error al cargar métricas');
    } finally {
      setCargandoCuotas(false);
    }
  };

  useEffect(() => {
    if (adminVerificado && tabActiva === 'empleados') {
      cargarEmpleados();
      cargarFichajes();
    }
    if (adminVerificado && tabActiva === 'escape') {
      cargarEmpleados();
    }
    if (adminVerificado && tabActiva === 'resumen') {
      cargarArticulosYCategorias().catch((err) =>
        console.error('Error refrescando articulos_cafeteria en resumen:', err)
      );
    }
    if (adminVerificado && tabActiva === 'inventario') {
      cargarArticulosYCategorias();
      cargarMovimientosInventario(pageMovimientos);
      cargarProveedores();
    }
    if (adminVerificado && tabActiva === 'gastos') {
      cargarMovimientosGenerales();
      cargarProveedores();
      cargarTercerosHistoricos();
    }
    if (adminVerificado && tabActiva === 'configuracion') cargarMetricasCuotas();
  }, [tabActiva, adminVerificado, mesGastos, filtroFichajeEmpleado, filtroFichajeDesde, filtroFichajeHasta]);

  useEffect(() => {
    if (adminVerificado) cargarMovimientosInventario(pageMovimientos);
  }, [pageMovimientos, adminVerificado]);

  useEffect(() => {
    const verificarSesionExistente = async () => {
      const cfg = await obtenerConfiguracionFiscal();
      setConfigFiscal(cfg);

      const sesionCamarero = sessionStorage.getItem('nexus_camarero_sesion');
      if (sesionCamarero) {
        try {
          const parsed = JSON.parse(sesionCamarero);
          if (parsed.rol === 'admin' || parsed.rol === 'encargado') {
            setAdminVerificado({ nombre: parsed.nombre, rol: parsed.rol });
          }
        } catch (err) {
          console.error('Error al parsear sesión admin:', err);
        }
      }
    };
    verificarSesionExistente();

    return () => {
      if (alertaTimeoutRef.current !== null) {
        window.clearTimeout(alertaTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!adminVerificado) return;
    cargarTodoBackoffice();
  }, [adminVerificado, modoFiltroFecha, filtroFechaInicio, filtroFechaFin]);

  useEffect(() => {
    if (!adminVerificado) return;

    const channel = supabase
      .channel('realtime-backoffice-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'facturas_tickets' }, () => {
        cargarTicketsYVentas();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'caja_diaria' }, () => {
        cargarTicketsYVentas();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'articulos_cafeteria' }, () => {
        cargarArticulosYCategorias();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos_carta' }, () => {
        cargarArticulosYCategorias();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'movimientos_stock' }, () => {
        cargarMovimientosInventario(pageMovimientos);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [adminVerificado, modoFiltroFecha, filtroFechaInicio, filtroFechaFin, pageMovimientos]);

  const verificarPinAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (procesandoLoginAdmin) return;
    setErrorPin('');
    setProcesandoLoginAdmin(true);

    try {
      const { data, error } = await supabase
        .from('empleados')
        .select('id, nombre, apellidos, rol')
        .eq('pin_acceso', pinAcceso.trim())
        .in('rol', ['admin', 'encargado'])
        .eq('activo', true)
        .maybeSingle();

      if (error) {
        console.error('Error verificando PIN admin en empleados:', error);
      }

      if (data) {
        const userObj = {
          id: data.id,
          nombre: `${data.nombre} ${data.apellidos || ''}`.trim(),
          rol: data.rol || 'admin'
        };
        setAdminVerificado(userObj);
        guardarPinSesionStaff(pinAcceso.trim());
        sessionStorage.setItem('nexus_camarero_sesion', JSON.stringify(userObj));
        return;
      }

      if (pinAcceso.trim() === configFiscal.pin_administrador) {
        guardarPinSesionStaff(pinAcceso.trim());
        setAdminVerificado({ nombre: 'Administrador Fiscal', rol: 'admin' });
        return;
      }

      setErrorPin('Acceso denegado: El PIN no corresponde a un usuario con rol Administrador o Encargado.');
    } catch (err) {
      console.error('Excepción en verificarPinAdmin:', err);
      setErrorPin('Error al verificar credenciales de Administrador.');
    } finally {
      setProcesandoLoginAdmin(false);
    }
  };

  const cargarTodoBackoffice = async () => {
    try {
      await Promise.all([
        cargarTicketsYVentas(),
        cargarArticulosYCategorias(),
        cargarMovimientosInventario(0),
        cargarProveedores()
      ]);
    } catch (err) {
      console.error('Error en cargarTodoBackoffice:', err);
    }
  };

  const cargarTicketsYVentas = async () => {
    try {
      let queryTickets = supabase.from('facturas_tickets').select('*');

      if (modoFiltroFecha !== 'todo' && filtroFechaInicio && filtroFechaFin) {
        const dInicio = new Date(`${filtroFechaInicio}T00:00:00.000`);
        const dFin = new Date(`${filtroFechaFin}T23:59:59.999`);
        if (!isNaN(dInicio.getTime()) && !isNaN(dFin.getTime())) {
          queryTickets = queryTickets
            .gte('fecha_expedicion', dInicio.toISOString())
            .lte('fecha_expedicion', dFin.toISOString());
        }
      } else if (modoFiltroFecha === 'todo') {
        queryTickets = queryTickets.limit(1500);
      }

      const { data: tData, error: errTickets } = await queryTickets.order('fecha_expedicion', {
        ascending: false
      });

      if (errTickets) {
        console.error('Error al cargar facturas_tickets en Backoffice:', errTickets);
      }

      if (tData) {
        setTicketsHistorico(tData);
      }

      let queryCajasPeriodo = supabase.from('caja_diaria').select('*');
      if (modoFiltroFecha !== 'todo' && filtroFechaInicio && filtroFechaFin) {
        queryCajasPeriodo = queryCajasPeriodo.gte('fecha', filtroFechaInicio).lte('fecha', filtroFechaFin);
      } else {
        queryCajasPeriodo = queryCajasPeriodo.limit(200);
      }
      const { data: cajasPeriodoData } = await queryCajasPeriodo.order('id', { ascending: false });
      setCajasPeriodoResumen(cajasPeriodoData || []);

      const fechaHoy = new Date().toISOString().split('T')[0];
      const { data: cajaAbiertaActiva } = await supabase
        .from('caja_diaria')
        .select('*')
        .eq('estado', 'abierta')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (cajaAbiertaActiva) {
        setCajaHoy(cajaAbiertaActiva);
      } else {
        const { data: ultimaCerradaHoy } = await supabase
          .from('caja_diaria')
          .select('*')
          .eq('fecha', fechaHoy)
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle();
        setCajaHoy(ultimaCerradaHoy || null);
      }
    } catch (err) {
      console.error('Excepción en cargarTicketsYVentas:', err);
    }
  };

  const abrirCajaDiaria = async () => {
    if (procesandoApertura) return;
    const remanenteNum = parseFloat(fondoInicialInput);
    if (isNaN(remanenteNum) || remanenteNum < 0) {
      notificar('Por favor, introduce un fondo de caja inicial válido.', 'error');
      return;
    }

    setProcesandoApertura(true);
    try {
      // Caja única compartida ("misma bolsa"): si ya hay una caja abierta en otro terminal, conectarse a ella
      const cajaYaAbierta = await obtenerCajaAbiertaUnica();
      if (cajaYaAbierta) {
        setCajaHoy(cajaYaAbierta);
        notificar(
          `Ya existe una caja abierta activa (#${cajaYaAbierta.id} · fondo ${Number(cajaYaAbierta.remanente_apertura || 0).toFixed(2)} €). Conectado a la caja compartida.`,
          'info'
        );
        await cargarTicketsYVentas();
        return;
      }

      const fechaActual = new Date().toISOString().split('T')[0];
      const remanente_apertura = redondearMoneda(remanenteNum);

      const { data: nuevaCaja, error } = await supabase
        .from('caja_diaria')
        .insert([
          {
            fecha: fechaActual,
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

      setCajaHoy(nuevaCaja);
      notificar(`¡Caja / Turno abierto con éxito! Fondo inicial confirmado: ${remanente_apertura.toFixed(2)} €.`, 'ok');
      await cargarTicketsYVentas();
    } catch (err: any) {
      notificar('Error al abrir la caja: ' + err.message, 'error');
    } finally {
      setProcesandoApertura(false);
    }
  };

  const iniciarArqueoYCierreCaja = async () => {
    if (cargandoCierreCaja) return;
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
        notificar('No hay ninguna caja con estado abierta actualmente en el sistema.', 'info');
        return;
      }

      const fondoInicial = redondearMoneda(Number(data.remanente_apertura || 0));
      const ventasEfectivo = redondearMoneda(Number(data.total_efectivo || 0));
      const ventasTarjeta = redondearMoneda(Number(data.total_tarjeta || 0));
      const entradasManuales = redondearMoneda(Number(data.entradas_manuales || 0));
      const salidasManuales = redondearMoneda(Number(data.salidas_manuales || 0));
      const cambiosMetodos = redondearMoneda(Number(data.cambios_metodos || 0));
      const efectivoEsperado = redondearMoneda(
        fondoInicial + ventasEfectivo + entradasManuales + cambiosMetodos - salidasManuales
      );

      setModalCierreZ({
        id: data.id,
        fecha: data.fecha,
        fondoInicial,
        ventasEfectivo,
        ventasTarjeta,
        entradasManuales,
        salidasManuales,
        cambiosMetodos,
        efectivoEsperado,
        efectivoRealInput: '',
        procesando: false
      });
    } catch (err: any) {
      notificar('Error al consultar la caja abierta: ' + err.message, 'error');
    } finally {
      setCargandoCierreCaja(false);
    }
  };

  const confirmarCerrarCajaZ = async () => {
    if (!modalCierreZ || modalCierreZ.procesando) return;

    const efectivo_real = redondearMoneda(parseFloat(modalCierreZ.efectivoRealInput));
    if (isNaN(efectivo_real) || efectivo_real < 0) {
      notificar('Por favor, introduce el importe físico contado en el cajón.', 'error');
      return;
    }

    setModalCierreZ({ ...modalCierreZ, procesando: true });

    try {
      const { id, fondoInicial, ventasEfectivo, ventasTarjeta, efectivoEsperado } = modalCierreZ;
      const descuadre = redondearMoneda(efectivo_real - efectivoEsperado);
      const remanente_cierre = redondearMoneda(fondoInicial);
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

      try {
        await supabase.from('cierres_caja').insert([
          {
            usuario_nombre: adminVerificado?.nombre || 'Administrador',
            fondo_inicial: fondoInicial,
            ventas_efectivo_sistema: ventasEfectivo,
            ventas_tarjeta_sistema: ventasTarjeta,
            efectivo_esperado_caja: efectivoEsperado,
            efectivo_contado_trabajador: efectivo_real,
            tarjeta_contada_trabajador: ventasTarjeta,
            descuadre_efectivo: descuadre,
            descuadre_tarjeta: 0,
            observaciones: `Cierre de Caja desde Backoffice (${modalCierreZ.fecha || new Date().toISOString().split('T')[0]})`
          }
        ]);
      } catch (histErr) {
        console.warn('No se pudo registrar en cierres_caja:', histErr);
      }

      setCajaHoy((prev: any) => ({
        ...(prev || {}),
        id,
        fecha: modalCierreZ.fecha || prev?.fecha || new Date().toISOString().split('T')[0],
        remanente_apertura: fondoInicial,
        total_efectivo: ventasEfectivo,
        total_tarjeta: ventasTarjeta,
        efectivo_real,
        descuadre,
        remanente_cierre,
        efectivo_retirado,
        estado: 'cerrada'
      }));

      setModalCierreZ(null);

      const cuadrada = Math.abs(descuadre) < 0.01;
      const textoResumen = cuadrada
        ? `¡Cierre de caja completado! La caja ha cuadrado a cero (0.00 €). Efectivo retirado: ${efectivo_retirado.toFixed(2)} € (Fondo dejado: ${remanente_cierre.toFixed(2)} €).`
        : `Cierre de caja completado con descuadre de ${descuadre > 0 ? '+' : ''}${descuadre.toFixed(2)} €. Contado: ${efectivo_real.toFixed(2)} € | Retirado: ${efectivo_retirado.toFixed(2)} €.`;

      notificar(textoResumen, cuadrada ? 'ok' : 'info');
      await cargarTicketsYVentas();
    } catch (err: any) {
      notificar('Error al realizar el cierre de caja: ' + err.message, 'error');
      setModalCierreZ((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const cargarArticulosYCategorias = async () => {
    try {
      const { data: cats } = await supabase
        .from('categorias_cafeteria')
        .select('nombre')
        .eq('activo', true)
        .order('orden', { ascending: true });

      if (cats && cats.length > 0) {
        setCategorias(cats.map((c) => c.nombre));
      }

      const { data: arts, error: errArts } = await supabase
        .from('articulos_cafeteria')
        .select('*')
        .order('nombre', { ascending: true });

      if (errArts) {
        console.error('Error al cargar articulos_cafeteria:', errArts);
        throw errArts;
      }

      const listaArts = arts || [];
      setArticulosMaestro(listaArts);

      const mapaArtsById = new Map<string, any>();
      listaArts.forEach((a: any) => mapaArtsById.set(String(a.id), a));

      const { data: escRows } = await supabase
        .from('escandallos_cafeteria')
        .select('articulo_padre_id, ingrediente_id');

      const mapaInactivos: Record<string, string[]> = {};
      (escRows || []).forEach((row: any) => {
        const ing = mapaArtsById.get(String(row.ingrediente_id));
        if (ing && ing.activo === false) {
          const padreId = String(row.articulo_padre_id);
          if (!mapaInactivos[padreId]) mapaInactivos[padreId] = [];
          if (!mapaInactivos[padreId].includes(ing.nombre)) {
            mapaInactivos[padreId].push(ing.nombre);
          }
        }
      });
      setArticulosConIngredienteInactivo(mapaInactivos);
    } catch (err) {
      console.error('Error en cargarArticulosYCategorias:', err);
      throw err;
    }
  };

  const refrescarResumenOperativo = async () => {
    if (refrescandoResumen) return;
    setRefrescandoResumen(true);
    try {
      await Promise.all([cargarTicketsYVentas(), cargarArticulosYCategorias()]);
      notificar('Resumen e inventario actualizados correctamente.', 'ok');
    } catch (err: any) {
      notificar('Error al actualizar resumen: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setRefrescandoResumen(false);
    }
  };

  const refrescarStockInventario = async () => {
    if (refrescandoStock) return;
    setRefrescandoStock(true);
    try {
      await Promise.all([
        cargarArticulosYCategorias(),
        cargarMovimientosInventario(pageMovimientos, true)
      ]);
      notificar('Stock e inventario actualizados correctamente desde Supabase.', 'ok');
    } catch (err: any) {
      notificar('Error al refrescar el stock: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setRefrescandoStock(false);
    }
  };

  const cargarMovimientosInventario = async (page: number = 0, throwOnError: boolean = false) => {
    try {
      setPageMovimientos(page);
      const from = page * ITEMS_PER_PAGE;
      const to = from + ITEMS_PER_PAGE - 1;
      const { data, error } = await supabase
        .from('movimientos_stock')
        .select('*, articulos_cafeteria(nombre, unidad_medida)')
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) {
        console.error('Error al cargar movimientos_stock:', error);
        if (throwOnError) throw error;
        return;
      }

      setMovimientosStock(data || []);
    } catch (err) {
      console.error('Excepción en cargarMovimientosInventario:', err);
      if (throwOnError) throw err;
    }
  };

  const confirmarFacturaRectificativa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRectificativa || !adminVerificado || modalRectificativa.procesando) return;

    if (!modalRectificativa.motivo.trim()) {
      notificar('Debes indicar obligatoriamente el motivo de la rectificación/devolución.', 'info');
      return;
    }

    setModalRectificativa({ ...modalRectificativa, procesando: true });

    try {
      const orig = modalRectificativa.factura;
      const cfg = configFiscal;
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
      const { data: docRect, error: rpcError } = await supabase.rpc('emitir_documento_fiscal', {
        p_serie: 'R',
        p_tipo_documento: 'RECTIFICATIVA',
        p_mesa: orig.mesa,
        p_vendedor: adminVerificado.nombre,
        p_metodo_pago: esEfectivoOrig ? 'efectivo' : 'tarjeta',
        p_importe_efectivo: esEfectivoOrig ? importeNegativo : 0,
        p_importe_tarjeta: !esEfectivoOrig ? importeNegativo : 0,
        p_subtotal_bruto: brutoNegativo,
        p_descuento_general_porc: orig.descuento_general_porcentaje || 0,
        p_descuento_total_imp: redondearMoneda(-Math.abs(Number(orig.descuento_total_importe || 0))),
        p_autorizado_por: adminVerificado.nombre,
        p_tipo_iva: orig.tipo_iva_aplicado || cfg.iva_defecto || 10,
        p_total_final: importeNegativo,
        p_lineas: lineasNegativas,
        p_ticket_origen_id: orig.id,
        p_ticket_origen_numero: orig.numero_completo,
        p_motivo_rectificacion: modalRectificativa.motivo.trim(),
        p_cliente_nombre: orig.cliente_nombre_razon || orig.cliente_nombre || null,
        p_cliente_nif: orig.cliente_nif || null,
        p_cliente_direccion: orig.cliente_direccion || null
      });

      if (rpcError) throw rpcError;

      // Devolver stock al anular / rectificar factura
      for (const linea of (orig.lineas || [])) {
        const cantVendida = Math.abs(Number(linea.cantidad || 0));
        if (cantVendida <= 0) continue;
        const nomLinea = String(linea.nombre || '').trim();
        const devolverArticulo = async (artRef: any) => {
          if (!artRef || artRef.controla_stock === false) return;
          const nuevoStock = Number((Number(artRef.stock_actual || 0) + cantVendida).toFixed(4));
          const { error: errStockDev } = await supabase.from('articulos_cafeteria').update({ stock_actual: nuevoStock }).eq('id', artRef.id);
          if (errStockDev) console.error('Error devolviendo stock en rectificativa:', errStockDev);
          await supabase.from('productos_carta').update({ stock_actual: nuevoStock }).eq('articulo_inventario_id', artRef.id);
          await supabase.from('movimientos_stock').insert([{
            articulo_id: artRef.id,
            tipo_movimiento: 'DEVOLUCION',
            cantidad: cantVendida,
            usuario_nombre: adminVerificado?.nombre || 'Administrador',
            observaciones: `Rectificativa ${docRect?.numero_completo || orig.numero_completo}: ${nomLinea || artRef.nombre}`
          }]);
        };

        const artId = linea.articulo_id || linea.articulo_inventario_id || linea.producto_id;
        const artDirect = artId
          ? articulosMaestro.find(a => a.id === artId)
          : articulosMaestro.find(a => a.nombre?.trim().toLowerCase() === nomLinea.toLowerCase());
        await devolverArticulo(artDirect);

        const mVar = nomLinea.match(/^(?:Monster|Refresco|Zumo\s*\/\s*Batido|Combinado)\s*\((.+)\)$/i);
        if (mVar && mVar[1]) {
          const sub = mVar[1].trim().toLowerCase();
          const artVar = articulosMaestro.find(a => {
            const n = a.nombre?.trim().toLowerCase();
            return n === sub || n === `monster ${sub}`;
          });
          if (artVar && artVar.id !== artDirect?.id) {
            await devolverArticulo(artVar);
          }
          if (/^Refresco\s*\(/i.test(nomLinea) && !artDirect) {
            const artPadreRef = articulosMaestro.find(a => a.nombre?.toLowerCase().startsWith('refrescos ('));
            if (artPadreRef && artPadreRef.id !== artVar?.id) await devolverArticulo(artPadreRef);
          } else if (/^Monster\s*\(/i.test(nomLinea) && !artDirect) {
            const artPadreMon = articulosMaestro.find(a => a.nombre?.trim().toLowerCase() === 'monster');
            if (artPadreMon && artPadreMon.id !== artVar?.id) await devolverArticulo(artPadreMon);
          }
        }
      }

      const fechaHoy = new Date().toISOString().split('T')[0];
      if (cajaHoy && cajaHoy.estado === 'abierta' && String(orig.fecha_expedicion || '').startsWith(fechaHoy)) {
        const nuevoEfectivo = redondearMoneda(
          Number(cajaHoy.total_efectivo) + (orig.metodo_pago === 'efectivo' ? importeNegativo : 0)
        );
        const nuevaTarjeta = redondearMoneda(
          Number(cajaHoy.total_tarjeta) + (orig.metodo_pago === 'tarjeta' ? importeNegativo : 0)
        );

        await supabase
          .from('caja_diaria')
          .update({
            total_efectivo: nuevoEfectivo,
            total_tarjeta: nuevaTarjeta
          })
          .eq('id', cajaHoy.id);
      }

      setModalRectificativa(null);
      if (docRect) {
        imprimirDocumentoFiscalHTML({
          ...docRect,
          cliente_nombre_razon: orig.cliente_nombre_razon || orig.cliente_nombre || docRect.cliente_nombre_razon,
          cliente_nif: orig.cliente_nif || docRect.cliente_nif,
          cliente_direccion: orig.cliente_direccion || docRect.cliente_direccion
        }, cfg);
      }

      notificar(`Factura Rectificativa ${docRect.numero_completo} emitida e impresa.`, 'ok');
      await Promise.all([cargarTicketsYVentas(), cargarArticulosYCategorias()]);
    } catch (err: any) {
      notificar('Error al emitir factura rectificativa: ' + err.message, 'error');
      setModalRectificativa((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const confirmarFacturaNominativa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalFacturaNominativa || !adminVerificado || modalFacturaNominativa.procesando) return;

    if (!modalFacturaNominativa.razonSocial.trim() || !modalFacturaNominativa.nifCif.trim()) {
      notificar('Nombre/Razón Social y NIF/CIF del cliente son obligatorios por ley.', 'info');
      return;
    }

    setModalFacturaNominativa({ ...modalFacturaNominativa, procesando: true });

    try {
      const orig = modalFacturaNominativa.factura;
      const cfg = configFiscal;

      const esEfectivoOrig = String(orig.metodo_pago || '').toLowerCase() === 'efectivo';
      const { data: docNom, error: rpcError } = await supabase.rpc('emitir_documento_fiscal', {
        p_serie: 'F',
        p_tipo_documento: 'NOMINATIVA',
        p_mesa: orig.mesa,
        p_vendedor: adminVerificado.nombre,
        p_metodo_pago: esEfectivoOrig ? 'efectivo' : 'tarjeta',
        p_importe_efectivo: orig.importe_efectivo,
        p_importe_tarjeta: orig.importe_tarjeta,
        p_subtotal_bruto: orig.subtotal_bruto,
        p_descuento_general_porc: orig.descuento_general_porcentaje || 0,
        p_descuento_total_imp: orig.descuento_total_importe || 0,
        p_autorizado_por: orig.autorizado_por || adminVerificado.nombre,
        p_tipo_iva: orig.tipo_iva_aplicado || cfg.iva_defecto || 10,
        p_total_final: orig.total_final,
        p_lineas: orig.lineas,
        p_ticket_origen_id: orig.id,
        p_ticket_origen_numero: orig.numero_completo,
        p_motivo_rectificacion: null,
        p_cliente_nombre: modalFacturaNominativa.razonSocial.trim(),
        p_cliente_nif: modalFacturaNominativa.nifCif.trim().toUpperCase(),
        p_cliente_direccion: modalFacturaNominativa.direccion.trim()
      });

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

      notificar(`Factura Nominativa ${docNom.numero_completo} generada e impresa correctamente.`, 'ok');
      await cargarTicketsYVentas();
    } catch (err: any) {
      notificar('Error al generar factura nominativa: ' + err.message, 'error');
      setModalFacturaNominativa((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  useEffect(() => {
    if (artEsCompuesto) {
      const sumaCosteEscandallo = lineasEscandallo.reduce((acc, l) => acc + l.coste_calculado, 0);
      setArtCosteUnitario(sumaCosteEscandallo.toFixed(4));
    }
  }, [artEsCompuesto, lineasEscandallo]);

  const agregarPasoCombo = () => {
    setPasosCombo([...pasosCombo, { titulo: `Paso ${pasosCombo.length + 1}`, opciones: [] }]);
  };

  const eliminarPasoCombo = (index: number) => {
    setPasosCombo(pasosCombo.filter((_, i) => i !== index));
  };

  const actualizarTituloPaso = (index: number, titulo: string) => {
    const nuevos = [...pasosCombo];
    nuevos[index].titulo = titulo;
    setPasosCombo(nuevos);
  };

  const agregarOpcionAPaso = (indexPaso: number) => {
    const nuevos = [...pasosCombo];
    nuevos[indexPaso].opciones.push({ nombre: 'Nueva opción', destino: 'barra' });
    setPasosCombo(nuevos);
  };

  const eliminarOpcionDePaso = (indexPaso: number, indexOpcion: number) => {
    const nuevos = [...pasosCombo];
    nuevos[indexPaso].opciones = nuevos[indexPaso].opciones.filter((_, i) => i !== indexOpcion);
    setPasosCombo(nuevos);
  };

  const actualizarOpcion = (indexPaso: number, indexOpcion: number, campo: 'nombre' | 'destino', valor: string) => {
    const nuevos = [...pasosCombo];
    if (campo === 'destino') {
      nuevos[indexPaso].opciones[indexOpcion] = {
        ...nuevos[indexPaso].opciones[indexOpcion],
        destino: valor === 'cocina' ? 'cocina' : 'barra'
      };
    } else {
      nuevos[indexPaso].opciones[indexOpcion] = {
        ...nuevos[indexPaso].opciones[indexOpcion],
        nombre: valor
      };
    }
    setPasosCombo(nuevos);
  };

  const agregarIngredienteAEscandallo = () => {
    if (!ingredienteSelId) return;
    const ingObj = articulosMaestro.find((a) => a.id === ingredienteSelId);
    if (!ingObj) return;

    const cant = parseFloat(ingredienteCantidad) || 0;
    const merma = parseFloat(ingredienteMerma) || 0;
    if (cant <= 0) return;

    const costeCalc = calcularCosteIngredienteEscandallo(
      Number(ingObj.coste_unitario || 0),
      (ingObj.unidad_medida || 'ud') as UnidadMedida,
      cant,
      ingredienteUnidadUso,
      merma
    );

    setLineasEscandallo((prev) => [
      ...prev,
      {
        ingrediente_id: ingObj.id,
        nombre_ingrediente: ingObj.nombre,
        ingrediente_activo: ingObj.activo !== false,
        cantidad: cant,
        unidad_uso: ingredienteUnidadUso,
        unidad_base: (ingObj.unidad_medida || 'ud') as UnidadMedida,
        coste_base: Number(ingObj.coste_unitario || 0),
        merma_porcentaje: merma,
        coste_calculado: costeCalc
      }
    ]);

    setIngredienteCantidad('1');
    setIngredienteMerma('0');
  };

  const eliminarLineaEscandallo = (idx: number) => {
    setLineasEscandallo((prev) => prev.filter((_, i) => i !== idx));
  };

  const limpiarFormularioArticulo = () => {
    setEditandoArticuloId(null);
    setArtNombre('');
    setArtCategoria('Cafetería');
    setArtDestino('barra');
    setArtImagenUrl('');
    setArtCodigoBarras('');
    setArtPrecioVenta('0.00');
    setArtCosteUnitario('0.0000');
    setArtTipoIva('10');
    setArtUnidadMedida('ud');
    setArtControlaStock(true);
    setArtStockInicial('0');
    setArtStockMinimo('5');
    setArtVendibleTpv(true);
    setArtActivo(true);
    setArtEsCompuesto(false);
    setLineasEscandallo([]);
    setArtEsCombo(false);
    setPasosCombo([]);
    setArtAlergenos([]);
    setArtTrazas([]);
    setModalArticuloOpen(false);
  };

  const abrirModalNuevoArticulo = () => {
    limpiarFormularioArticulo();
    setModalArticuloOpen(true);
  };

  const seleccionarArticuloParaEditar = async (art: any) => {
    setEditandoArticuloId(art.id);
    setModalArticuloOpen(true);
    setArtNombre(art.nombre);
    setArtCategoria(art.categoria || 'Cafetería');
    setArtDestino(art.destino || 'barra');
    setArtImagenUrl(art.imagen_url || '');
    setArtCodigoBarras(art.codigo_barras || '');
    setArtPrecioVenta(String(art.precio_venta || 0));
    setArtCosteUnitario(String(art.coste_unitario || 0));
    setArtTipoIva(String(art.porcentaje_iva ?? art.tipo_iva ?? 10));
    setArtUnidadMedida((art.unidad_medida || 'ud') as UnidadMedida);
    setArtControlaStock(Boolean(art.controla_stock));
    setArtStockInicial(String(art.stock_actual || 0));
    setArtStockMinimo(String(art.stock_minimo || 0));
    setArtVendibleTpv(art.activo === false ? false : Boolean(art.vendible_tpv));
    setArtActivo(art.activo !== false);
    setArtEsCombo(Boolean(art.es_combo));
    setPasosCombo(art.opciones_combo || []);
    setArtEsCompuesto(Boolean(art.es_compuesto));
    setArtAlergenos(normalizarListaAlergenos(art.alergenos));
    setArtTrazas(normalizarListaAlergenos(art.trazas));

    if (art.es_compuesto) {
      try {
        const { data: escData } = await supabase
          .from('escandallos_cafeteria')
          .select('*, ingrediente:articulos_cafeteria!ingrediente_id(nombre, unidad_medida, coste_unitario, activo)')
          .eq('articulo_padre_id', art.id);

        if (escData) {
          const mapeadas: IngredienteEscandalloUI[] = escData.map((e: any) => {
            const uBase = (e.ingrediente?.unidad_medida || 'ud') as UnidadMedida;
            const cBase = Number(e.ingrediente?.coste_unitario || 0);
            return {
              ingrediente_id: e.ingrediente_id,
              nombre_ingrediente: e.ingrediente?.nombre || 'Ingrediente',
              ingrediente_activo: e.ingrediente?.activo !== false,
              cantidad: Number(e.cantidad),
              unidad_uso: (e.unidad_uso || 'ud') as UnidadMedida,
              unidad_base: uBase,
              coste_base: cBase,
              merma_porcentaje: Number(e.merma_porcentaje || 0),
              coste_calculado: calcularCosteIngredienteEscandallo(
                cBase,
                uBase,
                Number(e.cantidad),
                (e.unidad_uso || 'ud') as UnidadMedida,
                Number(e.merma_porcentaje || 0)
              )
            };
          });
          setLineasEscandallo(mapeadas);
        }
      } catch (err) {
        console.error('Error al cargar escandallo del artículo:', err);
      }
    } else {
      setLineasEscandallo([]);
    }
  };

  const manejarSubidaImagen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const ext = file.name.split('.').pop();
      const fileName = `prod_${Date.now()}.${ext}`;

      const { data, error } = await supabase.storage.from('productos').upload(fileName, file, { upsert: true });

      if (!error && data) {
        const { data: pubUrl } = supabase.storage.from('productos').getPublicUrl(fileName);
        setArtImagenUrl(pubUrl.publicUrl);
        notificar('Imagen subida correctamente a Supabase Storage.');
      } else {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setArtImagenUrl(reader.result);
            notificar('Imagen cargada y lista para sincronizar.');
          }
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      console.error('Error al subir imagen:', err);
    }
  };

  const guardarYSincronizarArticulo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artNombre.trim() || guardandoArticulo) return;

    const precioNum = redondearMoneda(parseFloat(artPrecioVenta) || 0);
    const costeNum = parseFloat(artCosteUnitario) || 0;
    const ivaNum = Number(parseFloat(artTipoIva) || 10) === 21 ? 21 : 10;
    const stockNum = parseFloat(artStockInicial) || 0;
    const minNum = parseFloat(artStockMinimo) || 0;

    setGuardandoArticulo(true);
    try {
      let articuloIdFinal = editandoArticuloId;
      const destinoEfectivo: 'barra' | 'cocina' = esCategoriaMenuCocina(artCategoria, artNombre)
        ? 'cocina'
        : artDestino;
      const vendibleEfectivo = artActivo ? artVendibleTpv : false;

      const payloadMaestro = {
        nombre: artNombre.trim(),
        categoria: artCategoria,
        destino: destinoEfectivo,
        imagen_url: artImagenUrl.trim(),
        codigo_barras: artCodigoBarras.trim(),
        precio_venta: precioNum,
        coste_unitario: costeNum,
        porcentaje_iva: ivaNum,
        tipo_iva: ivaNum,
        unidad_medida: artUnidadMedida,
        controla_stock: artControlaStock,
        stock_actual: stockNum,
        stock_minimo: minNum,
        es_compuesto: artEsCompuesto,
        vendible_tpv: vendibleEfectivo,
        es_combo: artEsCombo,
        opciones_combo: artEsCombo ? pasosCombo : [],
        alergenos: artAlergenos,
        trazas: artTrazas,
        activo: artActivo,
        updated_at: new Date().toISOString()
      };

      if (editandoArticuloId) {
        const { error } = await supabase
          .from('articulos_cafeteria')
          .update(payloadMaestro)
          .eq('id', editandoArticuloId);
        if (error) throw error;
      } else {
        const { data: nuevoArt, error } = await supabase
          .from('articulos_cafeteria')
          .insert([payloadMaestro])
          .select()
          .single();
        if (error) throw error;
        articuloIdFinal = nuevoArt.id;

        if (artControlaStock && stockNum > 0) {
          await supabase.from('movimientos_stock').insert([
            {
              articulo_id: articuloIdFinal,
              tipo_movimiento: 'AJUSTE_INICIAL',
              cantidad: stockNum,
              coste_compra_unitario: costeNum,
              usuario_nombre: adminVerificado?.nombre || 'Admin',
              observaciones: 'Stock inicial en creación de artículo'
            }
          ]);
        }
      }

      if (articuloIdFinal) {
        await supabase.from('escandallos_cafeteria').delete().eq('articulo_padre_id', articuloIdFinal);

        if (artEsCompuesto && lineasEscandallo.length > 0) {
          const filasEsc = lineasEscandallo.map((l) => ({
            articulo_padre_id: articuloIdFinal,
            ingrediente_id: l.ingrediente_id,
            cantidad: l.cantidad,
            unidad_uso: l.unidad_uso,
            merma_porcentaje: l.merma_porcentaje
          }));
          await supabase.from('escandallos_cafeteria').insert(filasEsc);
        }

        const payloadCarta = {
          nombre: artNombre.trim(),
          precio: precioNum,
          categoria: artCategoria,
          destino: destinoEfectivo,
          activo: artActivo && vendibleEfectivo,
          imagen_url: artImagenUrl.trim(),
          codigo_barras: artCodigoBarras.trim(),
          coste_unitario: costeNum,
          tipo_iva: ivaNum,
          unidad_medida: artUnidadMedida,
          controla_stock: artControlaStock,
          stock_actual: stockNum,
          stock_minimo: minNum,
          es_compuesto: artEsCompuesto,
          es_combo: artEsCombo,
          opciones_combo: artEsCombo ? pasosCombo : [],
          escandallo_json: lineasEscandallo,
          alergenos: artAlergenos,
          trazas: artTrazas,
          articulo_inventario_id: articuloIdFinal
        };

        let existeEnCarta: { id: any } | null = null;
        const { data: cartaPorId, error: errBuscarPorId } = await supabase
          .from('productos_carta')
          .select('id')
          .eq('articulo_inventario_id', articuloIdFinal)
          .limit(1)
          .maybeSingle();
        if (errBuscarPorId) throw errBuscarPorId;

        if (cartaPorId) {
          existeEnCarta = cartaPorId;
        } else {
          const { data: cartaPorNombre, error: errBuscarPorNombre } = await supabase
            .from('productos_carta')
            .select('id')
            .eq('nombre', artNombre.trim())
            .limit(1)
            .maybeSingle();
          if (errBuscarPorNombre) throw errBuscarPorNombre;
          existeEnCarta = cartaPorNombre;
        }

        if (existeEnCarta) {
          const { error: errUpdCarta } = await supabase
            .from('productos_carta')
            .update(payloadCarta)
            .eq('id', existeEnCarta.id);
          if (errUpdCarta) throw errUpdCarta;
        } else if (vendibleEfectivo) {
          const { error: errInsCarta } = await supabase
            .from('productos_carta')
            .insert([payloadCarta]);
          if (errInsCarta) throw errInsCarta;
        }
      }

      notificar(
        editandoArticuloId
          ? `Artículo "${artNombre}" modificado y sincronizado correctamente en Supabase.`
          : `Artículo "${artNombre}" creado y sincronizado correctamente en TPV.`
      );
      limpiarFormularioArticulo();
      await cargarArticulosYCategorias();
    } catch (err: any) {
      notificar('Error guardando artículo: ' + err.message, 'error');
    } finally {
      setGuardandoArticulo(false);
    }
  };

  const reactivarArticuloRapido = async (art: any) => {
    if (!art?.id || reactivandoArticuloId) return;
    setReactivandoArticuloId(art.id);
    try {
      const { error } = await supabase
        .from('articulos_cafeteria')
        .update({ activo: true, updated_at: new Date().toISOString() })
        .eq('id', art.id);
      if (error) throw error;

      if (art.vendible_tpv) {
        await supabase
          .from('productos_carta')
          .update({ activo: true })
          .eq('articulo_inventario_id', art.id);
      }

      notificar(`Artículo "${art.nombre}" reactivado correctamente.`);
      await cargarArticulosYCategorias();
    } catch (err: any) {
      notificar('Error al reactivar artículo: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setReactivandoArticuloId(null);
    }
  };

  const crearNuevaCategoria = async () => {
    if (!nuevaCategoriaInput.trim() || creandoCategoria) return;
    const nombreLimpio = nuevaCategoriaInput.trim();
    setCreandoCategoria(true);
    try {
      const { error } = await supabase.from('categorias_cafeteria').insert([{ nombre: nombreLimpio, orden: categorias.length + 1 }]);
      if (error) throw error;
      setCategorias((prev) => [...prev, nombreLimpio]);
      setArtCategoria(nombreLimpio);
      setNuevaCategoriaInput('');
      notificar(`Categoría visual "${nombreLimpio}" añadida.`);
    } catch (err: any) {
      notificar('Error al crear categoría: ' + (err?.message || 'Error desconocido'), 'error');
    } finally {
      setCreandoCategoria(false);
    }
  };

  const borrarCategoria = async (catNombre: string) => {
    const confirmacion = window.confirm(`¿Seguro que deseas eliminar la categoría "${catNombre}"?`);
    if (!confirmacion) return;

    try {
      await supabase.from('categorias_cafeteria').delete().eq('nombre', catNombre);
      setCategorias((prev) => prev.filter((c) => c !== catNombre));
      if (artCategoria === catNombre) {
        setArtCategoria('Cafetería');
      }
      notificar(`Categoría "${catNombre}" eliminada correctamente.`);
    } catch (err: any) {
      notificar('Error al borrar la categoría: ' + err.message, 'error');
    }
  };

  const descargarPlantillaCSV = () => {
    const cabeceras = "Nombre;Categoria;Destino(barra/cocina);PrecioVenta;CosteUnitario;porcentaje_iva;UnidadMedida;ControlaStock(SI/NO);StockInicial;StockMinimo;VisibleTPV(SI/NO)\n";
    const ejemplo1 = "Café Solo;Cafetería;barra;1.20;0.15;10;ud;SI;100;10;SI\n";
    const ejemplo2 = "Sobre Pokémon TCG;Merchandising;barra;4.50;2.80;21;ud;SI;50;5;SI\n";

    const blob = new Blob([cabeceras + ejemplo1 + ejemplo2], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "plantilla_importacion_articulos.csv";
    link.click();
  };

  const manejarImportacionCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImportingCSV(true);
    notificar('Procesando archivo CSV...', 'info');

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const lineas = text.split('\n').map(l => l.trim()).filter(l => l);
        
        let importados = 0;
        let ignorados = 0;

        const cabecerasRaw = (lineas[0] || '').split(';').map(c => c.trim().toLowerCase());
        const idxIvaCabecera = cabecerasRaw.findIndex(c => c === 'porcentaje_iva' || c === 'iva' || c === 'tipo_iva' || c === 'tipoiva');
        const tieneColumnaIvaEnCabecera = idxIvaCabecera !== -1;

        for (let i = 1; i < lineas.length; i++) {
          const columnas = lineas[i].split(';');
          if (columnas.length < 10) {
            ignorados++;
            continue;
          }

          let nombre = '';
          let categoria = '';
          let destino = '';
          let precio = '';
          let coste = '';
          let ivaRaw = '';
          let unidad = '';
          let controlaStock = '';
          let stockIni = '';
          let stockMin = '';
          let visible = '';

          if (tieneColumnaIvaEnCabecera || columnas.length >= 11) {
            [
              nombre, categoria, destino, precio, coste, ivaRaw,
              unidad, controlaStock, stockIni, stockMin, visible
            ] = columnas;
            if (tieneColumnaIvaEnCabecera && idxIvaCabecera < columnas.length) {
              ivaRaw = columnas[idxIvaCabecera];
            }
          } else {
            [
              nombre, categoria, destino, precio, coste,
              unidad, controlaStock, stockIni, stockMin, visible
            ] = columnas;
            ivaRaw = '10';
          }

          const ivaLimpiado = parseFloat(String(ivaRaw ?? '').replace('%', '').trim());
          const porcentajeIvaFinal = !isNaN(ivaLimpiado) && ivaLimpiado === 21 ? 21 : 10;

          if (!nombre) {
            ignorados++;
            continue;
          }

          const payloadMaestro = {
            nombre: nombre.trim(),
            categoria: categoria.trim() || 'Cafetería',
            destino: destino.trim().toLowerCase() === 'cocina' ? 'cocina' : 'barra',
            precio_venta: redondearMoneda(parseFloat(precio) || 0),
            coste_unitario: parseFloat(coste) || 0,
            porcentaje_iva: porcentajeIvaFinal,
            tipo_iva: porcentajeIvaFinal,
            unidad_medida: unidad.trim().toLowerCase() || 'ud',
            controla_stock: controlaStock.trim().toUpperCase() === 'SI',
            stock_actual: parseFloat(stockIni) || 0,
            stock_minimo: parseFloat(stockMin) || 0,
            vendible_tpv: visible.trim().toUpperCase() === 'SI',
            es_compuesto: false,
            es_combo: false,
            opciones_combo: [],
            activo: true
          };

          const { data: existe } = await supabase
            .from('articulos_cafeteria')
            .select('id')
            .eq('nombre', payloadMaestro.nombre)
            .maybeSingle();

          if (existe) {
            ignorados++;
            continue;
          }

          const { data: nuevoArt } = await supabase
            .from('articulos_cafeteria')
            .insert([payloadMaestro])
            .select()
            .single();

          if (nuevoArt) {
            if (payloadMaestro.controla_stock && payloadMaestro.stock_actual > 0) {
              await supabase.from('movimientos_stock').insert([{
                articulo_id: nuevoArt.id,
                tipo_movimiento: 'AJUSTE_INICIAL',
                cantidad: payloadMaestro.stock_actual,
                coste_compra_unitario: payloadMaestro.coste_unitario,
                usuario_nombre: adminVerificado?.nombre || 'Admin Importación',
                observaciones: 'Stock inicial por CSV'
              }]);
            }

            if (payloadMaestro.vendible_tpv) {
              const { error: errCartaCsv } = await supabase.from('productos_carta').insert([{
                articulo_inventario_id: nuevoArt.id,
                nombre: payloadMaestro.nombre,
                precio: payloadMaestro.precio_venta,
                categoria: payloadMaestro.categoria,
                destino: payloadMaestro.destino,
                activo: true,
                coste_unitario: payloadMaestro.coste_unitario,
                tipo_iva: payloadMaestro.porcentaje_iva,
                unidad_medida: payloadMaestro.unidad_medida,
                controla_stock: payloadMaestro.controla_stock,
                stock_actual: payloadMaestro.stock_actual,
                stock_minimo: payloadMaestro.stock_minimo,
                es_compuesto: false,
                es_combo: false,
                opciones_combo: []
              }]);
              if (errCartaCsv) {
                console.error('Error sincronizando producto CSV en productos_carta:', errCartaCsv);
              }
            }
            importados++;
          }
        }
        
        await cargarArticulosYCategorias();
        notificar(`¡Importación completada! ${importados} artículos importados correctamente con sus respectivos tipos de IVA configurados${ignorados > 0 ? ` (${ignorados} ignorados o duplicados)` : ''}.`, 'ok');
      } catch (err: any) {
        notificar('Error procesando CSV: ' + err.message, 'error');
      } finally {
        setIsImportingCSV(false);
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const registrarCompraMercancia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compraArticuloId || registrandoCompra) return;

    const cantComprada = parseFloat(compraCantidad) || 0;
    if (cantComprada <= 0) {
      notificar('Introduce una cantidad comprada mayor que 0.', 'error');
      return;
    }

    const artActual = articulosMaestro.find((a) => a.id === compraArticuloId);
    if (!artActual) return;

    const nuevoStockReal = Number(artActual.stock_actual || 0) + cantComprada;
    const nuevoCoste =
      compraCosteUnitario.trim() !== ''
        ? parseFloat(compraCosteUnitario)
        : Number(artActual.coste_unitario || 0);

    const nombreProvLimpio = compraProveedor.trim();

    setRegistrandoCompra(true);
    try {
      // Registrar / asegurar proveedor en tabla proveedores si existe
      if (nombreProvLimpio) {
        const { data: provExistente } = await supabase.from('proveedores').select('id').ilike('nombre', nombreProvLimpio).maybeSingle();
        if (!provExistente) {
          await supabase.from('proveedores').insert([{ nombre: nombreProvLimpio }]);
        }
      }

      const { error: errUpdateArt } = await supabase
        .from('articulos_cafeteria')
        .update({
          stock_actual: nuevoStockReal,
          coste_unitario: nuevoCoste,
          updated_at: new Date().toISOString()
        })
        .eq('id', compraArticuloId);
      if (errUpdateArt) throw errUpdateArt;

      await supabase
        .from('productos_carta')
        .update({
          stock_actual: nuevoStockReal,
          coste_unitario: nuevoCoste
        })
        .eq('articulo_inventario_id', compraArticuloId);

      const { error: errMov } = await supabase.from('movimientos_stock').insert([
        {
          articulo_id: compraArticuloId,
          tipo_movimiento: 'COMPRA',
          cantidad: cantComprada,
          coste_compra_unitario: nuevoCoste,
          proveedor: nombreProvLimpio,
          numero_albaran_factura: compraAlbaran.trim(),
          usuario_nombre: adminVerificado?.nombre || 'Administrador',
          observaciones: `Entrada compra proveedor ${nombreProvLimpio}`
        }
      ]);
      if (errMov) throw errMov;

      notificar(
        `Compra registrada: +${cantComprada} ${artActual.unidad_medida || 'ud'} añadidos a "${artActual.nombre}". Nuevo stock: ${nuevoStockReal.toFixed(2)} ${artActual.unidad_medida || 'ud'}.`
      );
      setCompraCantidad('');
      setCompraCosteUnitario('');
      setCompraProveedor('');
      setCompraAlbaran('');
      await Promise.all([
        cargarArticulosYCategorias(),
        cargarMovimientosInventario(0),
        cargarProveedores()
      ]);
    } catch (err: any) {
      notificar('Error al registrar la compra: ' + err.message, 'error');
    } finally {
      setRegistrandoCompra(false);
    }
  };


  const procesarAjusteStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalAjusteStock || modalAjusteStock.procesando) return;

    const { articulo, tipo, cantidad, motivo } = modalAjusteStock;
    const cantNum = parseFloat(cantidad) || 0;

    if (cantNum < 0 || (tipo === 'MERMA' && cantNum <= 0)) {
      notificar('Introduce una cantidad válida.', 'error');
      return;
    }

    setModalAjusteStock({ ...modalAjusteStock, procesando: true });

    try {
      const stockAnterior = Number(articulo.stock_actual || 0);
      let nuevoStock = stockAnterior;
      let deltaMovimiento = 0;

      if (tipo === 'MERMA') {
        nuevoStock = Math.max(0, stockAnterior - cantNum);
        deltaMovimiento = -cantNum;
      } else {
        nuevoStock = cantNum;
        deltaMovimiento = cantNum - stockAnterior;
      }

      const { error: errUpdateArt } = await supabase
        .from('articulos_cafeteria')
        .update({ stock_actual: nuevoStock, updated_at: new Date().toISOString() })
        .eq('id', articulo.id);
      if (errUpdateArt) throw errUpdateArt;

      await supabase
        .from('productos_carta')
        .update({ stock_actual: nuevoStock })
        .eq('articulo_inventario_id', articulo.id);

      const { error: errMov } = await supabase.from('movimientos_stock').insert([
        {
          articulo_id: articulo.id,
          tipo_movimiento: tipo === 'MERMA' ? 'MERMA' : 'RECUENTO_FISICO',
          cantidad: deltaMovimiento,
          coste_compra_unitario: Number(articulo.coste_unitario || 0),
          usuario_nombre: adminVerificado?.nombre || 'Administrador',
          observaciones: `${motivo} (Stock ant: ${stockAnterior} -> Nuevo: ${nuevoStock})`
        }
      ]);
      if (errMov) throw errMov;

      notificar(
        tipo === 'MERMA'
          ? `Merma registrada en "${articulo.nombre}". Stock actualizado: ${nuevoStock} ${articulo.unidad_medida || 'ud'}.`
          : `Recuento físico aplicado a "${articulo.nombre}". Stock fijado en: ${nuevoStock} ${articulo.unidad_medida || 'ud'}.`,
        'ok'
      );

      setModalAjusteStock(null);
      await Promise.all([cargarArticulosYCategorias(), cargarMovimientosInventario(0)]);
    } catch (err: any) {
      notificar('Error ajustando stock: ' + err.message, 'error');
      setModalAjusteStock((prev) => (prev ? { ...prev, procesando: false } : null));
    }
  };

  const agregarIngredienteAElaboracion = () => {
    if (!modalElaboracion || !elabIngSelId) return;
    const ingObj = articulosMaestro.find(a => a.id === elabIngSelId);
    if (!ingObj) return;
    const cant = parseFloat(elabIngCant) || 0;
    if (cant <= 0) return;

    const factor = factorConversionUnidades(elabIngUnidad, (ingObj.unidad_medida || 'ud') as UnidadMedida);
    const cantConvertida = cant * factor;
    const costeCalc = cantConvertida * Number(ingObj.coste_unitario || 0);

    setModalElaboracion({
      ...modalElaboracion,
      ingredientesUsados: [
        ...modalElaboracion.ingredientesUsados,
        {
          ingrediente_id: ingObj.id,
          nombre: ingObj.nombre,
          cantidad: cant,
          unidad_uso: elabIngUnidad,
          unidad_base: (ingObj.unidad_medida || 'ud') as UnidadMedida,
          coste_calculado: costeCalc
        }
      ]
    });
    setElabIngCant('1');
  };

  const eliminarIngredienteElaboracion = (idx: number) => {
    if (!modalElaboracion) return;
    setModalElaboracion({
      ...modalElaboracion,
      ingredientesUsados: modalElaboracion.ingredientesUsados.filter((_, i) => i !== idx)
    });
  };

  const confirmarElaboracionLote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalElaboracion || modalElaboracion.procesando) return;

    const cantResultante = parseFloat(modalElaboracion.cantidadResultante) || 0;
    if (!modalElaboracion.articuloDestinoId || cantResultante <= 0) {
      notificar('Selecciona el producto resultante e indica la cantidad producida (> 0).', 'error');
      return;
    }

    if (modalElaboracion.ingredientesUsados.length === 0) {
      notificar('Añade al menos 1 materia prima utilizada en la elaboración.', 'info');
      return;
    }

    setModalElaboracion({ ...modalElaboracion, procesando: true });

    try {
      const artDestino = articulosMaestro.find(a => a.id === modalElaboracion.articuloDestinoId);
      if (!artDestino) throw new Error('Artículo destino no encontrado.');

      const costeTotalLote = modalElaboracion.ingredientesUsados.reduce((acc, i) => acc + i.coste_calculado, 0);
      const costeUnitarioResultante = cantResultante > 0 ? costeTotalLote / cantResultante : 0;

      // 1. Descontar cada materia prima secuencialmente para evitar condiciones de carrera si se repite un ingrediente
      const stockAcumuladoPorIngrediente = new Map<string, number>();
      for (const ing of modalElaboracion.ingredientesUsados) {
        const artIng = articulosMaestro.find(a => a.id === ing.ingrediente_id);
        if (artIng) {
          const factor = factorConversionUnidades(ing.unidad_uso, artIng.unidad_medida as UnidadMedida);
          const cantDescontar = ing.cantidad * factor;
          const stockBase = stockAcumuladoPorIngrediente.has(artIng.id)
            ? stockAcumuladoPorIngrediente.get(artIng.id)!
            : Number(artIng.stock_actual || 0);
          const nuevoStockIng = Math.max(0, stockBase - cantDescontar);
          stockAcumuladoPorIngrediente.set(artIng.id, nuevoStockIng);

          await supabase.from('articulos_cafeteria').update({ stock_actual: nuevoStockIng }).eq('id', artIng.id);
          await supabase.from('productos_carta').update({ stock_actual: nuevoStockIng }).eq('articulo_inventario_id', artIng.id);

          await supabase.from('movimientos_stock').insert([{
            articulo_id: artIng.id,
            tipo_movimiento: 'CONSUMO_ELABORACION',
            cantidad: -cantDescontar,
            coste_compra_unitario: Number(artIng.coste_unitario || 0),
            usuario_nombre: adminVerificado?.nombre || 'Cocina/Barra',
            observaciones: `Usado para elaborar ${cantResultante} ${artDestino.unidad_medida} de ${artDestino.nombre}`
          }]);
        }
      }

      // 2. Sumar el producto elaborado resultante y actualizar su coste unitario
      const nuevoStockDestino = Number(artDestino.stock_actual || 0) + cantResultante;
      await supabase
        .from('articulos_cafeteria')
        .update({
          stock_actual: nuevoStockDestino,
          coste_unitario: costeUnitarioResultante > 0 ? costeUnitarioResultante : artDestino.coste_unitario,
          updated_at: new Date().toISOString()
        })
        .eq('id', artDestino.id);

      await supabase
        .from('productos_carta')
        .update({
          stock_actual: nuevoStockDestino,
          coste_unitario: costeUnitarioResultante > 0 ? costeUnitarioResultante : artDestino.coste_unitario
        })
        .eq('articulo_inventario_id', artDestino.id);

      await supabase.from('movimientos_stock').insert([{
        articulo_id: artDestino.id,
        tipo_movimiento: 'PRODUCCION_INTERNA',
        cantidad: cantResultante,
        coste_compra_unitario: costeUnitarioResultante,
        usuario_nombre: adminVerificado?.nombre || 'Cocina/Barra',
        observaciones: `Lote elaborado (${modalElaboracion.ingredientesUsados.length} ingredientes). Coste lote: ${costeTotalLote.toFixed(2)}€`
      }]);

      notificar(`¡Elaboración registrada! +${cantResultante} ${artDestino.unidad_medida} de "${artDestino.nombre}" añadidos al inventario.`, 'ok');
      setModalElaboracion(null);
      await Promise.all([cargarArticulosYCategorias(), cargarMovimientosInventario(pageMovimientos)]);
    } catch (err: any) {
      notificar('Error en elaboración: ' + err.message, 'error');
      setModalElaboracion(prev => prev ? { ...prev, procesando: false } : null);
    }
  };

  const guardarConfiguracionFiscal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardandoConfigFiscal) return;
    setGuardandoConfigFiscal(true);
    try {
      const payload = {
        id: 1,
        ...configFiscal,
        updated_at: new Date().toISOString()
      };
      const { error } = await supabase.from('configuracion_fiscal').upsert([payload]);
      if (error) throw error;
      notificar('Datos fiscales y cabeceras de facturación guardados correctamente.');
    } catch (err: any) {
      notificar('Error guardando datos fiscales: ' + err.message, 'error');
    } finally {
      setGuardandoConfigFiscal(false);
    }
  };

  if (!adminVerificado) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-4 font-sans ${
          temaBackoffice === 'claro'
            ? 'backoffice-light bg-[#F8FAFC] text-slate-900'
            : 'bg-[#020617] text-white'
        }`}
      >
        <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-8 max-w-md w-full shadow-2xl">
          <div className="text-center mb-6">
            <span className="text-5xl block mb-3">🔐</span>
            <h1 className="text-2xl font-black text-white tracking-tight">Acceso Backoffice</h1>
            <p className="text-xs text-slate-400 mt-1">
              Introduce un PIN con permisos de <strong className="text-indigo-400">Administrador / Encargado</strong>
            </p>
          </div>

          <form onSubmit={verificarPinAdmin} className="space-y-4">
            <input
              type="password"
              value={pinAcceso}
              onChange={(e) => setPinAcceso(e.target.value)}
              placeholder="••••"
              maxLength={6}
              disabled={procesandoLoginAdmin}
              className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-center text-3xl font-black tracking-[0.5em] text-indigo-400 outline-none focus:border-indigo-500"
              autoFocus
            />

            {errorPin && (
              <p className="text-xs text-rose-400 font-bold text-center bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl">
                ⚠️ {errorPin}
              </p>
            )}

            <button
              type="submit"
              disabled={procesandoLoginAdmin}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black py-4 rounded-2xl shadow-lg transition-all uppercase tracking-wider text-sm"
            >
              {procesandoLoginAdmin ? 'Verificando...' : 'Entrar al Panel de Gestión'}
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-full bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white font-bold py-3 rounded-2xl border border-slate-800 transition-all text-xs"
              >
                ← Volver
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col font-sans ${
        temaBackoffice === 'claro'
          ? 'backoffice-light bg-[#F8FAFC] text-slate-900'
          : 'bg-[#020617] text-white'
      }`}
    >
      {/* NOTIFICACIÓN FLOTANTE */}
      {mensajeToast && (
        <div
          className={`fixed top-5 right-5 z-50 px-5 py-3.5 rounded-2xl font-black text-xs shadow-2xl border flex items-center gap-2 transition-all ${
            mensajeToast.tipo === 'ok'
              ? 'bg-emerald-950/95 border-emerald-500 text-emerald-300'
              : mensajeToast.tipo === 'error'
              ? 'bg-rose-950/95 border-rose-500 text-rose-300'
              : 'bg-indigo-950/95 border-indigo-500 text-indigo-300'
          }`}
        >
          <span>{mensajeToast.tipo === 'ok' ? '✅' : mensajeToast.tipo === 'error' ? '⚠️' : 'ℹ️'}</span>
          <span>{mensajeToast.texto}</span>
        </div>
      )}

      {/* BARRA DE NAVEGACIÓN SUPERIOR COMPACTA */}
      <header
        className={`w-full backdrop-blur border-b sticky top-0 z-30 ${
          temaBackoffice === 'claro'
            ? 'bg-white/95 border-slate-200 shadow-xs'
            : 'bg-[#0f172a]/95 border-slate-800'
        }`}
      >
        {/* ESCRITORIO (md en adelante): 1 sola fila limpia */}
        <div className="hidden md:flex items-center justify-between gap-3 h-14 px-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow">
              N
            </div>
            <div className="leading-tight">
              <h1
                className={`font-black text-sm tracking-tight ${
                  temaBackoffice === 'claro' ? 'text-slate-900' : 'text-white'
                }`}
              >
                NEXUS POS
              </h1>
              <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">
                👤 {adminVerificado.nombre}
              </p>
            </div>
          </div>

          <nav
            ref={navRef}
            aria-label="Navegación de secciones del Backoffice"
            className="flex items-center justify-center gap-1 min-w-0"
          >
            <button
              type="button"
              onClick={() => seleccionarSeccion('resumen')}
              className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                tabActiva === 'resumen'
                  ? 'bg-indigo-600 text-white shadow shadow-indigo-600/25'
                  : temaBackoffice === 'claro'
                  ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <span>{NAV_RESUMEN_ITEM.emoji}</span>
              <span>{NAV_RESUMEN_ITEM.label}</span>
            </button>

            {NAV_GRUPOS.map((grupo) => {
              const grupoActivo = seccionActivaInfo.grupoId === grupo.id;
              const abierto = dropdownAbierto === grupo.id;
              return (
                <div key={grupo.id} className="relative">
                  <button
                    type="button"
                    aria-expanded={abierto}
                    aria-haspopup="menu"
                    onClick={() => setDropdownAbierto(abierto ? null : grupo.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                      grupoActivo
                        ? 'bg-indigo-600 text-white shadow shadow-indigo-600/25'
                        : abierto
                        ? temaBackoffice === 'claro'
                          ? 'bg-slate-100 text-slate-900'
                          : 'bg-slate-800 text-white'
                        : temaBackoffice === 'claro'
                        ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span>{grupo.emoji}</span>
                    <span>{grupo.label}</span>
                    {grupoActivo && (
                      <span className="hidden xl:inline text-[11px] font-semibold opacity-90 border-l border-white/30 pl-1.5">
                        {seccionActivaInfo.label}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${abierto ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {abierto && (
                    <div
                      role="menu"
                      className={`absolute left-0 top-full mt-1.5 w-52 rounded-xl border p-1.5 z-50 ${
                        temaBackoffice === 'claro'
                          ? 'bg-white border-slate-200 shadow-xl'
                          : 'bg-[#0f172a] border-slate-700 shadow-2xl'
                      }`}
                    >
                      {grupo.items.map((item) => {
                        const itemActivo = tabActiva === item.id;
                        return (
                          <button
                            key={item.id}
                            role="menuitem"
                            type="button"
                            onClick={() => seleccionarSeccion(item.id)}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              itemActivo
                                ? 'bg-indigo-600 text-white'
                                : temaBackoffice === 'claro'
                                ? 'text-slate-700 hover:bg-slate-100'
                                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span>{item.emoji}</span>
                              <span>{item.label}</span>
                            </span>
                            {itemActivo && <span className="text-[10px] font-black">●</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setModalElaboracion({
                  articuloDestinoId: '',
                  cantidadResultante: '1',
                  ingredientesUsados: [],
                  observaciones: '',
                  procesando: false
                });
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 font-black text-xs transition-all whitespace-nowrap cursor-pointer"
              title="Elaborar Producto / Lote"
            >
              👨‍🍳 Elaborar
            </button>
            <button
              type="button"
              onClick={toggleTemaBackoffice}
              className={`p-2 rounded-lg border transition-all cursor-pointer ${
                temaBackoffice === 'claro'
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
              }`}
              title={temaBackoffice === 'claro' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
              aria-label={temaBackoffice === 'claro' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
            >
              {temaBackoffice === 'claro' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminVerificado(null)}
              className={`p-2 rounded-lg border transition-all cursor-pointer ${
                temaBackoffice === 'claro'
                  ? 'bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 border-slate-300'
                  : 'bg-slate-900 hover:bg-rose-950/50 text-slate-400 hover:text-rose-300 border-slate-800'
              }`}
              title="Bloquear Sesión"
              aria-label="Bloquear Sesión"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MÓVIL (< md): 1 sola línea h-14 */}
        <div className="flex md:hidden items-center justify-between gap-2 h-14 px-3">
          <button
            type="button"
            onClick={() => setMenuMovilAbierto(true)}
            className={`p-2 rounded-lg border shrink-0 cursor-pointer ${
              temaBackoffice === 'claro'
                ? 'bg-slate-100 text-slate-700 border-slate-300'
                : 'bg-slate-900 text-slate-200 border-slate-700'
            }`}
            aria-label="Abrir menú de navegación"
            title="Menú"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow">
              N
            </div>
            <div className="min-w-0 leading-tight text-left">
              <p
                className={`font-black text-xs tracking-tight truncate ${
                  temaBackoffice === 'claro' ? 'text-slate-900' : 'text-white'
                }`}
              >
                NEXUS POS
              </p>
              <p className="text-[11px] font-bold text-indigo-400 truncate">
                {seccionActivaInfo.emoji} {seccionActivaInfo.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setModalElaboracion({
                  articuloDestinoId: '',
                  cantidadResultante: '1',
                  ingredientesUsados: [],
                  observaciones: '',
                  procesando: false
                });
              }}
              className="p-2 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30 text-sm leading-none cursor-pointer"
              title="Elaborar Producto / Lote"
              aria-label="Elaborar Producto / Lote"
            >
              👨‍🍳
            </button>
            <button
              type="button"
              onClick={toggleTemaBackoffice}
              className={`p-2 rounded-lg border cursor-pointer ${
                temaBackoffice === 'claro'
                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                  : 'bg-slate-900 text-slate-200 border-slate-700'
              }`}
              title={temaBackoffice === 'claro' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
              aria-label={temaBackoffice === 'claro' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
            >
              {temaBackoffice === 'claro' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdminVerificado(null)}
              className={`p-2 rounded-lg border cursor-pointer ${
                temaBackoffice === 'claro'
                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
              title="Bloquear Sesión"
              aria-label="Bloquear Sesión"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* DRAWER LATERAL MÓVIL (< md) */}
      {menuMovilAbierto && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/70 backdrop-blur-sm flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuMovilAbierto(false);
          }}
        >
          <aside
            className={`w-80 max-w-[85vw] h-full overflow-y-auto p-4 flex flex-col gap-4 border-r shadow-2xl ${
              temaBackoffice === 'claro'
                ? 'bg-white text-slate-900 border-slate-200'
                : 'bg-[#0f172a] text-slate-100 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/40">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow">
                  N
                </div>
                <div className="leading-tight">
                  <p className="font-black text-sm">NEXUS POS</p>
                  <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">
                    👤 {adminVerificado.nombre}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMenuMovilAbierto(false)}
                className={`p-2 rounded-xl border cursor-pointer ${
                  temaBackoffice === 'claro'
                    ? 'bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Categoría 1: Resumen */}
            <div>
              <button
                type="button"
                onClick={() => seleccionarSeccion('resumen')}
                className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl font-black text-sm transition-all cursor-pointer ${
                  tabActiva === 'resumen'
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                    : temaBackoffice === 'claro'
                    ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                    : 'bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span className="text-base">{NAV_RESUMEN_ITEM.emoji}</span>
                <span>{NAV_RESUMEN_ITEM.label}</span>
              </button>
            </div>

            {/* Categorías 2-5 */}
            {NAV_GRUPOS.map((grupo) => (
              <div key={grupo.id} className="space-y-1.5">
                <p className="px-2 text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <span>{grupo.emoji}</span>
                  <span>{grupo.label}</span>
                </p>
                <div className="space-y-1">
                  {grupo.items.map((item) => {
                    const activo = tabActiva === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => seleccionarSeccion(item.id)}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                          activo
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                            : temaBackoffice === 'claro'
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span className="text-base">{item.emoji}</span>
                          <span>{item.label}</span>
                        </span>
                        {activo && <span className="text-xs">●</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>
        </div>
      )}

      {/* CONTENIDO PRINCIPAL A ANCHO COMPLETO */}
      <main className="flex-1 p-4 md:p-6 overflow-y-auto space-y-6 w-full">
        {/* ================= PESTAÑA 1: RESUMEN Y ARQUEO DE CAJA ================= */}
        {tabActiva === 'resumen' && (
          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-4">
              <div>
                <h2 className="text-2xl font-black text-white">Resumen Operativo y Caja Diaria</h2>
                <p className="text-xs text-slate-400">
                  Métricas financieras con desglose de IVA e inventario valorado en tiempo real
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalVentasPorHorasAbierto(true)}
                  className="bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 px-4 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  Ventas por horas
                </button>
                <button
                  type="button"
                  onClick={refrescarResumenOperativo}
                  disabled={refrescandoResumen}
                  className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 px-4 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  {refrescandoResumen ? '⏳ Actualizando...' : '🔄 Actualizar'}
                </button>
                <button
                  onClick={iniciarArqueoYCierreCaja}
                  disabled={cargandoCierreCaja || !cajaHoy || cajaHoy.estado === 'cerrada'}
                  className="bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white px-5 py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition-all"
                >
                  {cargandoCierreCaja ? '⏳ Calculando Arqueo...' : '🔒 Realizar Cierre de Caja (Z)'}
                </button>
              </div>
            </div>

            <FiltroFechaVentasBar {...filtroFechaBarProps} />

            <VentasPorHorasModal
              abierto={modalVentasPorHorasAbierto}
              onCerrar={() => setModalVentasPorHorasAbierto(false)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-3xl">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Facturación Bruta · {etiquetaPeriodoVentas}
                </span>
                <p className="text-3xl font-black text-emerald-400 mt-1">{metricasResumen.ventasBrutas.toFixed(2)}€</p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Base: <strong>{metricasResumen.baseImponible.toFixed(2)}€</strong> · IVA Total:{' '}
                  <strong>{metricasResumen.cuotaIva.toFixed(2)}€</strong>
                </p>
                <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-0.5 text-[10px]">
                  <p className="text-emerald-300/90 flex justify-between">
                    <span>IVA 10% (Base {metricasResumen.base10.toFixed(2)}€):</span>
                    <strong>{metricasResumen.iva10.toFixed(2)}€</strong>
                  </p>
                  <p className="text-amber-300/90 flex justify-between">
                    <span>IVA 21% (Base {metricasResumen.base21.toFixed(2)}€):</span>
                    <strong>{metricasResumen.iva21.toFixed(2)}€</strong>
                  </p>
                </div>
                {resumenTurnosPeriodo.ventasTurnoAbierto > 0 && (
                  <p className="mt-2.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-300">
                    ⏳ Incluye {resumenTurnosPeriodo.ventasTurnoAbierto.toFixed(2)}€ de turno abierto (sin Z)
                  </p>
                )}
              </div>

              <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-3xl">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Desglose de Cobros · {etiquetaPeriodoVentas}
                </span>
                <p className="text-lg font-black text-amber-400 mt-1">
                  💵 Efectivo: {metricasResumen.totalEfectivo.toFixed(2)}€
                </p>
                <p className="text-lg font-black text-sky-400">
                  💳 Tarjeta: {metricasResumen.totalTarjeta.toFixed(2)}€
                </p>
              </div>

              <div className="bg-[#0f172a] border border-slate-800 p-5 rounded-3xl">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Valor de Stock a Coste
                </span>
                <p className="text-3xl font-black text-indigo-400 mt-1">
                  {metricasResumen.valorInventarioCoste.toFixed(2)}€
                </p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Valor PVP estimado: <strong>{metricasResumen.valorInventarioVenta.toFixed(2)}€</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalAlertasStock(true)}
                className="bg-[#0f172a] hover:bg-slate-900/90 border border-slate-800 hover:border-rose-500/40 p-5 rounded-3xl text-left transition-all cursor-pointer"
              >
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Alertas de Stock Bajo
                </span>
                <p className="text-3xl font-black text-rose-400 mt-1">{metricasResumen.alertasStock.length}</p>
                <p className="text-[11px] text-slate-400 mt-2">
                  Artículos en o bajo el mínimo · <span className="text-rose-300 font-bold">Ver detalle →</span>
                </p>
              </button>
            </div>

            {resumenTurnosPeriodo.ventasTurnoAbierto > 0 && (
              <div className="rounded-3xl p-4 md:p-5 bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                      ⏳ Turno abierto con ventas cobradas
                    </span>
                    <span className="text-xs font-bold text-slate-300">
                      {resumenTurnosPeriodo.turnosAbiertosConVentas
                        .map((t) => `Turno #${t.id} (${t.fecha})`)
                        .join(', ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Hay{' '}
                    <strong className="text-amber-300 font-mono">
                      {resumenTurnosPeriodo.ventasTurnoAbierto.toFixed(2)} €
                    </strong>{' '}
                    cobrados en un turno aún sin cerrar (💵{' '}
                    <strong className="font-mono">{resumenTurnosPeriodo.efectivoTurnoAbierto.toFixed(2)} €</strong>{' '}
                    efectivo · 💳{' '}
                    <strong className="font-mono">{resumenTurnosPeriodo.tarjetaTurnoAbierto.toFixed(2)} €</strong>{' '}
                    tarjeta). Ya cuentan en <strong>Facturación Bruta</strong>, pero no se sumarán a los{' '}
                    <strong>Cierres Z realizados</strong> (
                    <strong className="font-mono">{resumenTurnosPeriodo.ventasCierresZ.toFixed(2)} €</strong> en{' '}
                    {resumenTurnosPeriodo.cantidadCierresZ}{' '}
                    {resumenTurnosPeriodo.cantidadCierresZ === 1 ? 'cierre' : 'cierres'}) hasta cerrar el turno.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-amber-300/80">
                    Pendiente de Cierre Z
                  </span>
                  <span className="text-xl font-black font-mono text-amber-300">
                    +{resumenTurnosPeriodo.ventasTurnoAbierto.toFixed(2)} €
                  </span>
                </div>
              </div>
            )}

            {/* PANEL DE APERTURA DE CAJA SI NO EXISTE HOY */}
            {!cajaHoy && (
              <div
                className={`rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 border ${
                  temaBackoffice === 'claro'
                    ? 'bg-blue-50 border-blue-300 shadow-sm'
                    : 'bg-indigo-950/30 border-indigo-500/40'
                }`}
              >
                <div>
                  <h3
                    className={`text-lg font-black ${
                      temaBackoffice === 'claro' ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Apertura de Caja Diaria
                  </h3>
                  <p
                    className={`text-xs font-medium ${
                      temaBackoffice === 'claro' ? 'text-blue-900' : 'text-slate-300'
                    }`}
                  >
                    Indica el fondo de maniobra inicial en el cajón portamonedas para iniciar la jornada.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    step="0.01"
                    value={fondoInicialInput}
                    onChange={(e) => setFondoInicialInput(e.target.value)}
                    disabled={procesandoApertura}
                    className={`w-32 rounded-xl px-4 py-2.5 font-black text-right border ${
                      temaBackoffice === 'claro'
                        ? 'bg-white border-slate-300 text-slate-900 shadow-xs'
                        : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                  <button
                    onClick={abrirCajaDiaria}
                    disabled={procesandoApertura}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl font-black text-xs uppercase"
                  >
                    {procesandoApertura ? 'Abriendo...' : 'Abrir Caja Hoy'}
                  </button>
                </div>
              </div>
            )}

            {/* COMPONENTE DE HISTORIAL DE CAJAS Y MOVIMIENTOS */}
            <HistorialCajas
              fechaInicio={modoFiltroFecha === 'todo' ? undefined : filtroFechaInicio}
              fechaFin={modoFiltroFecha === 'todo' ? undefined : filtroFechaFin}
              etiquetaPeriodo={etiquetaPeriodoVentas}
            />
          </div>
        )}

        {/* ================= PESTAÑA 2: FACTURAS Y TICKETS LEGALES ================= */}
        {tabActiva === 'tickets' && (
          <div className="space-y-6">
            <FiltroFechaVentasBar {...filtroFechaBarProps} />

            <VentasPorHorasModal
              abierto={modalVentasPorHorasAbierto}
              onCerrar={() => setModalVentasPorHorasAbierto(false)}
            />

            <div className="flex flex-wrap justify-between items-end gap-4 bg-[#0f172a] border border-slate-800 p-5 rounded-3xl">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Serie</label>
                  <select
                    value={filtroSerieTicket}
                    onChange={(e) => setFiltroSerieTicket(e.target.value as any)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  >
                    <option value="TODAS">Todas (T, R, F)</option>
                    <option value="T">Simplificadas (T)</option>
                    <option value="R">Rectificativas (R)</option>
                    <option value="F">Nominativas (F)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Buscar</label>
                  <input
                    type="text"
                    placeholder="Nº factura, NIF, mesa..."
                    value={busquedaTicket}
                    onChange={(e) => setBusquedaTicket(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">Buscar por artículo</label>
                  <input
                    type="text"
                    placeholder="Ej: Tostada, Café, Menú..."
                    value={busquedaArticuloTicket}
                    onChange={(e) => setBusquedaArticuloTicket(e.target.value)}
                    className="bg-slate-950 border border-cyan-500/40 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    exportarTicketsAExcelCSV(
                      ticketsFiltrados,
                      modoFiltroFecha === 'todo'
                        ? 'libro_iva_historico'
                        : `libro_iva_${filtroFechaInicio}_${filtroFechaFin}`
                    )
                  }
                  className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-4 py-2.5 rounded-xl font-black text-xs transition-all"
                >
                  📥 Exportar Libro IVA (Excel CSV)
                </button>
                <button
                  onClick={() =>
                    exportarTicketsAPDF(ticketsFiltrados, configFiscal, etiquetaPeriodoVentas)
                  }
                  className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 px-4 py-2.5 rounded-xl font-black text-xs transition-all"
                >
                  🖨️ Imprimir Informe PDF Fiscal
                </button>
              </div>
            </div>

            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900/90 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                      <th className="p-3.5">Nº Documento</th>
                      <th className="p-3.5">Tipo</th>
                      <th className="p-3.5">Fecha / Hora</th>
                      <th className="p-3.5">Mesa / Cliente</th>
                      <th className="p-3.5">Pago</th>
                      <th className="p-3.5 text-right">Base 10% / IVA</th>
                      <th className="p-3.5 text-right">Base 21% / IVA</th>
                      <th className="p-3.5 text-right">Total</th>
                      <th className="p-3.5 text-center">Acciones Legales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {ticketsJerarquicos.map((t: any) => {
                      const d = obtenerDesgloseTicketSeguro(t);
                      const esHija = Boolean(t.esRectificativaHija);

                      return (
                        <tr
                          key={t.id}
                          className={`transition-colors ${
                            esHija
                              ? 'bg-rose-950/20 border-l-4 border-l-rose-500/80 hover:bg-rose-950/30'
                              : t.serie === 'F'
                              ? 'bg-indigo-950/15 hover:bg-indigo-950/25'
                              : 'hover:bg-slate-900/40'
                          }`}
                        >
                          <td className="p-3.5 font-black text-white">
                            {esHija ? (
                              <div className="flex items-start gap-2 pl-3">
                                <CornerDownRight className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-mono text-rose-300 font-black">{t.numero_completo}</span>
                                  <span className="block text-[10px] text-rose-400 font-bold">
                                    ↳ Rectifica a {t.ticket_origen_numero || t.padreDocumento?.numero_completo}
                                  </span>
                                  {t.hash_actual && (
                                    <span
                                      title={`VeriFactu SHA-256: ${t.hash_actual}`}
                                      className="block text-[9px] font-mono text-rose-300/60"
                                    >
                                      🔗 {String(t.hash_actual).slice(0, 10)}...
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <span className="font-mono text-white font-black">{t.numero_completo}</span>
                                {t.serie === 'F' && t.ticket_origen_numero && (
                                  <span className="block text-[10px] text-indigo-400 font-bold">
                                    📄 Generada desde Ticket #{t.ticket_origen_numero}
                                  </span>
                                )}
                                {t.serie === 'T' && (t.factura_asociada_numero || ticketsHistorico.find(x => x.serie === 'F' && (x.ticket_origen_id === t.id || x.ticket_origen_numero === t.numero_completo))) && (
                                  <span className="block text-[10px] text-cyan-400 font-bold">
                                    🏢 Factura asociada #{t.factura_asociada_numero || ticketsHistorico.find(x => x.serie === 'F' && (x.ticket_origen_id === t.id || x.ticket_origen_numero === t.numero_completo))?.numero_completo}
                                  </span>
                                )}
                                {t.hash_actual && (
                                  <span
                                    title={`VeriFactu SHA-256: ${t.hash_actual}`}
                                    className="block text-[9px] font-mono text-indigo-400"
                                  >
                                    🔗 {String(t.hash_actual).slice(0, 10)}...
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded-md font-black text-[10px] border ${
                                t.serie === 'R'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                  : t.serie === 'F'
                                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {t.tipo_factura || (t.serie === 'R' ? 'R4' : t.serie === 'F' ? 'F1' : 'F2')} · {t.tipo_documento}
                            </span>
                          </td>
                          <td className="p-3.5 text-slate-300">
                            <span>{new Date(t.fecha_expedicion).toLocaleString('es-ES')}</span>
                            {t.motivo_rectificacion && (
                              <span className="block text-[10px] text-rose-300/80 italic truncate max-w-xs" title={t.motivo_rectificacion}>
                                Motivo: {t.motivo_rectificacion}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <span className="font-bold text-white">Mesa {t.mesa}</span>
                            {(t.cliente_nombre_razon || t.cliente_nombre) && (
                              <span className="block text-[10px] text-indigo-300 font-semibold">
                                {t.cliente_nombre_razon || t.cliente_nombre} {t.cliente_nif ? `(${t.cliente_nif})` : ''}
                              </span>
                            )}
                            {busquedaArticuloTicket.trim() !== '' && Array.isArray(t.lineas) && (
                              <div className="mt-1.5 space-y-1">
                                {t.lineas
                                  .filter((l: any) =>
                                    String(l?.nombre || '')
                                      .toLowerCase()
                                      .includes(busquedaArticuloTicket.trim().toLowerCase())
                                  )
                                  .map((l: any, lIdx: number) => (
                                    <span
                                      key={lIdx}
                                      className="inline-block mr-1.5 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-200 text-[10px] font-bold"
                                    >
                                      {l.cantidad}x {l.nombre} ({Number(l.subtotal_linea || 0).toFixed(2)} €)
                                    </span>
                                  ))}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 uppercase font-bold text-slate-300">{t.metodo_pago}</td>
                          <td className="p-3.5 text-right text-emerald-300 font-mono text-[11px]">
                            {d.base_imponible_10.toFixed(2)}€ / {d.iva_10.toFixed(2)}€
                          </td>
                          <td className="p-3.5 text-right text-amber-300 font-mono text-[11px]">
                            {d.base_imponible_21.toFixed(2)}€ / {d.iva_21.toFixed(2)}€
                          </td>
                          <td
                            className={`p-3.5 text-right font-black text-sm font-mono ${
                              Number(t.total_final) < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {Number(t.total_final).toFixed(2)}€
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => imprimirDocumentoFiscalHTML(t, configFiscal)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] transition-colors cursor-pointer"
                                title="Reimprimir Ticket / Factura"
                              >
                                🖨️ Copia
                              </button>
                              {t.serie === 'T' && (
                                (t.factura_asociada_numero || ticketsHistorico.find(x => x.serie === 'F' && (x.ticket_origen_id === t.id || x.ticket_origen_numero === t.numero_completo))) ? (
                                  <span className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-400 font-bold text-[11px] border border-white/10" title="Factura nominativa ya emitida para este ticket">
                                    ✓ Facturada
                                  </span>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setModalFacturaNominativa({
                                        factura: t,
                                        razonSocial: '',
                                        nifCif: '',
                                        direccion: '',
                                        email: '',
                                        procesando: false
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border border-indigo-500/30 font-bold text-[11px] transition-colors cursor-pointer"
                                    title="Canjear por Factura Nominativa con NIF"
                                  >
                                    🏢 Nominativa
                                  </button>
                                )
                              )}
                              {(t.serie === 'T' || t.serie === 'F') && (
                                t.estado_fiscal === 'RECTIFICADO' ? (
                                  <span
                                    className="px-2 py-1.5 rounded-lg bg-rose-950/50 text-rose-300/70 border border-rose-500/20 font-bold text-[11px]"
                                    title="Este documento ya fue rectificado"
                                  >
                                    ✓ Rectificado
                                  </span>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setModalRectificativa({
                                        factura: t,
                                        motivo: '',
                                        procesando: false
                                      })
                                    }
                                    disabled={t.estado_fiscal === 'RECTIFICADO' || t.estado_fiscal === 'CANJEADO_FACTURA'}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 disabled:opacity-40 disabled:cursor-not-allowed text-rose-300 border border-rose-500/30 font-bold text-[11px] transition-colors cursor-pointer"
                                    title={
                                      t.estado_fiscal === 'CANJEADO_FACTURA'
                                        ? 'Ticket canjeado a factura nominativa: rectifica la factura F asociada'
                                        : t.serie === 'F'
                                        ? 'Emitir Factura Rectificativa de esta Factura Nominativa'
                                        : 'Emitir Factura Rectificativa (Devolución legal)'
                                    }
                                  >
                                    ↩️ Rectificar
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RESUMEN DE VENTAS POR CATEGORÍA Y ARTÍCULO */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wide flex flex-wrap items-center gap-2">
                    <span>📊 Ventas por Categoría y Artículo</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold normal-case">
                      {etiquetaFiltrosVentasActivos}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Agrupado por categoría con desglose de unidades vendidas e importe facturado.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono font-black">
                  <span className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-700 text-slate-200">
                    {resumenVentasTickets.totalUnidades} uds
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    {resumenVentasTickets.totalImporte.toFixed(2)} €
                  </span>
                </div>
              </div>

              <FiltroFechaVentasBar {...filtroFechaBarProps} compacto />

              {resumenVentasTickets.porCategoria.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No hay líneas de venta para los filtros seleccionados.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {resumenVentasTickets.porCategoria.map((cat) => (
                    <div
                      key={cat.categoria}
                      className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                        <span className="font-black text-xs uppercase text-amber-400">{cat.categoria}</span>
                        <div className="flex items-center gap-2 font-mono text-xs font-black">
                          <span className="text-slate-300">{cat.unidades} uds</span>
                          <span className="text-emerald-400">{cat.importe.toFixed(2)} €</span>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {cat.articulos.map((art) => (
                          <div
                            key={art.nombre}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-white/[0.02]"
                          >
                            <span className="text-slate-200 font-medium break-words pr-2">{art.nombre}</span>
                            <div className="flex items-center gap-3 font-mono shrink-0">
                              <span className="text-slate-400">{art.unidades}x</span>
                              <span className="text-white font-bold">{art.importe.toFixed(2)} €</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ================= PESTAÑA 3: ARTÍCULOS, ESCANDALLOS Y MENÚ DIARIO SEMANAL ================= */}
        {tabActiva === 'articulos' && (
          <div className="space-y-5">
            {/* SUBPESTAÑAS Y BOTÓN NUEVO ARTÍCULO */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0f172a] border border-slate-800 rounded-3xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubtabArticulos('catalogo')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    subtabArticulos === 'catalogo'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  📦 Catálogo de Artículos ({articulosMaestro.filter((a) => a.activo !== false).length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubtabArticulos('menu_semanal')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    subtabArticulos === 'menu_semanal'
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  🍽️ Menú Diario Semanal (L-V)
                </button>
                <button
                  type="button"
                  onClick={() => setSubtabArticulos('escandallos')}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    subtabArticulos === 'escandallos'
                      ? 'bg-emerald-500 text-slate-950 shadow-md'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  🧮 Calculadora de Escandallos
                </button>
              </div>

              {subtabArticulos === 'catalogo' && (
                <button
                  type="button"
                  onClick={abrirModalNuevoArticulo}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>+ Nuevo Artículo</span>
                </button>
              )}
            </div>

            {subtabArticulos === 'menu_semanal' ? (
              <MenuDiarioSemanalPanel
                notificar={notificar}
                onSyncCompletada={cargarArticulosYCategorias}
              />
            ) : subtabArticulos === 'escandallos' ? (
              <CalculadoraEscandallos />
            ) : (
              /* LISTADO Y GESTIÓN DE CATEGORÍAS Y ARTÍCULOS A ANCHO COMPLETO */
              <div className="space-y-4">
              {/* GESTIÓN DE CATEGORÍAS + IMPORTAR CSV */}
              <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase text-slate-400">Categorías TPV e Importación CSV</h4>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={descargarPlantillaCSV}
                      className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-xl font-bold"
                    >
                      📄 Plantilla CSV
                    </button>
                    <label className="text-[11px] bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-xl font-bold cursor-pointer">
                      {isImportingCSV ? 'Importando...' : '📤 Importar CSV'}
                      <input type="file" accept=".csv" onChange={manejarImportacionCSV} className="hidden" disabled={isImportingCSV} />
                    </label>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nueva categoría (ej. Bollería, Cervezas...)"
                    value={nuevaCategoriaInput}
                    onChange={(e) => setNuevaCategoriaInput(e.target.value)}
                    disabled={creandoCategoria}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={crearNuevaCategoria}
                    disabled={creandoCategoria}
                    className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 rounded-xl font-black text-xs"
                  >
                    {creandoCategoria ? '...' : '+ Añadir'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {categorias.map((c) => (
                    <span
                      key={c}
                      className="inline-flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full text-xs font-bold text-slate-300"
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() => borrarCategoria(c)}
                        className="text-rose-400 hover:text-rose-300 font-black"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* TABLA DE ARTÍCULOS */}
              <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    placeholder="🔍 Buscar artículo por nombre o categoría..."
                    value={busquedaArticulo}
                    onChange={(e) => setBusquedaArticulo(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold text-white"
                  />
                  <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1 shrink-0">
                    {(
                      [
                        {
                          id: 'activos',
                          label: `Activos (${articulosMaestro.filter((a) => a.activo !== false).length})`
                        },
                        {
                          id: 'inactivos',
                          label: `Inactivos (${articulosMaestro.filter((a) => a.activo === false).length})`
                        },
                        { id: 'todos', label: `Todos (${articulosMaestro.length})` }
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFiltroEstadoArticulo(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          filtroEstadoArticulo === f.id
                            ? f.id === 'inactivos'
                              ? 'bg-rose-600/30 text-rose-200 border border-rose-500/40'
                              : 'bg-indigo-600 text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                        <th className="p-3">Artículo</th>
                        <th className="p-3">Categoría / Destino</th>
                        <th className="p-3 text-center">IVA</th>
                        <th className="p-3 text-right">PVP / Coste</th>
                        <th className="p-3 text-right">Stock</th>
                        <th className="p-3 text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(() => {
                        const filtrados = articulosMaestro.filter((a) => {
                          const esActivo = a.activo !== false;
                          if (filtroEstadoArticulo === 'activos' && !esActivo) return false;
                          if (filtroEstadoArticulo === 'inactivos' && esActivo) return false;
                          return (
                            a.nombre.toLowerCase().includes(busquedaArticulo.toLowerCase()) ||
                            (a.categoria || '').toLowerCase().includes(busquedaArticulo.toLowerCase())
                          );
                        });
                        if (filtrados.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className="p-6 text-center text-slate-400">
                                {filtroEstadoArticulo === 'inactivos'
                                  ? 'No hay artículos inactivos.'
                                  : 'No se encontraron artículos con ese filtro.'}
                              </td>
                            </tr>
                          );
                        }
                        return filtrados.map((art) => {
                          const ivaArt = Number(art.porcentaje_iva ?? art.tipo_iva ?? 10) === 21 ? 21 : 10;
                          const esInactivo = art.activo === false;
                          const ingInactivos = articulosConIngredienteInactivo[art.id] || [];
                          return (
                            <tr
                              key={art.id}
                              className={`hover:bg-slate-900/40 ${esInactivo ? 'opacity-70 bg-slate-950/30' : ''}`}
                            >
                              <td className="p-3 font-black text-white">
                                <span>{art.nombre}</span>
                                {esInactivo && (
                                  <span className="ml-2 text-[9px] font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded">
                                    Inactivo
                                  </span>
                                )}
                                {!art.vendible_tpv && (
                                  <span className="ml-2 text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                                    Materia Prima
                                  </span>
                                )}
                                {ingInactivos.length > 0 && (
                                  <span
                                    title={`Contiene ingrediente(s) inactivo(s) en su escandallo: ${ingInactivos.join(', ')}`}
                                    className="ml-2 text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded"
                                  >
                                    ⚠️ Ingrediente inactivo
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-slate-300">
                                {art.categoria} ·{' '}
                                <span className="uppercase text-[10px] font-bold text-indigo-400">
                                  {art.destino || 'barra'}
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded font-black text-[10px] ${
                                    ivaArt === 21
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                >
                                  {ivaArt}%
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <span className="font-black text-emerald-400">
                                  {Number(art.precio_venta || 0).toFixed(2)}€
                                </span>
                                <span className="block text-[10px] text-slate-400">
                                  Coste: {Number(art.coste_unitario || 0).toFixed(2)}€
                                </span>
                              </td>
                              <td className="p-3 text-right font-bold">
                                {art.controla_stock ? (
                                  <span
                                    className={
                                      Number(art.stock_actual) <= Number(art.stock_minimo)
                                        ? 'text-rose-400 font-black'
                                        : 'text-white'
                                    }
                                  >
                                    {Number(art.stock_actual || 0).toFixed(2)} {art.unidad_medida}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Libre</span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  {esInactivo && (
                                    <button
                                      type="button"
                                      disabled={reactivandoArticuloId === art.id}
                                      onClick={() => reactivarArticuloRapido(art)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                                    >
                                      {reactivandoArticuloId === art.id ? '...' : '♻️ Reactivar'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => seleccionarArticuloParaEditar(art)}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 font-bold text-[11px] cursor-pointer"
                                  >
                                    ✏️ Editar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            )}

            {/* MODAL AMPLIO (max-w-3xl) CREAR / EDITAR ARTÍCULO */}
            {modalArticuloOpen && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
                onClick={limpiarFormularioArticulo}
              >
                <form
                  onSubmit={guardarYSincronizarArticulo}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-4 max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl my-auto"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-lg font-black text-white flex items-center gap-2">
                      <span>{editandoArticuloId ? '✏️ Editando Artículo' : '➕ Nuevo Artículo / Receta'}</span>
                      {!artActivo && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          INACTIVO
                        </span>
                      )}
                    </h3>
                    <button
                      type="button"
                      onClick={limpiarFormularioArticulo}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-black uppercase text-slate-400">Nombre del Artículo *</label>
                      <input
                        type="text"
                        required
                        value={artNombre}
                        onChange={(e) => setArtNombre(e.target.value)}
                        placeholder="Ej: Hamburguesa Nexus / Café con Leche"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Categoría</label>
                      <select
                        value={artCategoria}
                        onChange={(e) => {
                          const nuevaCat = e.target.value;
                          setArtCategoria(nuevaCat);
                          if (esCategoriaCocinaPorNombre(nuevaCat, artNombre)) {
                            setArtDestino('cocina');
                          }
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white mt-1"
                      >
                        {categorias.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        Monitor de Destino
                        {esCategoriaMenuCocina(artCategoria, artNombre) && (
                          <span className="ml-1.5 text-[9px] text-amber-400">(KDS obligatorio)</span>
                        )}
                      </label>
                      <select
                        value={esCategoriaMenuCocina(artCategoria, artNombre) ? 'cocina' : artDestino}
                        disabled={esCategoriaMenuCocina(artCategoria, artNombre)}
                        onChange={(e) => setArtDestino(e.target.value as 'barra' | 'cocina')}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white mt-1 disabled:opacity-75"
                      >
                        <option value="barra">🍹 Monitor de Barra</option>
                        <option value="cocina">🍳 Monitor de Cocina (KDS)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Precio Venta PVP (€)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={artPrecioVenta}
                        onChange={(e) => setArtPrecioVenta(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-black text-emerald-400 mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Coste Unitario (€)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={artCosteUnitario}
                        disabled={artEsCompuesto}
                        onChange={(e) => setArtCosteUnitario(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-amber-300 mt-1 disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Tipo de IVA Aplicable</label>
                      <select
                        value={artTipoIva}
                        onChange={(e) => setArtTipoIva(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white mt-1"
                      >
                        <option value="10">10% (Hostelería / Comida y Bebida)</option>
                        <option value="21">21% (Cartas TCG / Merchandising)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Unidad de Medida Base</label>
                      <select
                        value={artUnidadMedida}
                        onChange={(e) => setArtUnidadMedida(e.target.value as UnidadMedida)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white mt-1"
                      >
                        <option value="ud">Unidades (ud)</option>
                        <option value="kg">Kilogramos (kg)</option>
                        <option value="g">Gramos (g)</option>
                        <option value="l">Litros (l)</option>
                        <option value="ml">Mililitros (ml)</option>
                        <option value="cl">Centilitros (cl)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Stock Actual</label>
                      <input
                        type="number"
                        step="0.01"
                        value={artStockInicial}
                        onChange={(e) => setArtStockInicial(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">Alerta Stock Mínimo</label>
                      <input
                        type="number"
                        step="0.01"
                        value={artStockMinimo}
                        onChange={(e) => setArtStockMinimo(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-rose-300 mt-1"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-black uppercase text-slate-400">Imagen (URL o Subir)</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={manejarSubidaImagen}
                        className="w-full text-[10px] text-slate-400 mt-1"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-800 text-xs font-bold">
                    <label
                      className={`flex items-center gap-2 cursor-pointer px-2.5 py-1 rounded-lg border transition-colors ${
                        artActivo
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={artActivo}
                        onChange={(e) => {
                          const siguiente = e.target.checked;
                          setArtActivo(siguiente);
                          if (!siguiente) {
                            setArtVendibleTpv(false);
                          }
                        }}
                      />
                      <span>Artículo activo</span>
                      {!artActivo && (
                        <span className="text-[9px] font-black uppercase bg-rose-500/30 text-rose-200 px-1.5 py-0.5 rounded">
                          INACTIVO
                        </span>
                      )}
                    </label>
                    <label
                      className={`flex items-center gap-2 ${
                        artActivo ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                      }`}
                      title={!artActivo ? 'Reactiva el artículo para mostrarlo en la Carta TPV' : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={artActivo ? artVendibleTpv : false}
                        disabled={!artActivo}
                        onChange={(e) => setArtVendibleTpv(e.target.checked)}
                      />
                      <span>Visible en Carta TPV</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={artControlaStock}
                        onChange={(e) => setArtControlaStock(e.target.checked)}
                      />
                      <span>Controlar Stock</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-amber-300">
                      <input
                        type="checkbox"
                        checked={artEsCompuesto}
                        onChange={(e) => setArtEsCompuesto(e.target.checked)}
                      />
                      <span>🧪 Tiene Escandallo (Receta)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-indigo-300">
                      <input
                        type="checkbox"
                        checked={artEsCombo}
                        onChange={(e) => setArtEsCombo(e.target.checked)}
                      />
                      <span>🍱 Es Menú / Combo Guiado</span>
                    </label>
                  </div>

                  {/* CONSTRUCTOR DE ESCANDALLO CON CONVERSIÓN DE UNIDADES */}
                  {artEsCompuesto && (
                    <div className="bg-slate-950/90 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                      <h4 className="text-xs font-black uppercase text-amber-400">
                        🧪 Escandallo / Ingredientes por Unidad Vendida
                      </h4>
                      <div className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-5">
                          <label className="text-[9px] font-bold text-slate-400">Ingrediente</label>
                          <select
                            value={ingredienteSelId}
                            onChange={(e) => setIngredienteSelId(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                          >
                            <option value="">Elegir ingrediente...</option>
                            {articulosMaestro
                              .filter((a) => a.id !== editandoArticuloId && a.activo !== false)
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nombre} ({a.coste_unitario}€/{a.unidad_medida})
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="col-span-3">
                          <label className="text-[9px] font-bold text-slate-400">Cant.</label>
                          <input
                            type="number"
                            step="0.01"
                            value={ingredienteCantidad}
                            onChange={(e) => setIngredienteCantidad(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="text-[9px] font-bold text-slate-400">Unidad</label>
                          <select
                            value={ingredienteUnidadUso}
                            onChange={(e) => setIngredienteUnidadUso(e.target.value as UnidadMedida)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                          >
                            <option value="ud">ud</option>
                            <option value="g">g</option>
                            <option value="kg">kg</option>
                            <option value="ml">ml</option>
                            <option value="cl">cl</option>
                            <option value="l">l</option>
                          </select>
                        </div>
                        <div className="col-span-2">
                          <button
                            type="button"
                            onClick={agregarIngredienteAEscandallo}
                            className="w-full bg-amber-600 hover:bg-amber-500 text-white font-black py-2 rounded-lg text-xs"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {lineasEscandallo.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          {lineasEscandallo.some(
                            (l) =>
                              l.ingrediente_activo === false ||
                              articulosMaestro.find((a) => a.id === l.ingrediente_id)?.activo === false
                          ) && (
                            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-xl px-3 py-2 text-[11px] font-bold">
                              ⚠️ Este escandallo incluye ingredientes marcados como inactivos. Se conserva su coste histórico para no romper el cálculo.
                            </div>
                          )}
                          {lineasEscandallo.map((l, idx) => {
                            const ingInactivo =
                              l.ingrediente_activo === false ||
                              articulosMaestro.find((a) => a.id === l.ingrediente_id)?.activo === false;
                            return (
                              <div
                                key={idx}
                                className={`flex justify-between items-center px-3 py-2 rounded-lg text-xs ${
                                  ingInactivo
                                    ? 'bg-amber-500/10 border border-amber-500/30'
                                    : 'bg-slate-900'
                                }`}
                              >
                                <span className="flex items-center gap-2 flex-wrap">
                                  <strong>{l.nombre_ingrediente}</strong> · {l.cantidad} {l.unidad_uso}
                                  {ingInactivo && (
                                    <span className="text-[9px] font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded">
                                      Ingrediente inactivo
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-amber-300 font-bold">{l.coste_calculado.toFixed(3)}€</span>
                                  <button
                                    type="button"
                                    onClick={() => eliminarLineaEscandallo(idx)}
                                    className="text-rose-400 font-black"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* CONSTRUCTOR DE PASOS COMBO */}
                  {artEsCombo && (
                    <div className="bg-slate-950/90 border border-indigo-500/30 rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black uppercase text-indigo-400">🍱 Pasos del Combo</h4>
                        <button
                          type="button"
                          onClick={agregarPasoCombo}
                          className="text-[10px] bg-indigo-600 px-2.5 py-1 rounded-lg font-black"
                        >
                          + Añadir Paso
                        </button>
                      </div>
                      {pasosCombo.map((paso, idxP) => (
                        <div key={idxP} className="bg-slate-900 p-3 rounded-xl space-y-2 border border-slate-800">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={paso.titulo}
                              onChange={(e) => actualizarTituloPaso(idxP, e.target.value)}
                              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => agregarOpcionAPaso(idxP)}
                              className="text-[10px] bg-emerald-600/30 text-emerald-300 px-2 py-1 rounded-lg font-bold"
                            >
                              + Opción
                            </button>
                            <button
                              type="button"
                              onClick={() => eliminarPasoCombo(idxP)}
                              className="text-rose-400 text-xs px-1"
                            >
                              🗑️
                            </button>
                          </div>
                          {paso.opciones.map((op, idxO) => (
                            <div key={idxO} className="flex gap-2 items-center pl-2">
                              <input
                                type="text"
                                value={op.nombre}
                                onChange={(e) => actualizarOpcion(idxP, idxO, 'nombre', e.target.value)}
                                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs"
                              />
                              <select
                                value={op.destino}
                                onChange={(e) => actualizarOpcion(idxP, idxO, 'destino', e.target.value)}
                                className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[10px]"
                              >
                                <option value="barra">Barra</option>
                                <option value="cocina">Cocina</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => eliminarOpcionDePaso(idxP, idxO)}
                                className="text-rose-400 text-xs"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  <SelectorAlergenosChips
                    alergenos={artAlergenos}
                    trazas={artTrazas}
                    onChangeAlergenos={setArtAlergenos}
                    onChangeTrazas={setArtTrazas}
                  />

                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={limpiarFormularioArticulo}
                      className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs uppercase cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoArticulo}
                      className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black shadow-lg text-xs uppercase tracking-wider transition-all cursor-pointer"
                    >
                      {guardandoArticulo
                        ? 'Guardando...'
                        : editandoArticuloId
                        ? '💾 Guardar Cambios y Sincronizar'
                        : '➕ Crear Artículo en Maestro y Carta'}
                    </button>
                  </div>
                </form>
              </div>
            )}

          </div>
        )}

        {/* ================= PESTAÑA 4: INVENTARIO, COMPRAS Y MERMAS ================= */}
        {tabActiva === 'inventario' && (
          <div className="space-y-6">
            {/* RECEPCIÓN DE MERCANCÍA / COMPRAS CON AUTOCOMPLETADO DE PROVEEDORES */}
            <form
              onSubmit={registrarCompraMercancia}
              className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="text-[10px] font-black uppercase text-slate-400">
                  📦 Entrada de Compra (Artículo)
                </label>
                <select
                  value={compraArticuloId}
                  onChange={(e) => setCompraArticuloId(e.target.value)}
                  disabled={registrandoCompra}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                >
                  <option value="">Seleccionar artículo...</option>
                  {articulosMaestro
                    .filter((a) => a.activo !== false)
                    .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre} (Stock: {Number(a.stock_actual ?? 0).toFixed(2)} {a.unidad_medida || 'ud'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Cantidad Recibida</label>
                <input
                  type="number"
                  step="0.01"
                  value={compraCantidad}
                  onChange={(e) => setCompraCantidad(e.target.value)}
                  placeholder="Ej: 24"
                  disabled={registrandoCompra}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Nuevo Coste Unit. (€)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={compraCosteUnitario}
                  onChange={(e) => setCompraCosteUnitario(e.target.value)}
                  placeholder="Opcional"
                  disabled={registrandoCompra}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-amber-300 mt-1"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Proveedor</label>
                <input
                  type="text"
                  list="lista-proveedores-sugeridos"
                  value={compraProveedor}
                  onChange={(e) => setCompraProveedor(e.target.value)}
                  placeholder="Escribe o elige proveedor..."
                  disabled={registrandoCompra}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                />
                <datalist id="lista-proveedores-sugeridos">
                  {proveedoresSugeridos.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <button
                type="submit"
                disabled={registrandoCompra}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black py-2.5 px-4 rounded-xl text-xs uppercase shadow-lg"
              >
                {registrandoCompra ? 'Guardando...' : '+ Sumar Stock'}
              </button>
            </form>

            {/* CONTROL RÁPIDO DE MERMAS Y RECUENTO FÍSICO */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="text-base font-black text-white">Control de Stock, Mermas y Recuento Físico</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSoloAlertasStock((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs border transition-all ${
                      soloAlertasStock
                        ? 'bg-rose-600/20 text-rose-300 border-rose-500/40'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                    }`}
                  >
                    ⚠️ Solo alertas ({metricasResumen.alertasStock.length})
                  </button>
                  <button
                    type="button"
                    disabled={refrescandoStock}
                    onClick={refrescarStockInventario}
                    className="bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 px-3 py-1.5 rounded-xl font-bold text-xs"
                  >
                    {refrescandoStock ? '⏳ Actualizando...' : '🔄 Refrescar Stock'}
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                      <th className="p-3">Artículo</th>
                      <th className="p-3 text-right">Stock Actual</th>
                      <th className="p-3 text-right">Mínimo</th>
                      <th className="p-3 text-center">Acciones de Inventario</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(() => {
                      const activosInventario = articulosMaestro.filter((a) => a.activo !== false);
                      const filasStock = soloAlertasStock
                        ? activosInventario.filter((a) => {
                            const s = Number(a.stock_actual ?? 0);
                            const m = Number(a.stock_minimo ?? 0);
                            return s < 0 || s <= m;
                          })
                        : activosInventario;
                      if (filasStock.length === 0) {
                        return (
                          <tr>
                            <td colSpan={4} className="p-6 text-center text-slate-400">
                              {soloAlertasStock
                                ? 'No hay artículos con alerta de stock bajo.'
                                : 'No hay artículos activos registrados en articulos_cafeteria.'}
                            </td>
                          </tr>
                        );
                      }
                      return filasStock.map((art) => {
                        const s = Number(art.stock_actual ?? 0);
                        const m = Number(art.stock_minimo ?? 0);
                        const enAlerta = s < 0 || s <= m;
                        return (
                          <tr key={art.id} className="hover:bg-slate-900/40">
                            <td className="p-3 font-bold text-white">{art.nombre}</td>
                            <td
                              className={`p-3 text-right font-black ${
                                enAlerta ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {s.toFixed(2)} {art.unidad_medida || 'ud'}
                            </td>
                            <td className="p-3 text-right text-slate-400">
                              {m.toFixed(2)} {art.unidad_medida || 'ud'}
                            </td>
                            <td className="p-3 text-center">
                              <div className="flex justify-center gap-2">
                                <button
                                  onClick={() =>
                                    setModalAjusteStock({
                                      articulo: art,
                                      tipo: 'MERMA',
                                      cantidad: '1',
                                      motivo: 'Rotura / Caducidad',
                                      procesando: false
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-300 border border-rose-500/30 font-bold text-[11px]"
                                >
                                  🗑️ Registrar Merma
                                </button>
                                <button
                                  onClick={() =>
                                    setModalAjusteStock({
                                      articulo: art,
                                      tipo: 'RECUENTO_FISICO',
                                      cantidad: String(art.stock_actual ?? 0),
                                      motivo: 'Arqueo de inventario físico',
                                      procesando: false
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-600/20 text-amber-300 border border-amber-500/30 font-bold text-[11px]"
                                >
                                  📋 Recuento Físico
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RESUMEN DE VENTAS POR CATEGORÍA Y ARTÍCULO */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wide flex flex-wrap items-center gap-2">
                    <span>📊 Ventas por Categoría y Artículo</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold normal-case">
                      {etiquetaFiltrosVentasActivos}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Agrupado por categoría con desglose de unidades vendidas e importe facturado.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono font-black">
                  <span className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-700 text-slate-200">
                    {resumenVentasTickets.totalUnidades} uds
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    {resumenVentasTickets.totalImporte.toFixed(2)} €
                  </span>
                </div>
              </div>

              <FiltroFechaVentasBar {...filtroFechaBarProps} compacto />

              {resumenVentasTickets.porCategoria.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No hay líneas de venta para los filtros seleccionados.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {resumenVentasTickets.porCategoria.map((cat) => (
                    <div
                      key={cat.categoria}
                      className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                        <span className="font-black text-xs uppercase text-amber-400">{cat.categoria}</span>
                        <div className="flex items-center gap-2 font-mono text-xs font-black">
                          <span className="text-slate-300">{cat.unidades} uds</span>
                          <span className="text-emerald-400">{cat.importe.toFixed(2)} €</span>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {cat.articulos.map((art) => (
                          <div
                            key={art.nombre}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-white/[0.02]"
                          >
                            <span className="text-slate-200 font-medium break-words pr-2">{art.nombre}</span>
                            <div className="flex items-center gap-3 font-mono shrink-0">
                              <span className="text-slate-400">{art.unidades}x</span>
                              <span className="text-white font-bold">{art.importe.toFixed(2)} €</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* KARDEX / HISTORIAL DE MOVIMIENTOS DE STOCK */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-black text-white">Kardex · Historial de Movimientos de Stock</h3>
                <div className="flex gap-2">
                  <button
                    disabled={pageMovimientos === 0}
                    onClick={() => cargarMovimientosInventario(pageMovimientos - 1)}
                    className="px-3 py-1 bg-slate-800 rounded-lg text-xs disabled:opacity-40"
                  >
                    ◀ Anterior
                  </button>
                  <button
                    disabled={!hayMasMovimientos}
                    onClick={() => cargarMovimientosInventario(pageMovimientos + 1)}
                    className="px-3 py-1 bg-slate-800 rounded-lg text-xs disabled:opacity-40"
                  >
                    Siguiente ▶
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                      <th className="p-3">Fecha</th>
                      <th className="p-3">Artículo</th>
                      <th className="p-3">Tipo</th>
                      <th className="p-3 text-right">Cantidad</th>
                      <th className="p-3">Usuario / Proveedor</th>
                      <th className="p-3">Observaciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {movimientosStock.map((m) => {
                      const artRel = m.articulos_cafeteria || articulosMaestro.find((a) => a.id === m.articulo_id);
                      return (
                        <tr key={m.id}>
                          <td className="p-3 text-slate-400">{new Date(m.created_at).toLocaleString('es-ES')}</td>
                          <td className="p-3 font-bold text-white">{artRel?.nombre || 'Artículo'}</td>
                          <td className="p-3 font-black text-indigo-300">{m.tipo_movimiento}</td>
                          <td
                            className={`p-3 text-right font-black ${
                              Number(m.cantidad) < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {Number(m.cantidad) > 0 ? `+${m.cantidad}` : m.cantidad}{' '}
                            {artRel?.unidad_medida || ''}
                          </td>
                          <td className="p-3 text-slate-300">
                            {m.usuario_nombre} {m.proveedor ? `· 🚚 ${m.proveedor}` : ''}
                          </td>
                          <td className="p-3 text-slate-400">{m.observaciones}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RESUMEN DE VENTAS POR CATEGORÍA Y ARTÍCULO */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wide flex flex-wrap items-center gap-2">
                    <span>📊 Ventas por Categoría y Artículo</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold normal-case">
                      {etiquetaFiltrosVentasActivos}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Agrupado por categoría con desglose de unidades vendidas e importe facturado.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono font-black">
                  <span className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-700 text-slate-200">
                    {resumenVentasTickets.totalUnidades} uds
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    {resumenVentasTickets.totalImporte.toFixed(2)} €
                  </span>
                </div>
              </div>

              <FiltroFechaVentasBar {...filtroFechaBarProps} compacto />

              {resumenVentasTickets.porCategoria.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No hay líneas de venta para los filtros seleccionados.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {resumenVentasTickets.porCategoria.map((cat) => (
                    <div
                      key={cat.categoria}
                      className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                        <span className="font-black text-xs uppercase text-amber-400">{cat.categoria}</span>
                        <div className="flex items-center gap-2 font-mono text-xs font-black">
                          <span className="text-slate-300">{cat.unidades} uds</span>
                          <span className="text-emerald-400">{cat.importe.toFixed(2)} €</span>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {cat.articulos.map((art) => (
                          <div
                            key={art.nombre}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-white/[0.02]"
                          >
                            <span className="text-slate-200 font-medium break-words pr-2">{art.nombre}</span>
                            <div className="flex items-center gap-3 font-mono shrink-0">
                              <span className="text-slate-400">{art.unidades}x</span>
                              <span className="text-white font-bold">{art.importe.toFixed(2)} €</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ================= PESTAÑA: INGRESOS Y GASTOS GENERALES ================= */}
        {tabActiva === 'gastos' && (
          <div className="space-y-6 animate-fade-in">
            {/* CABECERA, FILTRO DE PERIODO Y EXPORTACIÓN POR RANGO / TRIMESTRES */}
            <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                    <span>💶 Ingresos y Gastos Generales</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Control económico, previsión trimestral de IVA (4 decimales) y exportación para gestoría
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setMesGastos('TODOS')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                        mesGastos === 'TODOS'
                          ? 'bg-cyan-500 text-slate-950 shadow'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      Todo el histórico
                    </button>
                    <button
                      type="button"
                      onClick={() => setMesGastos(mesSeleccionadoMov)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                        mesGastos !== 'TODOS'
                          ? 'bg-indigo-600 text-white shadow'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Por mes</span>
                    </button>
                    {mesGastos !== 'TODOS' && (
                      <div className="flex items-center px-2 border-l border-slate-700">
                        <input
                          type="month"
                          value={mesSeleccionadoMov}
                          min="2020-01"
                          max="2100-12"
                          onChange={(e) => {
                            if (e.target.value) {
                              setMesSeleccionadoMov(e.target.value);
                              setMesGastos(e.target.value);
                            }
                          }}
                          className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                          title="Seleccionar mes concreto"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={sincronizarCierresCaja}
                    disabled={sincronizandoCierres}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                    title="Importar cierres diarios del TPV (Z) como ingresos sin duplicados"
                  >
                    <RefreshCw className={`h-4 w-4 ${sincronizandoCierres ? 'animate-spin' : ''}`} />
                    <span>{sincronizandoCierres ? 'Importando...' : 'Sincronizar Cierres TPV'}</span>
                  </button>
                </div>
              </div>

              {/* BARRA DE RANGO DE FECHAS Y ATAJOS TRIMESTRALES PARA EXPORTACIÓN */}
              <div className="pt-3 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Rango Exportación:
                  </span>
                  <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1">
                    <span className="text-[10px] font-bold text-slate-400">Desde</span>
                    <input
                      type="date"
                      value={fechaDesdeExport}
                      min="2020-01-01"
                      max="2100-12-31"
                      onChange={(e) => setFechaDesdeExport(e.target.value)}
                      className="bg-transparent text-xs font-mono font-bold text-white outline-none cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1">
                    <span className="text-[10px] font-bold text-slate-400">Hasta</span>
                    <input
                      type="date"
                      value={fechaHastaExport}
                      min="2020-01-01"
                      max="2100-12-31"
                      onChange={(e) => setFechaHastaExport(e.target.value)}
                      className="bg-transparent text-xs font-mono font-bold text-white outline-none cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 p-1 rounded-xl">
                    <input
                      type="number"
                      min={2020}
                      max={2100}
                      value={anioTrimestreExport}
                      onChange={(e) => {
                        const y = Number(e.target.value) || new Date().getFullYear();
                        setAnioTrimestreExport(y);
                      }}
                      className="w-16 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs font-mono font-bold text-cyan-300 text-center outline-none"
                      title="Año para los atajos trimestrales"
                    />
                    {([1, 2, 3, 4] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => aplicarTrimestreExport(t)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white transition-all cursor-pointer"
                        title={`Seleccionar ${t}T ${anioTrimestreExport}`}
                      >
                        {t}T
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={exportarCsvGestoria}
                    disabled={exportandoCsv}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-50 text-emerald-300 border border-emerald-500/30 font-bold text-xs transition-all cursor-pointer"
                    title="Exportar CSV oficial desglosado para la gestoría fiscal en el rango seleccionado"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    <span>{exportandoCsv ? 'Exportando CSV...' : 'Exportar CSV Gestoría'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={exportarZipAdjuntos}
                    disabled={exportandoZip}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 disabled:opacity-50 text-indigo-300 border border-indigo-500/30 font-bold text-xs transition-all cursor-pointer"
                    title="Descargar todos los documentos adjuntos del rango seleccionado en un archivo .zip"
                  >
                    <FolderArchive className="h-4 w-4" />
                    <span>{exportandoZip ? 'Generando ZIP...' : 'Exportar ZIP Documentos'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4 TARJETAS KPI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* KPI 1: Ingresos Totales */}
              <div className="bg-[#0f172a] border border-emerald-500/30 rounded-3xl p-5 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-emerald-400 tracking-wider">
                    {mesGastos === 'TODOS' ? 'Ingresos Acumulados' : `Ingresos de ${etiquetaPeriodoMov}`}
                  </span>
                  <div className="h-8 w-8 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-2xl font-black text-white font-mono mt-2">
                  {resumenGastos.totalIngresos.toFixed(2)} €
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Base: <strong className="text-emerald-300 font-mono">{resumenGastos.baseIngresos.toFixed(2)} €</strong> · IVA: <strong className="text-slate-300 font-mono">{resumenGastos.cuotaIvaIngresos.toFixed(2)} €</strong>
                </p>
              </div>

              {/* KPI 2: Gastos Totales */}
              <div className="bg-[#0f172a] border border-rose-500/30 rounded-3xl p-5 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-rose-400 tracking-wider">
                    {mesGastos === 'TODOS' ? 'Gastos Acumulados' : `Gastos de ${etiquetaPeriodoMov}`}
                  </span>
                  <div className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center">
                    <TrendingDown className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-2xl font-black text-white font-mono mt-2">
                  {resumenGastos.totalGastos.toFixed(2)} €
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Base: <strong className="text-rose-300 font-mono">{resumenGastos.baseGastos.toFixed(2)} €</strong> · IVA: <strong className="text-slate-300 font-mono">{resumenGastos.cuotaIvaGastos.toFixed(2)} €</strong>
                </p>
              </div>

              {/* KPI 3: Beneficio Operativo Neto */}
              <div className={`bg-[#0f172a] border rounded-3xl p-5 shadow-lg relative overflow-hidden ${
                resumenGastos.beneficioOperativoNeto >= 0 ? 'border-cyan-500/30' : 'border-amber-500/30'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-cyan-400 tracking-wider">
                    {mesGastos === 'TODOS' ? 'Beneficio Operativo Acumulado' : 'Beneficio Operativo del Mes'}
                  </span>
                  <div className="h-8 w-8 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <p className={`text-2xl font-black font-mono mt-2 ${
                  resumenGastos.beneficioOperativoNeto >= 0 ? 'text-cyan-300' : 'text-amber-400'
                }`}>
                  {resumenGastos.beneficioOperativoNeto.toFixed(2)} €
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Base Ingresos − Base Gastos (sin IVA)
                </p>
              </div>

              {/* KPI 4: Previsión Trimestral de IVA */}
              <div className="bg-[#0f172a] border border-indigo-500/30 rounded-3xl p-5 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-indigo-400 tracking-wider">
                    {mesGastos === 'TODOS' ? 'Previsión IVA Acumulado' : `Previsión IVA (${etiquetaPeriodoMov})`}
                  </span>
                  <div className="h-8 w-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                    <FileText className="h-4 w-4" />
                  </div>
                </div>
                <p className={`text-2xl font-black font-mono mt-2 ${
                  resumenGastos.previsionTrimestralIva >= 0 ? 'text-indigo-300' : 'text-emerald-300'
                }`}>
                  {resumenGastos.previsionTrimestralIva.toFixed(2)} €
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {resumenGastos.previsionTrimestralIva >= 0 ? 'A ingresar (IVA Repercutido > Soportado)' : 'A compensar / devolver'}
                </p>
              </div>
            </div>

            {/* FORMULARIO HORIZONTAL ARRIBA + TABLA A ANCHO COMPLETO DEBAJO */}
            <div className="space-y-6">
              {/* FORMULARIO HORIZONTAL DE ALTA Y EDICIÓN */}
              <form
                id="form-movimiento-general"
                onSubmit={guardarMovimientoGeneral}
                className={`w-full bg-[#0f172a] border rounded-3xl p-5 space-y-4 shadow-xl ${
                  editandoMovimiento ? 'border-cyan-500/60 ring-1 ring-cyan-500/30' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-3 flex-wrap">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      {editandoMovimiento ? (
                        <>
                          <Edit className="h-4 w-4 text-cyan-400" />
                          <span>Editando Apunte</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 text-cyan-400" />
                          <span>Registrar Ingreso o Gasto</span>
                        </>
                      )}
                    </h3>
                    {editandoMovimiento && (
                      <button
                        type="button"
                        onClick={limpiarFormMovimiento}
                        className="text-[11px] font-bold text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        ✕ Cancelar edición
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setMovMultiIva((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase transition-all cursor-pointer border ${
                        movMultiIva
                          ? 'bg-indigo-600 text-white border-indigo-400 shadow'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                      }`}
                    >
                      {movMultiIva ? '✓ Multi-IVA Activo' : 'Activar Multi-IVA'}
                    </button>

                    <div className="flex rounded-xl bg-slate-900 p-1 border border-slate-700">
                      <button
                        type="button"
                        onClick={() => { setMovTipo('GASTO'); setMovTipoIva(21); setMovCategoria('MATERIA_PRIMA'); }}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          movTipo === 'GASTO' ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Gasto
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMovTipo('INGRESO'); setMovTipoIva(10); setMovCategoria('VENTAS_TPV'); }}
                        className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          movTipo === 'INGRESO' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Ingreso
                      </button>
                    </div>
                  </div>
                </div>

                {/* FILA 1: DATOS PRINCIPALES EN HORIZONTAL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400">Fecha</label>
                    <input
                      type="date"
                      required
                      min="2020-01-01"
                      max="2100-12-31"
                      value={movFecha}
                      onChange={(e) => setMovFecha(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400">Categoría</label>
                    <select
                      value={movCategoria}
                      onChange={(e) => setMovCategoria(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                    >
                      {movTipo === 'GASTO' ? (
                        <>
                          <optgroup label="Categorías de Gastos">
                            {CATEGORIAS_GASTO_MOV.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Categorías de Ingresos">
                            {CATEGORIAS_INGRESO_MOV.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      ) : (
                        <>
                          <optgroup label="Categorías de Ingresos">
                            {CATEGORIAS_INGRESO_MOV.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Categorías de Gastos">
                            {CATEGORIAS_GASTO_MOV.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                    </select>
                  </div>
                  <div className="relative">
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      {movTipo === 'GASTO' ? 'Proveedor / Acreedor *' : 'Cliente / Tercero *'}
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      placeholder={movTipo === 'GASTO' ? 'Ej: Distribuidora S.L.' : 'Ej: Clientes Cafetería'}
                      value={movTercero}
                      onFocus={() => setMostrarSugerenciasTercero(true)}
                      onBlur={() => setTimeout(() => setMostrarSugerenciasTercero(false), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setMostrarSugerenciasTercero(false);
                        }
                      }}
                      onChange={(e) => {
                        setMovTercero(e.target.value);
                        setMostrarSugerenciasTercero(true);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                    />
                    {mostrarSugerenciasTercero && (sugerenciasTerceroFiltradas.length > 0 || movTercero.trim().length > 0) && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-slate-950 border border-slate-700 rounded-xl shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-800/70">
                        {sugerenciasTerceroFiltradas.map((item) => {
                          const esCoincidenciaExacta = coincidenciaExactaTercero?.clave === item.clave;
                          return (
                            <button
                              key={item.clave}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setMovTercero(item.nombre);
                                setMostrarSugerenciasTercero(false);
                              }}
                              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-slate-800/90 transition-colors cursor-pointer ${
                                esCoincidenciaExacta ? 'bg-cyan-950/50 text-cyan-200' : 'text-slate-200'
                              }`}
                            >
                              <span className="font-bold truncate">{item.nombre}</span>
                              <span className="flex items-center gap-1 shrink-0 text-[9px] font-black uppercase">
                                {esCoincidenciaExacta && movTercero.trim() !== item.nombre && (
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                    Existente
                                  </span>
                                )}
                                {item.enProveedores && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                    Catálogo
                                  </span>
                                )}
                                {item.conteo > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                                    {item.conteo}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                        {movTercero.trim() && !coincidenciaExactaTercero && (
                          <button
                            type="button"
                            onMouseDown={async (e) => {
                              e.preventDefault();
                              const nuevoNombre = movTercero.trim();
                              setMovTercero(nuevoNombre);
                              setMostrarSugerenciasTercero(false);
                              await registrarTerceroEnCatalogo(nuevoNombre, movTipo);
                              notificar(`«${nuevoNombre}» añadido al catálogo de ${movTipo === 'GASTO' ? 'proveedores' : 'terceros'}.`, 'ok');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-black text-emerald-300 bg-emerald-950/30 hover:bg-emerald-900/40 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Añadir «{movTercero.trim()}» al catálogo</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400">Concepto / Descripción *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: Factura café noviembre"
                      value={movConcepto}
                      onChange={(e) => setMovConcepto(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400">Nº Factura / Ticket</label>
                    <input
                      type="text"
                      placeholder="Ej: F-2026/982"
                      value={movNumeroFactura}
                      onChange={(e) => setMovNumeroFactura(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-cyan-300 mt-1 uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      {movTipo === 'INGRESO' ? 'Método de Cobro' : 'Método de Pago'}
                    </label>
                    <select
                      value={movMetodoPago}
                      onChange={(e) => setMovMetodoPago(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                    >
                      {METODOS_PAGO_MOV.map((mp) => (
                        <option key={mp.value} value={mp.value}>
                          {mp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* FILA 2: IMPORTES (4 DECIMALES), PAGO/CONCILIACIÓN Y MÚLTIPLES ADJUNTOS */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* BLOQUE IMPORTES / IVA */}
                  <div className="lg:col-span-6">
                    {!movMultiIva ? (
                      <div className="bg-slate-900/80 p-3 rounded-2xl border border-slate-800 space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[10px] font-bold text-slate-400">
                            Cálculo (4 decimales · Modo {movModoCalculo === 'inverso' ? 'Inverso' : 'Directo'}):
                          </span>
                          <div className="flex gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setMovModoCalculo('inverso')}
                              className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                                movModoCalculo === 'inverso' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Total con IVA (Inverso)
                            </button>
                            <button
                              type="button"
                              onClick={() => setMovModoCalculo('directo')}
                              className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                                movModoCalculo === 'directo' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Base Imponible
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="text-[9px] font-black uppercase text-slate-400">Tipo IVA</label>
                            <select
                              value={movTipoIva}
                              onChange={(e) => {
                                const nuevoIva = Number(e.target.value);
                                setMovTipoIva(nuevoIva);
                                handleCalculoMonto(
                                  movModoCalculo === 'inverso' ? 'total' : 'base',
                                  movModoCalculo === 'inverso' ? movTotal : movBase,
                                  nuevoIva,
                                  movModoCalculo
                                );
                              }}
                              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-0.5"
                            >
                              <option value={21}>21% General</option>
                              <option value={10}>10% Hostelería</option>
                              <option value={4}>4% Superred.</option>
                              <option value={0}>0% Exento</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[9px] font-black uppercase text-slate-400">Base (€)</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0.0000"
                              value={movBase}
                              onChange={(e) => handleCalculoMonto('base', e.target.value, movTipoIva, 'directo')}
                              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-white mt-0.5"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] font-black uppercase text-slate-400">Cuota IVA (€)</label>
                            <input
                              type="text"
                              readOnly
                              placeholder="0.0000"
                              value={movCuotaIva}
                              className="w-full bg-slate-950/50 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-slate-400 mt-0.5"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] font-black uppercase text-cyan-400">Total (€) *</label>
                            <input
                              type="text"
                              inputMode="decimal"
                              required
                              placeholder="0.0000"
                              value={movTotal}
                              onChange={(e) => handleCalculoMonto('total', e.target.value, movTipoIva, 'inverso')}
                              className="w-full bg-slate-950 border border-cyan-500/40 rounded-xl p-2 text-xs font-mono font-black text-cyan-300 mt-0.5"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* DESGLOSE MULTI-IVA (0%, 4%, 10%, 21% SIMULTÁNEOS A 4 DECIMALES) */
                      <div className="bg-slate-900/80 p-3 rounded-2xl border border-indigo-500/30 space-y-2">
                        <div className="grid grid-cols-12 gap-1.5 text-[9px] font-black uppercase text-slate-400 px-1">
                          <span className="col-span-2">IVA</span>
                          <span className="col-span-4">Base (€)</span>
                          <span className="col-span-2 text-right">Cuota</span>
                          <span className="col-span-4 text-right text-cyan-400">Total (€)</span>
                        </div>
                        {(['0', '4', '10', '21'] as ClaveTramoIva[]).map((tramo) => {
                          const bNum = parsearImporteInput(movTramosIva[tramo].base);
                          const tNum = parsearImporteInput(movTramosIva[tramo].total);
                          const cuotaNum = redondear4Decimales(tNum - bNum);
                          return (
                            <div key={tramo} className="grid grid-cols-12 gap-1.5 items-center">
                              <span className="col-span-2 text-xs font-black text-indigo-300 font-mono">
                                {tramo}%
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="0.0000"
                                value={movTramosIva[tramo].base}
                                onChange={(e) => handleCalculoTramoMultiIva(tramo, 'base', e.target.value)}
                                className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs font-mono text-white"
                              />
                              <span className="col-span-2 text-[10px] font-mono text-slate-400 text-right">
                                {cuotaNum !== 0 ? cuotaNum.toFixed(4) : '0.0000'}
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="0.0000"
                                value={movTramosIva[tramo].total}
                                onChange={(e) => handleCalculoTramoMultiIva(tramo, 'total', e.target.value)}
                                className="col-span-4 bg-slate-950 border border-cyan-500/30 rounded-lg px-2 py-1 text-xs font-mono text-cyan-300 text-right"
                              />
                            </div>
                          );
                        })}
                        {(() => {
                          const sumaB = redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].base),
                              0
                            )
                          );
                          const sumaT = redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].total),
                              0
                            )
                          );
                          const sumaC = redondear4Decimales(sumaT - sumaB);
                          return (
                            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono">
                              <span className="text-slate-400">
                                Base: <strong className="text-white">{sumaB.toFixed(4)}€</strong>
                              </span>
                              <span className="text-slate-400">
                                IVA: <strong className="text-indigo-300">{sumaC.toFixed(4)}€</strong>
                              </span>
                              <span className="text-cyan-300 font-black">
                                Total: {sumaT.toFixed(4)}€
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                    {/* RETENCIÓN EN GASTOS (IRPF / OTROS) */}
                    {movTipo === 'GASTO' && (() => {
                      const baseCalc = movMultiIva
                        ? redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].base),
                              0
                            )
                          )
                        : redondear4Decimales(parsearImporteInput(movBase));
                      const totalCalc = movMultiIva
                        ? redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].total),
                              0
                            )
                          )
                        : redondear4Decimales(parsearImporteInput(movTotal));
                      const retImpRaw = parsearImporteInput(movRetencionImporte);
                      const retImpCalc =
                        movRetencionModo === 'porcentaje'
                          ? redondear4Decimales(baseCalc * (parsearImporteInput(movRetencionPorc) / 100))
                          : totalCalc >= 0
                          ? redondear4Decimales(Math.max(0, retImpRaw))
                          : redondear4Decimales(Math.min(0, retImpRaw));
                      const netoPagarCalc =
                        totalCalc >= 0
                          ? redondear4Decimales(Math.max(0, totalCalc - retImpCalc))
                          : redondear4Decimales(Math.min(0, totalCalc - retImpCalc));

                      return (
                        <div className="mt-2.5 bg-slate-900/80 p-3 rounded-2xl border border-amber-500/25 space-y-2">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-[10px] font-black uppercase text-amber-300">
                              Retención en Gasto (IRPF / Otros)
                            </span>
                            <div className="flex gap-1 text-[10px]">
                              <button
                                type="button"
                                onClick={() => setMovRetencionModo('porcentaje')}
                                className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                                  movRetencionModo === 'porcentaje'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                % s/ Base
                              </button>
                              <button
                                type="button"
                                onClick={() => setMovRetencionModo('importe')}
                                className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                                  movRetencionModo === 'importe'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                Importe (€)
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                            <div>
                              <label className="text-[9px] font-black uppercase text-slate-400">
                                {movRetencionModo === 'porcentaje' ? '% Retención' : 'Importe Retenido (€)'}
                              </label>
                              {movRetencionModo === 'porcentaje' ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max="100"
                                  placeholder="Ej: 15 o 19"
                                  value={movRetencionPorc}
                                  onChange={(e) => setMovRetencionPorc(e.target.value)}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-amber-300 mt-0.5"
                                />
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="0.00"
                                  value={movRetencionImporte}
                                  onChange={(e) => setMovRetencionImporte(sanitizarInputDecimal(e.target.value))}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-amber-300 mt-0.5"
                                />
                              )}
                            </div>
                            <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px]">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold">Importe Retenido</span>
                              <span className="font-mono font-black text-amber-300">{(-retImpCalc).toFixed(2)} €</span>
                            </div>
                            <div className="bg-slate-950/70 border border-emerald-500/30 rounded-xl px-2.5 py-1.5 text-[11px]">
                              <span className="text-slate-400 block text-[9px] uppercase font-bold">Neto a Pagar</span>
                              <span className="font-mono font-black text-emerald-300">{netoPagarCalc.toFixed(2)} €</span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* BLOQUE ESTADO (PAGOS PARCIALES) Y CONCILIACIÓN */}
                  <div className="lg:col-span-3 space-y-2.5 bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        {movTipo === 'INGRESO' ? 'Estado de Cobro' : 'Estado de Pago'}
                      </label>
                      <select
                        value={movEstadoPagoModo}
                        onChange={(e) => {
                          const modo = e.target.value as 'completo' | 'parcial' | 'pendiente';
                          setMovEstadoPagoModo(modo);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                      >
                        <option value="completo">
                          {movTipo === 'INGRESO' ? 'Cobrado completo' : 'Pagado completo'}
                        </option>
                        <option value="parcial">
                          {movTipo === 'INGRESO' ? 'Cobro Parcial (Abono)' : 'Pago Parcial (Abono)'}
                        </option>
                        <option value="pendiente">Pendiente (0,00 €)</option>
                      </select>
                    </div>
                    {movEstadoPagoModo === 'parcial' && (() => {
                      const baseCalc = movMultiIva
                        ? redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].base),
                              0
                            )
                          )
                        : redondear4Decimales(parsearImporteInput(movBase));
                      const totalCalc = movMultiIva
                        ? redondear4Decimales(
                            (['0', '4', '10', '21'] as ClaveTramoIva[]).reduce(
                              (acc, t) => acc + parsearImporteInput(movTramosIva[t].total),
                              0
                            )
                          )
                        : redondear4Decimales(parsearImporteInput(movTotal));
                      const retImpRaw = parsearImporteInput(movRetencionImporte);
                      const retImp =
                        movTipo === 'GASTO'
                          ? movRetencionModo === 'porcentaje'
                            ? redondear4Decimales(baseCalc * (parsearImporteInput(movRetencionPorc) / 100))
                            : totalCalc >= 0
                            ? redondear4Decimales(Math.max(0, retImpRaw))
                            : redondear4Decimales(Math.min(0, retImpRaw))
                          : 0;
                      const neto =
                        totalCalc >= 0
                          ? redondear4Decimales(Math.max(0, totalCalc - retImp))
                          : redondear4Decimales(Math.min(0, totalCalc - retImp));
                      const abonoRaw = parsearImporteInput(movImportePagadoInput);
                      const abono =
                        neto >= 0
                          ? Math.max(0, Math.min(neto, abonoRaw))
                          : Math.max(neto, Math.min(0, abonoRaw));
                      const pend =
                        neto >= 0
                          ? redondear4Decimales(Math.max(0, neto - abono))
                          : redondear4Decimales(Math.min(0, neto - abono));
                      return (
                        <div className="space-y-1.5 bg-slate-950/60 border border-cyan-500/30 rounded-xl p-2">
                          <label className="text-[9px] font-black uppercase text-cyan-300 block">
                            {movTipo === 'INGRESO' ? 'Importe Cobrado (€)' : 'Importe Pagado / Abonado (€)'}
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={movImportePagadoInput}
                            onChange={(e) => setMovImportePagadoInput(sanitizarInputDecimal(e.target.value))}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs font-mono font-bold text-white"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-slate-400">
                            <span>Neto: {neto.toFixed(2)} €</span>
                            <span className="text-amber-300 font-bold">Pendiente: {pend.toFixed(2)} €</span>
                          </div>
                        </div>
                      );
                    })()}
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400 flex items-center justify-between">
                        <span>Conciliación (Opcional)</span>
                        <span className="text-[9px] text-slate-500 font-normal">
                          {movFechaConciliacion ? 'Conciliado' : 'Sin conciliar'}
                        </span>
                      </label>
                      <input
                        type="date"
                        min="2020-01-01"
                        max="2100-12-31"
                        value={movFechaConciliacion}
                        onChange={(e) => setMovFechaConciliacion(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-bold text-white mt-1"
                      />
                    </div>
                  </div>

                  {/* BLOQUE MÚLTIPLES ADJUNTOS + GUARDAR */}
                  <div className="lg:col-span-3 space-y-2.5 bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400 flex items-center justify-between">
                        <span>Documentos Adjuntos</span>
                        <span className="text-[9px] text-slate-500 font-normal">Bucket: {BUCKET_FACTURAS_GASTOS}</span>
                      </label>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,image/*"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length > 0) {
                            setMovArchivosNuevos((prev) => [...prev, ...files]);
                          }
                          e.target.value = '';
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-1.5 text-[11px] font-medium text-slate-300 mt-1 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-[10px] file:font-black file:bg-indigo-600 file:text-white cursor-pointer"
                      />

                      {(movAdjuntosExistentes.length > 0 || movArchivosNuevos.length > 0) && (
                        <div className="mt-2 space-y-1 max-h-24 overflow-y-auto pr-1">
                          {movAdjuntosExistentes.map((adj, idx) => (
                            <div
                              key={`${adj.path || adj.url}_${idx}`}
                              className="flex items-center justify-between gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[10px]"
                            >
                              <button
                                type="button"
                                onClick={() => abrirAdjuntoMovimiento(adj)}
                                className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-bold truncate cursor-pointer text-left"
                                title={`Abrir ${adj.nombre} (URL firmada)`}
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span className="truncate">{adj.nombre}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMovAdjuntosExistentes((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-slate-400 hover:text-rose-400 font-black cursor-pointer shrink-0"
                                title="Quitar documento guardado"
                              >
                                ×
                              </button>
                            </div>
                          ))}

                          {movArchivosNuevos.map((file, idx) => (
                            <div
                              key={`${file.name}_${file.size}_${idx}`}
                              className="flex items-center justify-between gap-1.5 bg-indigo-950/40 border border-indigo-500/30 rounded-lg px-2 py-1 text-[10px]"
                            >
                              <span className="inline-flex items-center gap-1 text-indigo-300 font-bold truncate">
                                <Paperclip className="h-3 w-3 shrink-0" />
                                <span className="truncate">{file.name}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setMovArchivosNuevos((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-slate-400 hover:text-rose-400 font-black cursor-pointer shrink-0"
                                title="Quitar archivo pendiente"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 pt-1">
                      {editandoMovimiento && (
                        <button
                          type="button"
                          onClick={limpiarFormMovimiento}
                          className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs uppercase cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={guardandoMovimiento}
                        className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-lg"
                      >
                        {guardandoMovimiento
                          ? 'Guardando...'
                          : editandoMovimiento
                          ? '💾 Guardar cambios'
                          : '💾 Registrar Apunte'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {/* TABLA FILTRABLE Y PAGINADA A ANCHO COMPLETO */}
              <div className="w-full bg-[#0f172a] border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-white">Libro Diario de Movimientos</h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs font-bold font-mono">
                      {movimientosFiltrados.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setFiltroEstadoMov((prev) => (prev === 'pendiente' ? 'TODOS' : 'pendiente'))
                      }
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                        filtroEstadoMov === 'pendiente'
                          ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20'
                          : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/40'
                      }`}
                      title="Filtrar rápidamente los movimientos pendientes de pago o cobro"
                    >
                      <span>⏳ Pendientes</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] ${
                          filtroEstadoMov === 'pendiente'
                            ? 'bg-slate-950/20 text-slate-950'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {resumenPendientes.cantidad} · {resumenPendientes.total.toFixed(2)} €
                      </span>
                    </button>

                    <input
                      type="text"
                      placeholder="Buscar por concepto, tercero, nº o importe..."
                      value={busquedaMov}
                      onChange={(e) => setBusquedaMov(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none w-64"
                    />

                    <select
                      value={filtroTipoMov}
                      onChange={(e) => setFiltroTipoMov(e.target.value as any)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-300"
                    >
                      <option value="TODOS">Todos (Tipo)</option>
                      <option value="INGRESO">Solo Ingresos</option>
                      <option value="GASTO">Solo Gastos</option>
                    </select>

                    <select
                      value={filtroCategoriaMov}
                      onChange={(e) => setFiltroCategoriaMov(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-300"
                    >
                      <option value="TODAS">Todas las Categorías</option>
                      {Array.from(new Set(movimientosGenerales.map((m) => m.categoria)))
                        .filter(Boolean)
                        .map((cat) => (
                          <option key={cat} value={cat}>
                            {ETIQUETAS_CATEGORIA_MOV[cat] || cat}
                          </option>
                        ))}
                    </select>

                    <select
                      value={filtroEstadoMov}
                      onChange={(e) => setFiltroEstadoMov(e.target.value as any)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-300"
                    >
                      <option value="TODOS">Todos (Estado)</option>
                      <option value="pagado">Pagados / Cobrados</option>
                      <option value="parcial">Pagos / Cobros parciales</option>
                      <option value="pendiente">Pendientes</option>
                    </select>

                    <select
                      value={filtroConciliacionMov}
                      onChange={(e) => setFiltroConciliacionMov(e.target.value as any)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold text-cyan-300"
                    >
                      <option value="TODOS">Banco: Todos</option>
                      <option value="pendientes">Pendientes de conciliar</option>
                      <option value="conciliados">Conciliados</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-auto max-h-[65vh] rounded-2xl border border-slate-800/70">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px] font-black bg-[#0f172a]">
                        <th className="p-3 sticky top-0 z-20 md:left-0 md:z-30 bg-[#0f172a] md:border-r md:border-slate-800/70 sticky-left-header">
                          Fecha
                        </th>
                        <th className="p-3 sticky top-0 z-20 bg-[#0f172a]">Tipo</th>
                        <th className="p-3 sticky top-0 z-20 bg-[#0f172a]">Nº Factura</th>
                        <th className="p-3 sticky top-0 z-20 bg-[#0f172a]">Tercero / Concepto</th>
                        <th className="p-3 text-right sticky top-0 z-20 bg-[#0f172a]">Base</th>
                        <th className="p-3 text-center sticky top-0 z-20 bg-[#0f172a]">IVA</th>
                        <th className="p-3 text-right sticky top-0 z-20 bg-[#0f172a]">Total</th>
                        <th className="p-3 text-center sticky top-0 z-20 bg-[#0f172a]">Estado</th>
                        <th className="p-3 text-center sticky top-0 z-20 bg-[#0f172a]">Banco / Conciliación</th>
                        <th className="p-3 text-center sticky top-0 z-20 bg-[#0f172a]">Adjuntos</th>
                        <th className="p-3 text-center sticky top-0 right-0 z-30 bg-[#0f172a] border-l border-slate-800/80 shadow-[-6px_0_12px_-6px_rgba(0,0,0,0.45)] sticky-action-header">
                          Acción
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-medium">
                      {cargandoMovimientos ? (
                        <tr>
                          <td colSpan={11} className="p-8 text-center text-slate-500">
                            Cargando movimientos contables...
                          </td>
                        </tr>
                      ) : movimientosFiltrados.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="p-8 text-center text-slate-500">
                            No hay movimientos registrados con los filtros actuales. Puedes añadir uno manual o sincronizar los cierres de caja.
                          </td>
                        </tr>
                      ) : (
                        movimientosPaginados.map((m) => {
                          const rIva = obtenerResumenIvaMovimiento(m);
                          const rp = obtenerResumenPagoYRetencion(m);
                          const adjuntosMov = obtenerAdjuntosMovimiento(m);
                          const tooltipTramos = rIva.tramos
                            .map((t) => `${t.tipo}%: Base ${formatearImporte4Dec(t.base)}€ + IVA ${formatearImporte4Dec(t.cuota)}€`)
                            .join(' | ');
                          const esIngresoRow = m.tipo === 'INGRESO';
                          const rowStickyBg =
                            editandoMovimiento?.id === m.id
                              ? 'bg-[#0e2a3a]'
                              : !rp.estaPagado
                              ? 'bg-[#1d1c16] group-hover:bg-[#262319]'
                              : 'bg-[#0f172a] group-hover:bg-[#172136]';
                          return (
                            <tr
                              key={m.id}
                              className={`group transition-colors ${
                                editandoMovimiento?.id === m.id
                                  ? 'bg-cyan-950/30'
                                  : !rp.estaPagado
                                  ? 'bg-amber-500/[0.06] hover:bg-amber-500/[0.11]'
                                  : 'hover:bg-slate-800/30'
                              }`}
                            >
                              <td
                                className={`p-3 text-slate-300 font-mono text-[11px] whitespace-nowrap md:sticky md:left-0 md:z-10 md:border-r md:border-slate-800/70 sticky-left-cell transition-colors ${rowStickyBg}`}
                              >
                                {m.fecha}
                              </td>
                              <td className="p-3">
                                <span
                                  className={`px-2 py-0.5 rounded-md font-black text-[10px] border ${
                                    m.tipo === 'INGRESO'
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                      : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                  }`}
                                >
                                  {m.tipo}
                                </span>
                              </td>
                              <td className="p-3 font-mono text-cyan-300 font-bold text-[11px] whitespace-nowrap">
                                {m.numero_factura || '-'}
                              </td>
                              <td className="p-3">
                                <span className="font-bold text-white block truncate max-w-sm">{m.tercero}</span>
                                <span className="text-[10px] text-slate-400 block truncate max-w-sm">{m.concepto}</span>
                                <span className="text-[9px] text-indigo-400 block uppercase font-semibold">
                                  {ETIQUETAS_CATEGORIA_MOV[m.categoria] || m.categoria}
                                </span>
                              </td>
                              <td className="p-3 text-right font-mono text-slate-300 whitespace-nowrap">
                                {formatearImporte4Dec(rIva.baseTotal)} €
                              </td>
                              <td className="p-3 text-center font-mono text-slate-400 text-[11px]" title={tooltipTramos}>
                                {rIva.esMultiIva ? (
                                  <div className="inline-flex flex-col items-center gap-0.5">
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[9px] font-black">
                                      MIXTO
                                    </span>
                                    <span className="text-[9px] text-slate-400 whitespace-nowrap">
                                      {rIva.tramos.map((t) => `${t.tipo}%: ${formatearImporte4Dec(t.cuota)}€`).join(' · ')}
                                    </span>
                                  </div>
                                ) : (
                                  <span>{Number(m.tipo_iva || 0)}%</span>
                                )}
                              </td>
                              <td
                                className={`p-3 text-right font-mono font-black text-xs whitespace-nowrap ${
                                  m.tipo === 'INGRESO' ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                <div>{formatearImporte4Dec(rIva.totalDocumento)} €</div>
                                {rp.retencionImporte !== 0 && (
                                  <div className="text-[9px] text-amber-300 font-semibold">
                                    Ret. {rp.retencionPorcentaje > 0 ? `${rp.retencionPorcentaje}% ` : ''}({(-rp.retencionImporte).toFixed(2)} €) · Neto: {rp.netoAPagar.toFixed(2)} €
                                  </div>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => alternarEstadoPagoMovimiento(m)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer transition-all ${
                                    rp.estaPagado
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : rp.esParcial
                                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  }`}
                                  title={
                                    esIngresoRow
                                      ? 'Pulsa para registrar cobro o ajustar importe cobrado'
                                      : 'Pulsa para registrar abono o ajustar pago'
                                  }
                                >
                                  {rp.estaPagado
                                    ? esIngresoRow
                                      ? 'Cobrado'
                                      : 'Pagado'
                                    : rp.esParcial
                                    ? 'Parcial'
                                    : 'Pendiente'}
                                </button>
                                <div className="text-[9px] font-mono text-slate-400 mt-0.5 whitespace-nowrap">
                                  {esIngresoRow ? 'Cob:' : 'Pag:'} {rp.importePagado.toFixed(2)}€ · Pend: {rp.importePendiente.toFixed(2)}€
                                </div>
                              </td>
                              <td className="p-3 text-center whitespace-nowrap">
                                {m.conciliado && m.fecha_conciliacion ? (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[10px] font-mono font-bold">
                                    <span>🏦 {m.fecha_conciliacion}</span>
                                    <button
                                      type="button"
                                      onClick={() => actualizarConciliacionMovimiento(m.id, null)}
                                      className="text-slate-400 hover:text-rose-400 ml-0.5 cursor-pointer"
                                      title="Desmarcar conciliación"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="date"
                                      min="2000-01-01"
                                      max="2100-12-31"
                                      value={fechasConciliacionBorrador[m.id] ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFechasConciliacionBorrador((prev) => ({
                                          ...prev,
                                          [m.id]: val
                                        }));
                                      }}
                                      onBlur={() => confirmarFechaConciliacionInline(m.id)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          confirmarFechaConciliacionInline(m.id);
                                        }
                                      }}
                                      className="bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-0.5 text-[10px] text-slate-300 w-28 cursor-pointer"
                                      title="Escribe o selecciona la fecha y pulsa Enter, ✓ o sal del campo para guardar"
                                    />
                                    {fechasConciliacionBorrador[m.id] && (
                                      <button
                                        type="button"
                                        onClick={() => confirmarFechaConciliacionInline(m.id)}
                                        className="px-1.5 py-0.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-[10px] font-black cursor-pointer"
                                        title="Confirmar fecha"
                                      >
                                        ✓
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        actualizarConciliacionMovimiento(m.id, new Date().toISOString().split('T')[0])
                                      }
                                      className="px-1.5 py-0.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold cursor-pointer"
                                      title="Conciliar con fecha de hoy"
                                    >
                                      Hoy
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                {adjuntosMov.length > 0 ? (
                                  <div className="inline-flex items-center justify-center gap-1 flex-wrap max-w-[140px]">
                                    {adjuntosMov.map((adj, idx) => (
                                      <button
                                        key={`${adj.path || adj.url}_${idx}`}
                                        type="button"
                                        onClick={() => abrirAdjuntoMovimiento(adj)}
                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:text-cyan-200 text-[10px] font-bold cursor-pointer"
                                        title={`Abrir ${adj.nombre} (bucket privado ${BUCKET_FACTURAS_GASTOS})`}
                                      >
                                        <ExternalLink className="h-3 w-3" />
                                        {adjuntosMov.length > 1 && <span>{idx + 1}</span>}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-600">-</span>
                                )}
                              </td>
                              <td
                                className={`p-3 text-center sticky right-0 z-10 border-l border-slate-800/80 shadow-[-6px_0_12px_-6px_rgba(0,0,0,0.45)] sticky-action-cell transition-colors ${rowStickyBg}`}
                              >
                                <div className="inline-flex items-center gap-1">
                                  {!rp.estaPagado && (
                                    <button
                                      type="button"
                                      onClick={() => abrirModalMarcarPagado(m)}
                                      className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[10px] font-black transition-colors cursor-pointer whitespace-nowrap"
                                      title={
                                        esIngresoRow
                                          ? 'Registrar cobro parcial o liquidar cobro'
                                          : 'Registrar abono parcial o liquidar pago'
                                      }
                                    >
                                      {esIngresoRow
                                        ? rp.esParcial
                                          ? '+ Cobro'
                                          : '✓ Cobrar'
                                        : rp.esParcial
                                        ? '+ Abono'
                                        : '✓ Pagar'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => iniciarEdicionMovimiento(m)}
                                    className="text-slate-400 hover:text-cyan-400 p-1 rounded transition-colors cursor-pointer"
                                    title="Editar apunte y adjuntos"
                                  >
                                    <Edit className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => eliminarMovimientoGeneral(m.id)}
                                    className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors cursor-pointer"
                                    title="Eliminar apunte"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* PAGINADO */}
                {movimientosFiltrados.length > 0 && (
                  <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 text-slate-400">
                      <span>
                        Mostrando{' '}
                        <strong className="text-white font-mono">
                          {(paginaMovSegura - 1) * registrosPorPaginaMov + 1}
                        </strong>
                        –
                        <strong className="text-white font-mono">
                          {Math.min(paginaMovSegura * registrosPorPaginaMov, movimientosFiltrados.length)}
                        </strong>{' '}
                        de <strong className="text-cyan-300 font-mono">{movimientosFiltrados.length}</strong> registros
                      </span>

                      <select
                        value={registrosPorPaginaMov}
                        onChange={(e) => setRegistrosPorPaginaMov(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs font-bold text-slate-300"
                        title="Registros por página"
                      >
                        <option value={15}>15 / pág</option>
                        <option value={25}>25 / pág</option>
                        <option value={50}>50 / pág</option>
                        <option value={100}>100 / pág</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={paginaMovSegura <= 1}
                        onClick={() => setPaginaMovimientos((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 border border-slate-700 font-bold cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Anterior</span>
                      </button>

                      <div className="flex items-center gap-1.5 text-slate-400">
                        <span>Página</span>
                        <select
                          value={paginaMovSegura}
                          onChange={(e) => setPaginaMovimientos(Number(e.target.value))}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white"
                        >
                          {Array.from({ length: totalPaginasMov }, (_, i) => i + 1).map((numPag) => (
                            <option key={numPag} value={numPag}>
                              {numPag}
                            </option>
                          ))}
                        </select>
                        <span>de {totalPaginasMov}</span>
                      </div>

                      <button
                        type="button"
                        disabled={paginaMovSegura >= totalPaginasMov}
                        onClick={() => setPaginaMovimientos((p) => Math.min(totalPaginasMov, p + 1))}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 border border-slate-700 font-bold cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>Siguiente</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* MODAL RÁPIDO: REGISTRAR PAGO / COBRO O ABONO PARCIAL */}
            {modalMarcarPagado && (() => {
              const rpModal = obtenerResumenPagoYRetencion(modalMarcarPagado.mov);
              const esIngresoModal = modalMarcarPagado.mov.tipo === 'INGRESO';
              return (
              <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
                <form
                  onSubmit={confirmarMarcarPagado}
                  className="w-full max-w-md bg-[#0f172a] border border-emerald-500/40 rounded-3xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-base font-black text-white">
                        {esIngresoModal ? '💳 Registrar Cobro / Cobro Parcial' : '💳 Registrar Pago / Abono Parcial'}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xs">
                        {modalMarcarPagado.mov.tercero} · {modalMarcarPagado.mov.concepto}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalMarcarPagado(null)}
                      className="text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        Total a {esIngresoModal ? 'cobrar' : 'pagar'} {!esIngresoModal && rpModal.retencionImporte > 0 ? '(Neto tras retención)' : ''}:
                      </span>
                      <span className="font-mono font-black text-white">{rpModal.netoAPagar.toFixed(2)} €</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        {esIngresoModal ? 'Ya cobrado:' : 'Ya pagado / abonado:'}
                      </span>
                      <span className="font-mono font-bold text-emerald-400">{rpModal.importePagado.toFixed(2)} €</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-800 pt-1.5">
                      <span className="text-slate-300 font-bold">
                        {esIngresoModal ? 'Pendiente de cobro:' : 'Pendiente actual:'}
                      </span>
                      <span className="font-mono font-black text-amber-300 text-sm">{rpModal.importePendiente.toFixed(2)} €</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setModalMarcarPagado((prev) =>
                          prev
                            ? { ...prev, modoPago: 'abono', importeInput: rpModal.importePendiente.toFixed(2) }
                            : null
                        )
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-black border cursor-pointer ${
                        modalMarcarPagado.modoPago === 'abono'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {esIngresoModal ? '+ Añadir Cobro' : '+ Añadir Abono'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setModalMarcarPagado((prev) =>
                          prev
                            ? { ...prev, modoPago: 'ajustar', importeInput: rpModal.importePagado.toFixed(2) }
                            : null
                        )
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-black border cursor-pointer ${
                        modalMarcarPagado.modoPago === 'ajustar'
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {esIngresoModal ? 'Ajustar Total Cobrado' : 'Ajustar Total Pagado'}
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        {modalMarcarPagado.modoPago === 'abono'
                          ? esIngresoModal
                            ? 'Importe del cobro (€)'
                            : 'Importe del abono (€)'
                          : esIngresoModal
                          ? 'Importe total cobrado (€)'
                          : 'Importe total pagado (€)'}
                      </label>
                      {Math.abs(rpModal.importePendiente) > 0.005 && (
                        <button
                          type="button"
                          onClick={() =>
                            setModalMarcarPagado((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    importeInput:
                                      prev.modoPago === 'abono'
                                        ? rpModal.importePendiente.toFixed(2)
                                        : rpModal.netoAPagar.toFixed(2)
                                  }
                                : null
                            )
                          }
                          className="text-[10px] font-bold text-emerald-400 hover:underline cursor-pointer"
                        >
                          Liquidar todo ({rpModal.importePendiente.toFixed(2)} €)
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={modalMarcarPagado.importeInput}
                      onChange={(e) =>
                        setModalMarcarPagado((prev) =>
                          prev ? { ...prev, importeInput: sanitizarInputDecimal(e.target.value) } : null
                        )
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-sm font-mono font-black text-white mt-1"
                    />
                  </div>

                  {rpModal.historialPagos.length > 0 && (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 space-y-1 max-h-24 overflow-y-auto">
                      <span className="text-[9px] font-black uppercase text-slate-400 block">
                        Historial de {esIngresoModal ? 'cobros' : 'abonos'} ({rpModal.historialPagos.length})
                      </span>
                      {rpModal.historialPagos.map((h, i) => (
                        <div key={i} className="flex justify-between text-[10px] font-mono text-slate-300">
                          <span>{h.fecha} · {h.metodo || 'PAGO'}</span>
                          <span className="text-emerald-300 font-bold">{Number(h.importe || 0).toFixed(2)} €</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        {esIngresoModal ? 'Fecha de Cobro' : 'Fecha de Pago'}
                      </label>
                      <input
                        type="date"
                        required
                        min="2020-01-01"
                        max="2100-12-31"
                        value={modalMarcarPagado.fechaPago}
                        onChange={(e) =>
                          setModalMarcarPagado((prev) =>
                            prev ? { ...prev, fechaPago: e.target.value } : null
                          )
                        }
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        {esIngresoModal ? 'Método de Cobro' : 'Método de Pago'}
                      </label>
                      <select
                        value={modalMarcarPagado.metodoPago}
                        onChange={(e) =>
                          setModalMarcarPagado((prev) =>
                            prev ? { ...prev, metodoPago: e.target.value } : null
                          )
                        }
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                      >
                        {METODOS_PAGO_MOV.map((mp) => (
                          <option key={mp.value} value={mp.value}>
                            {mp.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 bg-slate-900/60 border border-slate-800 rounded-xl p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modalMarcarPagado.conciliado}
                      onChange={(e) =>
                        setModalMarcarPagado((prev) =>
                          prev ? { ...prev, conciliado: e.target.checked } : null
                        )
                      }
                      className="rounded border-slate-700 bg-slate-950 text-cyan-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-white block">
                        Marcar como conciliado en banco
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        Guardará la fecha de {esIngresoModal ? 'cobro' : 'pago'} en conciliación bancaria (`conciliado = true`)
                      </span>
                    </div>
                  </label>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalMarcarPagado(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs uppercase cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={modalMarcarPagado.procesando}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider cursor-pointer shadow-lg"
                    >
                      {modalMarcarPagado.procesando
                        ? 'Guardando...'
                        : esIngresoModal
                        ? '✓ Confirmar Cobro'
                        : '✓ Confirmar Pago'}
                    </button>
                  </div>
                </form>
              </div>
              );
            })()}
          </div>
        )}

        {/* ================= PESTAÑA 5: EMPLEADOS, HORARIOS, DOCUMENTOS, PERMISOS, ESCAPE ROOM Y FICHAJES ================= */}
        {tabActiva === 'empleados' && (
          <div className="animate-fade-in bg-[#F8FAFC] text-slate-900">
            {/* SUB-NAVEGACIÓN UNIFICADA DIRECTA SOBRE FONDO CLARO */}
            <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSubtabEmpleados('plantilla')}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                    subtabEmpleados === 'plantilla'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  👥 Plantilla, Turnos y Docs ({empleados.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setSubtabEmpleados('fichajes'); cargarFichajes(); }}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                    subtabEmpleados === 'fichajes'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  ⏱️ Control Horario y Fichajes
                </button>
                <button
                  type="button"
                  onClick={() => { setSubtabEmpleados('permisos'); cargarSolicitudesPermisos(); }}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                    subtabEmpleados === 'permisos'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  <Palmtree className="h-3.5 w-3.5" />
                  <span>Permisos</span>
                  {solicitudesPermisos.filter((s) => s.estado === 'pendiente').length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                      {solicitudesPermisos.filter((s) => s.estado === 'pendiente').length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => { setSubtabEmpleados('escapes'); cargarReservasEscape(); }}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                    subtabEmpleados === 'escapes'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Salidas Escape Room ({reservasEscape.length})</span>
                </button>
              </div>

              {subtabEmpleados === 'fichajes' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setModalFichajeManual(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Añadir Fichaje Manual</span>
                  </button>
                  <button
                    type="button"
                    onClick={lanzarInformeInspeccionLaboral}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
                    title="Imprimir informe legal oficial de control horario para Inspección de Trabajo"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Informe Inspección</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportarFichajesCsv}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
                  >
                    <Download className="h-4 w-4" />
                    <span>CSV</span>
                  </button>
                </div>
              )}
            </div>

            {/* SUB-VISTA 1: PLANTILLA DE EMPLEADOS A ANCHO COMPLETO */}
            {subtabEmpleados === 'plantilla' && (
              <div className="w-full bg-white border border-slate-300 rounded-3xl p-6 space-y-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">
                      Plantilla de Empleados ({empleados.length})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Gestión de acceso, turnos semanales, expediente documental y estado activo
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={abrirNuevoEmpleado}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    <span>+ Nuevo Empleado</span>
                  </button>
                </div>

                {empleados.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    No hay empleados registrados todavía. Pulsa «+ Nuevo Empleado» para dar de alta el primero.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {empleados.map((emp) => {
                      const turnosEmp = turnosSemanales.filter((t) => t.empleado_id === emp.id && t.activo !== false);
                      const docsEmp = empleadoDocumentos.filter((d) => d.empleado_id === emp.id);
                      return (
                        <div
                          key={emp.id}
                          className={`border p-6 rounded-2xl flex flex-col justify-between transition-all ${
                            emp.activo
                              ? 'bg-white border-slate-300 shadow-sm hover:shadow-md'
                              : 'bg-slate-50 border-rose-300 opacity-85'
                          }`}
                        >
                          <div>
                            {/* Bloque 1: Cabecera */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-black text-slate-900 text-base truncate">
                                  {emp.nombre} {emp.apellidos || ''}
                                </p>
                                <p className="text-xs text-indigo-700 uppercase font-black tracking-wider mt-1">
                                  {emp.rol} · PIN: {emp.pin_acceso}
                                </p>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border shrink-0 ${
                                  emp.activo
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                    : 'bg-rose-50 text-rose-700 border-rose-300'
                                }`}
                              >
                                {emp.activo ? 'Activo' : 'Inactivo'}
                              </span>
                            </div>

                            {/* Bloque 2: Datos de contacto y DNI */}
                            <div className="mt-4 space-y-1.5 text-slate-600 text-xs">
                              {emp.dni_nie && (
                                <p>
                                  DNI/NIE: <strong className="text-slate-900 font-mono">{emp.dni_nie}</strong>
                                </p>
                              )}
                              {emp.telefono && <p>Tel: {emp.telefono}</p>}
                              {emp.email && <p className="truncate">Email: {emp.email}</p>}
                              <p className="text-slate-700 pt-0.5">
                                Tolerancia puntualidad: <strong>±{emp.tolerancia_minutos ?? 5} min</strong> ·{' '}
                                <strong>{emp.horas_semanales || 40}h/sem</strong>
                              </p>
                            </div>

                            {/* Bloque 3: Chips de turnos y enlace a documentos */}
                            <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                              {turnosEmp.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {turnosEmp.map((t) => (
                                    <span
                                      key={t.id}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-300 text-cyan-800 text-[11px] font-bold"
                                    >
                                      🕒 {t.dia_semana} ({String(t.hora_inicio).slice(0, 5)}-{String(t.hora_fin).slice(0, 5)})
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500">
                                  🕒 {emp.dias_trabajo || 'L-V'} ({emp.horario_asignado || '08:00 - 16:00'})
                                </p>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setModalFichaEmpleado(emp);
                                  setNuevoTurnoPuesto(emp.rol || 'camarero');
                                  setDocTitulo('');
                                  setDocArchivos([]);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs text-indigo-700 hover:text-indigo-900 font-bold cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>{docsEmp.length} documento(s) en expediente</span>
                              </button>
                            </div>
                          </div>

                          {/* Bloque 4: Barra de acciones inferior */}
                          <div className="mt-5 pt-4 border-t border-slate-200 flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => iniciarEdicionEmpleado(emp)}
                              className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setModalFichaEmpleado(emp);
                                setNuevoTurnoPuesto(emp.rol || 'camarero');
                                setDocTitulo('');
                                setDocArchivos([]);
                              }}
                              className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>Turnos y Docs</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => alternarEstadoEmpleado(emp)}
                              className={`py-2 px-3 rounded-xl font-black text-xs transition-colors cursor-pointer border ${
                                emp.activo
                                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                              }`}
                              title={emp.activo ? 'Desactivar acceso a este empleado' : 'Activar acceso a este empleado'}
                            >
                              {emp.activo ? 'Desactivar' : 'Activar'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* MODAL ALTA Y EDICIÓN DE EMPLEADO */}
            {modalEmpleadoOpen && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <form
                  onSubmit={guardarEmpleado}
                  className="bg-white border border-slate-300 rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl text-slate-900"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                    <div>
                      <span className="text-[11px] font-black uppercase text-indigo-700 tracking-wider">
                        {editandoEmpleado ? 'Edición de Ficha' : 'Alta en Plantilla'}
                      </span>
                      <h3 className="text-xl font-black text-slate-900 flex items-center gap-2 mt-0.5">
                        {editandoEmpleado ? (
                          <>
                            <Edit className="h-5 w-5 text-indigo-600" />
                            <span>Editando Empleado: {editandoEmpleado.nombre}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-5 w-5 text-indigo-600" />
                            <span>Nuevo Empleado</span>
                          </>
                        )}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={limpiarFormEmpleado}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                      title="Cerrar"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Nombre *</label>
                      <input
                        type="text"
                        required
                        placeholder="Nombre de pila"
                        value={empNombre}
                        onChange={(e) => setEmpNombre(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Apellidos</label>
                      <input
                        type="text"
                        placeholder="Apellidos"
                        value={empApellidos}
                        onChange={(e) => setEmpApellidos(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">DNI / NIE / CIF *</label>
                      <input
                        type="text"
                        required
                        placeholder="12345678X"
                        value={empDniNie}
                        onChange={(e) => setEmpDniNie(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 mt-1.5 uppercase"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Teléfono</label>
                      <input
                        type="tel"
                        placeholder="600 000 000"
                        value={empTelefono}
                        onChange={(e) => setEmpTelefono(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Email Corporativo</label>
                      <input
                        type="email"
                        placeholder="empleado@nexus.es"
                        value={empEmail}
                        onChange={(e) => setEmpEmail(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Fecha de Alta</label>
                      <input
                        type="date"
                        value={empFechaAlta}
                        onChange={(e) => setEmpFechaAlta(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">PIN Acceso (4 dígitos) *</label>
                      <input
                        type="password"
                        required
                        maxLength={4}
                        placeholder="••••"
                        value={empPin}
                        onChange={(e) => setEmpPin(e.target.value)}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-black text-indigo-700 mt-1.5 font-mono tracking-widest text-center"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-600">Rol Operativo *</label>
                      <select
                        value={empRol}
                        onChange={(e) => setEmpRol(e.target.value as 'empleado' | 'admin')}
                        disabled={guardandoEmpleado}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1.5"
                      >
                        <option value="empleado">Empleado / Camarero / Cocina</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </div>
                  </div>

                  {/* CONFIGURACIÓN HORARIO Y TURNO PREVISTO */}
                  <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-300 space-y-4">
                    <p className="text-xs font-black uppercase text-indigo-700 tracking-wider">
                      Turno y Horario Asignado
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Días Previstos</label>
                        <input
                          type="text"
                          placeholder="Ej: Lunes a Viernes"
                          value={empDiasTrabajo}
                          onChange={(e) => setEmpDiasTrabajo(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Franja Horaria Prevista</label>
                        <input
                          type="text"
                          placeholder="Ej: 08:00 - 16:00"
                          value={empHorarioAsignado}
                          onChange={(e) => setEmpHorarioAsignado(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Horas Semanales Contratadas</label>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={empHorasSemanales}
                          onChange={(e) => setEmpHorasSemanales(Number(e.target.value))}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Tolerancia Cortesía (min)</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={empToleranciaMinutos}
                          onChange={(e) => setEmpToleranciaMinutos(Number(e.target.value))}
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 mt-1"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={limpiarFormEmpleado}
                      className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs uppercase cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoEmpleado}
                      className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md"
                    >
                      {guardandoEmpleado
                        ? 'Guardando...'
                        : editandoEmpleado
                        ? 'Actualizar Empleado'
                        : 'Guardar Nuevo Empleado'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* SUB-VISTA 2: HISTÓRICO DE FICHAJES Y CONTROL HORARIO INTELIGENTE */}
            {subtabEmpleados === 'fichajes' && (() => {
              const fichajesVisibles = soloIncidenciasFichajes
                ? fichajesHistorico.filter((f) => f.estado_puntualidad && f.estado_puntualidad !== 'EN_HORA')
                : fichajesHistorico;

              const totalEnHora = fichajesHistorico.filter((f) => f.estado_puntualidad === 'EN_HORA').length;
              const totalIncidencias = fichajesHistorico.filter(
                (f) => f.estado_puntualidad && f.estado_puntualidad !== 'EN_HORA'
              ).length;

              return (
                <div className="bg-white border border-slate-300 rounded-3xl p-6 space-y-4 shadow-sm">
                  {/* FILTROS Y RESUMEN */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-slate-600">Empleado:</span>
                        <select
                          value={filtroFichajeEmpleado}
                          onChange={(e) => setFiltroFichajeEmpleado(e.target.value)}
                          className="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                        >
                          <option value="TODOS">Toda la Plantilla</option>
                          {empleados.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.nombre} {emp.apellidos || ''} ({emp.rol})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-slate-600">Desde:</span>
                        <input
                          type="date"
                          value={filtroFichajeDesde}
                          onChange={(e) => setFiltroFichajeDesde(e.target.value)}
                          className="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-xl">
                        <span className="text-[10px] uppercase font-bold text-slate-600">Hasta:</span>
                        <input
                          type="date"
                          value={filtroFichajeHasta}
                          onChange={(e) => setFiltroFichajeHasta(e.target.value)}
                          className="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={cargarFichajes}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-sm"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Filtrar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSoloIncidenciasFichajes((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                          soloIncidenciasFichajes
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Solo incidencias / desviaciones ({totalIncidencias})</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold">
                        ✓ {totalEnHora} en hora
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 font-bold">
                        {fichajesVisibles.length} mostrados
                      </span>
                    </div>
                  </div>

                  {/* TABLA DE FICHAJES */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 uppercase text-[10px] font-black">
                          <th className="p-3">Fecha y Hora Real</th>
                          <th className="p-3">Hora Prevista vs. Real</th>
                          <th className="p-3">Empleado</th>
                          <th className="p-3">DNI / NIE</th>
                          <th className="p-3">Tipo de Registro</th>
                          <th className="p-3">Observaciones / Auditoría</th>
                          <th className="p-3 text-center">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {cargandoFichajes ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-slate-500">
                              Cargando registros de jornada...
                            </td>
                          </tr>
                        ) : fichajesVisibles.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-8 text-center text-slate-500">
                              No constan registros de fichaje con los filtros seleccionados.
                            </td>
                          </tr>
                        ) : (
                          fichajesVisibles.map((f) => {
                            const d = new Date(f.timestamp_fichaje);
                            const horaRealStr = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                            const tipoNorm = String(f.tipo || '').trim().toLowerCase();
                            const tipoColor =
                              tipoNorm === 'entrada'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : tipoNorm === 'salida'
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : tipoNorm === 'inicio_descanso'
                                ? 'bg-amber-50 text-amber-700 border-amber-300'
                                : 'bg-cyan-50 text-cyan-700 border-cyan-300';

                            const tipoLabel =
                              tipoNorm === 'entrada'
                                ? '🟢 Entrada'
                                : tipoNorm === 'salida'
                                ? '🔴 Salida'
                                : tipoNorm === 'inicio_descanso'
                                ? '☕ Inicio Pausa'
                                : '▶️ Fin Pausa';

                            const badge = obtenerBadgePuntualidad(f.tipo, f.estado_puntualidad, f.diferencia_minutos);
                            const badgeClasses =
                              badge?.tone === 'emerald'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : badge?.tone === 'rose'
                                ? 'bg-rose-50 text-rose-700 border-rose-300'
                                : badge?.tone === 'amber'
                                ? 'bg-amber-50 text-amber-700 border-amber-300'
                                : badge?.tone === 'indigo'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                                : 'bg-slate-100 text-slate-700 border-slate-300';

                            return (
                              <tr key={f.id} className="hover:bg-slate-50 transition-colors">
                                <td className="p-3 font-mono text-slate-800 text-[11px] whitespace-nowrap">
                                  <span className="font-bold text-slate-900 block">{d.toLocaleDateString('es-ES')}</span>
                                  <span className="text-slate-600 text-[10px]">
                                    {d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                  </span>
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                  {(tipoNorm === 'entrada' || tipoNorm === 'salida') ? (
                                    <div className="space-y-1">
                                      <div className="text-[11px] font-mono text-slate-700">
                                        <span className="text-slate-500">Prev:</span>{' '}
                                        <strong className="text-slate-900">{f.hora_prevista ? String(f.hora_prevista).slice(0, 5) : '—'}</strong>
                                        <span className="mx-1 text-slate-400">→</span>
                                        <span className="text-slate-500">Real:</span>{' '}
                                        <strong className="text-slate-900">{horaRealStr}</strong>
                                      </div>
                                      {badge && (
                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeClasses}`}>
                                          {badge.label}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 text-[11px]">Pausa / descanso</span>
                                  )}
                                </td>
                                <td className="p-3">
                                  <span className="font-bold text-slate-900">
                                    {f.empleados?.nombre || 'Empleado'} {f.empleados?.apellidos || ''}
                                  </span>
                                  <span className="text-[10px] text-indigo-700 block uppercase font-bold">
                                    {f.empleados?.rol || ''}
                                  </span>
                                </td>
                                <td className="p-3 font-mono text-slate-700 text-[11px]">
                                  {f.empleados?.dni_nie || '-'}
                                </td>
                                <td className="p-3">
                                  <span className={`px-2.5 py-1 rounded-xl text-xs font-black border ${tipoColor}`}>
                                    {tipoLabel}
                                  </span>
                                </td>
                                <td className="p-3">
                                  <span className="text-slate-700 text-xs block">{f.notas || '-'}</span>
                                  {f.modificado_por && (
                                    <span className="text-[10px] text-amber-700 italic block mt-0.5">
                                      Modificado por: {f.modificado_por} ({f.motivo_modificacion})
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const dt = new Date(f.timestamp_fichaje);
                                        setModalEditarFichaje({
                                          fichaje: f,
                                          fecha: dt.toISOString().split('T')[0],
                                          hora: dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                                          tipo: f.tipo,
                                          motivo: '',
                                          procesando: false
                                        });
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-indigo-700 transition-colors cursor-pointer"
                                      title="Editar / justificar registro de jornada"
                                    >
                                      <Edit className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setModalEliminarFichaje({
                                          fichaje: f,
                                          motivo: '',
                                          procesando: false
                                        })
                                      }
                                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 transition-colors cursor-pointer"
                                      title="Eliminar registro erróneo"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* SUB-VISTA 3: VACACIONES Y PERMISOS */}
            {subtabEmpleados === 'permisos' && (
              <div className="bg-white border border-slate-300 rounded-3xl p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Vacaciones y Permisos del Personal</h3>
                    <p className="text-xs text-slate-600">Aprobación y control de solapamientos en plantilla</p>
                  </div>
                  <span className="text-xs font-bold text-slate-600">{solicitudesPermisos.length} solicitudes</span>
                </div>

                {cargandoPermisos ? (
                  <div className="py-10 text-center text-xs text-slate-500">Cargando solicitudes...</div>
                ) : solicitudesPermisos.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">No hay solicitudes registradas.</div>
                ) : (
                  <div className="space-y-3">
                    {solicitudesPermisos.map((sol) => {
                      const solapados = obtenerSolapamientosPermiso(sol);
                      return (
                        <div key={sol.id} className="p-4 rounded-2xl border border-slate-300 bg-slate-50">
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-slate-900 text-sm">
                                  {sol.empleados?.nombre} {sol.empleados?.apellidos || ''}
                                </span>
                                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-50 border border-indigo-300 text-indigo-700">
                                  {String(sol.tipo || '').replace('_', ' ')}
                                </span>
                              </div>
                              <div className="text-xs text-slate-700 mt-1">
                                📅 {new Date(sol.fecha_inicio).toLocaleDateString('es-ES')} al{' '}
                                {new Date(sol.fecha_fin).toLocaleDateString('es-ES')}
                                {sol.motivo && <span className="text-slate-500 italic ml-2">«{sol.motivo}»</span>}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {sol.estado === 'pendiente' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => resolverSolicitudPermiso(sol.id, 'aprobado')}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                                  >
                                    Aprobar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => resolverSolicitudPermiso(sol.id, 'rechazado')}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                                  >
                                    Rechazar
                                  </button>
                                </>
                              ) : (
                                <span
                                  className={`text-xs font-black uppercase px-3 py-1 rounded-xl border ${
                                    sol.estado === 'aprobado'
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                      : 'bg-rose-50 border-rose-300 text-rose-700'
                                  }`}
                                >
                                  {sol.estado}
                                </span>
                              )}
                            </div>
                          </div>

                          {solapados.length > 0 && (
                            <div className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold">
                              ⚠️ Coincide en fechas con: {solapados.map((s) => `${s.empleados?.nombre} (${s.estado})`).join(', ')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SUB-VISTA 4: SALIDAS ESCAPE ROOM Y ASIGNACIÓN DE MONITORES */}
            {subtabEmpleados === 'escapes' && (
              <div className="bg-white border border-slate-300 rounded-3xl p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Salidas Escape Room y Asignación de Monitores</h3>
                    <p className="text-xs text-slate-600">Conexión en tiempo real con reservas_escape_room</p>
                  </div>
                  <span className="text-xs font-bold text-slate-600">{reservasEscape.length} reservas próximas</span>
                </div>

                {cargandoEscapes ? (
                  <div className="py-10 text-center text-xs text-slate-500">Cargando salidas de Escape Room...</div>
                ) : reservasEscape.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">No hay reservas programadas próximamente.</div>
                ) : (
                  <div className="space-y-3">
                    {reservasEscape.map((r) => (
                      <div key={r.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-300 space-y-3">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-indigo-50 border border-indigo-300 text-indigo-700">
                                {String(r.modalidad || '').toUpperCase()}
                              </span>
                              <span className="text-sm font-black text-slate-900">
                                {r.nombre_contacto} {r.nombre_centro_educativo ? `(${r.nombre_centro_educativo})` : ''}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 mt-1">
                              📅 {new Date(r.fecha_evento + 'T00:00:00').toLocaleDateString('es-ES')} · Hora:{' '}
                              <strong>{r.hora_preferente}</strong> ({r.num_sesiones} sesión/es)
                            </p>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <a
                              href={`tel:${r.telefono_contacto}`}
                              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 flex items-center gap-1"
                            >
                              <Phone className="h-3.5 w-3.5 text-indigo-600" />
                              {r.telefono_contacto}
                            </a>
                            {r.lugar_celebracion && (
                              <a
                                href={`https://maps.google.com/?q=${encodeURIComponent(r.lugar_celebracion)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center gap-1"
                              >
                                <MapPin className="h-3.5 w-3.5" />
                                GPS
                              </a>
                            )}
                            <a
                              href={generarLinkGoogleCalendar(r)}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs flex items-center gap-1"
                            >
                              <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" />
                              Calendar
                            </a>
                          </div>
                        </div>

                        {r.lugar_celebracion && (
                          <div className="text-xs text-slate-700 flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-cyan-700 shrink-0" />
                            <span>{r.lugar_celebracion}</span>
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 text-slate-700">
                            <UserCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                            <span className="font-bold">Monitor responsable:</span>
                            <select
                              value={r.empleado_asignado_id || ''}
                              onChange={(e) => asignarEmpleadoAReservaEscape(r.id, e.target.value)}
                              className="bg-white border border-slate-300 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-900 outline-none cursor-pointer"
                            >
                              <option value="">-- Sin asignar --</option>
                              {empleados
                                .filter((emp) => emp.activo !== false)
                                .map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {emp.nombre} {emp.apellidos || ''}
                                  </option>
                                ))}
                            </select>
                          </div>

                          {r.empleados ? (
                            <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Asignado a {r.empleados.nombre} {r.empleados.apellidos || ''}
                            </span>
                          ) : (
                            <span className="text-xs text-amber-700 font-bold">
                              ⚠️ Pendiente de asignar monitor
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MODAL FICHA DE EMPLEADO: TURNOS SEMANALES Y DOCUMENTOS (CONTRATOS / NÓMINAS) */}
            {modalFichaEmpleado && (
              <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-white border border-slate-300 rounded-3xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl text-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                    <div>
                      <span className="text-[11px] font-black uppercase text-indigo-700 tracking-wider">
                        Expediente de Personal
                      </span>
                      <h3 className="text-xl font-black text-slate-900">
                        {modalFichaEmpleado.nombre} {modalFichaEmpleado.apellidos || ''}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {modalFichaEmpleado.rol?.toUpperCase()} · DNI: {modalFichaEmpleado.dni_nie || '—'} · Tolerancia: ±{modalFichaEmpleado.tolerancia_minutos ?? 5} min
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalFichaEmpleado(null)}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* BLOQUE A: TURNOS SEMANALES */}
                    <div className="bg-[#F8FAFC] border border-slate-300 rounded-2xl p-4 space-y-4">
                      <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <Clock className="h-4 w-4 text-indigo-600" />
                        <span>Turnos Semanales (turnos_semanales)</span>
                      </h4>

                      <form onSubmit={guardarNuevoTurno} className="space-y-2.5 bg-white border border-slate-300 rounded-xl p-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-600">Días / Patrón *</label>
                          <input
                            type="text"
                            required
                            list="patrones-dias-turno"
                            placeholder="Ej: Lunes a Viernes, Sábados (Alternos)..."
                            value={nuevoTurnoDia}
                            onChange={(e) => setNuevoTurnoDia(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 mt-1"
                          />
                          <datalist id="patrones-dias-turno">
                            <option value="Lunes a Viernes" />
                            <option value="Sábados (Alternos)" />
                            <option value="Fines de semana" />
                            <option value="Lunes" />
                            <option value="Martes" />
                            <option value="Miércoles" />
                            <option value="Jueves" />
                            <option value="Viernes" />
                            <option value="Sábado" />
                            <option value="Domingo" />
                          </datalist>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-600">Inicio *</label>
                            <input
                              type="time"
                              required
                              value={nuevoTurnoInicio}
                              onChange={(e) => setNuevoTurnoInicio(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-600">Fin *</label>
                            <input
                              type="time"
                              required
                              value={nuevoTurnoFin}
                              onChange={(e) => setNuevoTurnoFin(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-600">Puesto</label>
                            <input
                              type="text"
                              value={nuevoTurnoPuesto}
                              onChange={(e) => setNuevoTurnoPuesto(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 mt-1"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={guardandoTurno}
                          className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs uppercase cursor-pointer"
                        >
                          {guardandoTurno ? 'Añadiendo...' : '+ Añadir Turno'}
                        </button>
                      </form>

                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {turnosSemanales.filter((t) => t.empleado_id === modalFichaEmpleado.id).length === 0 ? (
                          <p className="text-xs text-slate-500 text-center py-4">
                            No hay turnos registrados en turnos_semanales para este empleado.
                          </p>
                        ) : (
                          turnosSemanales
                            .filter((t) => t.empleado_id === modalFichaEmpleado.id)
                            .map((t) => (
                              <div
                                key={t.id}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                  t.activo !== false
                                    ? 'bg-white border-slate-300'
                                    : 'bg-slate-100 border-slate-300 opacity-60'
                                }`}
                              >
                                <div>
                                  <span className="font-black text-slate-900 block">{t.dia_semana}</span>
                                  <span className="text-[11px] font-mono text-indigo-700 font-bold">
                                    {String(t.hora_inicio).slice(0, 5)} - {String(t.hora_fin).slice(0, 5)}
                                  </span>
                                  {t.puesto && <span className="text-[10px] text-slate-500 ml-2">({t.puesto})</span>}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => alternarEstadoTurno(t)}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                                      t.activo !== false
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                        : 'bg-slate-200 border-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {t.activo !== false ? 'Activo' : 'Inactivo'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => eliminarTurno(t.id)}
                                    className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 cursor-pointer"
                                    title="Eliminar turno"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>

                    {/* BLOQUE B: CONTRATOS Y NÓMINAS (empleado_documentos) */}
                    <div className="bg-[#F8FAFC] border border-slate-300 rounded-2xl p-4 space-y-4">
                      <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        <span>Contratos y Nóminas (Bucket Privado)</span>
                      </h4>

                      <form onSubmit={subirDocumentosEmpleado} className="space-y-2.5 bg-white border border-slate-300 rounded-xl p-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-600">Tipo *</label>
                            <select
                              value={docTipo}
                              onChange={(e) => setDocTipo(e.target.value as any)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 mt-1"
                            >
                              <option value="nomina">Nómina</option>
                              <option value="contrato">Contrato</option>
                              <option value="otro">Otro documento</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] font-black uppercase text-slate-600">Periodo</label>
                            <input
                              type="text"
                              placeholder="Ej: 2026-12 o Indefinido"
                              value={docPeriodo}
                              onChange={(e) => setDocPeriodo(e.target.value)}
                              className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 mt-1"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-600">Título (opcional si subes varios)</label>
                          <input
                            type="text"
                            placeholder="Ej: Nómina Diciembre 2026 / Contrato Indefinido"
                            value={docTitulo}
                            onChange={(e) => setDocTitulo(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 mt-1"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-600">
                            Archivo(s) * (PDF, imágenes...)
                          </label>
                          <input
                            type="file"
                            multiple
                            required
                            accept=".pdf,image/*,.doc,.docx"
                            onChange={(e) => setDocArchivos(Array.from(e.target.files || []))}
                            className="w-full bg-white border border-slate-300 rounded-xl p-1.5 text-xs text-slate-700 mt-1 cursor-pointer"
                          />
                          {docArchivos.length > 0 && (
                            <p className="text-[11px] text-indigo-700 font-semibold mt-1">
                              {docArchivos.length} archivo(s) seleccionado(s)
                            </p>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={subiendoDocs || docArchivos.length === 0}
                          className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{subiendoDocs ? 'Subiendo...' : 'Subir al Expediente'}</span>
                        </button>
                      </form>

                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {empleadoDocumentos.filter((d) => d.empleado_id === modalFichaEmpleado.id).length === 0 ? (
                          <p className="text-xs text-slate-500 text-center py-4">
                            No hay contratos ni nóminas subidos para este empleado.
                          </p>
                        ) : (
                          empleadoDocumentos
                            .filter((d) => d.empleado_id === modalFichaEmpleado.id)
                            .map((d) => (
                              <div
                                key={d.id}
                                className="p-3 rounded-xl bg-white border border-slate-300 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-black text-slate-900 block truncate">{d.titulo}</span>
                                  <span className="text-[10px] uppercase font-bold text-slate-600">
                                    {d.tipo} {d.periodo ? `· ${d.periodo}` : ''}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await abrirDocumentoEmpleadoFirmado(d.archivo_url);
                                      if (!res.ok) {
                                        notificar(res.error || 'Error al abrir documento.', 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 border border-cyan-300 text-cyan-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    <span>Abrir</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => eliminarDocumentoEmpleado(d)}
                                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 cursor-pointer"
                                    title="Eliminar documento"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= PESTAÑA 6: CONFIGURACIÓN FISCAL ================= */}
        {tabActiva === 'configuracion' && (
          <div className="space-y-6">
            <form
              onSubmit={guardarConfiguracionFiscal}
              className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 max-w-2xl space-y-4"
            >
              <h3 className="text-lg font-black text-white">⚙️ Datos Fiscales del Emisor (VeriFactu / Facturación)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-400">Nombre Comercial</label>
                  <input
                    type="text"
                    value={configFiscal.nombre_comercial}
                    onChange={(e) => setConfigFiscal({ ...configFiscal, nombre_comercial: e.target.value })}
                    disabled={guardandoConfigFiscal}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-400">Razón Social</label>
                  <input
                    type="text"
                    value={configFiscal.razon_social}
                    onChange={(e) => setConfigFiscal({ ...configFiscal, razon_social: e.target.value })}
                    disabled={guardandoConfigFiscal}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-400">NIF / CIF</label>
                  <input
                    type="text"
                    value={configFiscal.nif_cif}
                    onChange={(e) => setConfigFiscal({ ...configFiscal, nif_cif: e.target.value })}
                    disabled={guardandoConfigFiscal}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-400">Teléfono</label>
                  <input
                    type="text"
                    value={configFiscal.telefono}
                    onChange={(e) => setConfigFiscal({ ...configFiscal, telefono: e.target.value })}
                    disabled={guardandoConfigFiscal}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-black uppercase text-slate-400">Dirección Fiscal</label>
                  <input
                    type="text"
                    value={configFiscal.direccion_fiscal}
                    onChange={(e) => setConfigFiscal({ ...configFiscal, direccion_fiscal: e.target.value })}
                    disabled={guardandoConfigFiscal}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={guardandoConfigFiscal}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black px-6 py-3 rounded-xl text-xs uppercase"
              >
                {guardandoConfigFiscal ? 'Guardando...' : '💾 Guardar Configuración Fiscal'}
              </button>
            </form>

            {/* Medidores de Cuotas Gratuitas: Supabase (500 MB) y Resend (3.000/mes) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-white">📊 Seguimiento de Cuotas Gratuitas (Infraestructura)</h3>
                  <p className="text-xs text-slate-400">
                    Control preventivo de almacenamiento en Supabase y envíos mensuales en Resend.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={cargarMetricasCuotas}
                  disabled={cargandoCuotas}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cargandoCuotas ? 'animate-spin' : ''}`} />
                  {cargandoCuotas ? 'Actualizando...' : 'Actualizar cuotas'}
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Tarjeta 1: Base de Datos Supabase (500 MB) */}
                {(() => {
                  const mbUsados = metricasBdCuota ? metricasBdCuota.db_bytes / (1024 * 1024) : 0;
                  const porcentajeBd = LIMITE_SUPABASE_DB_MB > 0 ? (mbUsados / LIMITE_SUPABASE_DB_MB) * 100 : 0;
                  const estiloBd = obtenerEstiloCuota(porcentajeBd);

                  return (
                    <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
                            <Database className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-white">Base de Datos Supabase</h4>
                            <p className="text-[11px] text-slate-400">Plan gratuito · Límite {LIMITE_SUPABASE_DB_MB} MB</p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full border text-[11px] font-black ${estiloBd.badgeClass}`}>
                          {estiloBd.etiqueta}
                        </span>
                      </div>

                      {errorCuotaBd ? (
                        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                          <p className="font-bold">Pendiente de activar función RPC en Supabase</p>
                          <p className="text-[11px] text-amber-300/90 mt-1">{errorCuotaBd}</p>
                        </div>
                      ) : (
                        <>
                          <div className="space-y-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <span className={`text-2xl font-black ${estiloBd.textoClass}`}>
                                  {mbUsados.toFixed(2)} MB
                                </span>
                                <span className="text-xs text-slate-400 ml-1.5">
                                  / {LIMITE_SUPABASE_DB_MB} MB
                                </span>
                              </div>
                              <span className={`text-sm font-black ${estiloBd.textoClass}`}>
                                {porcentajeBd.toFixed(1)}%
                              </span>
                            </div>
                            <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                              <div
                                className={`h-full transition-all duration-500 ${estiloBd.barraClass}`}
                                style={{ width: `${Math.min(100, Math.max(0, porcentajeBd))}%` }}
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                              Desglose de registros por tabla
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {TABLAS_CUOTA_LABELS.map((t) => {
                                const filas = metricasBdCuota?.tablas?.[t.key] ?? 0;
                                return (
                                  <div
                                    key={t.key}
                                    className="bg-slate-950/80 border border-slate-800/80 rounded-xl px-3 py-2"
                                  >
                                    <p className="text-[10px] text-slate-400 truncate" title={t.key}>
                                      {t.label}
                                    </p>
                                    <p className="text-sm font-black text-white mt-0.5">
                                      {filas.toLocaleString('es-ES')}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-300">
                          Revisa también el consumo de <strong className="text-white">Egress</strong> y{' '}
                          <strong className="text-white">Realtime</strong> en el panel oficial.
                        </p>
                        <a
                          href={SUPABASE_PANEL_USAGE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-400 hover:text-indigo-300"
                        >
                          Panel Supabase
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })()}

                {/* Tarjeta 2: Envíos de Correo Resend (3.000/mes) */}
                {(() => {
                  const enviadosMes = metricasResendCuota.enviadosMes;
                  const enviadosHoy = metricasResendCuota.enviadosHoy;
                  const limiteResend = metricasResendCuota.limiteMensual || LIMITE_RESEND_MENSUAL;
                  const porcentajeResend = limiteResend > 0 ? (enviadosMes / limiteResend) * 100 : 0;
                  const estiloResend = obtenerEstiloCuota(porcentajeResend);

                  return (
                    <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                            <Mail className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-white">Envíos de Correo Resend</h4>
                            <p className="text-[11px] text-slate-400">
                              Cuota mensual · Límite {limiteResend.toLocaleString('es-ES')} correos/mes
                              {metricasResendCuota.fuente === 'resend_live' && (
                                <span className="text-cyan-400 font-bold"> · En vivo (API Resend)</span>
                              )}
                              {metricasResendCuota.fuente === 'log_local' && (
                                <span className="text-amber-400 font-bold"> · Solo registro local</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full border text-[11px] font-black ${estiloResend.badgeClass}`}>
                          {estiloResend.etiqueta}
                        </span>
                      </div>

                      {errorCuotaResend ? (
                        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                          <p className="font-bold">No se pudo consultar la cuota de Resend</p>
                          <p className="text-[11px] text-amber-300/90 mt-1">{errorCuotaResend}</p>
                        </div>
                      ) : (
                        <>
                          {metricasResendCuota.avisoLive && (
                            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-start gap-2.5">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                              <div>
                                <p className="font-bold">No se pudo leer la cuota en vivo desde Resend</p>
                                <p className="text-[11px] text-amber-300/90 mt-0.5">
                                  Motivo: {metricasResendCuota.avisoLive} Mostrando únicamente los registros guardados en{' '}
                                  <code className="text-amber-200">log_envios_email</code>.
                                </p>
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-3">
                            <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3">
                              <p className="text-[10px] font-black uppercase text-slate-400">Enviados hoy</p>
                              <p className="text-xl font-black text-white mt-0.5">
                                {enviadosHoy.toLocaleString('es-ES')}
                              </p>
                            </div>
                            <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3">
                              <p className="text-[10px] font-black uppercase text-slate-400">Mes en curso</p>
                              <p className={`text-xl font-black mt-0.5 ${estiloResend.textoClass}`}>
                                {enviadosMes.toLocaleString('es-ES')}{' '}
                                <span className="text-xs font-bold text-slate-400">
                                  / {limiteResend.toLocaleString('es-ES')}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-400 font-bold">Uso mensual acumulado</span>
                              <span className={`font-black ${estiloResend.textoClass}`}>
                                {porcentajeResend.toFixed(1)}%
                              </span>
                            </div>
                            <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                              <div
                                className={`h-full transition-all duration-500 ${estiloResend.barraClass}`}
                                style={{ width: `${Math.min(100, Math.max(0, porcentajeResend))}%` }}
                              />
                            </div>
                            {metricasResendCuota.erroresMes > 0 && (
                              <p className="text-[11px] text-slate-400">
                                Intentos fallidos este mes: <strong className="text-rose-300">{metricasResendCuota.erroresMes}</strong>
                              </p>
                            )}
                          </div>

                          {porcentajeResend >= 85 ? (
                            <div className={`rounded-2xl border p-3 flex items-start gap-2.5 text-xs ${estiloResend.alertaClass}`}>
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-black">Alerta crítica (≥ 85% de cuota mensual)</p>
                                <p className="text-[11px] opacity-90 mt-0.5">
                                  Estás cerca del límite gratuito de {LIMITE_RESEND_MENSUAL.toLocaleString('es-ES')} correos/mes. Considera ampliar el plan en Resend para evitar rechazos.
                                </p>
                              </div>
                            </div>
                          ) : porcentajeResend >= 70 ? (
                            <div className={`rounded-2xl border p-3 flex items-start gap-2.5 text-xs ${estiloResend.alertaClass}`}>
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-black">Aviso preventivo (≥ 70% de cuota mensual)</p>
                                <p className="text-[11px] opacity-90 mt-0.5">
                                  Has superado el 70% de los envíos mensuales gratuitos. Vigila el ritmo de envío de tickets por email.
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className={`rounded-2xl border p-3 flex items-center gap-2 text-xs ${estiloResend.alertaClass}`}>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Consumo dentro del rango seguro (&lt; 70% de la cuota mensual).</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
            {/* Copias de Seguridad Manuales (JSON) */}
            <BackupBackofficePanel notificar={notificar} />
          </div>
        )}

        {/* ================= PESTAÑA 7: GUISOS BAJO DEMANDA / PREVENTA ================= */}
        {tabActiva === 'guisos' && (
          <GuisosAdminPanel articulosCatalogo={articulosMaestro} notificar={notificar} />
        )}

        {/* ================= PESTAÑA 8: MESAS Y RESERVAS ================= */}
        {tabActiva === 'mesas' && (
          <MesasReservasPanel notificar={notificar} />
        )}

        {/* ================= PESTAÑA 8B: COMIDAS DE EMPRESA Y NAVIDAD ================= */}
        {tabActiva === 'navidad' && (
          <ComidasNavidadBackofficePanel notificar={notificar} />
        )}

        {/* ================= PESTAÑA 8C: EVENTOS PÚBLICOS ================= */}
        {tabActiva === 'eventos' && (
          <EventosBackofficePanel notificar={notificar} />
        )}

        {/* ================= PESTAÑA 8D: ESCAPE LAB ================= */}
        {tabActiva === 'escape' && (
          <EscapeLabBackofficePanel empleados={empleados} notificar={notificar} />
        )}

        {/* ================= PESTAÑA 9: TARJETAS DE FIDELIZACIÓN ================= */}
        {tabActiva === 'fidelidad' && (
          <FidelidadBackofficePanel notificar={notificar} />
        )}

        {/* ================= PESTAÑA 10: SEGUIMIENTO DE PROYECTOS ================= */}
        {tabActiva === 'proyectos' && (
          <ProyectosBackofficePanel notificar={notificar} />
        )}
      </main>

      {/* ================= MODAL ELABORACIÓN INTERNA DE PRODUCTO / LOTE ================= */}
      {modalElaboracion && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={confirmarElaboracionLote}
            className="bg-[#0f172a] border border-amber-500/40 rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-black text-amber-400">👨‍🍳 Elaborar Producto Compuesto / Lote</h3>
            <p className="text-xs text-slate-300">
              Selecciona las materias primas utilizadas y el producto resultante para descontar ingredientes y sumar el producto elaborado automáticamente.
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Producto Resultante</label>
                <select
                  value={modalElaboracion.articuloDestinoId}
                  onChange={(e) =>
                    setModalElaboracion({ ...modalElaboracion, articuloDestinoId: e.target.value })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                >
                  <option value="">Elegir producto elaborado...</option>
                  {articulosMaestro.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre} ({a.unidad_medida})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Cant. Obtenida</label>
                <input
                  type="number"
                  step="0.01"
                  value={modalElaboracion.cantidadResultante}
                  onChange={(e) =>
                    setModalElaboracion({ ...modalElaboracion, cantidadResultante: e.target.value })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-emerald-400 mt-1"
                />
              </div>
            </div>

            <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-800 space-y-3">
              <label className="text-[10px] font-black uppercase text-amber-300">
                Añadir Materias Primas Consumidas
              </label>
              <div className="grid grid-cols-12 gap-2">
                <select
                  value={elabIngSelId}
                  onChange={(e) => setElabIngSelId(e.target.value)}
                  className="col-span-6 bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                >
                  <option value="">Materia prima...</option>
                  {articulosMaestro.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre} (Stock: {a.stock_actual} {a.unidad_medida})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={elabIngCant}
                  onChange={(e) => setElabIngCant(e.target.value)}
                  className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
                <select
                  value={elabIngUnidad}
                  onChange={(e) => setElabIngUnidad(e.target.value as UnidadMedida)}
                  className="col-span-2 bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white"
                >
                  <option value="ud">ud</option>
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                  <option value="ml">ml</option>
                  <option value="l">l</option>
                </select>
                <button
                  type="button"
                  onClick={agregarIngredienteAElaboracion}
                  className="col-span-2 bg-amber-600 text-white font-black rounded-lg text-xs"
                >
                  +
                </button>
              </div>

              {modalElaboracion.ingredientesUsados.map((ing, i) => (
                <div key={i} className="flex justify-between items-center text-xs bg-slate-900 px-3 py-1.5 rounded-lg">
                  <span>
                    {ing.nombre} · {ing.cantidad} {ing.unidad_uso}
                  </span>
                  <button
                    type="button"
                    onClick={() => eliminarIngredienteElaboracion(i)}
                    className="text-rose-400 font-black"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalElaboracion(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalElaboracion.procesando}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black text-xs uppercase"
              >
                {modalElaboracion.procesando ? 'Procesando...' : 'Confirmar Elaboración'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL DETALLE ALERTAS DE STOCK BAJO ================= */}
      {modalAlertasStock && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 max-w-2xl w-full space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-white">
                  ⚠️ Alertas de Stock Bajo ({metricasResumen.alertasStock.length})
                </h3>
                <p className="text-xs text-slate-400">
                  Artículos activos de articulos_cafeteria con stock negativo o igual/inferior al mínimo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAlertasStock(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
              >
                ✕ Cerrar
              </button>
            </div>

            <div className="overflow-x-auto max-h-96 border border-slate-800 rounded-2xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                    <th className="p-3">Artículo</th>
                    <th className="p-3">Categoría</th>
                    <th className="p-3 text-right">Stock Actual</th>
                    <th className="p-3 text-right">Mínimo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {metricasResumen.alertasStock.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-emerald-400 font-bold">
                        No hay artículos en alerta de stock bajo.
                      </td>
                    </tr>
                  ) : (
                    metricasResumen.alertasStock.map((art) => (
                      <tr key={art.id} className="hover:bg-slate-900/40">
                        <td className="p-3 font-bold text-white">{art.nombre}</td>
                        <td className="p-3 text-slate-400">{art.categoria || '—'}</td>
                        <td className="p-3 text-right font-black text-rose-400">
                          {Number(art.stock_actual ?? 0).toFixed(2)} {art.unidad_medida || 'ud'}
                        </td>
                        <td className="p-3 text-right text-slate-400">
                          {Number(art.stock_minimo ?? 0).toFixed(2)} {art.unidad_medida || 'ud'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAlertasStock(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalAlertasStock(false);
                  setSoloAlertasStock(true);
                  setTabActiva('inventario');
                }}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase"
              >
                📦 Ir a Stock (filtrado)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL AJUSTE DE STOCK / MERMA / RECUENTO ================= */}
      {modalAjusteStock && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={procesarAjusteStock}
            className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <h3 className="text-lg font-black text-white">
              {modalAjusteStock.tipo === 'MERMA' ? '🗑️ Registrar Merma' : '📋 Recuento Físico de Stock'}
            </h3>
            <p className="text-xs text-slate-300">
              Artículo: <strong>{modalAjusteStock.articulo.nombre}</strong> (Actual:{' '}
              {modalAjusteStock.articulo.stock_actual} {modalAjusteStock.articulo.unidad_medida})
            </p>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">
                {modalAjusteStock.tipo === 'MERMA' ? 'Cantidad a descontar' : 'Stock real contado físicamente'}
              </label>
              <input
                type="number"
                step="0.01"
                value={modalAjusteStock.cantidad}
                onChange={(e) => setModalAjusteStock({ ...modalAjusteStock, cantidad: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm font-black text-white mt-1"
              />
            </div>
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">Motivo / Observación</label>
              <input
                type="text"
                value={modalAjusteStock.motivo}
                onChange={(e) => setModalAjusteStock({ ...modalAjusteStock, motivo: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAjusteStock(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalAjusteStock.procesando}
                className="px-5 py-2 rounded-xl bg-indigo-600 disabled:opacity-50 text-white text-xs font-black uppercase"
              >
                {modalAjusteStock.procesando ? 'Guardando...' : 'Aplicar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL CIERRE DE CAJA (Z) ================= */}
      {modalCierreZ && (() => {
        const contadoNum = parseFloat(modalCierreZ.efectivoRealInput);
        const tieneContado = !isNaN(contadoNum) && contadoNum >= 0;
        const descuadrePrev = tieneContado
          ? redondearMoneda(contadoNum - modalCierreZ.efectivoEsperado)
          : null;
        const posibleOlvidoFondo =
          tieneContado && modalCierreZ.fondoInicial > 0 && contadoNum < modalCierreZ.fondoInicial;

        return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0f172a] border border-rose-500/40 rounded-3xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-black text-white">🔒 Cierre de Caja #{modalCierreZ.id} (Z)</h3>
            <div className="bg-slate-950 p-4 rounded-2xl space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Fondo Inicial:</span>
                <span className="font-bold font-mono">{modalCierreZ.fondoInicial.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Ventas en Efectivo:</span>
                <span className="font-bold font-mono text-emerald-400">+{modalCierreZ.ventasEfectivo.toFixed(2)} €</span>
              </div>
              {(modalCierreZ.entradasManuales !== 0 || modalCierreZ.salidasManuales !== 0 || modalCierreZ.cambiosMetodos !== 0) && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Entradas / Retiradas Manuales:</span>
                  <span className="font-bold font-mono">
                    +{(modalCierreZ.entradasManuales + modalCierreZ.cambiosMetodos).toFixed(2)} € / -
                    {modalCierreZ.salidasManuales.toFixed(2)} €
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-black text-amber-400">
                <span>Efectivo Teórico Total:</span>
                <span className="font-mono">{modalCierreZ.efectivoEsperado.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <span className="text-sky-400 font-bold">Ventas en Tarjeta:</span>
                <span className="font-bold font-mono text-sky-300">{modalCierreZ.ventasTarjeta.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                <span>Fondo / Remanente que queda en caja al cierre:</span>
                <span className="font-bold font-mono text-slate-200">{modalCierreZ.fondoInicial.toFixed(2)} €</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase text-slate-400">
                Efectivo Real Contado en Cajón (Fondo inicial + Ventas en efectivo) (€)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder={modalCierreZ.efectivoEsperado.toFixed(2)}
                value={modalCierreZ.efectivoRealInput}
                onChange={(e) => setModalCierreZ({ ...modalCierreZ, efectivoRealInput: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-lg font-black font-mono text-white mt-1"
              />
              {tieneContado && descuadrePrev !== null && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Efectivo Real Contado:</span>
                    <span className="font-mono font-bold text-white">{contadoNum.toFixed(2)} €</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Descuadre estimado:</span>
                    <span
                      className={`font-mono font-black ${
                        descuadrePrev === 0
                          ? 'text-emerald-400'
                          : descuadrePrev < 0
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {descuadrePrev > 0 ? '+' : ''}
                      {descuadrePrev.toFixed(2)} €
                    </span>
                  </div>
                </div>
              )}
              {posibleOlvidoFondo && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-[11px] text-rose-200">
                  <strong>Atención:</strong> El importe introducido ({contadoNum.toFixed(2)} €) es inferior al fondo inicial ({modalCierreZ.fondoInicial.toFixed(2)} €). Introduce el total físico del cajón (fondo + ventas).
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setModalCierreZ(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarCerrarCajaZ}
                disabled={modalCierreZ.procesando}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-xs uppercase"
              >
                {modalCierreZ.procesando ? 'Cerrando...' : 'Confirmar Cierre e Imprimir Z'}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ================= MODAL FACTURA RECTIFICATIVA ================= */}
      {modalRectificativa && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={confirmarFacturaRectificativa}
            className="bg-[#0f172a] border border-rose-500/40 rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <h3 className="text-lg font-black text-rose-400">
              ↩️ Emitir Factura Rectificativa de {modalRectificativa.factura.numero_completo}
            </h3>
            <p className="text-xs text-slate-300">
              Se emitirá un documento serie R con importe negativo y se devolverá el stock de los artículos al almacén.
            </p>
            <input
              type="text"
              required
              placeholder="Motivo legal de la devolución / rectificación..."
              value={modalRectificativa.motivo}
              onChange={(e) => setModalRectificativa({ ...modalRectificativa, motivo: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalRectificativa(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalRectificativa.procesando}
                className="px-5 py-2 rounded-xl bg-rose-600 disabled:opacity-50 text-white text-xs font-black uppercase"
              >
                {modalRectificativa.procesando ? 'Emitiendo...' : 'Emitir Rectificativa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL FACTURA NOMINATIVA ================= */}
      {modalFacturaNominativa && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={confirmarFacturaNominativa}
            className="bg-[#0f172a] border border-indigo-500/40 rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <h3 className="text-lg font-black text-indigo-400">
              🏢 Emitir Factura Nominativa (Canje de {modalFacturaNominativa.factura.numero_completo})
            </h3>
            <input
              type="text"
              required
              placeholder="Razón Social o Nombre Completo *"
              value={modalFacturaNominativa.razonSocial}
              onChange={(e) =>
                setModalFacturaNominativa({ ...modalFacturaNominativa, razonSocial: e.target.value })
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white"
            />
            <input
              type="text"
              required
              placeholder="NIF / CIF / NIE *"
              value={modalFacturaNominativa.nifCif}
              onChange={(e) => setModalFacturaNominativa({ ...modalFacturaNominativa, nifCif: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white"
            />
            <input
              type="text"
              placeholder="Domicilio Fiscal completo"
              value={modalFacturaNominativa.direccion}
              onChange={(e) =>
                setModalFacturaNominativa({ ...modalFacturaNominativa, direccion: e.target.value })
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white"
            />
            <input
              type="email"
              placeholder="Email del cliente (opcional para envío de ticket)"
              value={modalFacturaNominativa.email || ''}
              onChange={(e) =>
                setModalFacturaNominativa({ ...modalFacturaNominativa, email: e.target.value })
              }
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-bold text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalFacturaNominativa(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalFacturaNominativa.procesando}
                className="px-5 py-2 rounded-xl bg-indigo-600 disabled:opacity-50 text-white text-xs font-black uppercase"
              >
                {modalFacturaNominativa.procesando ? 'Generando...' : 'Emitir e Imprimir'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL AÑADIR FICHAJE MANUAL ================= */}
      {modalFichajeManual && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={guardarFichajeManual}
            className="bg-[#0f172a] border border-cyan-500/40 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-cyan-400 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                <span>Añadir Fichaje Manual</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalFichajeManual(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">Empleado *</label>
              <select
                required
                value={manualEmpId}
                onChange={(e) => setManualEmpId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              >
                <option value="">-- Selecciona el empleado --</option>
                {empleados.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nombre} {emp.apellidos || ''} ({emp.dni_nie || emp.rol})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Fecha *</label>
                <input
                  type="date"
                  required
                  value={manualFecha}
                  onChange={(e) => setManualFecha(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Hora (HH:mm) *</label>
                <input
                  type="time"
                  required
                  value={manualHora}
                  onChange={(e) => setManualHora(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold text-white mt-1"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">Tipo de Registro *</label>
              <select
                value={manualTipo}
                onChange={(e) => setManualTipo(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              >
                <option value="entrada">🟢 Entrada al turno</option>
                <option value="inicio_descanso">☕ Inicio de Pausa / Café</option>
                <option value="fin_descanso">▶️ Fin de Pausa / Regreso al turno</option>
                <option value="salida">🔴 Salida del turno</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">
                Motivo / Justificación del Fichaje Manual *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Olvido de fichaje al ingresar, confirmado por encargado"
                value={manualMotivo}
                onChange={(e) => setManualMotivo(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setModalFichajeManual(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoFichajeManual}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-black text-xs uppercase"
              >
                {guardandoFichajeManual ? 'Registrando...' : 'Registrar Fichaje'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL EDITAR FICHAJE ================= */}
      {modalEditarFichaje && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={confirmarEditarFichaje}
            className="bg-[#0f172a] border border-indigo-500/40 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-indigo-400 flex items-center gap-2">
                <Edit className="h-4 w-4" />
                <span>Modificar Registro de Jornada</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalEditarFichaje(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Empleado:{' '}
              <strong className="text-white">
                {modalEditarFichaje.fichaje.empleados?.nombre} {modalEditarFichaje.fichaje.empleados?.apellidos || ''}
              </strong>
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Fecha *</label>
                <input
                  type="date"
                  required
                  value={modalEditarFichaje.fecha}
                  onChange={(e) => setModalEditarFichaje({ ...modalEditarFichaje, fecha: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-400">Hora (HH:mm) *</label>
                <input
                  type="time"
                  required
                  value={modalEditarFichaje.hora}
                  onChange={(e) => setModalEditarFichaje({ ...modalEditarFichaje, hora: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold text-white mt-1"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">Tipo de Registro *</label>
              <select
                value={modalEditarFichaje.tipo}
                onChange={(e) => setModalEditarFichaje({ ...modalEditarFichaje, tipo: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              >
                <option value="entrada">🟢 Entrada</option>
                <option value="inicio_descanso">☕ Inicio de Pausa</option>
                <option value="fin_descanso">▶️ Fin de Pausa</option>
                <option value="salida">🔴 Salida</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">
                Motivo de la Corrección (Obligatorio por ley para traza de auditoría) *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Corrección de hora por error en marcaje"
                value={modalEditarFichaje.motivo}
                onChange={(e) => setModalEditarFichaje({ ...modalEditarFichaje, motivo: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setModalEditarFichaje(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalEditarFichaje.procesando}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-xs uppercase"
              >
                {modalEditarFichaje.procesando ? 'Guardando...' : 'Guardar Corrección'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL ELIMINAR FICHAJE ================= */}
      {modalEliminarFichaje && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={confirmarEliminarFichaje}
            className="bg-[#0f172a] border border-rose-500/40 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-rose-400 flex items-center gap-2">
                <Trash2 className="h-4 w-4" />
                <span>Confirmar Eliminación de Fichaje</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalEliminarFichaje(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-rose-950/20 border border-rose-900/40 rounded-2xl p-3 text-xs text-rose-300">
              <p>
                Vas a eliminar el registro de <strong>{modalEliminarFichaje.fichaje.tipo}</strong> del empleado{' '}
                <strong>
                  {modalEliminarFichaje.fichaje.empleados?.nombre} {modalEliminarFichaje.fichaje.empleados?.apellidos || ''}
                </strong>{' '}
                del {new Date(modalEliminarFichaje.fichaje.timestamp_fichaje).toLocaleString('es-ES')}.
              </p>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">
                Motivo de la Eliminación (Obligatorio para auditoría) *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Registro duplicado por error de pulsación"
                value={modalEliminarFichaje.motivo}
                onChange={(e) => setModalEliminarFichaje({ ...modalEliminarFichaje, motivo: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setModalEliminarFichaje(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={modalEliminarFichaje.procesando}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-xs uppercase"
              >
                {modalEliminarFichaje.procesando ? 'Eliminando...' : 'Eliminar Registro'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
