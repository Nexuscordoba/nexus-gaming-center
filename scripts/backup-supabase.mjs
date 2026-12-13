#!/usr/bin/env node
/**
 * Script de copia de seguridad automática para Café Bar Nexus (Supabase).
 *
 * Variables de entorno requeridas:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *
 * Variables opcionales:
 *   - BACKUP_OUTPUT_DIR (por defecto: ./backups)
 *   - BACKUP_RETENTION_DAYS (por defecto: 30; 0 desactiva limpieza local)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const TABLAS_CRITICAS = [
  // Facturación y Caja
  'facturas_tickets',
  'series_facturacion',
  'caja_diaria',
  'cierres_caja',
  'movimientos_caja_manual',
  'movimientos_generales',
  'tickets_barra',
  'cuentas_abiertas',
  'comandas_cocina',

  // Carta y Stock
  'categorias_cafeteria',
  'productos_carta',
  'articulos_cafeteria',
  'escandallos_cafeteria',
  'movimientos_stock',
  'proveedores',

  // Fidelización
  'tarjetas_fidelizacion',
  'movimientos_fidelizacion',

  // Reservas y Menú Semanal / Guisos
  'mesas_local',
  'reservas_mesas',
  'menu_diario_semanal',
  'guisos_programados',
  'reservas_guisos',
  'newsletter_guisos',
  'sugerencias_guisos',
  'reservas_escape_room',
  'escape_noches_cafeteria',

  // Configuración y Personal
  'configuracion_fiscal',
  'configuracion_local',
  'config_guisos',
  'empleados',
  'fichajes',
  'turnos_semanales',
  'solicitudes_permisos',
  'empleado_documentos',
  'log_envios_email'
];

const PAGE_SIZE = 1000;

function obtenerPartesFechaMadrid(fecha = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(formatter.formatToParts(fecha).map((p) => [p.type, p.value]));
  return parts;
}

function generarNombreArchivo(fecha = new Date()) {
  const p = obtenerPartesFechaMadrid(fecha);
  return `backup-nexus-${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}.json`;
}

async function leerTablaCompleta(supabase, tabla) {
  const rows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tabla)
      .select('*')
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      return { rows: [], error };
    }

    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return { rows, error: null };
}

async function limpiarBackupsAntiguos(outputDir, retentionDays) {
  if (!retentionDays || retentionDays <= 0) return 0;
  const limiteMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const entries = await fs.readdir(outputDir, { withFileTypes: true });
  let eliminados = 0;

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/^backup-nexus-\d{4}-\d{2}-\d{2}-\d{4}\.json$/i.test(entry.name)) continue;
    const fullPath = path.join(outputDir, entry.name);
    const stat = await fs.stat(fullPath);
    if (stat.mtimeMs < limiteMs) {
      await fs.unlink(fullPath);
      eliminados++;
    }
  }
  return eliminados;
}

async function main() {
  const DEFAULT_SUPABASE_URL = 'https://buwzeodmfhagcrvqjuim.supabase.co';
  const supabaseUrl =
    (process.env.SUPABASE_URL || '').trim() ||
    (process.env.VITE_SUPABASE_URL || '').trim() ||
    DEFAULT_SUPABASE_URL;
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const outputDir = path.resolve(process.env.BACKUP_OUTPUT_DIR || './backups');
  const retentionDays = Number.parseInt(process.env.BACKUP_RETENTION_DAYS || '30', 10);

  if (!serviceRoleKey) {
    console.error(
      'ERROR: Falta la variable de entorno obligatoria SUPABASE_SERVICE_ROLE_KEY.'
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  const ahora = new Date();
  const archivo = generarNombreArchivo(ahora);
  const p = obtenerPartesFechaMadrid(ahora);
  const fechaLocal = `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second} (Europe/Madrid)`;

  console.log(`\n=== Iniciando copia de seguridad Café Bar Nexus ===`);
  console.log(`Fecha: ${fechaLocal}`);
  console.log(`Tablas a exportar: ${TABLAS_CRITICAS.length}\n`);

  const tablasDatos = {};
  const resumen = [];

  for (const tabla of TABLAS_CRITICAS) {
    const { rows, error } = await leerTablaCompleta(supabase, tabla);

    if (!error) {
      tablasDatos[tabla] = rows;
      resumen.push({ tabla, registros: rows.length, estado: 'ok' });
      console.log(`  [OK]   ${tabla.padEnd(28)} -> ${rows.length} registros`);
      continue;
    }

    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    const noExiste = code === 'PGRST205' || code === '42P01' || msg.toLowerCase().includes('does not exist');

    tablasDatos[tabla] = [];
    if (noExiste) {
      resumen.push({ tabla, registros: 0, estado: 'no_encontrada', detalle: msg });
      console.warn(`  [SKIP] ${tabla.padEnd(28)} -> tabla no encontrada en el esquema (${msg})`);
    } else {
      resumen.push({ tabla, registros: 0, estado: 'error', detalle: msg });
      console.error(`  [ERR]  ${tabla.padEnd(28)} -> ${msg}`);
    }
  }

  const tablasExportadas = resumen.filter((r) => r.estado === 'ok').length;
  const tablasConError = resumen.filter((r) => r.estado === 'error').length;
  const totalRegistros = resumen.reduce((acc, r) => acc + r.registros, 0);

  const payload = {
    metadata: {
      proyecto: 'Café Bar Nexus',
      esquema: 'public',
      origen: 'script-automatico-service-role',
      version: '1.0',
      fecha_generacion: ahora.toISOString(),
      fecha_local: fechaLocal,
      archivo,
      total_tablas: TABLAS_CRITICAS.length,
      tablas_exportadas: tablasExportadas,
      total_registros: totalRegistros
    },
    resumen,
    tablas: tablasDatos
  };

  await fs.mkdir(outputDir, { recursive: true });
  const rutaSalida = path.join(outputDir, archivo);
  await fs.writeFile(rutaSalida, JSON.stringify(payload, null, 2), 'utf8');

  const stat = await fs.stat(rutaSalida);
  const eliminados = await limpiarBackupsAntiguos(outputDir, Number.isFinite(retentionDays) ? retentionDays : 30);

  console.log(`\n=== Resumen ===`);
  console.log(`Archivo generado : ${rutaSalida}`);
  console.log(`Tamaño           : ${(stat.size / 1024).toFixed(1)} KB`);
  console.log(`Tablas exportadas: ${tablasExportadas} / ${TABLAS_CRITICAS.length}`);
  console.log(`Total registros  : ${totalRegistros}`);
  if (eliminados > 0) {
    console.log(`Backups antiguos eliminados (> ${retentionDays} días): ${eliminados}`);
  }

  if (tablasConError > 0 || tablasExportadas === 0) {
    console.error(`\nERROR: La copia finalizó con ${tablasConError} error(es).`);
    process.exit(1);
  }

  console.log(`\nCopia de seguridad completada con éxito.\n`);
}

main().catch((err) => {
  console.error('Error fatal en backup-supabase.mjs:', err);
  process.exit(1);
});
