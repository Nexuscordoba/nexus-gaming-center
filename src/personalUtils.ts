// src/personalUtils.ts
import { supabase } from './supabase';

export const BUCKET_EMPLEADO_DOCUMENTOS = 'empleado_documentos';

export interface TurnoSemanal {
  id: string;
  empleado_id: string;
  dia_semana: string;
  hora_inicio: string;
  hora_fin: string;
  puesto?: string | null;
  activo?: boolean | null;
}

export type EstadoPuntualidad = 'EN_HORA' | 'TARDE' | 'ANTICIPADA' | 'EXTRA' | 'SIN_TURNO';

export interface ResultadoPuntualidad {
  hora_prevista: string | null;
  diferencia_minutos: number | null;
  estado_puntualidad: EstadoPuntualidad | null;
  turno_id: string | null;
}

const DIAS_SEMANA_NORM = [
  'domingo',
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado'
] as const;

const MAP_DIA_INDEX: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6
};

export function normalizarTexto(texto: string): string {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Determina si la fecha de un fichaje encaja con la descripción `dia_semana` de un turno.
 */
export function diaEncajaConTurno(fecha: Date, diaSemanaTurno: string): boolean {
  if (Number.isNaN(fecha.getTime())) return false;
  const texto = normalizarTexto(diaSemanaTurno);
  if (!texto) return false;

  const dayIndex = fecha.getDay(); // 0=Dom .. 6=Sab
  const nombreDiaActual = DIAS_SEMANA_NORM[dayIndex];

  if (texto.includes('todos los dias') || texto.includes('toda la semana')) {
    return true;
  }

  if (
    /\bl\s*-\s*v\b/.test(texto) ||
    texto === 'lv' ||
    texto.includes('entre semana') ||
    texto.includes('laborables')
  ) {
    if (dayIndex >= 1 && dayIndex <= 5) return true;
  }

  if (/\bl\s*-\s*s\b/.test(texto) || texto === 'ls') {
    if (dayIndex >= 1 && dayIndex <= 6) return true;
  }

  if (texto.includes('fin de semana') || texto.includes('fines de semana') || /\bfds\b/.test(texto)) {
    if (dayIndex === 0 || dayIndex === 6) return true;
  }

  // Rangos explícitos tipo "Lunes a Viernes", "Viernes a Domingo", etc.
  const matchRango =
    /\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?\s+a\s+(lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?\b/.exec(
      texto
    );
  if (matchRango) {
    const inicio = MAP_DIA_INDEX[matchRango[1]];
    const fin = MAP_DIA_INDEX[matchRango[2]];
    if (inicio !== undefined && fin !== undefined) {
      if (inicio <= fin) {
        if (dayIndex >= inicio && dayIndex <= fin) return true;
      } else {
        if (dayIndex >= inicio || dayIndex <= fin) return true;
      }
    }
  }

  // Coincidencia directa por nombre de día (incluye plurales: "Sábados (Alternos)", "Lunes, Miércoles", etc.)
  if (texto.includes(nombreDiaActual)) {
    return true;
  }

  return false;
}

function parseHoraAMinutos(horaRaw?: string | null): number | null {
  if (!horaRaw) return null;
  const match = /(\d{1,2}):(\d{2})/.exec(String(horaRaw));
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function diferenciaCircularMinutos(minutosReales: number, minutosPrevistos: number): number {
  let diff = minutosReales - minutosPrevistos;
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return Math.round(diff);
}

/**
 * Cruza un fichaje (entrada o salida) con los turnos activos del empleado en `turnos_semanales`.
 */
export function calcularPuntualidadFichaje(params: {
  timestampIso: string;
  tipo: string;
  turnos: TurnoSemanal[];
  toleranciaMinutos?: number | null;
}): ResultadoPuntualidad {
  const tipoNorm = normalizarTexto(params.tipo);
  if (tipoNorm !== 'entrada' && tipoNorm !== 'salida') {
    return {
      hora_prevista: null,
      diferencia_minutos: null,
      estado_puntualidad: null,
      turno_id: null
    };
  }

  const fecha = new Date(params.timestampIso);
  if (Number.isNaN(fecha.getTime())) {
    return {
      hora_prevista: null,
      diferencia_minutos: null,
      estado_puntualidad: 'SIN_TURNO',
      turno_id: null
    };
  }

  const turnosActivos = (params.turnos || []).filter((t) => t.activo !== false);
  const turnosDelDia = turnosActivos.filter((t) => diaEncajaConTurno(fecha, t.dia_semana));

  if (turnosDelDia.length === 0) {
    return {
      hora_prevista: null,
      diferencia_minutos: null,
      estado_puntualidad: 'SIN_TURNO',
      turno_id: null
    };
  }

  const minutosReales = fecha.getHours() * 60 + fecha.getMinutes();

  // Si hay varios turnos ese día, elegir el más cercano a la hora del fichaje
  let mejorTurno: TurnoSemanal | null = null;
  let mejorDiffAbs = Infinity;
  let mejorDiffSigned = 0;
  let mejorHoraPrevista: string | null = null;

  for (const t of turnosDelDia) {
    const horaObjetivoRaw = tipoNorm === 'entrada' ? t.hora_inicio : t.hora_fin;
    const minPrev = parseHoraAMinutos(horaObjetivoRaw);
    if (minPrev === null) continue;

    const diff = diferenciaCircularMinutos(minutosReales, minPrev);
    const diffAbs = Math.abs(diff);
    if (diffAbs < mejorDiffAbs) {
      mejorDiffAbs = diffAbs;
      mejorDiffSigned = diff;
      mejorTurno = t;
      mejorHoraPrevista = String(horaObjetivoRaw).slice(0, 5);
    }
  }

  if (!mejorTurno || mejorHoraPrevista === null) {
    return {
      hora_prevista: null,
      diferencia_minutos: null,
      estado_puntualidad: 'SIN_TURNO',
      turno_id: null
    };
  }

  const tolerancia = Math.max(0, Number(params.toleranciaMinutos ?? 5) || 0);
  let estado: EstadoPuntualidad = 'EN_HORA';

  if (Math.abs(mejorDiffSigned) <= tolerancia) {
    estado = 'EN_HORA';
  } else if (tipoNorm === 'entrada') {
    estado = mejorDiffSigned > tolerancia ? 'TARDE' : 'ANTICIPADA';
  } else {
    // salida
    estado = mejorDiffSigned > tolerancia ? 'EXTRA' : 'ANTICIPADA';
  }

  return {
    hora_prevista: mejorHoraPrevista,
    diferencia_minutos: mejorDiffSigned,
    estado_puntualidad: estado,
    turno_id: mejorTurno.id
  };
}

export function obtenerBadgePuntualidad(
  tipo: string,
  estado?: string | null,
  diferencia?: number | null
): { label: string; tone: 'emerald' | 'rose' | 'amber' | 'indigo' | 'slate' } | null {
  const tipoNorm = normalizarTexto(tipo);
  if (tipoNorm !== 'entrada' && tipoNorm !== 'salida') return null;

  const est = String(estado || '').toUpperCase();
  const diffNum = typeof diferencia === 'number' && Number.isFinite(diferencia) ? Math.round(diferencia) : 0;
  const diffConSigno = diffNum > 0 ? `+${diffNum}` : `${diffNum}`;

  switch (est) {
    case 'EN_HORA':
      return { label: 'En hora', tone: 'emerald' };
    case 'TARDE':
      return { label: `Tarde ${diffConSigno} min`, tone: 'rose' };
    case 'ANTICIPADA':
      return {
        label: tipoNorm === 'entrada' ? `Entrada anticipada ${diffConSigno} min` : `Salida anticipada ${diffConSigno} min`,
        tone: 'amber'
      };
    case 'EXTRA':
      return { label: `Extra ${diffConSigno} min`, tone: 'indigo' };
    case 'SIN_TURNO':
      return { label: 'Sin turno', tone: 'slate' };
    default:
      return null;
  }
}

export function sanitizarNombreArchivo(nombre: string): string {
  const limpio = String(nombre || 'documento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return limpio || 'documento';
}

export function extraerRutaEmpleadoDocumento(rawUrlOrPath: string): string {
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
    const idx = raw.toLowerCase().indexOf(`/${BUCKET_EMPLEADO_DOCUMENTOS}/`);
    if (idx !== -1) {
      const extracted = raw.slice(idx + BUCKET_EMPLEADO_DOCUMENTOS.length + 2).split('?')[0];
      try {
        return decodeURIComponent(extracted);
      } catch {
        return extracted;
      }
    }
    return '';
  }

  return raw.replace(/^\/+/, '');
}

export async function abrirDocumentoEmpleadoFirmado(
  archivoUrl: string
): Promise<{ ok: boolean; error?: string }> {
  const path = extraerRutaEmpleadoDocumento(archivoUrl);
  if (!path) {
    if (/^https?:\/\//i.test(archivoUrl)) {
      window.open(archivoUrl, '_blank', 'noopener,noreferrer');
      return { ok: true };
    }
    return { ok: false, error: 'Ruta de documento no válida.' };
  }

  const { data, error } = await supabase.storage
    .from(BUCKET_EMPLEADO_DOCUMENTOS)
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    return {
      ok: false,
      error: error?.message || 'No se pudo generar la URL firmada del documento.'
    };
  }

  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  return { ok: true };
}

export type TipoFichaje = 'entrada' | 'inicio_descanso' | 'fin_descanso' | 'salida';

export interface UltimoFichajeHoy {
  id: string;
  empleado_id: string;
  tipo: TipoFichaje;
  timestamp_fichaje: string;
  eliminado?: boolean | null;
}

/**
 * Consulta el último registro activo (eliminado = false) del empleado en el día de hoy,
 * ordenado por timestamp_fichaje DESC.
 */
export async function consultarUltimoFichajeHoy(empleadoId: string): Promise<UltimoFichajeHoy | null> {
  const ahora = new Date();
  const inicioDiaIso = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 0, 0, 0, 0).toISOString();
  const finDiaIso = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 23, 59, 59, 999).toISOString();

  const { data, error } = await supabase
    .from('fichajes')
    .select('id, empleado_id, tipo, timestamp_fichaje, eliminado')
    .eq('empleado_id', empleadoId)
    .eq('eliminado', false)
    .gte('timestamp_fichaje', inicioDiaIso)
    .lte('timestamp_fichaje', finDiaIso)
    .order('timestamp_fichaje', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    // Fallback defensivo si la columna `eliminado` no existiese en algún entorno
    if (/eliminado/i.test(error.message || '')) {
      const { data: rowsFallback, error: errFallback } = await supabase
        .from('fichajes')
        .select('id, empleado_id, tipo, timestamp_fichaje')
        .eq('empleado_id', empleadoId)
        .gte('timestamp_fichaje', inicioDiaIso)
        .lte('timestamp_fichaje', finDiaIso)
        .order('timestamp_fichaje', { ascending: false })
        .limit(10);

      if (errFallback) throw errFallback;
      const activo = (rowsFallback || []).find((r: any) => !r.eliminado) as UltimoFichajeHoy | undefined;
      return activo || null;
    }
    throw error;
  }

  return (data as UltimoFichajeHoy) || null;
}

/**
 * Determina si un empleado (rol = 'empleado') debe realizar un fichaje obligatorio
 * antes de acceder al TPV o a Cocina según su último fichaje activo de hoy.
 */
export function determinarFichajeObligatorio(
  ultimoTipo?: TipoFichaje | string | null
): 'entrada' | 'fin_descanso' | null {
  if (!ultimoTipo || ultimoTipo === 'salida') {
    return 'entrada';
  }
  if (ultimoTipo === 'inicio_descanso') {
    return 'fin_descanso';
  }
  if (ultimoTipo === 'entrada' || ultimoTipo === 'fin_descanso') {
    return null;
  }
  return 'entrada';
}

/**
 * Inserta un fichaje en `public.fichajes` respetando `fichajes_tipo_check` y calculando
 * automáticamente `hora_prevista`, `diferencia_minutos` y `estado_puntualidad` frente a `public.turnos_semanales`.
 */
export async function registrarFichajeConPuntualidad(params: {
  empleadoId: string;
  tipo: TipoFichaje;
  toleranciaMinutos?: number | null;
  notas?: string;
}): Promise<{ timestampIso: string; puntualidad: ResultadoPuntualidad }> {
  const ahoraIso = new Date().toISOString();

  let turnos: TurnoSemanal[] = [];
  if (params.tipo === 'entrada' || params.tipo === 'salida') {
    const { data: turnosData } = await supabase
      .from('turnos_semanales')
      .select('id, empleado_id, dia_semana, hora_inicio, hora_fin, puesto, activo')
      .eq('empleado_id', params.empleadoId)
      .eq('activo', true);

    if (turnosData) {
      turnos = turnosData as TurnoSemanal[];
    }
  }

  const puntualidad = calcularPuntualidadFichaje({
    timestampIso: ahoraIso,
    tipo: params.tipo,
    turnos,
    toleranciaMinutos: params.toleranciaMinutos
  });

  const payloadConPuntualidad: Record<string, any> = {
    empleado_id: params.empleadoId,
    tipo: params.tipo,
    timestamp_fichaje: ahoraIso
  };
  if (params.notas) payloadConPuntualidad.notas = params.notas;
  if (puntualidad.hora_prevista !== null) payloadConPuntualidad.hora_prevista = puntualidad.hora_prevista;
  if (puntualidad.diferencia_minutos !== null) payloadConPuntualidad.diferencia_minutos = puntualidad.diferencia_minutos;
  if (puntualidad.estado_puntualidad !== null) payloadConPuntualidad.estado_puntualidad = puntualidad.estado_puntualidad;

  let { error } = await supabase.from('fichajes').insert([payloadConPuntualidad]);
  if (error && /column|hora_prevista|diferencia_minutos|estado_puntualidad/i.test(error.message || '')) {
    const payloadFallback: Record<string, any> = {
      empleado_id: params.empleadoId,
      tipo: params.tipo,
      timestamp_fichaje: ahoraIso
    };
    if (params.notas) payloadFallback.notas = params.notas;
    const resFallback = await supabase.from('fichajes').insert([payloadFallback]);
    error = resFallback.error;
  }

  if (error) throw error;

  return { timestampIso: ahoraIso, puntualidad };
}
