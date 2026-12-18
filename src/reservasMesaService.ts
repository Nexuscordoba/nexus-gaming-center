// src/reservasMesaService.ts
import { supabase } from './supabase';
import {
  type MesaLocal,
  type ZonaLocal,
  etiquetaZona,
  normalizarZona
} from './reservasMenuTypes';

export interface MesaDisponibilidadTurno {
  mesa: MesaLocal;
  ocupada: boolean;
  motivoOcupacion?: string;
}

export interface ResultadoCambioMesa {
  ok: boolean;
  error?: string;
  mensaje?: string;
  mesaNombre?: string;
  zona?: ZonaLocal;
}

const normalizarHoraHHMM = (hora?: string | null): string => {
  const s = String(hora || '').trim();
  return s ? s.slice(0, 5) : '14:00';
};

export const cargarMesasLocalActivas = async (): Promise<MesaLocal[]> => {
  const { data, error } = await supabase
    .from('mesas_local')
    .select('id, nombre, numero, capacidad, activa, zona')
    .eq('activa', true)
    .order('zona', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;
  return (data || []) as MesaLocal[];
};

/**
 * Calcula la disponibilidad de todas las mesas activas para una fecha y hora dadas,
 * comprobando tanto `reservas_mesas` como `reservas_guisos` (modalidad 'barra').
 */
export const obtenerDisponibilidadMesasParaTurno = async (params: {
  fecha: string;
  hora: string;
  mesas?: MesaLocal[];
  excluirReservaMesaId?: string | null;
  excluirReservaGuisoId?: string | null;
}): Promise<MesaDisponibilidadTurno[]> => {
  const horaObj = normalizarHoraHHMM(params.hora);
  const mesasActivas = params.mesas
    ? params.mesas.filter((m) => m.activa)
    : await cargarMesasLocalActivas();

  const [resMesas, resGuisosDia] = await Promise.all([
    supabase
      .from('reservas_mesas')
      .select('id, mesa_id, mesa_adicional_id, reserva_guiso_id, hora, nombre_cliente, estado, tipo_servicio')
      .eq('fecha', params.fecha)
      .in('estado', ['confirmada', 'sentada']),
    supabase
      .from('guisos_programados')
      .select('id')
      .eq('fecha', params.fecha)
  ]);

  if (resMesas.error) throw resMesas.error;

  const ocupacionMap = new Map<string, string>();

  (resMesas.data || []).forEach((r: any) => {
    if (r.tipo_servicio === 'llevar') return;
    if (params.excluirReservaMesaId && String(r.id) === String(params.excluirReservaMesaId)) return;
    if (
      params.excluirReservaGuisoId &&
      r.reserva_guiso_id &&
      String(r.reserva_guiso_id) === String(params.excluirReservaGuisoId)
    ) {
      return;
    }
    const horaReserva = normalizarHoraHHMM(r.hora || r.hora_servicio);
    if (horaReserva !== horaObj) return;

    const motivo = `Reserva de ${r.nombre_cliente || 'cliente'} (${horaReserva})`;
    if (r.mesa_id) ocupacionMap.set(String(r.mesa_id), motivo);
    if (r.mesa_adicional_id) ocupacionMap.set(String(r.mesa_adicional_id), motivo);
  });

  // Comprobar también reservas_guisos del mismo día (por si alguna no tuviera fila espejo en reservas_mesas)
  const guisoIds = (resGuisosDia.data || []).map((g: any) => g.id).filter(Boolean);
  if (guisoIds.length > 0) {
    const { data: resGuisos } = await supabase
      .from('reservas_guisos')
      .select('id, mesa_id, hora_servicio, nombre_cliente, modalidad, estado_pago')
      .in('guiso_id', guisoIds)
      .eq('modalidad', 'barra')
      .in('estado_pago', ['pendiente', 'pagado']);

    (resGuisos || []).forEach((rg: any) => {
      if (params.excluirReservaGuisoId && String(rg.id) === String(params.excluirReservaGuisoId)) {
        return;
      }
      if (!rg.mesa_id) return;
      const horaGuiso = normalizarHoraHHMM(rg.hora_servicio);
      if (horaGuiso !== horaObj) return;
      const key = String(rg.mesa_id);
      if (!ocupacionMap.has(key)) {
        ocupacionMap.set(key, `Guiso de ${rg.nombre_cliente || 'cliente'} (${horaGuiso})`);
      }
    });
  }

  return mesasActivas.map((mesa) => {
    const motivo = ocupacionMap.get(String(mesa.id));
    return {
      mesa,
      ocupada: Boolean(motivo),
      motivoOcupacion: motivo
    };
  });
};

const formatearNombreMesa = (mesa: MesaLocal): string => {
  if (mesa.nombre && mesa.nombre.trim()) return mesa.nombre.trim();
  const num = mesa.numero ?? '';
  return `${etiquetaZona(mesa.zona)} ${num}`.trim();
};

/**
 * Cambia la mesa asignada (y zona si cambia de salón/terraza) en una reserva de `reservas_mesas`,
 * sincronizando también `reservas_guisos` si está vinculada (`reserva_guiso_id`).
 */
export const cambiarMesaReservaMesa = async (params: {
  reservaId: string;
  nuevaMesaId: string;
  nuevaMesaAdicionalId?: string | null;
  mesas?: MesaLocal[];
}): Promise<ResultadoCambioMesa> => {
  try {
    if (!params.nuevaMesaId) {
      return { ok: false, error: 'Selecciona una mesa válida.' };
    }
    if (
      params.nuevaMesaAdicionalId &&
      String(params.nuevaMesaAdicionalId) === String(params.nuevaMesaId)
    ) {
      return {
        ok: false,
        error: 'La mesa adicional no puede ser la misma que la mesa principal.'
      };
    }

    const { data: reserva, error: errFetch } = await supabase
      .from('reservas_mesas')
      .select('id, fecha, hora, mesa_id, mesa_adicional_id, reserva_guiso_id, estado, tipo_servicio, nombre_cliente')
      .eq('id', params.reservaId)
      .single();

    if (errFetch || !reserva) {
      return { ok: false, error: 'No se encontró la reserva de mesa.' };
    }

    if (reserva.tipo_servicio === 'llevar') {
      return { ok: false, error: 'Las reservas para llevar no tienen mesa asignada.' };
    }

    const mesasActivas = params.mesas
      ? params.mesas.filter((m) => m.activa)
      : await cargarMesasLocalActivas();

    const mesaDestino = mesasActivas.find((m) => String(m.id) === String(params.nuevaMesaId));
    if (!mesaDestino) {
      return { ok: false, error: 'La mesa seleccionada no existe o está desactivada.' };
    }

    const disponibilidad = await obtenerDisponibilidadMesasParaTurno({
      fecha: reserva.fecha,
      hora: reserva.hora || '14:00',
      mesas: mesasActivas,
      excluirReservaMesaId: reserva.id,
      excluirReservaGuisoId: reserva.reserva_guiso_id || null
    });

    const dispPrincipal = disponibilidad.find(
      (d) => String(d.mesa.id) === String(params.nuevaMesaId)
    );
    if (dispPrincipal?.ocupada) {
      return {
        ok: false,
        error: `La mesa ${formatearNombreMesa(mesaDestino)} ya está ocupada el ${reserva.fecha} a las ${normalizarHoraHHMM(reserva.hora)} (${dispPrincipal.motivoOcupacion}).`
      };
    }

    if (params.nuevaMesaAdicionalId) {
      const mesaAdic = mesasActivas.find(
        (m) => String(m.id) === String(params.nuevaMesaAdicionalId)
      );
      if (!mesaAdic) {
        return { ok: false, error: 'La mesa adicional seleccionada no existe o está desactivada.' };
      }
      const dispAdic = disponibilidad.find(
        (d) => String(d.mesa.id) === String(params.nuevaMesaAdicionalId)
      );
      if (dispAdic?.ocupada) {
        return {
          ok: false,
          error: `La mesa adicional ${formatearNombreMesa(mesaAdic)} ya está ocupada el ${reserva.fecha} a las ${normalizarHoraHHMM(reserva.hora)} (${dispAdic.motivoOcupacion}).`
        };
      }
    }

    const nuevaZona = normalizarZona(mesaDestino.zona);
    const updatePayload: Record<string, any> = {
      mesa_id: params.nuevaMesaId,
      zona: nuevaZona
    };
    if (params.nuevaMesaAdicionalId !== undefined) {
      updatePayload.mesa_adicional_id = params.nuevaMesaAdicionalId || null;
    }

    const { error: errUpdate } = await supabase
      .from('reservas_mesas')
      .update(updatePayload)
      .eq('id', reserva.id);

    if (errUpdate) throw errUpdate;

    // Sincronizar con reservas_guisos si esta reserva viene de un guiso en local
    if (reserva.reserva_guiso_id) {
      const { error: errSyncGuiso } = await supabase
        .from('reservas_guisos')
        .update({
          mesa_id: params.nuevaMesaId,
          zona_preferida: nuevaZona
        })
        .eq('id', reserva.reserva_guiso_id);

      if (errSyncGuiso) {
        console.warn('Aviso sincronizando mesa en reservas_guisos:', errSyncGuiso);
      }
    }

    const nombreFinal = formatearNombreMesa(mesaDestino);
    return {
      ok: true,
      mesaNombre: nombreFinal,
      zona: nuevaZona,
      mensaje: `Mesa cambiada a ${nombreFinal} (${etiquetaZona(nuevaZona)}) para ${reserva.nombre_cliente}.`
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Error inesperado al cambiar la mesa de la reserva.'
    };
  }
};

/**
 * Cambia la mesa asignada (y `zona_preferida`) en una reserva de `reservas_guisos`
 * (modalidad 'barra' / En el local), sincronizando también su fila en `reservas_mesas` si existe.
 */
export const cambiarMesaReservaGuiso = async (params: {
  reservaGuisoId: string;
  fechaGuiso: string;
  nuevaMesaId: string;
  horaServicioFallback?: string;
  mesas?: MesaLocal[];
}): Promise<ResultadoCambioMesa> => {
  try {
    if (!params.nuevaMesaId) {
      return { ok: false, error: 'Selecciona una mesa válida.' };
    }

    const { data: reservaGuiso, error: errFetch } = await supabase
      .from('reservas_guisos')
      .select('id, guiso_id, nombre_cliente, modalidad, hora_servicio, mesa_id, zona_preferida')
      .eq('id', params.reservaGuisoId)
      .single();

    if (errFetch || !reservaGuiso) {
      return { ok: false, error: 'No se encontró la reserva de guiso.' };
    }

    if (reservaGuiso.modalidad !== 'barra') {
      return {
        ok: false,
        error: 'Solo las reservas "En el local" tienen mesa asignada.'
      };
    }

    const hora = normalizarHoraHHMM(
      reservaGuiso.hora_servicio || params.horaServicioFallback || '14:00'
    );

    const mesasActivas = params.mesas
      ? params.mesas.filter((m) => m.activa)
      : await cargarMesasLocalActivas();

    const mesaDestino = mesasActivas.find((m) => String(m.id) === String(params.nuevaMesaId));
    if (!mesaDestino) {
      return { ok: false, error: 'La mesa seleccionada no existe o está desactivada.' };
    }

    // Buscar si existe fila espejo en reservas_mesas
    const { data: reservaMesaVinculada } = await supabase
      .from('reservas_mesas')
      .select('id')
      .eq('reserva_guiso_id', reservaGuiso.id)
      .maybeSingle();

    const disponibilidad = await obtenerDisponibilidadMesasParaTurno({
      fecha: params.fechaGuiso,
      hora,
      mesas: mesasActivas,
      excluirReservaMesaId: reservaMesaVinculada?.id || null,
      excluirReservaGuisoId: reservaGuiso.id
    });

    const disp = disponibilidad.find((d) => String(d.mesa.id) === String(params.nuevaMesaId));
    if (disp?.ocupada) {
      return {
        ok: false,
        error: `La mesa ${formatearNombreMesa(mesaDestino)} ya está ocupada el ${params.fechaGuiso} a las ${hora} (${disp.motivoOcupacion}).`
      };
    }

    const nuevaZona = normalizarZona(mesaDestino.zona);

    const { error: errUpdateGuiso } = await supabase
      .from('reservas_guisos')
      .update({
        mesa_id: params.nuevaMesaId,
        zona_preferida: nuevaZona
      })
      .eq('id', reservaGuiso.id);

    if (errUpdateGuiso) throw errUpdateGuiso;

    if (reservaMesaVinculada?.id) {
      const { error: errUpdateMesa } = await supabase
        .from('reservas_mesas')
        .update({
          mesa_id: params.nuevaMesaId,
          zona: nuevaZona
        })
        .eq('id', reservaMesaVinculada.id);

      if (errUpdateMesa) {
        console.warn('Aviso sincronizando mesa en reservas_mesas:', errUpdateMesa);
      }
    }

    const nombreFinal = formatearNombreMesa(mesaDestino);
    return {
      ok: true,
      mesaNombre: nombreFinal,
      zona: nuevaZona,
      mensaje: `Mesa cambiada a ${nombreFinal} (${etiquetaZona(nuevaZona)}) para ${reservaGuiso.nombre_cliente}.`
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Error inesperado al cambiar la mesa de la reserva.'
    };
  }
};
