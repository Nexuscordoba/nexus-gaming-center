import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  CheckCircle2,
  Gift,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
  AlertTriangle,
  History,
  ArrowLeft
} from 'lucide-react';
import {
  consultarTarjetaPorToken,
  clienteActualizarRespaldo,
  registrarSello,
  canjearMenuGratis,
  guardarPinSesionStaff,
  obtenerPinSesionStaff,
  type TarjetaFidelizacion,
  type MovimientoFidelizacion
} from './fidelidadService';

interface FidelidadPublicViewProps {
  tokenQr: string;
  onBack?: () => void;
}

export default function FidelidadPublicView({ tokenQr, onBack }: FidelidadPublicViewProps) {
  const [loading, setLoading] = useState(true);
  const [tarjeta, setTarjeta] = useState<TarjetaFidelizacion | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoFidelizacion[]>([]);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  // Formulario respaldo cliente
  const [emailInput, setEmailInput] = useState('');
  const [nombreInput, setNombreInput] = useState('');
  const [telefonoInput, setTelefonoInput] = useState('');
  const [guardandoRespaldo, setGuardandoRespaldo] = useState(false);
  const [respaldoMsg, setRespaldoMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Panel personal (PIN)
  const [mostrarPanelStaff, setMostrarPanelStaff] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinActivo, setPinActivo] = useState<string>(() => obtenerPinSesionStaff());
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [staffMsg, setStaffMsg] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);
  const [bloqueoSegundos, setBloqueoSegundos] = useState(0);

  const cargarTarjeta = useCallback(async () => {
    setLoading(true);
    setErrorCarga(null);
    try {
      const res = await consultarTarjetaPorToken(tokenQr);
      if (!res) {
        setTarjeta(null);
        setMovimientos([]);
        setErrorCarga('No se encontró ninguna tarjeta de fidelización con este código QR.');
      } else {
        setTarjeta(res.tarjeta);
        setMovimientos(res.movimientos || []);
        setEmailInput(res.tarjeta.cliente_email || '');
        setNombreInput(res.tarjeta.cliente_nombre || '');
        setTelefonoInput(res.tarjeta.cliente_telefono || '');
      }
    } catch (err: any) {
      setErrorCarga(err?.message || 'Error al consultar la tarjeta en Supabase.');
    } finally {
      setLoading(false);
    }
  }, [tokenQr]);

  useEffect(() => {
    cargarTarjeta();
  }, [cargarTarjeta]);

  useEffect(() => {
    if (pinActivo) {
      setMostrarPanelStaff(true);
    }
  }, [pinActivo]);

  useEffect(() => {
    if (bloqueoSegundos <= 0) return;
    const id = setInterval(() => {
      setBloqueoSegundos((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [bloqueoSegundos]);

  const handleGuardarRespaldo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tarjeta || guardandoRespaldo) return;
    setGuardandoRespaldo(true);
    setRespaldoMsg(null);
    try {
      const actualizada = await clienteActualizarRespaldo(
        tarjeta.token_qr,
        emailInput,
        nombreInput,
        telefonoInput
      );
      setTarjeta(actualizada);
      setRespaldoMsg({
        tipo: 'ok',
        texto: 'Respaldo guardado. Si pierdes o se borra tu tarjeta, podremos recuperar tus sellos con tu email.'
      });
    } catch (err: any) {
      setRespaldoMsg({
        tipo: 'err',
        texto: err?.message || 'No se pudo guardar el respaldo.'
      });
    } finally {
      setGuardandoRespaldo(false);
    }
  };

  const handleDesbloquearPin = (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = pinInput.trim();
    if (!limpio) return;
    guardarPinSesionStaff(limpio);
    setPinActivo(limpio);
    setPinInput('');
    setStaffMsg(null);
  };

  const handleSumarSello = async () => {
    if (!tarjeta || procesandoAccion || bloqueoSegundos > 0) return;
    setProcesandoAccion(true);
    setStaffMsg(null);
    try {
      const actualizada = await registrarSello(tarjeta.token_qr, pinActivo);
      setTarjeta(actualizada);
      setBloqueoSegundos(10);
      setStaffMsg({
        tipo: 'ok',
        texto: `✅ Sello registrado (${actualizada.sellos_actuales}/9).`
      });
      await cargarTarjeta();
    } catch (err: any) {
      const msg = err?.message || 'Error al registrar sello.';
      if (msg.toLowerCase().includes('pin') || msg.toLowerCase().includes('restringido')) {
        setPinActivo('');
      }
      setStaffMsg({ tipo: 'err', texto: msg });
    } finally {
      setProcesandoAccion(false);
    }
  };

  const handleCanjearGratis = async () => {
    if (!tarjeta || procesandoAccion) return;
    setProcesandoAccion(true);
    setStaffMsg(null);
    try {
      const actualizada = await canjearMenuGratis(tarjeta.token_qr, pinActivo);
      setTarjeta(actualizada);
      setStaffMsg({
        tipo: 'ok',
        texto: '🎁 ¡10.º Menú GRATIS canjeado! Tarjeta reiniciada a 0 sellos para la siguiente ronda.'
      });
      await cargarTarjeta();
    } catch (err: any) {
      const msg = err?.message || 'Error al canjear el menú gratis.';
      if (msg.toLowerCase().includes('pin') || msg.toLowerCase().includes('restringido')) {
        setPinActivo('');
      }
      setStaffMsg({ tipo: 'err', texto: msg });
    } finally {
      setProcesandoAccion(false);
    }
  };

  const sellos = tarjeta?.sellos_actuales ?? 0;
  const faltan = Math.max(0, 9 - sellos);
  const listoParaGratis = sellos >= 9;

  return (
    <div className="min-h-screen bg-[#0a0c10] text-slate-100 px-4 py-6 sm:py-10 flex flex-col items-center">
      <div className="w-full max-w-lg space-y-6">
        {/* Cabecera */}
        <div className="flex items-center justify-between">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Inicio</span>
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={cargarTarjeta}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs text-amber-300 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>

        {loading && !tarjeta ? (
          <div className="rounded-3xl border border-amber-500/30 bg-[#12151c] p-10 text-center space-y-3">
            <RefreshCw className="h-8 w-8 text-amber-400 animate-spin mx-auto" />
            <p className="text-sm text-slate-300 font-semibold">Cargando tu tarjeta de Menú del Día...</p>
          </div>
        ) : errorCarga || !tarjeta ? (
          <div className="rounded-3xl border border-rose-500/40 bg-rose-950/20 p-8 text-center space-y-3">
            <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="text-lg font-black text-white">Tarjeta no disponible</h1>
            <p className="text-sm text-rose-200">{errorCarga || 'Código QR no válido.'}</p>
          </div>
        ) : (
          <>
            {/* Tarjeta visual estilo Café Bar Nexus */}
            <div className="relative rounded-[28px] border-2 border-amber-400/80 bg-[#111318] p-5 sm:p-7 shadow-[0_0_40px_rgba(245,158,11,0.15)] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-300">
                  {tarjeta.codigo_corto}
                </span>
                {tarjeta.activa ? (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    Tarjeta Activa
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300">
                    Desactivada / Reemitida
                  </span>
                )}
              </div>

              <div className="text-center space-y-2">
                <img
                  src="/logo-nexus-neon.png?v=3"
                  alt="Café Bar Nexus"
                  className="mx-auto h-24 sm:h-28 w-auto object-contain rounded-xl"
                />
                <h1 className="text-2xl sm:text-3xl font-black tracking-wide text-amber-200 drop-shadow">
                  10 MENÚS = 1 GRATIS
                </h1>
                <p className="text-xs sm:text-sm text-slate-300">Un sello por cada Menú del Día</p>
              </div>

              {!tarjeta.activa && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200 text-center">
                  Esta tarjeta fue sustituida por una reemisión. Consulta en barra con tu email o teléfono.
                </div>
              )}

              {/* Cuadrícula 1..9 + 10º GRATIS */}
              <div className="grid grid-cols-5 gap-2.5 sm:gap-3 pt-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                  const sellado = sellos >= num;
                  return (
                    <div
                      key={num}
                      className={`aspect-square rounded-full flex flex-col items-center justify-center transition-all ${
                        sellado
                          ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.5)] border-2 border-amber-200'
                          : 'border-2 border-dashed border-amber-500/60 bg-black/30 text-slate-500'
                      }`}
                    >
                      {sellado ? (
                        <>
                          <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
                          <span className="text-[10px] font-black leading-none mt-0.5">{num}</span>
                        </>
                      ) : (
                        <span className="text-lg sm:text-xl font-black">{num}</span>
                      )}
                    </div>
                  );
                })}

                {/* 10º GRATIS */}
                <div
                  className={`aspect-square rounded-2xl flex flex-col items-center justify-center text-center p-1 transition-all ${
                    listoParaGratis
                      ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_0_25px_rgba(251,191,36,0.75)] scale-105 animate-pulse border-2 border-white'
                      : 'bg-amber-400/90 text-slate-950 border-2 border-amber-300/70'
                  }`}
                >
                  <span className="text-sm sm:text-base font-black leading-none">10º</span>
                  <span className="text-[9px] sm:text-[10px] font-black tracking-tight mt-0.5">GRATIS</span>
                </div>
              </div>

              {/* Estado de progreso */}
              <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5 text-center space-y-1">
                {listoParaGratis ? (
                  <p className="text-sm sm:text-base font-black text-amber-300 flex items-center justify-center gap-2">
                    <Sparkles className="h-5 w-5 text-amber-400" />
                    <span>¡Enhorabuena! Tu 10.º Menú es GRATIS</span>
                  </p>
                ) : (
                  <p className="text-sm font-bold text-slate-200">
                    Llevas <span className="text-amber-400 font-black">{sellos}</span> de 9 sellos ·{' '}
                    <span className="text-cyan-300 font-black">
                      Te {faltan === 1 ? 'falta 1 menú' : `faltan ${faltan} menús`}
                    </span>{' '}
                    para tu menú gratis
                  </p>
                )}
                <p className="text-[11px] text-slate-400">
                  Histórico: {tarjeta.total_menus_historicos} menús · {tarjeta.gratis_canjeados} gratis canjeados
                </p>
              </div>

              <p className="text-center text-[11px] text-slate-400 pt-1">
                Café Bar Nexus · Polígono Chinales 45, Córdoba
              </p>
            </div>

            {/* Formulario de respaldo por email (Cliente sin login) */}
            <form
              onSubmit={handleGuardarRespaldo}
              className="rounded-3xl border border-cyan-500/30 bg-[#121620] p-5 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-white">Protege tus sellos ante pérdida o desgaste</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Guarda tu email para recuperar todos tus sellos aunque se borre o pierda la tarjeta física.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 uppercase mb-1 block">
                    Email de respaldo *
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="tuemail@ejemplo.com"
                      className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 uppercase mb-1 block">
                      Nombre (opcional)
                    </label>
                    <div className="relative">
                      <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={nombreInput}
                        onChange={(e) => setNombreInput(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl pl-9 pr-3 py-2 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-400 uppercase mb-1 block">
                      Teléfono (opcional)
                    </label>
                    <div className="relative">
                      <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={telefonoInput}
                        onChange={(e) => setTelefonoInput(e.target.value)}
                        placeholder="600 000 000"
                        className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl pl-9 pr-3 py-2 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {respaldoMsg && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    respaldoMsg.tipo === 'ok'
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                  }`}
                >
                  {respaldoMsg.texto}
                </div>
              )}

              <button
                type="submit"
                disabled={guardandoRespaldo || !tarjeta.activa}
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer transition-all"
              >
                {guardandoRespaldo ? 'Guardando...' : 'Guardar / Actualizar Respaldo'}
              </button>
            </form>

            {/* Zona Personal / Camarero / Barra */}
            <div className="rounded-3xl border border-amber-500/25 bg-[#11141c] p-5 space-y-4">
              <button
                type="button"
                onClick={() => setMostrarPanelStaff((v) => !v)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-400" />
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Zona Personal / Barra (Sellar o Canjear)
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">{mostrarPanelStaff ? 'Ocultar' : 'Abrir'}</span>
              </button>

              {mostrarPanelStaff && (
                <div className="space-y-4 pt-2 border-t border-white/10">
                  {!pinActivo ? (
                    <form onSubmit={handleDesbloquearPin} className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="PIN de camarero / barra"
                        className="flex-1 bg-black/60 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
                      >
                        Entrar
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      {!listoParaGratis ? (
                        <button
                          type="button"
                          onClick={handleSumarSello}
                          disabled={!tarjeta.activa || procesandoAccion || bloqueoSegundos > 0}
                          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 text-slate-950 font-black text-sm uppercase tracking-wide shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all"
                        >
                          <Award className="h-5 w-5" />
                          <span>
                            {procesandoAccion
                              ? 'Registrando...'
                              : bloqueoSegundos > 0
                              ? `Bloqueo anti-doble clic (${bloqueoSegundos}s)`
                              : '+1 Menú (Registrar Sello)'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleCanjearGratis}
                          disabled={!tarjeta.activa || procesandoAccion}
                          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 text-slate-950 font-black text-sm uppercase tracking-wide shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all"
                        >
                          <Gift className="h-5 w-5" />
                          <span>{procesandoAccion ? 'Canjeando...' : '🎁 Canjear 10.º Menú GRATIS'}</span>
                        </button>
                      )}

                      {staffMsg && (
                        <div
                          className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                            staffMsg.tipo === 'ok'
                              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                              : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                          }`}
                        >
                          {staffMsg.texto}
                        </div>
                      )}

                      {movimientos.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          <p className="text-[11px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                            <History className="h-3.5 w-3.5" /> Últimos movimientos
                          </p>
                          <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                            {movimientos.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between text-[11px] bg-black/35 border border-white/5 rounded-lg px-2.5 py-1.5"
                              >
                                <span className="text-slate-300 font-semibold">
                                  {m.tipo === 'SELLO'
                                    ? `Sello (${m.sellos_antes} → ${m.sellos_despues})`
                                    : m.tipo === 'CANJE_GRATIS'
                                    ? '🎁 Canje 10.º GRATIS'
                                    : '🔄 Reemisión'}
                                  {' · '}
                                  <span className="text-slate-400">{m.empleado_nombre}</span>
                                </span>
                                <span className="text-slate-500 font-mono">
                                  {new Date(m.created_at).toLocaleDateString('es-ES')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
