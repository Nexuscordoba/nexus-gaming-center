import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  Euro,
  FolderKanban,
  LayoutList,
  MessageSquare,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  TrendingUp,
  User,
  X,
  Columns3
} from 'lucide-react';
import { supabase } from './supabase';

const STORAGE_AUTOR_KEY = 'nexus_proyectos_ultimo_autor';

export type CategoriaProyecto =
  | 'Cafetería'
  | 'Escape Lab'
  | 'Eventos'
  | 'Web / TPV'
  | 'Otros';

export type EstadoProyecto =
  | 'nuevo'
  | 'en_analisis'
  | 'presupuestado'
  | 'en_marcha'
  | 'finalizado'
  | 'pausado';

export type PrioridadProyecto = 'alta' | 'media' | 'baja';

export interface ComentarioProyecto {
  id: string;
  fecha: string;
  autor: string;
  texto: string;
}

export interface ProyectoSeguimiento {
  id: string;
  titulo: string;
  categoria: CategoriaProyecto;
  estado: EstadoProyecto;
  prioridad: PrioridadProyecto;
  responsable: string;
  fecha_limite: string | null;
  presupuesto_estimado: number | null;
  ganancia: number;
  siguiente_paso: string;
  notas: string;
  comentarios: ComentarioProyecto[];
  created_at: string;
  updated_at: string;
}

interface ProyectosBackofficePanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

const CATEGORIAS: CategoriaProyecto[] = [
  'Cafetería',
  'Escape Lab',
  'Eventos',
  'Web / TPV',
  'Otros'
];

const ESTADOS: Array<{
  id: EstadoProyecto;
  label: string;
  badgeClass: string;
  activeBtnClass: string;
  columnBorderClass: string;
}> = [
  {
    id: 'nuevo',
    label: 'Nuevo',
    badgeClass: 'bg-slate-500/20 text-slate-200 border-slate-500/40',
    activeBtnClass: 'bg-slate-600 text-white border-slate-400',
    columnBorderClass: 'border-slate-600/40'
  },
  {
    id: 'en_analisis',
    label: 'En análisis',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    activeBtnClass: 'bg-sky-600 text-white border-sky-400',
    columnBorderClass: 'border-sky-500/40'
  },
  {
    id: 'presupuestado',
    label: 'Coste',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    activeBtnClass: 'bg-violet-600 text-white border-violet-400',
    columnBorderClass: 'border-violet-500/40'
  },
  {
    id: 'en_marcha',
    label: 'En marcha',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    activeBtnClass: 'bg-emerald-600 text-white border-emerald-400',
    columnBorderClass: 'border-emerald-500/40'
  },
  {
    id: 'pausado',
    label: 'Pausado',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    activeBtnClass: 'bg-amber-600 text-white border-amber-400',
    columnBorderClass: 'border-amber-500/40'
  },
  {
    id: 'finalizado',
    label: 'Finalizado',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    activeBtnClass: 'bg-teal-600 text-white border-teal-400',
    columnBorderClass: 'border-teal-500/40'
  }
];

const PRIORIDADES: Array<{
  id: PrioridadProyecto;
  label: string;
  badgeClass: string;
}> = [
  {
    id: 'alta',
    label: 'Alta',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
  },
  {
    id: 'media',
    label: 'Media',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
  },
  {
    id: 'baja',
    label: 'Baja',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40'
  }
];

const ESTADO_MAP = Object.fromEntries(ESTADOS.map((e) => [e.id, e])) as Record<
  EstadoProyecto,
  (typeof ESTADOS)[number]
>;

const PRIORIDAD_MAP = Object.fromEntries(PRIORIDADES.map((p) => [p.id, p])) as Record<
  PrioridadProyecto,
  (typeof PRIORIDADES)[number]
>;

function normalizarComentarios(raw: unknown): ComentarioProyecto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || `${item.fecha || Date.now()}`),
      fecha: String(item.fecha || ''),
      autor: String(item.autor || ''),
      texto: String(item.texto || '')
    }))
    .filter((c) => c.texto.trim().length > 0)
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
}

function normalizarProyecto(raw: any): ProyectoSeguimiento {
  return {
    id: String(raw.id),
    titulo: String(raw.titulo || ''),
    categoria: (CATEGORIAS.includes(raw.categoria) ? raw.categoria : 'Otros') as CategoriaProyecto,
    estado: (raw.estado in ESTADO_MAP ? raw.estado : 'nuevo') as EstadoProyecto,
    prioridad: (raw.prioridad in PRIORIDAD_MAP ? raw.prioridad : 'media') as PrioridadProyecto,
    responsable: String(raw.responsable || ''),
    fecha_limite: raw.fecha_limite ? String(raw.fecha_limite).slice(0, 10) : null,
    presupuesto_estimado:
      raw.presupuesto_estimado !== null && raw.presupuesto_estimado !== undefined
        ? Number(raw.presupuesto_estimado)
        : null,
    ganancia:
      raw.ganancia !== null && raw.ganancia !== undefined && !Number.isNaN(Number(raw.ganancia))
        ? Number(raw.ganancia)
        : 0,
    siguiente_paso: String(raw.siguiente_paso || ''),
    notas: String(raw.notas || ''),
    comentarios: normalizarComentarios(raw.comentarios),
    created_at: String(raw.created_at || ''),
    updated_at: String(raw.updated_at || '')
  };
}

function formatearFechaCorta(isoOrDate: string): string {
  if (!isoOrDate) return '';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatearFechaHora(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function estadoFechaLimite(fechaLimite: string | null, estado: EstadoProyecto): 'vencido' | 'proximo' | 'normal' | 'ninguna' {
  if (!fechaLimite || estado === 'finalizado') return fechaLimite ? 'normal' : 'ninguna';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const limite = new Date(`${fechaLimite}T00:00:00`);
  if (Number.isNaN(limite.getTime())) return 'ninguna';
  const diffDias = Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDias < 0) return 'vencido';
  if (diffDias <= 7) return 'proximo';
  return 'normal';
}

function calcularRentabilidad(costeRaw: number | null, gananciaRaw: number) {
  const coste = costeRaw !== null && !Number.isNaN(costeRaw) ? costeRaw : 0;
  const ganancia = !Number.isNaN(gananciaRaw) ? gananciaRaw : 0;
  const beneficioNeto = ganancia - coste;
  const rentabilidadPct = coste > 0 ? ((ganancia - coste) / coste) * 100 : null;

  let colorClass = 'text-slate-300';
  let badgeClass = 'border-slate-600/40 bg-slate-700/40 text-slate-300';

  if (beneficioNeto > 0) {
    colorClass = 'text-emerald-400';
    badgeClass = 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  } else if (beneficioNeto < 0) {
    colorClass = 'text-rose-400';
    badgeClass = 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  }

  return { coste, ganancia, beneficioNeto, rentabilidadPct, colorClass, badgeClass };
}

function formatearMoneda(valor: number, conSigno = false): string {
  const abs = Math.abs(valor).toLocaleString('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  if (conSigno) {
    const signo = valor > 0 ? '+' : valor < 0 ? '-' : '';
    return `${signo}${abs} €`;
  }
  return `${valor < 0 ? '-' : ''}${abs} €`;
}

function formatearPorcentaje(pct: number | null): string {
  if (pct === null || Number.isNaN(pct)) return '—';
  const signo = pct > 0 ? '+' : '';
  return `${signo}${pct.toFixed(1).replace('.', ',')}%`;
}

interface FormProyectoState {
  titulo: string;
  categoria: CategoriaProyecto;
  estado: EstadoProyecto;
  prioridad: PrioridadProyecto;
  responsable: string;
  fecha_limite: string;
  presupuesto_estimado: string;
  ganancia: string;
  siguiente_paso: string;
  notas: string;
}

const FORM_INICIAL: FormProyectoState = {
  titulo: '',
  categoria: 'Otros',
  estado: 'nuevo',
  prioridad: 'media',
  responsable: '',
  fecha_limite: '',
  presupuesto_estimado: '',
  ganancia: '',
  siguiente_paso: '',
  notas: ''
};

export default function ProyectosBackofficePanel({ notificar }: ProyectosBackofficePanelProps) {
  const [proyectos, setProyectos] = useState<ProyectoSeguimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoProyecto | 'todos' | 'activos'>('todos');
  const [filtroPrioridad, setFiltroPrioridad] = useState<PrioridadProyecto | 'todas'>('todas');
  const [vistaEscritorio, setVistaEscritorio] = useState<'kanban' | 'lista'>('kanban');

  const [modalAbierto, setModalAbierto] = useState(false);
  const [proyectoEditandoId, setProyectoEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormProyectoState>(FORM_INICIAL);

  // Estado para comentarios rápidos
  const [nuevoComentarioTexto, setNuevoComentarioTexto] = useState('');
  const [nuevoComentarioAutor, setNuevoComentarioAutor] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_AUTOR_KEY) || '';
    } catch {
      return '';
    }
  });
  const [enviandoComentario, setEnviandoComentario] = useState(false);
  const [editandoComentarioId, setEditandoComentarioId] = useState<string | null>(null);
  const [editandoComentarioTexto, setEditandoComentarioTexto] = useState('');
  const [eliminandoComentarioId, setEliminandoComentarioId] = useState<string | null>(null);

  const proyectoActivo = useMemo(
    () => proyectos.find((p) => p.id === proyectoEditandoId) || null,
    [proyectos, proyectoEditandoId]
  );

  const cargarProyectos = async () => {
    setCargando(true);
    try {
      const { data, error } = await supabase.rpc('proyectos_listar');
      if (error) throw error;
      setProyectos(Array.isArray(data) ? data.map(normalizarProyecto) : []);
    } catch (err: any) {
      notificar(
        err?.message || 'No se pudieron cargar los proyectos. Revisa la migración SQL.',
        'error'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarProyectos();
  }, []);

  const kpis = useMemo(() => {
    let activos = 0;
    let enMarcha = 0;
    let pausados = 0;
    let completados = 0;

    for (const p of proyectos) {
      if (p.estado !== 'finalizado') {
        activos += 1;
      } else {
        completados += 1;
      }
      if (p.estado === 'en_marcha') enMarcha += 1;
      if (p.estado === 'pausado') pausados += 1;
    }

    return { activos, enMarcha, pausados, completados };
  }, [proyectos]);

  const toggleFiltroEstadoKpi = (estado: EstadoProyecto | 'activos') => {
    setFiltroEstado((prev) => (prev === estado ? 'todos' : estado));
  };

  const proyectosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return proyectos.filter((p) => {
      if (filtroEstado === 'activos') {
        if (p.estado === 'finalizado') return false;
      } else if (filtroEstado !== 'todos' && p.estado !== filtroEstado) {
        return false;
      }
      if (filtroPrioridad !== 'todas' && p.prioridad !== filtroPrioridad) return false;
      if (!q) return true;

      const enComentarios = p.comentarios.some(
        (c) => c.texto.toLowerCase().includes(q) || c.autor.toLowerCase().includes(q)
      );

      return (
        p.titulo.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.responsable.toLowerCase().includes(q) ||
        p.siguiente_paso.toLowerCase().includes(q) ||
        p.notas.toLowerCase().includes(q) ||
        enComentarios
      );
    });
  }, [proyectos, busqueda, filtroEstado, filtroPrioridad]);

  const resumenFinanciero = useMemo(() => {
    let costeTotal = 0;
    let gananciaTotal = 0;
    for (const p of proyectosFiltrados) {
      costeTotal += p.presupuesto_estimado ?? 0;
      gananciaTotal += p.ganancia ?? 0;
    }
    return calcularRentabilidad(costeTotal, gananciaTotal);
  }, [proyectosFiltrados]);

  const abrirNuevoProyecto = () => {
    setProyectoEditandoId(null);
    setForm(FORM_INICIAL);
    setNuevoComentarioTexto('');
    setEditandoComentarioId(null);
    setModalAbierto(true);
  };

  const abrirEditarProyecto = (p: ProyectoSeguimiento) => {
    setProyectoEditandoId(p.id);
    setForm({
      titulo: p.titulo,
      categoria: p.categoria,
      estado: p.estado,
      prioridad: p.prioridad,
      responsable: p.responsable,
      fecha_limite: p.fecha_limite || '',
      presupuesto_estimado:
        p.presupuesto_estimado !== null && !Number.isNaN(p.presupuesto_estimado)
          ? String(p.presupuesto_estimado)
          : '',
      ganancia:
        p.ganancia !== null && p.ganancia !== undefined && !Number.isNaN(p.ganancia)
          ? String(p.ganancia)
          : '0',
      siguiente_paso: p.siguiente_paso,
      notas: p.notas
    });
    setNuevoComentarioTexto('');
    setEditandoComentarioId(null);
    setModalAbierto(true);
  };

  const cerrarModal = () => {
    setModalAbierto(false);
    setProyectoEditandoId(null);
    setEditandoComentarioId(null);
  };

  const reemplazarProyectoEnLista = (actualizado: ProyectoSeguimiento) => {
    setProyectos((prev) => {
      const existe = prev.some((item) => item.id === actualizado.id);
      if (!existe) return [actualizado, ...prev];
      return prev.map((item) => (item.id === actualizado.id ? actualizado : item));
    });
  };

  const guardarProyecto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titulo.trim()) {
      notificar('El título del proyecto es obligatorio.', 'error');
      return;
    }

    const costeNum =
      form.presupuesto_estimado.trim() === ''
        ? null
        : Number(form.presupuesto_estimado.replace(',', '.'));

    if (costeNum !== null && Number.isNaN(costeNum)) {
      notificar('El coste debe ser un número válido.', 'error');
      return;
    }

    const gananciaNum =
      form.ganancia.trim() === '' ? 0 : Number(form.ganancia.replace(',', '.'));

    if (Number.isNaN(gananciaNum)) {
      notificar('La ganancia debe ser un número válido.', 'error');
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        p_titulo: form.titulo.trim(),
        p_categoria: form.categoria,
        p_estado: form.estado,
        p_prioridad: form.prioridad,
        p_responsable: form.responsable.trim(),
        p_fecha_limite: form.fecha_limite ? form.fecha_limite : null,
        p_presupuesto_estimado: costeNum,
        p_siguiente_paso: form.siguiente_paso.trim(),
        p_notas: form.notas.trim(),
        p_ganancia: gananciaNum
      };

      if (proyectoEditandoId) {
        const { data, error } = await supabase.rpc('proyectos_actualizar', {
          p_id: proyectoEditandoId,
          ...payload
        });
        if (error) throw error;
        const actualizado = normalizarProyecto(data);
        reemplazarProyectoEnLista(actualizado);
        notificar('Proyecto actualizado correctamente.', 'ok');
        cerrarModal();
      } else {
        const { data, error } = await supabase.rpc('proyectos_crear', payload);
        if (error) throw error;
        const creado = normalizarProyecto(data);
        reemplazarProyectoEnLista(creado);
        setProyectoEditandoId(creado.id);
        notificar('Proyecto creado. Ya puedes añadir actualizaciones.', 'ok');
      }
    } catch (err: any) {
      notificar(err?.message || 'Error al guardar el proyecto.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstadoRapido = async (nuevoEstado: EstadoProyecto) => {
    setForm((prev) => ({ ...prev, estado: nuevoEstado }));
    if (!proyectoEditandoId) return;

    try {
      const { data, error } = await supabase.rpc('proyectos_cambiar_estado', {
        p_id: proyectoEditandoId,
        p_estado: nuevoEstado
      });
      if (error) throw error;
      const actualizado = normalizarProyecto(data);
      reemplazarProyectoEnLista(actualizado);
      notificar(`Estado cambiado a «${ESTADO_MAP[nuevoEstado].label}».`, 'ok');
    } catch (err: any) {
      notificar(err?.message || 'No se pudo cambiar el estado.', 'error');
    }
  };

  const eliminarProyecto = async () => {
    if (!proyectoActivo) return;
    if (!window.confirm(`¿Eliminar el proyecto "${proyectoActivo.titulo}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    setGuardando(true);
    try {
      const { error } = await supabase.rpc('proyectos_eliminar', {
        p_id: proyectoActivo.id
      });
      if (error) throw error;
      setProyectos((prev) => prev.filter((item) => item.id !== proyectoActivo.id));
      notificar('Proyecto eliminado.', 'ok');
      cerrarModal();
    } catch (err: any) {
      notificar(err?.message || 'No se pudo eliminar el proyecto.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const agregarComentario = async () => {
    if (!proyectoEditandoId) return;
    const texto = nuevoComentarioTexto.trim();
    if (!texto) {
      notificar('Escribe una actualización o comentario antes de añadir.', 'error');
      return;
    }

    const autor = nuevoComentarioAutor.trim();
    try {
      localStorage.setItem(STORAGE_AUTOR_KEY, autor);
    } catch {
      // ignore storage errors
    }

    setEnviandoComentario(true);
    try {
      const { data, error } = await supabase.rpc('proyectos_agregar_comentario', {
        p_id: proyectoEditandoId,
        p_texto: texto,
        p_autor: autor
      });
      if (error) throw error;
      const actualizado = normalizarProyecto(data);
      reemplazarProyectoEnLista(actualizado);
      setNuevoComentarioTexto('');
      notificar('Actualización añadida.', 'ok');
    } catch (err: any) {
      notificar(err?.message || 'No se pudo añadir la actualización.', 'error');
    } finally {
      setEnviandoComentario(false);
    }
  };

  const guardarEdicionComentario = async (comentarioId: string) => {
    if (!proyectoEditandoId) return;
    const texto = editandoComentarioTexto.trim();
    if (!texto) {
      notificar('El comentario no puede quedar vacío.', 'error');
      return;
    }

    try {
      const { data, error } = await supabase.rpc('proyectos_editar_comentario', {
        p_id: proyectoEditandoId,
        p_comentario_id: comentarioId,
        p_texto: texto,
        p_autor: null
      });
      if (error) throw error;
      reemplazarProyectoEnLista(normalizarProyecto(data));
      setEditandoComentarioId(null);
      setEditandoComentarioTexto('');
      notificar('Comentario actualizado.', 'ok');
    } catch (err: any) {
      notificar(err?.message || 'No se pudo editar el comentario.', 'error');
    }
  };

  const eliminarComentario = async (comentarioId: string) => {
    if (!proyectoEditandoId) return;
    setEliminandoComentarioId(comentarioId);
    try {
      const { data, error } = await supabase.rpc('proyectos_eliminar_comentario', {
        p_id: proyectoEditandoId,
        p_comentario_id: comentarioId
      });
      if (error) throw error;
      reemplazarProyectoEnLista(normalizarProyecto(data));
      notificar('Comentario eliminado.', 'ok');
    } catch (err: any) {
      notificar(err?.message || 'No se pudo eliminar el comentario.', 'error');
    } finally {
      setEliminandoComentarioId(null);
    }
  };

  const renderTarjeta = (p: ProyectoSeguimiento, mostrarBadgeEstado = true) => {
    const estadoInfo = ESTADO_MAP[p.estado];
    const prioridadInfo = PRIORIDAD_MAP[p.prioridad];
    const plazo = estadoFechaLimite(p.fecha_limite, p.estado);
    const ultimoComentario = p.comentarios[0] || null;
    const finanzas = calcularRentabilidad(p.presupuesto_estimado, p.ganancia);
    const mostrarFinanzas = p.presupuesto_estimado !== null || p.ganancia !== 0;

    return (
      <button
        key={p.id}
        type="button"
        onClick={() => abrirEditarProyecto(p)}
        className="w-full text-left rounded-2xl border border-slate-700/80 bg-slate-900/75 hover:border-indigo-500/60 hover:bg-slate-900 p-4 transition-all cursor-pointer space-y-3 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-bold text-indigo-300">
              {p.categoria}
            </span>
            {mostrarBadgeEstado && (
              <span
                className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${estadoInfo.badgeClass}`}
              >
                {estadoInfo.label}
              </span>
            )}
          </div>
          <span
            className={`shrink-0 inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${prioridadInfo.badgeClass}`}
          >
            {prioridadInfo.label}
          </span>
        </div>

        <div>
          <h3 className="text-base font-black text-white leading-snug">{p.titulo}</h3>
          {(p.responsable || p.fecha_limite) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              {p.responsable && (
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  {p.responsable}
                </span>
              )}
              {p.fecha_limite && (
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    plazo === 'vencido'
                      ? 'text-rose-400'
                      : plazo === 'proximo'
                      ? 'text-amber-300'
                      : 'text-slate-400'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  {formatearFechaCorta(`${p.fecha_limite}T00:00:00`)}
                  {plazo === 'vencido' ? ' (Vencido)' : ''}
                </span>
              )}
            </div>
          )}

          {mostrarFinanzas && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 font-semibold text-slate-300">
                <Euro className="h-3 w-3 text-slate-400" />
                Coste: {formatearMoneda(finanzas.coste)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 font-semibold text-slate-200">
                Ganancia: {formatearMoneda(finanzas.ganancia)}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-bold ${finanzas.badgeClass}`}
              >
                <TrendingUp className="h-3 w-3" />
                {formatearMoneda(finanzas.beneficioNeto, true)} ({formatearPorcentaje(finanzas.rentabilidadPct)})
              </span>
            </div>
          )}
        </div>

        {p.siguiente_paso && (
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              <span>Siguiente paso</span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-100 line-clamp-2">
              {p.siguiente_paso}
            </p>
          </div>
        )}

        {ultimoComentario && (
          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 px-3 py-2 flex items-start justify-between gap-2">
            <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
              <span className="font-bold text-slate-100">
                {formatearFechaCorta(ultimoComentario.fecha)}
                {ultimoComentario.autor ? ` (${ultimoComentario.autor})` : ''} —{' '}
              </span>
              {ultimoComentario.texto}
            </p>
            {p.comentarios.length > 1 && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-700/80 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                💬 {p.comentarios.length}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-indigo-400" />
            <span>Seguimiento de Proyectos</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Estado actual, siguiente paso e historial rápido de novedades.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cargarProyectos}
            disabled={cargando}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 px-3 py-2.5 text-xs font-bold text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            title="Recargar proyectos"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>

          <button
            type="button"
            onClick={abrirNuevoProyecto}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-black text-white shadow-lg shadow-indigo-600/25 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo proyecto</span>
          </button>
        </div>
      </div>

      {/* KPIs seleccionables como filtro de estado */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            id: 'activos' as const,
            label: 'Activos',
            valor: kpis.activos,
            icon: FolderKanban,
            baseClass: 'border-indigo-500/30 bg-indigo-500/10 hover:border-indigo-400/60',
            activeClass: 'border-indigo-400 bg-indigo-500/25 ring-2 ring-indigo-400/60 shadow-lg shadow-indigo-500/15',
            textClass: 'text-indigo-300'
          },
          {
            id: 'en_marcha' as const,
            label: 'En marcha',
            valor: kpis.enMarcha,
            icon: CheckCircle2,
            baseClass: 'border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-400/60',
            activeClass: 'border-emerald-400 bg-emerald-500/25 ring-2 ring-emerald-400/60 shadow-lg shadow-emerald-500/15',
            textClass: 'text-emerald-300'
          },
          {
            id: 'pausado' as const,
            label: 'En pausa',
            valor: kpis.pausados,
            icon: PauseCircle,
            baseClass: 'border-amber-500/30 bg-amber-500/10 hover:border-amber-400/60',
            activeClass: 'border-amber-400 bg-amber-500/25 ring-2 ring-amber-400/60 shadow-lg shadow-amber-500/15',
            textClass: 'text-amber-300'
          },
          {
            id: 'finalizado' as const,
            label: 'Completados',
            valor: kpis.completados,
            icon: Check,
            baseClass: 'border-teal-500/30 bg-teal-500/10 hover:border-teal-400/60',
            activeClass: 'border-teal-400 bg-teal-500/25 ring-2 ring-teal-400/60 shadow-lg shadow-teal-500/15',
            textClass: 'text-teal-300'
          }
        ].map((kpi) => {
          const Icon = kpi.icon;
          const activo = filtroEstado === kpi.id;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => toggleFiltroEstadoKpi(kpi.id)}
              aria-pressed={activo}
              className={`text-left rounded-2xl border p-3.5 sm:p-4 transition-all cursor-pointer ${
                activo ? kpi.activeClass : kpi.baseClass
              }`}
            >
              <div className={`flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider ${kpi.textClass}`}>
                <span className="flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{kpi.label}</span>
                </span>
                {activo && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black text-white">
                    Filtro
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-2xl font-black text-white">{kpi.valor}</p>
            </button>
          );
        })}
      </div>

      {/* Resumen financiero acumulado */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <TrendingUp className="h-4 w-4 text-indigo-400" />
          <span>Resumen financiero ({proyectosFiltrados.length})</span>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <div>
            <span className="text-slate-400 mr-1.5">Coste total:</span>
            <span className="font-black text-white">{formatearMoneda(resumenFinanciero.coste)}</span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Ganancia total:</span>
            <span className="font-black text-white">{formatearMoneda(resumenFinanciero.ganancia)}</span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Beneficio neto:</span>
            <span className={`font-black ${resumenFinanciero.colorClass}`}>
              {formatearMoneda(resumenFinanciero.beneficioNeto, true)}
            </span>
          </div>
          <div>
            <span className="text-slate-400 mr-1.5">Rentabilidad:</span>
            <span
              className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-black ${resumenFinanciero.badgeClass}`}
            >
              {formatearPorcentaje(resumenFinanciero.rentabilidadPct)}
            </span>
          </div>
        </div>
      </div>

      {/* Buscador, filtros y cambio de vista */}
      <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por título, responsable, siguiente paso o comentario..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Selector vista en escritorio */}
          <div className="hidden lg:flex items-center rounded-xl border border-slate-700 bg-slate-950/60 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setVistaEscritorio('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                vistaEscritorio === 'kanban'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setVistaEscritorio('lista')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                vistaEscritorio === 'lista'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Lista
            </button>
          </div>
        </div>

        {/* Chips de estado */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFiltroEstado('todos')}
            className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors cursor-pointer ${
              filtroEstado === 'todos'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-slate-800/70 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            Todos ({proyectos.length})
          </button>
          {ESTADOS.map((est) => {
            const count = proyectos.filter((p) => p.estado === est.id).length;
            return (
              <button
                key={est.id}
                type="button"
                onClick={() => setFiltroEstado(est.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold border transition-colors cursor-pointer ${
                  filtroEstado === est.id
                    ? est.activeBtnClass
                    : 'bg-slate-800/70 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {est.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Chips de prioridad */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
            Prioridad:
          </span>
          <button
            type="button"
            onClick={() => setFiltroPrioridad('todas')}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border transition-colors cursor-pointer ${
              filtroPrioridad === 'todas'
                ? 'bg-slate-200 text-slate-900 border-slate-200'
                : 'bg-slate-800/70 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            Todas
          </button>
          {PRIORIDADES.map((pri) => (
            <button
              key={pri.id}
              type="button"
              onClick={() => setFiltroPrioridad(pri.id)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border transition-colors cursor-pointer ${
                filtroPrioridad === pri.id
                  ? pri.badgeClass
                  : 'bg-slate-800/70 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              {pri.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenido principal */}
      {cargando ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Cargando proyectos...
        </div>
      ) : proyectosFiltrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-300">
            {proyectos.length === 0
              ? 'Todavía no hay proyectos registrados.'
              : 'No hay proyectos que coincidan con los filtros actuales.'}
          </p>
          {proyectos.length === 0 && (
            <button
              type="button"
              onClick={abrirNuevoProyecto}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Crear el primer proyecto
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Móvil y tablet siempre tarjetas apiladas; escritorio según selector */}
          <div className={vistaEscritorio === 'kanban' ? 'lg:hidden grid gap-3 sm:grid-cols-2' : 'grid gap-3 md:grid-cols-2 xl:grid-cols-3'}>
            {proyectosFiltrados.map((p) => renderTarjeta(p, true))}
          </div>

          {vistaEscritorio === 'kanban' && (
            <div className="hidden lg:grid lg:grid-cols-3 xl:grid-cols-6 gap-3 items-start">
              {ESTADOS.map((col) => {
                const itemsCol = proyectosFiltrados.filter((p) => p.estado === col.id);
                return (
                  <div
                    key={col.id}
                    className={`rounded-2xl border ${col.columnBorderClass} bg-slate-900/40 p-2.5 space-y-2.5 min-h-[220px]`}
                  >
                    <div className="flex items-center justify-between px-1.5 py-1">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                        {col.label}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        {itemsCol.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {itemsCol.length === 0 ? (
                        <p className="text-[11px] text-slate-500 text-center py-6">Sin proyectos</p>
                      ) : (
                        itemsCol.map((p) => renderTarjeta(p, false))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal / Cajón de detalle y edición rápida */}
      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) cerrarModal();
          }}
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-700 bg-[#0f172a] text-slate-100 shadow-2xl flex flex-col">
            {/* Header modal */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0f172a]/95 backdrop-blur px-5 py-4">
              <div>
                <h3 className="text-lg font-black text-white">
                  {proyectoActivo ? proyectoActivo.titulo : 'Nuevo proyecto'}
                </h3>
                <p className="text-xs text-slate-400">
                  {proyectoActivo
                    ? 'Cambia estado, añade novedades al instante o edita la ficha.'
                    : 'Rellena los datos básicos para empezar el seguimiento.'}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModal}
                className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-6">
              {/* Botones grandes de estado (1 toque) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  Estado actual {proyectoActivo ? '(cambio rápido en 1 toque)' : ''}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ESTADOS.map((est) => {
                    const activo = form.estado === est.id;
                    return (
                      <button
                        key={est.id}
                        type="button"
                        onClick={() => cambiarEstadoRapido(est.id)}
                        className={`rounded-xl border px-3 py-2.5 text-xs font-black transition-all cursor-pointer ${
                          activo
                            ? `${est.activeBtnClass} shadow-md`
                            : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {est.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sección 1: Actualizaciones / Comentarios (arriba cuando ya existe el proyecto para acceso rápido en móvil) */}
              {proyectoActivo && (
                <section className="rounded-2xl border border-indigo-500/35 bg-indigo-500/5 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-black text-white flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-indigo-400" />
                      <span>Actualizaciones / Comentarios ({proyectoActivo.comentarios.length})</span>
                    </h4>
                    <span className="text-[11px] text-slate-400">Más reciente arriba</span>
                  </div>

                  {/* Input rápido de comentario */}
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={nuevoComentarioTexto}
                      onChange={(e) => setNuevoComentarioTexto(e.target.value)}
                      placeholder="Ej. Esperando presupuesto de la imprenta..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={nuevoComentarioAutor}
                        onChange={(e) => setNuevoComentarioAutor(e.target.value)}
                        placeholder="Autor (opcional, ej. Rafa)"
                        className="sm:w-44 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={agregarComentario}
                        disabled={enviandoComentario}
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-xs font-black text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{enviandoComentario ? 'Guardando...' : 'Añadir'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Lista cronológica */}
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {proyectoActivo.comentarios.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        Aún no hay actualizaciones registradas en este proyecto.
                      </p>
                    ) : (
                      proyectoActivo.comentarios.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-indigo-300">
                                {c.autor || 'Equipo'}
                              </span>
                              <span>·</span>
                              <span>{formatearFechaHora(c.fecha)}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoComentarioId(c.id);
                                  setEditandoComentarioTexto(c.texto);
                                }}
                                className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                                title="Editar comentario"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => eliminarComentario(c.id)}
                                disabled={eliminandoComentarioId === c.id}
                                className="rounded-lg p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                                title="Eliminar comentario"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {editandoComentarioId === c.id ? (
                            <div className="flex gap-2 pt-1">
                              <input
                                type="text"
                                value={editandoComentarioTexto}
                                onChange={(e) => setEditandoComentarioTexto(e.target.value)}
                                className="flex-1 rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => guardarEdicionComentario(c.id)}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditandoComentarioId(null)}
                                className="rounded-lg bg-slate-700 hover:bg-slate-600 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                              {c.texto}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )}

              {/* Formulario de datos del proyecto */}
              <form onSubmit={guardarProyecto} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Título del proyecto *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.titulo}
                    onChange={(e) => setForm((prev) => ({ ...prev, titulo: e.target.value }))}
                    placeholder="Ej. Cartelería nueva de terraza"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Categoría
                    </label>
                    <select
                      value={form.categoria}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          categoria: e.target.value as CategoriaProyecto
                        }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {CATEGORIAS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Prioridad
                    </label>
                    <select
                      value={form.prioridad}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          prioridad: e.target.value as PrioridadProyecto
                        }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {PRIORIDADES.map((pri) => (
                        <option key={pri.id} value={pri.id}>
                          {pri.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Responsable
                    </label>
                    <input
                      type="text"
                      value={form.responsable}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, responsable: e.target.value }))
                      }
                      placeholder="Nombre"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Fecha límite
                    </label>
                    <input
                      type="date"
                      value={form.fecha_limite}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, fecha_limite: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Coste, Ganancia y cálculo automático de Rentabilidad */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/50 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Coste (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.presupuesto_estimado}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, presupuesto_estimado: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Ganancia (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.ganancia}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, ganancia: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {(() => {
                    const costeForm =
                      form.presupuesto_estimado.trim() === ''
                        ? 0
                        : Number(form.presupuesto_estimado.replace(',', '.'));
                    const gananciaForm =
                      form.ganancia.trim() === ''
                        ? 0
                        : Number(form.ganancia.replace(',', '.'));
                    const prevFinanzas = calcularRentabilidad(
                      Number.isNaN(costeForm) ? 0 : costeForm,
                      Number.isNaN(gananciaForm) ? 0 : gananciaForm
                    );
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                        <div>
                          <span className="text-slate-400 mr-1.5">Beneficio neto:</span>
                          <span className={`font-black ${prevFinanzas.colorClass}`}>
                            {formatearMoneda(prevFinanzas.beneficioNeto, true)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400">Rentabilidad:</span>
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-black ${prevFinanzas.badgeClass}`}
                          >
                            {formatearPorcentaje(prevFinanzas.rentabilidadPct)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Siguiente paso */}
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-3.5">
                  <label className="block text-xs font-black uppercase tracking-wider text-cyan-300 mb-1.5">
                    Siguiente paso (qué toca hacer ahora)
                  </label>
                  <input
                    type="text"
                    value={form.siguiente_paso}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, siguiente_paso: e.target.value }))
                    }
                    placeholder="Ej. Llamar a imprenta para confirmar medidas"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                {/* Notas fijas */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Notas fijas del proyecto (enlaces, contactos, detalles generales)
                  </label>
                  <textarea
                    rows={3}
                    value={form.notas}
                    onChange={(e) => setForm((prev) => ({ ...prev, notas: e.target.value }))}
                    placeholder="Información de referencia que no cambia cada día..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  {proyectoActivo ? (
                    <button
                      type="button"
                      onClick={eliminarProyecto}
                      disabled={guardando}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-xs font-bold text-rose-300 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Eliminar proyecto
                    </button>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={cerrarModal}
                      className="flex-1 sm:flex-none rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardando}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs font-black text-white shadow-lg shadow-emerald-600/25 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {guardando
                          ? 'Guardando...'
                          : proyectoActivo
                          ? 'Guardar cambios'
                          : 'Crear proyecto'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
