import { supabase } from './supabase';
import { obtenerPinSesionStaff } from './fidelidadService';

export interface TablaBackupDef {
  nombre: string;
  grupo: 'Facturación y Caja' | 'Carta y Stock' | 'Fidelización' | 'Reservas y Menú' | 'Configuración y Personal';
  etiqueta: string;
}

export const TABLAS_CRITICAS_BACKUP: TablaBackupDef[] = [
  // Facturación y Caja
  { nombre: 'facturas_tickets', grupo: 'Facturación y Caja', etiqueta: 'Facturas y Tickets' },
  { nombre: 'series_facturacion', grupo: 'Facturación y Caja', etiqueta: 'Series de Facturación' },
  { nombre: 'caja_diaria', grupo: 'Facturación y Caja', etiqueta: 'Cajas Diarias' },
  { nombre: 'cierres_caja', grupo: 'Facturación y Caja', etiqueta: 'Cierres de Caja (Z)' },
  { nombre: 'movimientos_caja_manual', grupo: 'Facturación y Caja', etiqueta: 'Movimientos Manuales de Caja' },
  { nombre: 'movimientos_generales', grupo: 'Facturación y Caja', etiqueta: 'Ingresos y Gastos Generales' },
  { nombre: 'tickets_barra', grupo: 'Facturación y Caja', etiqueta: 'Tickets de Barra' },
  { nombre: 'cuentas_abiertas', grupo: 'Facturación y Caja', etiqueta: 'Cuentas Abiertas' },
  { nombre: 'comandas_cocina', grupo: 'Facturación y Caja', etiqueta: 'Comandas de Cocina' },

  // Carta y Stock
  { nombre: 'categorias_cafeteria', grupo: 'Carta y Stock', etiqueta: 'Categorías de Cafetería' },
  { nombre: 'productos_carta', grupo: 'Carta y Stock', etiqueta: 'Productos de Carta' },
  { nombre: 'articulos_cafeteria', grupo: 'Carta y Stock', etiqueta: 'Artículos e Ingredientes' },
  { nombre: 'escandallos_cafeteria', grupo: 'Carta y Stock', etiqueta: 'Escandallos / Recetas' },
  { nombre: 'movimientos_stock', grupo: 'Carta y Stock', etiqueta: 'Movimientos de Stock' },
  { nombre: 'proveedores', grupo: 'Carta y Stock', etiqueta: 'Proveedores' },

  // Fidelización
  { nombre: 'tarjetas_fidelizacion', grupo: 'Fidelización', etiqueta: 'Tarjetas de Fidelización' },
  { nombre: 'movimientos_fidelizacion', grupo: 'Fidelización', etiqueta: 'Movimientos de Fidelización' },

  // Reservas y Menú
  { nombre: 'mesas_local', grupo: 'Reservas y Menú', etiqueta: 'Mesas del Local' },
  { nombre: 'reservas_mesas', grupo: 'Reservas y Menú', etiqueta: 'Reservas de Mesas' },
  { nombre: 'menu_diario_semanal', grupo: 'Reservas y Menú', etiqueta: 'Menú Semanal / Diario' },
  { nombre: 'guisos_programados', grupo: 'Reservas y Menú', etiqueta: 'Guisos Programados' },
  { nombre: 'reservas_guisos', grupo: 'Reservas y Menú', etiqueta: 'Reservas de Guisos' },
  { nombre: 'newsletter_guisos', grupo: 'Reservas y Menú', etiqueta: 'Suscriptores Newsletter Guisos' },
  { nombre: 'sugerencias_guisos', grupo: 'Reservas y Menú', etiqueta: 'Sugerencias de Guisos' },
  { nombre: 'reservas_escape_room', grupo: 'Reservas y Menú', etiqueta: 'Reservas Escape Room' },
  { nombre: 'escape_noches_cafeteria', grupo: 'Reservas y Menú', etiqueta: 'Noches Escape Cafetería' },

  // Configuración y Personal
  { nombre: 'configuracion_fiscal', grupo: 'Configuración y Personal', etiqueta: 'Configuración Fiscal' },
  { nombre: 'configuracion_local', grupo: 'Configuración y Personal', etiqueta: 'Configuración del Local' },
  { nombre: 'config_guisos', grupo: 'Configuración y Personal', etiqueta: 'Configuración de Guisos' },
  { nombre: 'empleados', grupo: 'Configuración y Personal', etiqueta: 'Empleados' },
  { nombre: 'fichajes', grupo: 'Configuración y Personal', etiqueta: 'Fichajes' },
  { nombre: 'turnos_semanales', grupo: 'Configuración y Personal', etiqueta: 'Turnos Semanales' },
  { nombre: 'solicitudes_permisos', grupo: 'Configuración y Personal', etiqueta: 'Solicitudes de Permisos' },
  { nombre: 'empleado_documentos', grupo: 'Configuración y Personal', etiqueta: 'Documentos de Empleados' },
  { nombre: 'log_envios_email', grupo: 'Configuración y Personal', etiqueta: 'Registro de Envíos Email' }
];

export interface BackupResumenTabla {
  tabla: string;
  grupo: TablaBackupDef['grupo'];
  etiqueta: string;
  registros: number;
  estado: 'ok' | 'restringida' | 'error';
  detalle?: string;
}

export interface BackupResultado {
  archivo: string;
  fechaIso: string;
  fechaLegible: string;
  totalTablas: number;
  tablasExportadas: number;
  totalRegistros: number;
  tamanoBytes: number;
  resumen: BackupResumenTabla[];
}

const PAGE_SIZE = 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function generarNombreArchivoBackup(fecha: Date = new Date()): string {
  const yyyy = fecha.getFullYear();
  const mm = pad2(fecha.getMonth() + 1);
  const dd = pad2(fecha.getDate());
  const hh = pad2(fecha.getHours());
  const min = pad2(fecha.getMinutes());
  return `backup-nexus-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

function esErrorPermisoORls(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42501' ||
    code === 'PGRST301' ||
    msg.includes('permission denied') ||
    msg.includes('row-level security') ||
    msg.includes('jwt')
  );
}

async function leerTablaPaginada(tabla: string): Promise<{
  rows: Record<string, unknown>[];
  error: { code?: string; message?: string } | null;
}> {
  const rows: Record<string, unknown>[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tabla)
      .select('*')
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      return { rows: [], error };
    }

    const batch = (data || []) as Record<string, unknown>[];
    rows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return { rows, error: null };
}

export async function exportarCopiaSeguridadManual(
  onProgress?: (info: { actual: number; total: number; tabla: string }) => void
): Promise<BackupResultado> {
  const ahora = new Date();
  const archivo = generarNombreArchivoBackup(ahora);
  const fechaIso = ahora.toISOString();
  const fechaLegible = ahora.toLocaleString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const tablasDatos: Record<string, Record<string, unknown>[]> = {};
  const resumen: BackupResumenTabla[] = [];

  for (let i = 0; i < TABLAS_CRITICAS_BACKUP.length; i++) {
    const def = TABLAS_CRITICAS_BACKUP[i];
    onProgress?.({
      actual: i + 1,
      total: TABLAS_CRITICAS_BACKUP.length,
      tabla: def.nombre
    });

    const { rows, error } = await leerTablaPaginada(def.nombre);

    if (!error) {
      tablasDatos[def.nombre] = rows;
      resumen.push({
        tabla: def.nombre,
        grupo: def.grupo,
        etiqueta: def.etiqueta,
        registros: rows.length,
        estado: 'ok'
      });
      continue;
    }

    // Fallback para tarjetas_fidelizacion mediante RPC si RLS bloquea lectura directa con anon key
    if (def.nombre === 'tarjetas_fidelizacion' && esErrorPermisoORls(error)) {
      const pin = obtenerPinSesionStaff();
      if (pin) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('fidelidad_buscar_tarjetas', {
          p_query: '',
          p_solo_activas: false,
          p_pin: pin
        });
        if (!rpcErr && Array.isArray(rpcData)) {
          const rpcRows = rpcData as Record<string, unknown>[];
          tablasDatos[def.nombre] = rpcRows;
          resumen.push({
            tabla: def.nombre,
            grupo: def.grupo,
            etiqueta: def.etiqueta,
            registros: rpcRows.length,
            estado: 'ok',
            detalle: 'Exportada vía RPC de personal (máx. 100 últimas)'
          });
          continue;
        }
      }
    }

    tablasDatos[def.nombre] = [];
    const esRestringida = esErrorPermisoORls(error);
    resumen.push({
      tabla: def.nombre,
      grupo: def.grupo,
      etiqueta: def.etiqueta,
      registros: 0,
      estado: esRestringida ? 'restringida' : 'error',
      detalle: esRestringida
        ? 'Protegida por RLS en cliente (se incluye completa en la copia automática con service_role)'
        : error.message || 'Error al consultar la tabla'
    });
  }

  const tablasExportadas = resumen.filter((r) => r.estado === 'ok').length;
  const totalRegistros = resumen.reduce((acc, r) => acc + r.registros, 0);

  const payload = {
    metadata: {
      proyecto: 'Café Bar Nexus',
      esquema: 'public',
      origen: 'backoffice-manual',
      version: '1.0',
      fecha_generacion: fechaIso,
      fecha_local: fechaLegible,
      archivo,
      total_tablas: TABLAS_CRITICAS_BACKUP.length,
      tablas_exportadas: tablasExportadas,
      total_registros: totalRegistros
    },
    resumen,
    tablas: tablasDatos
  };

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = archivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    archivo,
    fechaIso,
    fechaLegible,
    totalTablas: TABLAS_CRITICAS_BACKUP.length,
    tablasExportadas,
    totalRegistros,
    tamanoBytes: blob.size,
    resumen
  };
}
