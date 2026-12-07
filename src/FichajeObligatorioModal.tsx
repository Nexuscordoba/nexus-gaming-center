import React, { useEffect, useState } from 'react';
import { Clock, LogIn, Play, AlertTriangle, ArrowLeft, UserCheck } from 'lucide-react';
import { registrarFichajeConPuntualidad } from './personalUtils';

export interface EmpleadoSesionFichaje {
  id: string;
  nombre: string;
  rol: string;
  tolerancia_minutos?: number | null;
}

interface FichajeObligatorioModalProps {
  empleado: EmpleadoSesionFichaje;
  tipoRequerido: 'entrada' | 'fin_descanso';
  pantalla: 'TPV' | 'Cocina';
  notasOrigen: string;
  onCompletado: () => void;
  onCancelar: () => void;
}

export const FichajeObligatorioModal: React.FC<FichajeObligatorioModalProps> = ({
  empleado,
  tipoRequerido,
  pantalla,
  notasOrigen,
  onCompletado,
  onCancelar
}) => {
  const [ahora, setAhora] = useState<Date>(() => new Date());
  const [procesando, setProcesando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setAhora(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const esEntrada = tipoRequerido === 'entrada';
  const horaFormateada = ahora.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const fechaFormateada = ahora.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  const handleFicharYEntrar = async () => {
    if (procesando) return;
    setProcesando(true);
    setErrorMsg(null);

    try {
      await registrarFichajeConPuntualidad({
        empleadoId: empleado.id,
        tipo: tipoRequerido,
        toleranciaMinutos: empleado.tolerancia_minutos,
        notas: notasOrigen
      });
      onCompletado();
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo registrar el fichaje. Inténtalo de nuevo.');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050609] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-amber-500/40 bg-[#0d0f17] p-7 sm:p-8 shadow-[0_0_45px_rgba(245,158,11,0.18)] space-y-6">
        <div className="text-center space-y-2">
          <div
            className={`h-16 w-16 mx-auto rounded-2xl border flex items-center justify-center mb-3 ${
              esEntrada
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-400'
            }`}
          >
            <Clock className="h-8 w-8" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-black uppercase tracking-wider">
            {esEntrada ? 'Fichaje de Entrada Obligatorio' : 'Pausa / Descanso Activo'}
          </span>
          <h2 className="text-2xl font-black text-white pt-1">
            {esEntrada ? 'Fichaje de Entrada Obligatorio' : 'Finalizar Descanso Obligatorio'}
          </h2>
          <p className="text-sm text-slate-400">
            {esEntrada
              ? `Debes registrar tu entrada antes de operar en ${pantalla}.`
              : `Tu último fichaje de hoy es un inicio de descanso. Finalízalo antes de continuar en ${pantalla}.`}
          </p>
        </div>

        <div className="rounded-2xl bg-black/50 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-amber-400 shrink-0">
                <UserCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Empleado</p>
                <p className="text-base font-black text-white truncate">{empleado.nombre}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Hora actual</p>
              <p className="text-xl font-mono font-black text-cyan-300">{horaFormateada}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500 capitalize border-t border-white/10 pt-2">
            {fechaFormateada}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={procesando}
            onClick={handleFicharYEntrar}
            className={`w-full py-4 px-5 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-lg transition-all cursor-pointer disabled:opacity-60 ${
              esEntrada
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/20'
            }`}
          >
            {esEntrada ? <LogIn className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            <span>
              {procesando
                ? 'Registrando fichaje...'
                : esEntrada
                ? `Fichar Entrada y Entrar ${pantalla === 'TPV' ? 'al TPV' : 'a Cocina'}`
                : `Finalizar Descanso y Entrar ${pantalla === 'TPV' ? 'al TPV' : 'a Cocina'}`}
            </span>
          </button>

          <button
            type="button"
            disabled={procesando}
            onClick={onCancelar}
            className="w-full py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Cambiar de usuario / Cancelar</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FichajeObligatorioModal;
