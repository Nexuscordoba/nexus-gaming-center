// src/MenuDiarioSemanalPanel.tsx
import { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';
import { Plus, Trash2, Save, RefreshCw, CheckCircle2, UtensilsCrossed } from 'lucide-react';
import {
  DIAS_SEMANA_LABORABLES,
  type MenuDiarioSemanal,
  construirOpcionesComboDesdeMenu,
  normalizarListaPlatos,
  obtenerDiaSemanaDesdeFecha,
  obtenerFechaHoyISO
} from './reservasMenuTypes';

interface MenuDiarioSemanalPanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
  onSyncCompletada?: () => void;
}

export default function MenuDiarioSemanalPanel({
  notificar,
  onSyncCompletada
}: MenuDiarioSemanalPanelProps) {
  const [diasMenu, setDiasMenu] = useState<MenuDiarioSemanal[]>([]);
  const [diaSeleccionado, setDiaSeleccionado] = useState<string>(() => {
    const hoy = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO());
    return DIAS_SEMANA_LABORABLES.some((d) => d.dia_semana === hoy) ? hoy : 'Lunes';
  });
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [nuevoPrimero, setNuevoPrimero] = useState('');
  const [nuevoSegundo, setNuevoSegundo] = useState('');
  const [nuevoPostre, setNuevoPostre] = useState('');

  const diaHoyNombre = useMemo(
    () => obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO()),
    []
  );

  const cargarMenuSemanal = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('menu_diario_semanal')
        .select('id, dia_semana, orden, primeros, segundos, postres, activo')
        .order('orden', { ascending: true });

      if (error) throw error;

      const existentes = data || [];
      const normalizados: MenuDiarioSemanal[] = DIAS_SEMANA_LABORABLES.map((def) => {
        const found = existentes.find(
          (row: any) =>
            String(row.dia_semana || '').trim().toLowerCase() === def.dia_semana.toLowerCase() ||
            Number(row.orden) === def.orden
        );
        if (found) {
          return {
            id: found.id,
            dia_semana: def.dia_semana,
            orden: Number(found.orden || def.orden),
            primeros: normalizarListaPlatos(found.primeros),
            segundos: normalizarListaPlatos(found.segundos),
            postres: normalizarListaPlatos(found.postres),
            activo: found.activo !== false
          };
        }
        return {
          dia_semana: def.dia_semana,
          orden: def.orden,
          primeros: [],
          segundos: [],
          postres: [],
          activo: true
        };
      });

      setDiasMenu(normalizados);
    } catch (err: any) {
      notificar('Error al cargar el menú diario semanal: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarMenuSemanal();
  }, []);

  const diaActualObj = useMemo(() => {
    return (
      diasMenu.find((d) => d.dia_semana === diaSeleccionado) || {
        dia_semana: diaSeleccionado,
        orden: 1,
        primeros: [],
        segundos: [],
        postres: [],
        activo: true
      }
    );
  }, [diasMenu, diaSeleccionado]);

  const actualizarDiaEnEstado = (
    diaNombre: string,
    updater: (prev: MenuDiarioSemanal) => MenuDiarioSemanal
  ) => {
    setDiasMenu((prev) =>
      prev.map((d) => (d.dia_semana === diaNombre ? updater(d) : d))
    );
  };

  const agregarPlato = (campo: 'primeros' | 'segundos' | 'postres', valor: string) => {
    const limpio = valor.trim();
    if (!limpio) return;
    actualizarDiaEnEstado(diaSeleccionado, (d) => {
      if (d[campo].some((p) => p.toLowerCase() === limpio.toLowerCase())) return d;
      return { ...d, [campo]: [...d[campo], limpio] };
    });
    if (campo === 'primeros') setNuevoPrimero('');
    if (campo === 'segundos') setNuevoSegundo('');
    if (campo === 'postres') setNuevoPostre('');
  };

  const eliminarPlato = (campo: 'primeros' | 'segundos' | 'postres', index: number) => {
    actualizarDiaEnEstado(diaSeleccionado, (d) => ({
      ...d,
      [campo]: d[campo].filter((_, idx) => idx !== index)
    }));
  };

  const sincronizarCombosHoyEnArticulos = async (listaDias: MenuDiarioSemanal[]) => {
    const hoyNombre = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO());
    const menuHoy =
      listaDias.find((d) => d.dia_semana.toLowerCase() === hoyNombre.toLowerCase() && d.activo) ||
      listaDias.find((d) => d.activo) ||
      listaDias[0];

    if (!menuHoy) return null;

    const opcionesMenuCompleto = construirOpcionesComboDesdeMenu(menuHoy, false);
    const opcionesMedioMenu = construirOpcionesComboDesdeMenu(menuHoy, true);

    const normalizarNombre = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    const { data: articulos, error: artErr } = await supabase
      .from('articulos_cafeteria')
      .select('id, nombre, es_combo');

    if (artErr) throw artErr;

    const actualizados: string[] = [];

    for (const art of articulos || []) {
      const nom = normalizarNombre(String(art.nombre || ''));
      const esMedio = nom.includes('medio menu');
      const esMenuDia = !esMedio && (nom.includes('menu del dia') || nom === 'menu');
      if (!esMedio && !esMenuDia) continue;

      const opcionesNuevas = esMedio ? opcionesMedioMenu : opcionesMenuCompleto;

      const { error: updArtErr } = await supabase
        .from('articulos_cafeteria')
        .update({
          es_combo: true,
          opciones_combo: opcionesNuevas
        })
        .eq('id', art.id);

      if (updArtErr) throw updArtErr;

      // Mantener sincronizada productos_carta para TPV Camarero y QR de mesa
      const nombreEscapado = String(art.nombre || '').replace(/"/g, '\\"');
      const { error: updCartaErr } = await supabase
        .from('productos_carta')
        .update({
          es_combo: true,
          opciones_combo: opcionesNuevas
        })
        .or(`articulo_inventario_id.eq.${art.id},nombre.eq."${nombreEscapado}"`);

      if (updCartaErr) throw updCartaErr;

      actualizados.push(art.nombre);
    }

    return { diaSincronizado: menuHoy.dia_semana, actualizados };
  };

  const guardarYSincronizar = async () => {
    if (guardando) return;
    setGuardando(true);
    try {
      for (const dia of diasMenu) {
        const payload = {
          dia_semana: dia.dia_semana,
          orden: dia.orden,
          primeros: dia.primeros,
          segundos: dia.segundos,
          postres: dia.postres,
          activo: dia.activo
        };

        if (dia.id !== undefined && dia.id !== null) {
          const { error } = await supabase
            .from('menu_diario_semanal')
            .update(payload)
            .eq('id', dia.id);
          if (error) throw error;
        } else {
          const { data: inserted, error } = await supabase
            .from('menu_diario_semanal')
            .insert([payload])
            .select('id')
            .maybeSingle();
          if (error) throw error;
          if (inserted?.id) {
            dia.id = inserted.id;
          }
        }
      }

      const syncInfo = await sincronizarCombosHoyEnArticulos(diasMenu);
      await cargarMenuSemanal();
      if (onSyncCompletada) onSyncCompletada();

      if (syncInfo && syncInfo.actualizados.length > 0) {
        notificar(
          `Menú semanal guardado. Sincronizado (${syncInfo.diaSincronizado}) en: ${syncInfo.actualizados.join(', ')}.`,
          'ok'
        );
      } else {
        notificar(
          'Menú semanal guardado. Nota: crea artículos llamados "Menú del Día" y "Medio Menú" para sincronizar sus pasos automáticamente.',
          'info'
        );
      }
    } catch (err: any) {
      notificar('Error guardando menú semanal: ' + err.message, 'error');
    } finally {
      setGuardando(false);
    }
  };

  const renderBloquePlatos = (
    titulo: string,
    campo: 'primeros' | 'segundos' | 'postres',
    inputVal: string,
    setInputVal: (v: string) => void,
    placeholder: string,
    accentClass: string
  ) => (
    <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className={`text-xs font-black uppercase tracking-wider ${accentClass}`}>
          {titulo} ({diaActualObj[campo].length})
        </h4>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              agregarPlato(campo, inputVal);
            }
          }}
          placeholder={placeholder}
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
        />
        <button
          type="button"
          onClick={() => agregarPlato(campo, inputVal)}
          className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" /> Añadir
        </button>
      </div>

      {diaActualObj[campo].length === 0 ? (
        <p className="text-xs text-slate-500 italic py-2">Sin platos configurados para {diaSeleccionado}.</p>
      ) : (
        <ul className="space-y-1.5">
          {diaActualObj[campo].map((plato, idx) => (
            <li
              key={`${campo}_${idx}`}
              className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs"
            >
              <span className="font-bold text-white">{plato}</span>
              <button
                type="button"
                onClick={() => eliminarPlato(campo, idx)}
                className="text-rose-400 hover:text-rose-300 p-1 rounded-lg cursor-pointer"
                title="Eliminar plato"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">Menú Diario Semanal (Lunes a Viernes)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Al guardar, se sincroniza automáticamente el día actual (<strong>{diaHoyNombre}</strong>) con los combos{' '}
              <strong>Menú del Día</strong> y <strong>Medio Menú</strong> del TPV y QR de mesa.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cargarMenuSemanal}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recargar</span>
          </button>
          <button
            type="button"
            onClick={guardarYSincronizar}
            disabled={guardando || loading}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{guardando ? 'Guardando...' : 'Guardar y Sincronizar TPV/QR'}</span>
          </button>
        </div>
      </div>

      {/* SELECTOR DE DÍAS LUNES A VIERNES */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {diasMenu.map((d) => {
            const esHoy = d.dia_semana.toLowerCase() === diaHoyNombre.toLowerCase();
            const activoSel = d.dia_semana === diaSeleccionado;
            return (
              <button
                key={d.dia_semana}
                type="button"
                onClick={() => setDiaSeleccionado(d.dia_semana)}
                className={`px-4 py-2 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 cursor-pointer ${
                  activoSel
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                }`}
              >
                <span>{d.dia_semana}</span>
                {esHoy && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                    Hoy
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer bg-slate-900 border border-slate-800 px-3 py-2 rounded-xl">
          <input
            type="checkbox"
            checked={diaActualObj.activo}
            onChange={(e) =>
              actualizarDiaEnEstado(diaSeleccionado, (d) => ({ ...d, activo: e.target.checked }))
            }
          />
          <CheckCircle2 className={`h-4 w-4 ${diaActualObj.activo ? 'text-emerald-400' : 'text-slate-500'}`} />
          <span>Menú de {diaSeleccionado} activo</span>
        </label>
      </div>

      {/* GRID DE PRIMEROS, SEGUNDOS Y POSTRES */}
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-400">Cargando configuración semanal...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {renderBloquePlatos(
            '1º Primeros Platos',
            'primeros',
            nuevoPrimero,
            setNuevoPrimero,
            'Ej: Salmorejo cordobés...',
            'text-amber-400'
          )}
          {renderBloquePlatos(
            '2º Segundos Platos',
            'segundos',
            nuevoSegundo,
            setNuevoSegundo,
            'Ej: Flamenquín casero con patatas...',
            'text-cyan-400'
          )}
          {renderBloquePlatos(
            '3º Postres',
            'postres',
            nuevoPostre,
            setNuevoPostre,
            'Ej: Natillas caseras / Fruta...',
            'text-emerald-400'
          )}
        </div>
      )}
    </div>
  );
}
