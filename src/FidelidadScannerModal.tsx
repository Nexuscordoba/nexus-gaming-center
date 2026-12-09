import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  X,
  Search,
  Award,
  Gift,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  UserPlus,
  Lock
} from 'lucide-react';
import {
  buscarTarjetas,
  canjearMenuGratis,
  consultarTarjetaPorToken,
  extraerTokenDeTextoQr,
  getFidelidadUrl,
  guardarPinSesionStaff,
  obtenerPinSesionStaff,
  registrarSello,
  vincularDatosCliente,
  type TarjetaFidelizacion
} from './fidelidadService';

interface FidelidadScannerModalProps {
  open: boolean;
  onClose: () => void;
  staffPin?: string;
}

export default function FidelidadScannerModal({
  open,
  onClose,
  staffPin: propPin
}: FidelidadScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [pinActivo, setPinActivo] = useState<string>(() => propPin || obtenerPinSesionStaff());
  const [pinInput, setPinInput] = useState('');

  const [camaraActiva, setCamaraActiva] = useState(true);
  const [camaraError, setCamaraError] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [resultadosBusqueda, setResultadosBusqueda] = useState<TarjetaFidelizacion[]>([]);
  const [buscando, setBuscando] = useState(false);

  const [tarjeta, setTarjeta] = useState<TarjetaFidelizacion | null>(null);
  const [cargandoTarjeta, setCargandoTarjeta] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [bloqueoSegundos, setBloqueoSegundos] = useState(0);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Edición rápida de cliente
  const [mostrarVincular, setMostrarVincular] = useState(false);
  const [clienteEmail, setClienteEmail] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');

  useEffect(() => {
    if (propPin) {
      setPinActivo(propPin);
      guardarPinSesionStaff(propPin);
    }
  }, [propPin]);

  useEffect(() => {
    if (bloqueoSegundos <= 0) return;
    const id = setInterval(() => {
      setBloqueoSegundos((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [bloqueoSegundos]);

  const detenerCamara = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const cargarPorToken = useCallback(async (tokenQr: string) => {
    setCargandoTarjeta(true);
    setMensaje(null);
    try {
      const res = await consultarTarjetaPorToken(tokenQr);
      if (!res) {
        setMensaje({ tipo: 'err', texto: 'QR no reconocido en la base de datos de fidelización.' });
      } else {
        setTarjeta(res.tarjeta);
        setClienteEmail(res.tarjeta.cliente_email || '');
        setClienteNombre(res.tarjeta.cliente_nombre || '');
        setClienteTelefono(res.tarjeta.cliente_telefono || '');
        setCamaraActiva(false);
      }
    } catch (err: any) {
      setMensaje({ tipo: 'err', texto: err?.message || 'Error cargando tarjeta.' });
    } finally {
      setCargandoTarjeta(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      detenerCamara();
      setTarjeta(null);
      setMensaje(null);
      setResultadosBusqueda([]);
      setBusqueda('');
      setCamaraActiva(true);
      return;
    }

    if (!camaraActiva || tarjeta || !pinActivo) {
      detenerCamara();
      return;
    }

    let cancelado = false;

    const iniciarEscaneo = async () => {
      setCamaraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCamaraError('Este navegador/dispositivo no permite acceso a la cámara. Usa la búsqueda manual.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (cancelado) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const escanearFrame = () => {
          if (cancelado || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;

          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imageData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert'
              });
              if (code && code.data) {
                const token = extraerTokenDeTextoQr(code.data);
                if (token) {
                  detenerCamara();
                  cargarPorToken(token);
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(escanearFrame);
        };

        rafRef.current = requestAnimationFrame(escanearFrame);
      } catch (err: any) {
        setCamaraError(
          err?.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Actívalo o usa la búsqueda por código/email.'
            : 'No se pudo iniciar la cámara. Usa la búsqueda manual por código NX-XXXX, email o teléfono.'
        );
      }
    };

    iniciarEscaneo();

    return () => {
      cancelado = true;
      detenerCamara();
    };
  }, [open, camaraActiva, tarjeta, pinActivo, detenerCamara, cargarPorToken]);

  if (!open) return null;

  const handleLoginPin = (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = pinInput.trim();
    if (!limpio) return;
    guardarPinSesionStaff(limpio);
    setPinActivo(limpio);
    setPinInput('');
    setMensaje(null);
  };

  const handleBuscarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busqueda.trim() || buscando) return;
    setBuscando(true);
    setMensaje(null);
    try {
      const lista = await buscarTarjetas(busqueda.trim(), true, pinActivo);
      setResultadosBusqueda(lista);
      if (lista.length === 1) {
        setTarjeta(lista[0]);
        setClienteEmail(lista[0].cliente_email || '');
        setClienteNombre(lista[0].cliente_nombre || '');
        setClienteTelefono(lista[0].cliente_telefono || '');
        setCamaraActiva(false);
      } else if (lista.length === 0) {
        setMensaje({ tipo: 'err', texto: 'No se encontraron tarjetas activas con ese criterio.' });
      }
    } catch (err: any) {
      const msg = err?.message || 'Error buscando tarjetas.';
      if (msg.toLowerCase().includes('pin') || msg.toLowerCase().includes('restringido')) {
        setPinActivo('');
      }
      setMensaje({ tipo: 'err', texto: msg });
    } finally {
      setBuscando(false);
    }
  };

  const handleSellar = async () => {
    if (!tarjeta || procesando || bloqueoSegundos > 0) return;
    setProcesando(true);
    setMensaje(null);
    try {
      const act = await registrarSello(tarjeta.token_qr, pinActivo);
      setTarjeta(act);
      setBloqueoSegundos(10);
      setMensaje({
        tipo: 'ok',
        texto: `✅ Sello +1 Menú registrado (${act.sellos_actuales}/9).`
      });
    } catch (err: any) {
      const msg = err?.message || 'Error al sellar.';
      if (msg.toLowerCase().includes('pin') || msg.toLowerCase().includes('restringido')) {
        setPinActivo('');
      }
      setMensaje({ tipo: 'err', texto: msg });
    } finally {
      setProcesando(false);
    }
  };

  const handleCanjear = async () => {
    if (!tarjeta || procesando) return;
    setProcesando(true);
    setMensaje(null);
    try {
      const act = await canjearMenuGratis(tarjeta.token_qr, pinActivo);
      setTarjeta(act);
      setMensaje({
        tipo: 'ok',
        texto: '🎁 ¡10.º Menú GRATIS canjeado! Tarjeta reiniciada a 0 sellos.'
      });
    } catch (err: any) {
      const msg = err?.message || 'Error al canjear.';
      if (msg.toLowerCase().includes('pin') || msg.toLowerCase().includes('restringido')) {
        setPinActivo('');
      }
      setMensaje({ tipo: 'err', texto: msg });
    } finally {
      setProcesando(false);
    }
  };

  const handleVincular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tarjeta || procesando) return;
    setProcesando(true);
    setMensaje(null);
    try {
      const act = await vincularDatosCliente(
        tarjeta.id,
        { email: clienteEmail, nombre: clienteNombre, telefono: clienteTelefono },
        pinActivo
      );
      setTarjeta(act);
      setMostrarVincular(false);
      setMensaje({ tipo: 'ok', texto: 'Datos de respaldo guardados en la tarjeta.' });
    } catch (err: any) {
      setMensaje({ tipo: 'err', texto: err?.message || 'Error guardando datos.' });
    } finally {
      setProcesando(false);
    }
  };

  const resetParaOtroEscaneo = () => {
    setTarjeta(null);
    setMensaje(null);
    setMostrarVincular(false);
    setCamaraActiva(true);
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-amber-500/40 bg-[#0d1017] text-slate-100 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#121622]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Escanear Tarjeta Menú Nexus</h3>
              <p className="text-[11px] text-slate-400">10 Menús = 1 Gratis · Sellar o Canjear</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!pinActivo ? (
            <form onSubmit={handleLoginPin} className="space-y-3 rounded-2xl border border-amber-500/30 bg-black/40 p-4">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase">
                <Lock className="h-4 w-4" />
                <span>Introduce tu PIN de personal para sellar</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="PIN de empleado"
                  className="flex-1 bg-black/60 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
                >
                  Validar
                </button>
              </div>
            </form>
          ) : !tarjeta ? (
            <>
              {/* Visor de cámara */}
              <div className="rounded-2xl border border-white/10 bg-black overflow-hidden relative">
                {camaraActiva && !camaraError ? (
                  <div className="relative aspect-[4/3] w-full bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-48 h-48 rounded-2xl border-2 border-amber-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                    </div>
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 text-[11px] text-amber-300 font-bold">
                      Apunta al QR de la tarjeta
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center space-y-2">
                    <AlertTriangle className="h-7 w-7 text-amber-400 mx-auto" />
                    <p className="text-xs text-slate-300">{camaraError || 'Cámara pausada'}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setCamaraError(null);
                        setCamaraActiva(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
                    >
                      Reintentar cámara
                    </button>
                  </div>
                )}
              </div>

              {cargandoTarjeta && (
                <div className="flex items-center justify-center gap-2 text-xs text-amber-300 font-bold">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Cargando tarjeta...</span>
                </div>
              )}

              {/* Búsqueda manual alternativa */}
              <form onSubmit={handleBuscarManual} className="space-y-2 pt-2 border-t border-white/10">
                <label className="text-[11px] font-bold text-slate-400 uppercase block">
                  O buscar manualmente (NX-XXXX, email o teléfono)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Ej. NX-0012 o cliente@email.com"
                      className="w-full bg-black/50 border border-white/15 focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-sm text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={buscando}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer"
                  >
                    {buscando ? '...' : 'Buscar'}
                  </button>
                </div>
              </form>

              {resultadosBusqueda.length > 1 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {resultadosBusqueda.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTarjeta(item);
                        setClienteEmail(item.cliente_email || '');
                        setClienteNombre(item.cliente_nombre || '');
                        setClienteTelefono(item.cliente_telefono || '');
                        setCamaraActiva(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-amber-500/15 border border-white/10 text-left cursor-pointer"
                    >
                      <div>
                        <span className="font-mono font-black text-amber-300 text-xs">{item.codigo_corto}</span>
                        <span className="text-xs text-slate-300 ml-2">
                          {item.cliente_nombre || item.cliente_email || 'Sin vincular'}
                        </span>
                      </div>
                      <span className="text-xs font-black text-cyan-300">{item.sellos_actuales}/9</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Tarjeta encontrada: sellar o canjear */
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-400/50 bg-[#121622] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-sm px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-400/40">
                    {tarjeta.codigo_corto}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={getFidelidadUrl(tarjeta.token_qr)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
                    >
                      <span>Abrir ficha</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={resetParaOtroEscaneo}
                      className="text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                    >
                      Escanear otra
                    </button>
                  </div>
                </div>

                {(tarjeta.cliente_nombre || tarjeta.cliente_email || tarjeta.cliente_telefono) && (
                  <p className="text-xs text-slate-300">
                    Cliente:{' '}
                    <strong className="text-white">
                      {tarjeta.cliente_nombre || tarjeta.cliente_email || tarjeta.cliente_telefono}
                    </strong>
                    {tarjeta.cliente_email && tarjeta.cliente_nombre ? ` · ${tarjeta.cliente_email}` : ''}
                  </p>
                )}

                <div className="grid grid-cols-5 gap-2 pt-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                    const ok = tarjeta.sellos_actuales >= n;
                    return (
                      <div
                        key={n}
                        className={`h-10 rounded-full flex items-center justify-center text-xs font-black ${
                          ok
                            ? 'bg-amber-400 text-slate-950'
                            : 'border border-dashed border-amber-500/50 text-slate-500'
                        }`}
                      >
                        {ok ? <CheckCircle2 className="h-4 w-4" /> : n}
                      </div>
                    );
                  })}
                  <div
                    className={`h-10 rounded-xl flex items-center justify-center text-[10px] font-black ${
                      tarjeta.sellos_actuales >= 9
                        ? 'bg-emerald-400 text-slate-950 animate-pulse'
                        : 'bg-amber-400/80 text-slate-950'
                    }`}
                  >
                    10º GRATIS
                  </div>
                </div>
              </div>

              {tarjeta.sellos_actuales < 9 ? (
                <button
                  type="button"
                  onClick={handleSellar}
                  disabled={!tarjeta.activa || procesando || bloqueoSegundos > 0}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 text-slate-950 font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Award className="h-5 w-5" />
                  <span>
                    {procesando
                      ? 'Registrando...'
                      : bloqueoSegundos > 0
                      ? `Bloqueo anti-doble clic (${bloqueoSegundos}s)`
                      : `+1 Menú (${tarjeta.sellos_actuales}/9)`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCanjear}
                  disabled={!tarjeta.activa || procesando}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-50 text-slate-950 font-black text-sm uppercase flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Gift className="h-5 w-5" />
                  <span>{procesando ? 'Canjeando...' : '🎁 Canjear 10.º Menú GRATIS'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMostrarVincular((v) => !v)}
                className="w-full py-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>{mostrarVincular ? 'Cerrar datos cliente' : 'Vincular / Editar datos cliente'}</span>
              </button>

              {mostrarVincular && (
                <form onSubmit={handleVincular} className="space-y-2 rounded-2xl border border-white/10 bg-black/40 p-3.5">
                  <input
                    type="email"
                    value={clienteEmail}
                    onChange={(e) => setClienteEmail(e.target.value)}
                    placeholder="Email cliente (respaldo)"
                    className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={clienteNombre}
                      onChange={(e) => setClienteNombre(e.target.value)}
                      placeholder="Nombre"
                      className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                    <input
                      type="tel"
                      value={clienteTelefono}
                      onChange={(e) => setClienteTelefono(e.target.value)}
                      placeholder="Teléfono"
                      className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={procesando}
                    className="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
                  >
                    Guardar datos
                  </button>
                </form>
              )}
            </div>
          )}

          {mensaje && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                mensaje.tipo === 'ok'
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
              }`}
            >
              {mensaje.texto}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
