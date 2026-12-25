import { useEffect, useState, useCallback } from 'react';
import {
  CalendarDays,
  Gamepad2,
  MapPin,
  Utensils,
  Users,
  CheckCircle2,
  MessageCircle,
  Camera,
  Sparkles,
  Send,
  KeyRound,
  Clock,
  AlertCircle
} from 'lucide-react';
import { supabase } from './supabase';

export const EVENTO_ACTUAL_SLUG = 'plan-de-juego-2027-01-10';
const WHATSAPP_EVENTO_URL =
  'https://wa.me/34624262059?text=Hola,%20quiero%20apuntarme%20al%20Plan%20de%20Juego%20del%20domingo%2010%20de%20enero';

export const SESIONES_ESCAPE_MANANA = [
  '12:00–12:30',
  '12:30–13:00',
  '13:00–13:30',
  '13:30–14:00'
] as const;

export const SESIONES_ESCAPE_TARDE = [
  '16:00–16:30',
  '16:30–17:00',
  '17:00–17:30',
  '17:30–18:00',
  '18:00–18:30',
  '18:30–19:00'
] as const;

export const SESIONES_ESCAPE_EVENTO = [
  ...SESIONES_ESCAPE_MANANA,
  ...SESIONES_ESCAPE_TARDE
] as const;

interface SesionEscapeResumen {
  reservas: number;
  participantes: number;
}

interface ResumenEvento {
  total_personas: number;
  total_perol: number;
  sesiones_escape: Record<string, SesionEscapeResumen>;
}

export default function EventosSection() {
  const [resumen, setResumen] = useState<ResumenEvento | null>(null);
  const [cargandoContador, setCargandoContador] = useState(true);

  // Bloque común inicial
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [personas, setPersonas] = useState<string>('1');
  const [seQuedaPerol, setSeQuedaPerol] = useState<boolean | null>(true);

  // Selector condicional de actividad (acumulables)
  const [quiereJuegosMesa, setQuiereJuegosMesa] = useState(false);
  const [juegosInteres, setJuegosInteres] = useState('');

  const [quiereEscapeRoom, setQuiereEscapeRoom] = useState(false);
  const [escapeParticipantes, setEscapeParticipantes] = useState<string>('3');
  const [escapeEdad, setEscapeEdad] = useState('');
  const [escapeSesion, setEscapeSesion] = useState('');

  // Consentimiento obligatorio (privacidad) y opcional (grabación RGPD)
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);
  const [aceptaGrabacion, setAceptaGrabacion] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [enviadoOk, setEnviadoOk] = useState(false);
  const [avisoCorreo, setAvisoCorreo] = useState('');

  const cargarResumen = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('obtener_resumen_evento', {
        p_slug: EVENTO_ACTUAL_SLUG
      });

      if (!error && data) {
        const row = Array.isArray(data) ? data[0] : data;
        if (row) {
          const sesionesRaw =
            row.sesiones_escape && typeof row.sesiones_escape === 'object'
              ? (row.sesiones_escape as Record<string, { reservas?: unknown; participantes?: unknown }>)
              : {};
          const sesionesNormalizadas: Record<string, SesionEscapeResumen> = {};
          for (const [k, v] of Object.entries(sesionesRaw)) {
            sesionesNormalizadas[k] = {
              reservas: Number(v?.reservas || 0),
              participantes: Number(v?.participantes || 0)
            };
          }

          setResumen({
            total_personas: Number(row.total_personas || 0),
            total_perol: Number(row.total_perol || 0),
            sesiones_escape: sesionesNormalizadas
          });
        }
      }
    } catch {
      // Silencioso si la migración aún no se ha aplicado
    } finally {
      setCargandoContador(false);
    }
  }, []);

  useEffect(() => {
    cargarResumen();
    const interval = window.setInterval(cargarResumen, 30000);
    return () => window.clearInterval(interval);
  }, [cargarResumen]);

  // Si la sesión seleccionada se ocupa en segundo plano, la desmarcamos
  useEffect(() => {
    if (escapeSesion && (resumen?.sesiones_escape?.[escapeSesion]?.reservas ?? 0) >= 1) {
      setEscapeSesion('');
    }
  }, [resumen, escapeSesion]);

  const escapeParticipantesNum = parseInt(escapeParticipantes, 10);
  const escapeParticipantesFueraRango =
    quiereEscapeRoom &&
    (escapeParticipantes.trim() === '' ||
      Number.isNaN(escapeParticipantesNum) ||
      escapeParticipantesNum < 3 ||
      escapeParticipantesNum > 8);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorForm('');
    setAvisoCorreo('');

    const nombreTrim = nombre.trim();
    const telefonoTrim = telefono.trim();
    const emailTrim = email.trim().toLowerCase();
    const personasParsed = parseInt(personas, 10);
    if (Number.isNaN(personasParsed) || personasParsed < 1) {
      setErrorForm('El número de personas debe ser al menos 1.');
      return;
    }
    const personasNum = Math.min(50, personasParsed);

    if (!nombreTrim) {
      setErrorForm('Por favor, indica tu nombre.');
      return;
    }
    if (!telefonoTrim) {
      setErrorForm('Por favor, indica tu teléfono para avisarte si hay cambios.');
      return;
    }
    if (!emailTrim || !emailTrim.includes('@')) {
      setErrorForm('Por favor, indica un email válido para enviarte la confirmación.');
      return;
    }
    if (seQuedaPerol === null) {
      setErrorForm('Indícanos si te quedas a comer el perol.');
      return;
    }

    if (!quiereJuegosMesa && !quiereEscapeRoom) {
      setErrorForm('Selecciona al menos una actividad: Juegos de mesa o Escape Room.');
      return;
    }

    const escapeEdadTrim = escapeEdad.trim();
    if (quiereEscapeRoom) {
      if (
        Number.isNaN(escapeParticipantesNum) ||
        escapeParticipantesNum < 3 ||
        escapeParticipantesNum > 8
      ) {
        setErrorForm('El Escape Room requiere entre 3 y 8 jugadores por sesión.');
        return;
      }
      if (!escapeEdadTrim) {
        setErrorForm('Indica la edad o rango de edad de los participantes del Escape Room.');
        return;
      }
      if (!escapeSesion) {
        setErrorForm('Elige una sesión disponible para el Escape Room.');
        return;
      }
      if ((resumen?.sesiones_escape?.[escapeSesion]?.reservas ?? 0) >= 1) {
        setErrorForm('Esa sesión de Escape Room ya está completa. Por favor, elige otra franja.');
        setEscapeSesion('');
        return;
      }
    }

    if (!aceptaPrivacidad) {
      setErrorForm('Debes aceptar la Política de Privacidad para poder apuntarte.');
      return;
    }

    setEnviando(true);
    try {
      const { error: insertError } = await supabase.from('inscripciones_eventos').insert([
        {
          evento_slug: EVENTO_ACTUAL_SLUG,
          nombre: nombreTrim,
          telefono: telefonoTrim,
          email: emailTrim,
          personas: personasNum,
          se_queda_perol: seQuedaPerol,
          quiere_juegos_mesa: quiereJuegosMesa,
          juegos_interes: quiereJuegosMesa ? juegosInteres.trim() || null : null,
          quiere_escape_room: quiereEscapeRoom,
          escape_participantes: quiereEscapeRoom ? escapeParticipantesNum : null,
          escape_edad: quiereEscapeRoom ? escapeEdadTrim : null,
          escape_sesion: quiereEscapeRoom ? escapeSesion : null,
          acepta_privacidad: true,
          acepta_grabacion: aceptaGrabacion
        }
      ]);

      if (insertError) {
        const msg = String(insertError.message || '');
        if (insertError.code === '23505' || msg.includes('escape_sesion')) {
          cargarResumen();
          setEscapeSesion('');
          throw new Error(
            'Esa sesión de Escape Room se acaba de ocupar. Por favor, selecciona otra franja disponible.'
          );
        }
        throw new Error(msg || 'No se pudo registrar tu inscripción.');
      }

      // Actualización inmediata del contador en pantalla + refresco desde RPC
      setResumen((prev) => {
        const sesionesPrev = prev?.sesiones_escape ?? {};
        const sesionesNext = quiereEscapeRoom
          ? {
              ...sesionesPrev,
              [escapeSesion]: {
                reservas: (sesionesPrev[escapeSesion]?.reservas ?? 0) + 1,
                participantes:
                  (sesionesPrev[escapeSesion]?.participantes ?? 0) + escapeParticipantesNum
              }
            }
          : sesionesPrev;
        return {
          total_personas: (prev?.total_personas ?? 0) + personasNum,
          total_perol: (prev?.total_perol ?? 0) + (seQuedaPerol ? personasNum : 0),
          sesiones_escape: sesionesNext
        };
      });
      cargarResumen();

      // Envío de correo de confirmación
      try {
        const resEmail = await fetch('/api/send-evento-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: nombreTrim,
            telefono: telefonoTrim,
            email: emailTrim,
            personas: personasNum,
            seQuedaPerol,
            quiereJuegosMesa,
            juegosInteres: quiereJuegosMesa ? juegosInteres.trim() : '',
            quiereEscapeRoom,
            escapeParticipantes: quiereEscapeRoom ? escapeParticipantesNum : null,
            escapeEdad: quiereEscapeRoom ? escapeEdadTrim : null,
            escapeSesion: quiereEscapeRoom ? escapeSesion : null,
            aceptaGrabacion,
            eventoNombre: '¡PLAN DE JUEGO!',
            fechaEvento: 'Domingo 10 de enero de 2027',
            horaEvento: 'Apertura especial desde las 12:00',
            direccion: 'Av. de Chinales 45, 14007 Córdoba'
          })
        });
        if (!resEmail.ok) {
          setAvisoCorreo(
            'Tu plaza quedó guardada, aunque no pudimos enviar el correo automático de confirmación.'
          );
        }
      } catch {
        setAvisoCorreo(
          'Tu plaza quedó guardada, aunque no pudimos enviar el correo automático de confirmación.'
        );
      }

      setEnviadoOk(true);
      setNombre('');
      setTelefono('');
      setEmail('');
      setPersonas('1');
      setSeQuedaPerol(true);
      setQuiereJuegosMesa(false);
      setJuegosInteres('');
      setQuiereEscapeRoom(false);
      setEscapeParticipantes('3');
      setEscapeEdad('');
      setEscapeSesion('');
      setAceptaPrivacidad(false);
      setAceptaGrabacion(false);
    } catch (err: any) {
      setErrorForm(err?.message || 'Error al enviar la inscripción. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  const totalApuntados = resumen?.total_personas ?? 0;

  const renderBotonSesion = (franja: string) => {
    const info = resumen?.sesiones_escape?.[franja];
    const reservas = info?.reservas ?? 0;
    const participantes = info?.participantes ?? 0;
    const ocupada = reservas >= 1;
    const seleccionada = escapeSesion === franja;

    return (
      <button
        key={franja}
        type="button"
        disabled={ocupada}
        onClick={() => setEscapeSesion(franja)}
        className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
          ocupada
            ? 'border-red-500/25 bg-red-950/25 text-slate-500 cursor-not-allowed opacity-70'
            : seleccionada
              ? 'border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_15px_rgba(6,182,212,0.22)] cursor-pointer'
              : 'border-white/15 bg-slate-900/90 text-slate-200 hover:border-cyan-400/50 hover:bg-slate-800 cursor-pointer'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-black tracking-tight flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            {franja}
          </span>
          {ocupada ? (
            <span className="rounded-md bg-red-500/20 border border-red-400/30 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
              Completa
            </span>
          ) : (
            <span className="rounded-md bg-emerald-500/15 border border-emerald-400/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
              Libre
            </span>
          )}
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          {ocupada
            ? `1/1 reserva · ${participantes} jugadores`
            : '0/1 reservas · 3–8 plazas'}
        </p>
      </button>
    );
  };

  return (
    <section id="eventos" className="max-w-6xl mx-auto px-5 pb-16 sm:pb-20 w-full scroll-mt-24">
      <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-[#101c2e] via-[#121824] to-[#161426] p-6 sm:p-10 shadow-2xl shadow-cyan-950/30 ring-1 ring-inset ring-white/[0.05]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-7 pb-5 border-b border-white/10">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 px-3 py-1 rounded-full mb-2.5">
              <Sparkles className="h-3.5 w-3.5" />
              Próximo Evento · Café Bar Nexus
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-black text-white tracking-tight">
              ¡PLAN DE JUEGO!
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs sm:text-sm font-bold text-amber-200">
            <CalendarDays className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Domingo 10 de enero · Desde las 12:00</span>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] items-start">
          {/* Columna izquierda: Cartel + Datos clave */}
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/90 p-2 shadow-xl">
              <picture>
                <source
                  type="image/webp"
                  srcSet="/images/Plan-de-juego-10-enero-historia-640w.webp 640w, /images/Plan-de-juego-10-enero-historia.webp 1080w"
                  sizes="(max-width: 768px) 92vw, 480px"
                />
                <img
                  src="/images/Plan-de-juego-10-enero-historia.jpg"
                  alt="Cartel del evento ¡PLAN DE JUEGO! — Domingo 10 de enero con Escape Room gratis en Café Bar Nexus"
                  width={1080}
                  height={1920}
                  loading="lazy"
                  className="w-full max-h-[560px] object-contain rounded-xl mx-auto"
                />
              </picture>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b1019]/80 p-5 space-y-3.5 text-sm text-slate-200">
              <div className="flex items-start gap-3">
                <Gamepad2 className="h-4 w-4 text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <p>
                    <strong className="text-white">Trae tu juego o elige de los nuestros:</strong> cartas, juegos de mesa y mucho más...
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Zonas de juego en el bar, la terraza y los salones.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3">
                <KeyRound className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <p className="text-cyan-100">
                    <strong className="text-cyan-300">+ Escape Room Gratis:</strong> sesiones de 30 min para grupos de 3 a 8 personas.
                  </p>
                  <p className="text-xs text-cyan-200/80 mt-0.5">
                    Horarios: 12:00–14:00 y 16:00–19:00 · ¡plazas limitadas!
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
                <Utensils className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-amber-100">
                  <strong className="text-amber-300">¡Solo por venir, comes gratis!</strong> Invitamos a un perol para todos (bebida aparte).
                </p>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-slate-300">
                  <strong className="text-white">Av. de Chinales 45, 14007 Córdoba</strong>
                </p>
              </div>
            </div>
          </div>

          {/* Columna derecha: Contador en vivo + Formulario */}
          <div className="space-y-5">
            {/* Contador público en vivo */}
            <div className="rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-cyan-500/15 via-sky-500/10 to-purple-500/15 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-lg shadow-cyan-950/20">
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-xl bg-cyan-400/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shrink-0">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                    Contador en vivo
                  </p>
                  {cargandoContador ? (
                    <p className="text-base sm:text-lg font-extrabold text-white">
                      Cargando asistentes...
                    </p>
                  ) : totalApuntados > 0 ? (
                    <p className="text-lg sm:text-2xl font-black text-white">
                      ¡Ya somos {totalApuntados}!
                    </p>
                  ) : (
                    <p className="text-sm sm:text-base font-extrabold text-white">
                      ¡Sé el primero en apuntarte al Plan de Juego!
                    </p>
                  )}
                </div>
              </div>
              {!cargandoContador && totalApuntados > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-300 shrink-0">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  En directo
                </span>
              )}
            </div>

            {/* Formulario */}
            <div className="rounded-2xl border border-white/10 bg-[#0b1019]/90 p-5 sm:p-6">
              {enviadoOk ? (
                <div className="py-6 text-center space-y-4">
                  <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="font-display text-2xl font-black text-white">
                    ¡Apuntado! Te esperamos el domingo 10
                  </h3>
                  <p className="text-sm text-slate-300 max-w-md mx-auto">
                    Hemos enviado los detalles del evento a tu correo electrónico. Si necesitas modificar algo, escríbenos por WhatsApp.
                  </p>
                  {avisoCorreo && (
                    <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2 max-w-md mx-auto">
                      {avisoCorreo}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setEnviadoOk(false)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
                  >
                    Apuntar a otra persona o grupo
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <h3 className="font-display text-lg font-bold text-white">
                    Reserva tu sitio (y tu plato de perol)
                  </h3>

                  {errorForm && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-semibold text-red-200">
                      {errorForm}
                    </div>
                  )}

                  {/* 1. Bloque común inicial */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Nombre *
                      </label>
                      <input
                        type="text"
                        required
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Teléfono * <span className="font-normal text-slate-400">(para avisarte si hay cambios)</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        placeholder="Ej. 600 123 456"
                        className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-[1.35fr_0.65fr]">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Email * <span className="font-normal text-slate-400">(para enviarte la confirmación)</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="tucorreo@ejemplo.com"
                        className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        Personas (incluyéndote) *
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Restar una persona"
                          onClick={() => {
                            const actual = parseInt(personas, 10) || 1;
                            setPersonas(String(Math.max(1, actual - 1)));
                          }}
                          disabled={(parseInt(personas, 10) || 1) <= 1}
                          className="h-10 w-10 shrink-0 rounded-xl border border-white/15 bg-slate-900/90 text-base font-black text-white hover:bg-slate-800 hover:border-cyan-400/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          required
                          value={personas}
                          onChange={(e) => {
                            const soloDigitos = e.target.value.replace(/\D+/g, '');
                            setPersonas(soloDigitos);
                          }}
                          onBlur={() => {
                            const n = parseInt(personas, 10);
                            if (Number.isNaN(n) || n < 1) {
                              setPersonas('1');
                            } else {
                              setPersonas(String(Math.min(50, n)));
                            }
                          }}
                          className="w-full min-w-0 text-center rounded-xl border border-white/15 bg-slate-900/90 px-2.5 py-2.5 text-sm font-bold text-white focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="Sumar una persona"
                          onClick={() => {
                            const actual = parseInt(personas, 10) || 0;
                            setPersonas(String(Math.min(50, Math.max(1, actual + 1))));
                          }}
                          className="h-10 w-10 shrink-0 rounded-xl border border-white/15 bg-slate-900/90 text-base font-black text-white hover:bg-slate-800 hover:border-cyan-400/50 transition-colors cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      ¿Te quedas a comer el perol? *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSeQuedaPerol(true)}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          seQuedaPerol === true
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                            : 'border-white/15 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Sí, me quedo al perol
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeQuedaPerol(false)}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          seQuedaPerol === false
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-white/15 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        No, solo a jugar
                      </button>
                    </div>
                  </div>

                  {/* 2. Selector condicional de actividad (acumulables) */}
                  <div className="space-y-3 pt-1">
                    <label className="block text-xs font-bold text-slate-300">
                      ¿En qué actividades quieres participar? *{' '}
                      <span className="font-normal text-slate-400">(puedes marcar una o ambas)</span>
                    </label>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3.5 transition-all cursor-pointer select-none ${
                          quiereJuegosMesa
                            ? 'border-purple-400 bg-purple-500/15 text-white shadow-[0_0_15px_rgba(168,85,247,0.18)]'
                            : 'border-white/15 bg-slate-900/80 text-slate-300 hover:bg-slate-800/80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={quiereJuegosMesa}
                          onChange={(e) => setQuiereJuegosMesa(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-purple-400 focus:ring-purple-400 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
                            <Gamepad2 className="h-4 w-4 text-purple-300 shrink-0" />
                            Juegos de mesa
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            Cartas, tableros y zonas de juego
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3.5 transition-all cursor-pointer select-none ${
                          quiereEscapeRoom
                            ? 'border-cyan-400 bg-cyan-500/15 text-white shadow-[0_0_15px_rgba(6,182,212,0.18)]'
                            : 'border-white/15 bg-slate-900/80 text-slate-300 hover:bg-slate-800/80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={quiereEscapeRoom}
                          onChange={(e) => setQuiereEscapeRoom(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-cyan-400 focus:ring-cyan-400 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
                            <KeyRound className="h-4 w-4 text-cyan-300 shrink-0" />
                            Escape Room Gratis
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            30 min · 3 a 8 jugadores
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* Camino Juegos de mesa */}
                    {quiereJuegosMesa && (
                      <div className="rounded-xl border border-purple-400/30 bg-purple-500/10 p-3.5">
                        <label className="block text-xs font-bold text-purple-200 mb-1.5">
                          ¿Qué te gustaría jugar o qué traes?{' '}
                          <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <textarea
                          rows={2}
                          value={juegosInteres}
                          onChange={(e) => setJuegosInteres(e.target.value)}
                          placeholder="Ej. Magic, Pokémon, Catan, traigo mi juego nuevo..."
                          className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-purple-400 focus:outline-none resize-none"
                        />
                      </div>
                    )}

                    {/* Camino Escape Room */}
                    {quiereEscapeRoom && (
                      <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/25 p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2 border-b border-cyan-400/20 pb-2.5">
                          <span className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                            <KeyRound className="h-3.5 w-3.5" />
                            Reserva Escape Room (30 min)
                          </span>
                          <span className="text-[11px] font-semibold text-cyan-200/80">
                            3 a 8 jugadores
                          </span>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-bold text-slate-200 mb-1.5">
                              Participantes del escape *
                            </label>
                            <input
                              type="number"
                              min={3}
                              max={8}
                              required
                              value={escapeParticipantes}
                              onChange={(e) => setEscapeParticipantes(e.target.value)}
                              className={`w-full rounded-xl border bg-slate-900/90 px-3.5 py-2.5 text-sm font-bold text-white focus:outline-none ${
                                escapeParticipantesFueraRango
                                  ? 'border-amber-400 focus:border-amber-400'
                                  : 'border-white/15 focus:border-cyan-400'
                              }`}
                            />
                            {escapeParticipantesFueraRango ? (
                              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                Debe ser entre 3 y 8 jugadores.
                              </p>
                            ) : (
                              <p className="mt-1 text-[11px] text-slate-400">
                                Mínimo 3, máximo 8 jugadores.
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-200 mb-1.5">
                              Edad (participantes / responsable) *
                            </label>
                            <input
                              type="text"
                              required
                              value={escapeEdad}
                              onChange={(e) => setEscapeEdad(e.target.value)}
                              placeholder="Ej. 24 años o 14-18 años"
                              className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-3">
                          <label className="block text-xs font-bold text-slate-200">
                            Sesión disponible *
                          </label>

                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                              Mañana (12:00–14:00)
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              {SESIONES_ESCAPE_MANANA.map(renderBotonSesion)}
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 mb-1.5">
                              Tarde (16:00–19:00)
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              {SESIONES_ESCAPE_TARDE.map(renderBotonSesion)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Privacidad (obligatoria) y grabación para redes (opcional, RGPD) */}
                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        required
                        checked={aceptaPrivacidad}
                        onChange={(e) => setAceptaPrivacidad(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-cyan-400 focus:ring-cyan-400 cursor-pointer"
                      />
                      <span>
                        Acepto la{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            window.dispatchEvent(new CustomEvent('abrir-politica-privacidad'));
                          }}
                          className="underline text-cyan-300 hover:text-cyan-200 cursor-pointer bg-transparent border-0 p-0 font-semibold"
                        >
                          Política de Privacidad
                        </button>{' '}
                        y que mis datos se usen para gestionar mi asistencia *
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={aceptaGrabacion}
                        onChange={(e) => setAceptaGrabacion(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-cyan-400 focus:ring-cyan-400 cursor-pointer"
                      />
                      <span>
                        Autorizo que se me grabe en vídeo durante el evento y se publique en las redes sociales de Café Bar Nexus (opcional).{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            window.dispatchEvent(new CustomEvent('abrir-politica-privacidad'));
                          }}
                          className="underline text-cyan-300 hover:text-cyan-200 cursor-pointer bg-transparent border-0 p-0 font-semibold"
                        >
                          Ver Política de Privacidad
                        </button>
                      </span>
                    </label>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={enviando || !aceptaPrivacidad}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 py-3.5 px-5 text-sm font-black text-slate-950 uppercase tracking-wider shadow-[0_8px_25px_rgba(6,182,212,0.3)] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                      {enviando ? 'Enviando inscripción...' : '¡Me apunto al Plan de Juego!'}
                    </button>

                    <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 text-center">
                      <Camera className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>Durante el evento se harán fotos y vídeos para nuestras redes</span>
                    </p>
                  </div>
                </form>
              )}
            </div>

            {/* Alternativa pequeña de WhatsApp */}
            <div className="flex items-center justify-center">
              <a
                href={WHATSAPP_EVENTO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-300 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>¿Prefieres no usar el formulario? Apúntate por WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
