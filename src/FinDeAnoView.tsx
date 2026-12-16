// src/FinDeAnoView.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Lock,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Phone,
  User,
  MessageSquare,
  Send,
  PartyPopper,
  Minus,
  Plus,
  Info
} from 'lucide-react';
import { supabase } from './supabase';
import {
  FIN_DE_ANO_FORM_PUBLICADO,
  FIN_DE_ANO_AFORO_MINIMO,
  FIN_DE_ANO_AFORO_MAXIMO
} from './finDeAnoConfig';

interface FinDeAnoViewProps {
  onVolverInicio: () => void;
}

interface EstadoAforo {
  totalPersonas: number;
  totalRegistros: number;
  plazasDisponibles: number;
  umbralMinimoAlcanzado: boolean;
  aforoCompleto: boolean;
}

const ESTADO_INICIAL: EstadoAforo = {
  totalPersonas: 0,
  totalRegistros: 0,
  plazasDisponibles: FIN_DE_ANO_AFORO_MAXIMO,
  umbralMinimoAlcanzado: false,
  aforoCompleto: false
};

export default function FinDeAnoView({ onVolverInicio }: FinDeAnoViewProps) {
  const [aforo, setAforo] = useState<EstadoAforo>(ESTADO_INICIAL);
  const [cargandoAforo, setCargandoAforo] = useState(true);
  const [errorAforo, setErrorAforo] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [numAsistentes, setNumAsistentes] = useState<number>(1);
  const [nota, setNota] = useState('');

  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [envioExitoso, setEnvioExitoso] = useState<{
    nombre: string;
    numAsistentes: number;
  } | null>(null);

  const cargarAforo = useCallback(async () => {
    if (!FIN_DE_ANO_FORM_PUBLICADO) {
      setCargandoAforo(false);
      return;
    }

    setCargandoAforo(true);
    setErrorAforo(null);

    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('obtener_aforo_fin_de_ano');

      if (!rpcError && rpcData) {
        const totalPersonas = Number(rpcData.total_personas ?? 0);
        const totalRegistros = Number(rpcData.total_registros ?? 0);
        const plazasDisponibles = Math.max(0, FIN_DE_ANO_AFORO_MAXIMO - totalPersonas);
        setAforo({
          totalPersonas,
          totalRegistros,
          plazasDisponibles,
          umbralMinimoAlcanzado: totalPersonas >= FIN_DE_ANO_AFORO_MINIMO,
          aforoCompleto: totalPersonas >= FIN_DE_ANO_AFORO_MAXIMO
        });
        return;
      }

      // Fallback a consulta directa si la función RPC aún no está aplicada
      const { data: rows, error: selectError } = await supabase
        .from('interes_fin_de_ano')
        .select('num_asistentes')
        .eq('estado', 'Activo');

      if (selectError) {
        throw selectError;
      }

      const totalPersonas = (rows || []).reduce(
        (acc, row) => acc + Number(row.num_asistentes || 0),
        0
      );
      const plazasDisponibles = Math.max(0, FIN_DE_ANO_AFORO_MAXIMO - totalPersonas);

      setAforo({
        totalPersonas,
        totalRegistros: (rows || []).length,
        plazasDisponibles,
        umbralMinimoAlcanzado: totalPersonas >= FIN_DE_ANO_AFORO_MINIMO,
        aforoCompleto: totalPersonas >= FIN_DE_ANO_AFORO_MAXIMO
      });
    } catch {
      setErrorAforo('No se pudo consultar el aforo actual en este momento.');
    } finally {
      setCargandoAforo(false);
    }
  }, []);

  useEffect(() => {
    cargarAforo();
  }, [cargarAforo]);

  // Bloqueo explícito cuando el formulario no está publicado
  if (!FIN_DE_ANO_FORM_PUBLICADO) {
    return (
      <main className="flex-grow flex items-center justify-center px-5 py-20">
        <div className="max-w-lg w-full rounded-3xl border border-amber-400/30 bg-[#121824]/95 p-8 sm:p-10 text-center shadow-2xl shadow-black/50 space-y-5">
          <div className="mx-auto h-14 w-14 rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300 flex items-center justify-center">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-400/30 px-3 py-1 rounded-full">
              Próximamente
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white uppercase">
              Fiesta de Fin de Año
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              El registro de interés para la Fiesta de Fin de Año aún no está abierto al público.
              Vuelve muy pronto para apuntarte y reservar tu plaza.
            </p>
          </div>
          <button
            onClick={onVolverInicio}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la web principal
          </button>
        </div>
      </main>
    );
  }

  const porcentajeOcupacion = Math.min(
    100,
    Math.round((aforo.totalPersonas / FIN_DE_ANO_AFORO_MAXIMO) * 100)
  );
  const porcentajeUmbralMinimo = Math.round(
    (FIN_DE_ANO_AFORO_MINIMO / FIN_DE_ANO_AFORO_MAXIMO) * 100
  );
  const faltanParaMinimo = Math.max(0, FIN_DE_ANO_AFORO_MINIMO - aforo.totalPersonas);
  const superaPlazasDisponibles =
    !aforo.aforoCompleto && numAsistentes > aforo.plazasDisponibles;

  const ajustarAsistentes = (delta: number) => {
    setNumAsistentes((prev) => {
      const maximoPermitido = Math.max(1, aforo.plazasDisponibles);
      return Math.min(maximoPermitido, Math.max(1, prev + delta));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorForm(null);

    if (!FIN_DE_ANO_FORM_PUBLICADO) {
      setErrorForm('El registro de interés no está habilitado todavía.');
      return;
    }

    const nombreLimpio = nombre.trim();
    const contactoLimpio = contacto.trim();
    const notaLimpia = nota.trim();

    if (!nombreLimpio) {
      setErrorForm('Por favor, indica tu nombre.');
      return;
    }

    if (!contactoLimpio) {
      setErrorForm('Por favor, indica un teléfono de contacto o correo electrónico.');
      return;
    }

    if (!Number.isInteger(numAsistentes) || numAsistentes < 1) {
      setErrorForm('El número de asistentes debe ser al menos 1.');
      return;
    }

    if (aforo.aforoCompleto) {
      setErrorForm('Lo sentimos, se ha alcanzado el aforo máximo de 80 personas.');
      return;
    }

    if (numAsistentes > aforo.plazasDisponibles) {
      setErrorForm(
        `Solo quedan ${aforo.plazasDisponibles} plazas disponibles. Reduce el número de asistentes para no superar el aforo máximo de ${FIN_DE_ANO_AFORO_MAXIMO} personas.`
      );
      return;
    }

    setEnviando(true);
    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'registrar_interes_fin_de_ano',
        {
          p_nombre: nombreLimpio,
          p_contacto: contactoLimpio,
          p_num_asistentes: numAsistentes,
          p_nota: notaLimpia
        }
      );

      if (!rpcError && rpcResult) {
        if (!rpcResult.ok) {
          setErrorForm(rpcResult.error || 'No se pudo completar el registro.');
          await cargarAforo();
          return;
        }

        setEnvioExitoso({
          nombre: nombreLimpio,
          numAsistentes
        });
        setNombre('');
        setContacto('');
        setNumAsistentes(1);
        setNota('');
        await cargarAforo();
        return;
      }

      // Fallback si la función RPC aún no está creada en Supabase
      const { data: rows, error: checkError } = await supabase
        .from('interes_fin_de_ano')
        .select('num_asistentes')
        .eq('estado', 'Activo');

      if (checkError) {
        throw new Error(checkError.message || 'Error comprobando el aforo disponible.');
      }

      const totalActual = (rows || []).reduce(
        (acc, row) => acc + Number(row.num_asistentes || 0),
        0
      );

      if (totalActual >= FIN_DE_ANO_AFORO_MAXIMO) {
        setErrorForm('Aforo completo: se han alcanzado las 80 plazas máximas.');
        await cargarAforo();
        return;
      }

      if (totalActual + numAsistentes > FIN_DE_ANO_AFORO_MAXIMO) {
        const restantes = Math.max(0, FIN_DE_ANO_AFORO_MAXIMO - totalActual);
        setErrorForm(
          `Solo quedan ${restantes} plazas disponibles (máximo ${FIN_DE_ANO_AFORO_MAXIMO} personas).`
        );
        await cargarAforo();
        return;
      }

      const { error: insertError } = await supabase.from('interes_fin_de_ano').insert([
        {
          nombre: nombreLimpio,
          contacto: contactoLimpio,
          num_asistentes: numAsistentes,
          nota: notaLimpia,
          estado: 'Activo'
        }
      ]);

      if (insertError) {
        throw new Error(insertError.message || 'No se pudo guardar tu registro.');
      }

      setEnvioExitoso({
        nombre: nombreLimpio,
        numAsistentes
      });
      setNombre('');
      setContacto('');
      setNumAsistentes(1);
      setNota('');
      await cargarAforo();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al guardar tu registro. Inténtalo de nuevo.';
      setErrorForm(msg);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="flex-grow max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-14">
      <div className="mb-6">
        <button
          onClick={onVolverInicio}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la web principal
        </button>
      </div>

      <section className="relative rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#1a1320] via-[#121824] to-[#0e1420] p-6 sm:p-10 shadow-2xl shadow-black/50 ring-1 ring-inset ring-white/[0.05] overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />

        <div className="relative z-10 space-y-8">
          {/* Cabecera */}
          <div className="border-b border-white/10 pb-6 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
              <PartyPopper className="h-3.5 w-3.5 text-amber-400" />
              <span>Nochevieja · Nexus Gaming Center</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-tight uppercase">
              Fiesta de{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400">
                Fin de Año
              </span>
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Apúntate en la lista de interés para celebrar la entrada del año nuevo en Nexus.
              La fiesta se abrirá al alcanzar un mínimo de{' '}
              <strong className="text-white">{FIN_DE_ANO_AFORO_MINIMO} personas</strong> y cuenta
              con un aforo máximo de{' '}
              <strong className="text-white">{FIN_DE_ANO_AFORO_MAXIMO} plazas</strong>.
            </p>
          </div>

          {/* Indicador de aforo */}
          <div className="rounded-2xl border border-white/10 bg-[#0b101b]/90 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-amber-400" />
                <span>Estado del aforo</span>
              </div>
              {cargandoAforo ? (
                <span className="text-xs text-slate-400">Consultando plazas...</span>
              ) : (
                <span className="text-xs font-bold text-amber-300">
                  {aforo.totalPersonas} / {FIN_DE_ANO_AFORO_MAXIMO} personas apuntadas
                </span>
              )}
            </div>

            <div className="relative h-3 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  aforo.aforoCompleto
                    ? 'bg-red-500'
                    : aforo.umbralMinimoAlcanzado
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    : 'bg-gradient-to-r from-amber-400 to-orange-400'
                }`}
                style={{ width: `${porcentajeOcupacion}%` }}
              />
              {/* Marca visual del umbral mínimo de 25 personas */}
              <div
                title={`Mínimo de apertura: ${FIN_DE_ANO_AFORO_MINIMO} personas`}
                className="absolute top-0 bottom-0 w-0.5 bg-white/70"
                style={{ left: `${porcentajeUmbralMinimo}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {errorAforo ? (
                <span className="text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {errorAforo}
                </span>
              ) : aforo.aforoCompleto ? (
                <span className="text-red-300 font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Aforo completo: se han cubierto las {FIN_DE_ANO_AFORO_MAXIMO} plazas disponibles.
                </span>
              ) : aforo.umbralMinimoAlcanzado ? (
                <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Mínimo de {FIN_DE_ANO_AFORO_MINIMO} personas alcanzado · Quedan{' '}
                  {aforo.plazasDisponibles} plazas disponibles.
                </span>
              ) : (
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  Faltan <strong className="text-white">{faltanParaMinimo}</strong> personas para
                  alcanzar el mínimo de apertura ({FIN_DE_ANO_AFORO_MINIMO}) ·{' '}
                  {aforo.plazasDisponibles} plazas libres.
                </span>
              )}
              <span className="text-slate-400">
                Mín. {FIN_DE_ANO_AFORO_MINIMO} · Máx. {FIN_DE_ANO_AFORO_MAXIMO}
              </span>
            </div>
          </div>

          {/* Confirmación o Formulario */}
          {envioExitoso ? (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/30 p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-black text-white">
                ¡Interés registrado!
              </h2>
              <p className="text-sm text-slate-200 max-w-md mx-auto leading-relaxed">
                Gracias, <strong className="text-white">{envioExitoso.nombre}</strong>. Hemos
                anotado tu solicitud para{' '}
                <strong className="text-amber-300">
                  {envioExitoso.numAsistentes}{' '}
                  {envioExitoso.numAsistentes === 1 ? 'persona' : 'personas'}
                </strong>
                . Nos pondremos en contacto contigo para confirmar los detalles.
              </p>
              {!aforo.aforoCompleto && (
                <button
                  type="button"
                  onClick={() => setEnvioExitoso(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 transition-all cursor-pointer"
                >
                  Registrar otra solicitud
                </button>
              )}
            </div>
          ) : aforo.aforoCompleto ? (
            <div className="rounded-2xl border border-red-400/40 bg-red-950/30 p-6 sm:p-8 text-center space-y-3">
              <AlertTriangle className="h-8 w-8 text-red-400 mx-auto" />
              <h2 className="font-display text-xl font-black text-white">
                Aforo completo (80 / 80 plazas)
              </h2>
              <p className="text-sm text-slate-300 max-w-md mx-auto">
                Hemos alcanzado el límite máximo de 80 personas interesadas para la Fiesta de Fin de
                Año, por lo que el formulario de registro está cerrado.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Nombre *
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Tu nombre y apellidos"
                      className="w-full rounded-xl border border-white/15 bg-[#0b101b] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Teléfono de contacto o email *
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={contacto}
                      onChange={(e) => setContacto(e.target.value)}
                      placeholder="Ej. 600 123 456 o tu@email.com"
                      className="w-full rounded-xl border border-white/15 bg-[#0b101b] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Número de asistentes (tú + acompañantes) *
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-xl border border-white/15 bg-[#0b101b] p-1">
                    <button
                      type="button"
                      onClick={() => ajustarAsistentes(-1)}
                      disabled={numAsistentes <= 1}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                      aria-label="Restar asistente"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, aforo.plazasDisponibles)}
                      value={numAsistentes}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setNumAsistentes(Number.isNaN(val) ? 1 : Math.max(1, val));
                      }}
                      className="w-16 bg-transparent text-center text-sm font-bold text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => ajustarAsistentes(1)}
                      disabled={numAsistentes >= aforo.plazasDisponibles}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                      aria-label="Sumar asistente"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="text-xs text-slate-400">
                    Por defecto 1 (solo tú). Quedan {aforo.plazasDisponibles} plazas libres.
                  </span>
                </div>
                {superaPlazasDisponibles && (
                  <p className="mt-2 text-xs text-red-300 font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Superas las {aforo.plazasDisponibles} plazas disponibles.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Nota o comentario (opcional)
                </label>
                <div className="relative">
                  <MessageSquare className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <textarea
                    rows={3}
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="¿Vienes en grupo, tienes alguna preferencia o consulta?"
                    className="w-full rounded-xl border border-white/15 bg-[#0b101b] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {errorForm && (
                <div className="rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
                  <span>{errorForm}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={enviando || superaPlazasDisponibles || aforo.aforoCompleto}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-7 py-3.5 text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_8px_28px_rgba(245,158,11,0.3)] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {enviando ? 'Enviando registro...' : 'Apuntarme a la lista de interés'}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
