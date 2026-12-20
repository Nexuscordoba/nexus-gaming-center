import { useEffect, useState, useCallback } from 'react';
import {
  CalendarDays,
  Clock,
  Gamepad2,
  MapPin,
  Utensils,
  Users,
  CheckCircle2,
  MessageCircle,
  Camera,
  Sparkles,
  Send
} from 'lucide-react';
import { supabase } from './supabase';

export const EVENTO_ACTUAL_SLUG = 'plan-de-juego-2027-01-10';
const WHATSAPP_EVENTO_URL =
  'https://wa.me/34624262059?text=Hola,%20quiero%20apuntarme%20al%20Plan%20de%20Juego%20del%20domingo%2010%20de%20enero';

interface ResumenEvento {
  total_personas: number;
  total_perol: number;
}

export default function EventosSection() {
  const [resumen, setResumen] = useState<ResumenEvento | null>(null);
  const [cargandoContador, setCargandoContador] = useState(true);

  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [personas, setPersonas] = useState<string>('1');
  const [seQuedaPerol, setSeQuedaPerol] = useState<boolean | null>(true);
  const [juegosInteres, setJuegosInteres] = useState('');
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);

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
          setResumen({
            total_personas: Number(row.total_personas || 0),
            total_perol: Number(row.total_perol || 0)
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
    if (!aceptaPrivacidad) {
      setErrorForm('Debes aceptar la casilla de privacidad para poder apuntarte.');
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
          juegos_interes: juegosInteres.trim() || null,
          acepta_privacidad: true
        }
      ]);

      if (insertError) {
        throw new Error(insertError.message || 'No se pudo registrar tu inscripción.');
      }

      // Actualización inmediata del contador en pantalla + refresco desde RPC
      setResumen((prev) => ({
        total_personas: (prev?.total_personas ?? 0) + personasNum,
        total_perol: (prev?.total_perol ?? 0) + (seQuedaPerol ? personasNum : 0)
      }));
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
            juegosInteres: juegosInteres.trim(),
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
      setJuegosInteres('');
      setAceptaPrivacidad(false);
    } catch (err: any) {
      setErrorForm(err?.message || 'Error al enviar la inscripción. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  const totalApuntados = resumen?.total_personas ?? 0;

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
              <img
                src="/images/Plan-de-juego-10-enero-historia.jpg"
                alt="Cartel del evento ¡PLAN DE JUEGO! — Domingo 10 de enero en Café Bar Nexus"
                loading="lazy"
                className="w-full max-h-[540px] object-contain rounded-xl mx-auto"
              />
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0b1019]/80 p-5 space-y-3.5 text-sm text-slate-200">
              <div className="flex items-start gap-3">
                <Clock className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Domingo 10 de enero · Apertura especial desde las 12:00</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Gamepad2 className="h-4 w-4 text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <p>
                    <strong className="text-white">Trae tu juego o elige de los nuestros:</strong> cartas, juegos de mesa, consolas... ¡y estrena tus regalos de Reyes!
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Zonas de juego en el bar, la terraza y los salones.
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

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      ¿Qué te gustaría jugar o qué traes? <span className="font-normal text-slate-400">(opcional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={juegosInteres}
                      onChange={(e) => setJuegosInteres(e.target.value)}
                      placeholder="Ej. Magic, Pokémon, Catan, Mario Kart, traigo mi juego nuevo..."
                      className="w-full rounded-xl border border-white/15 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none resize-none"
                    />
                  </div>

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
