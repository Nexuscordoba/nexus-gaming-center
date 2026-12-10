import React from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

export type ModoFiltroFecha = 'dia' | 'semana' | 'mes' | 'rango' | 'todo';

/**
 * Formatea una fecha local como YYYY-MM-DD sin desplazamientos de zona horaria UTC.
 */
export const formatearFechaLocalYMD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Formatea YYYY-MM-DD a DD/MM/YYYY.
 */
export const formatearFechaES = (ymd: string): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

/**
 * Calcula el lunes y el domingo de la semana correspondiente a una fecha YYYY-MM-DD.
 */
export const obtenerRangoSemanaLunesADomingo = (fechaRefYMD: string): { inicio: string; fin: string } => {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(fechaRefYMD)
    ? fechaRefYMD
    : formatearFechaLocalYMD(new Date());
  const [y, m, d] = base.split('-').map(Number);
  const fecha = new Date(y, (m || 1) - 1, d || 1);
  const diaSemana = fecha.getDay(); // 0 = Dom, 1 = Lun, ..., 6 = Sáb
  const diffALunes = diaSemana === 0 ? -6 : 1 - diaSemana;
  const lunes = new Date(fecha);
  lunes.setDate(fecha.getDate() + diffALunes);
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);
  return {
    inicio: formatearFechaLocalYMD(lunes),
    fin: formatearFechaLocalYMD(domingo)
  };
};

/**
 * Calcula el primer y último día de un mes YYYY-MM.
 */
export const obtenerRangoMes = (ym: string): { inicio: string; fin: string } => {
  const hoy = new Date();
  const valido = /^\d{4}-\d{2}$/.test(ym)
    ? ym
    : `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  const [y, m] = valido.split('-').map(Number);
  const primerDia = new Date(y, (m || 1) - 1, 1);
  const ultimoDia = new Date(y, m || 1, 0);
  return {
    inicio: formatearFechaLocalYMD(primerDia),
    fin: formatearFechaLocalYMD(ultimoDia)
  };
};

/**
 * Devuelve una etiqueta legible con el periodo exacto aplicado.
 */
export const obtenerEtiquetaPeriodoVentas = (
  modo: ModoFiltroFecha,
  fechaDia: string,
  fechaSemanaRef: string,
  mes: string,
  fechaInicio: string,
  fechaFin: string
): string => {
  const hoyYMD = formatearFechaLocalYMD(new Date());
  if (modo === 'dia') {
    if (fechaDia === hoyYMD) return `Hoy · ${formatearFechaES(fechaDia)}`;
    return `Día · ${formatearFechaES(fechaDia)}`;
  }
  if (modo === 'semana') {
    const rango = obtenerRangoSemanaLunesADomingo(fechaSemanaRef);
    return `Semana · ${formatearFechaES(rango.inicio)} – ${formatearFechaES(rango.fin)}`;
  }
  if (modo === 'mes') {
    if (/^\d{4}-\d{2}$/.test(mes)) {
      const [y, m] = mes.split('-').map(Number);
      const fecha = new Date(y, (m || 1) - 1, 1);
      const nombreMes = fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
      return `Mes · ${nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1)}`;
    }
    return `Mes · ${mes}`;
  }
  if (modo === 'rango') {
    return `Del ${formatearFechaES(fechaInicio)} al ${formatearFechaES(fechaFin)}`;
  }
  return 'Todo el histórico';
};

interface FiltroFechaVentasBarProps {
  modo: ModoFiltroFecha;
  fechaDia: string;
  fechaSemanaRef: string;
  mes: string;
  fechaInicio: string;
  fechaFin: string;
  etiquetaPeriodo: string;
  onSeleccionarModo: (modo: ModoFiltroFecha) => void;
  onCambiarDia: (ymd: string) => void;
  onCambiarSemanaRef: (ymd: string) => void;
  onCambiarMes: (ym: string) => void;
  onCambiarRangoInicio: (ymd: string) => void;
  onCambiarRangoFin: (ymd: string) => void;
  onAtajoHoy: () => void;
  onAtajoEstaSemana: () => void;
  onAtajoEsteMes: () => void;
  onAtajoVerTodo: () => void;
  onLimpiar: () => void;
  compacto?: boolean;
}

export const FiltroFechaVentasBar: React.FC<FiltroFechaVentasBarProps> = ({
  modo,
  fechaDia,
  fechaSemanaRef,
  mes,
  fechaInicio,
  fechaFin,
  etiquetaPeriodo,
  onSeleccionarModo,
  onCambiarDia,
  onCambiarSemanaRef,
  onCambiarMes,
  onCambiarRangoInicio,
  onCambiarRangoFin,
  onAtajoHoy,
  onAtajoEstaSemana,
  onAtajoEsteMes,
  onAtajoVerTodo,
  onLimpiar,
  compacto = false
}) => {
  const rangoSemana = obtenerRangoSemanaLunesADomingo(fechaSemanaRef);

  const desplazarSemana = (deltaDias: number) => {
    const [y, m, d] = rangoSemana.inicio.split('-').map(Number);
    const nueva = new Date(y, (m || 1) - 1, (d || 1) + deltaDias);
    onCambiarSemanaRef(formatearFechaLocalYMD(nueva));
  };

  return (
    <div
      className={`bg-[#0f172a] border border-slate-800 rounded-2xl ${
        compacto ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Modos de filtro */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-950 border border-slate-800 p-1 rounded-xl">
          {(
            [
              { id: 'dia', label: 'Día concreto' },
              { id: 'semana', label: 'Semana' },
              { id: 'mes', label: 'Mes' },
              { id: 'rango', label: 'Rango' },
              { id: 'todo', label: 'Ver todo' }
            ] as { id: ModoFiltroFecha; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSeleccionarModo(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                modo === item.id
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Atajos rápidos y limpiar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAtajoHoy}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer transition-colors"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={onAtajoEstaSemana}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer transition-colors"
          >
            Esta semana
          </button>
          <button
            type="button"
            onClick={onAtajoEsteMes}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer transition-colors"
          >
            Este mes
          </button>
          <button
            type="button"
            onClick={onAtajoVerTodo}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer transition-colors"
          >
            Ver todo
          </button>
          <button
            type="button"
            onClick={onLimpiar}
            title="Restablecer filtro a Hoy"
            className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-[11px] font-bold text-rose-300 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Limpiar</span>
          </button>
        </div>
      </div>

      {/* Controles específicos del modo + etiqueta de periodo activo */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/70">
        <div className="flex flex-wrap items-center gap-2.5">
          {modo === 'dia' && (
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              <label className="text-[10px] font-black uppercase text-slate-400">Fecha</label>
              <input
                type="date"
                value={fechaDia}
                onChange={(e) => e.target.value && onCambiarDia(e.target.value)}
                className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                aria-label="Seleccionar día concreto"
              />
            </div>
          )}

          {modo === 'semana' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => desplazarSemana(-7)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title="Semana anterior"
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <Calendar className="h-3.5 w-3.5 text-cyan-400" />
                <label className="text-[10px] font-black uppercase text-slate-400">Día de referencia</label>
                <input
                  type="date"
                  value={fechaSemanaRef}
                  onChange={(e) => e.target.value && onCambiarSemanaRef(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                  aria-label="Seleccionar fecha de referencia de la semana"
                />
                <button
                  type="button"
                  onClick={() => desplazarSemana(7)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title="Semana siguiente"
                  aria-label="Semana siguiente"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="text-[11px] font-mono font-bold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1.5 rounded-xl">
                Lun {formatearFechaES(rangoSemana.inicio)} – Dom {formatearFechaES(rangoSemana.fin)}
              </span>
            </div>
          )}

          {modo === 'mes' && (
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              <label className="text-[10px] font-black uppercase text-slate-400">Mes y año</label>
              <input
                type="month"
                value={mes}
                min="2020-01"
                max="2100-12"
                onChange={(e) => e.target.value && onCambiarMes(e.target.value)}
                className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                aria-label="Seleccionar mes concreto"
              />
            </div>
          )}

          {modo === 'rango' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400">Desde</label>
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => e.target.value && onCambiarRangoInicio(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                  aria-label="Fecha desde"
                />
              </div>
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400">Hasta</label>
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(e) => e.target.value && onCambiarRangoFin(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                  aria-label="Fecha hasta"
                />
              </div>
            </div>
          )}

          {modo === 'todo' && (
            <span className="text-[11px] text-slate-400 font-medium">
              Consultando todo el histórico disponible (hasta 1.500 documentos recientes)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-black">
          <span>Periodo activo:</span>
          <span>{etiquetaPeriodo}</span>
        </div>
      </div>
    </div>
  );
};
