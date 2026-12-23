import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  Download,
  ExternalLink,
  Gift,
  Image as ImageIcon,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  X,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import {
  buscarTarjetas,
  canjearMenuGratis,
  crearLoteTarjetas,
  generarJpgTarjetas,
  generarPdfTarjetas,
  getFidelidadUrl,
  obtenerPinSesionStaff,
  reemitirTarjeta,
  registrarSello,
  vincularDatosCliente,
  type TarjetaFidelizacion
} from './fidelidadService';

interface FidelidadBackofficePanelProps {
  staffPin?: string;
  notificar?: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

export default function FidelidadBackofficePanel({
  staffPin: propPin,
  notificar
}: FidelidadBackofficePanelProps) {
  const pin = propPin || obtenerPinSesionStaff();

  const [cantidadLote, setCantidadLote] = useState<number>(10);
  const [generandoLote, setGenerandoLote] = useState(false);
  const [exportandoJpgLote, setExportandoJpgLote] = useState(false);
  const [ultimoLote, setUltimoLote] = useState<TarjetaFidelizacion[]>([]);

  const [query, setQuery] = useState('');
  const [soloActivas, setSoloActivas] = useState(true);
  const [tarjetas, setTarjetas] = useState<TarjetaFidelizacion[]>([]);
  const [cargando, setCargando] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [bloqueoPorTarjeta, setBloqueoPorTarjeta] = useState<Record<string, number>>({});

  // Modal editar/vincular cliente
  const [editandoTarjeta, setEditandoTarjeta] = useState<TarjetaFidelizacion | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editNombre, setEditNombre] = useState('');
  const [editTelefono, setEditTelefono] = useState('');

  const [alertaLocal, setAlertaLocal] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  const avisar = useCallback(
    (texto: string, tipo: 'ok' | 'err' = 'ok') => {
      setAlertaLocal({ tipo, texto });
      if (notificar) {
        notificar(texto, tipo === 'ok' ? 'ok' : 'error');
      }
    },
    [notificar]
  );

  const cargarTarjetas = useCallback(async () => {
    setCargando(true);
    try {
      const lista = await buscarTarjetas(query, soloActivas, pin);
      setTarjetas(lista);
    } catch (err: any) {
      avisar(err?.message || 'Error cargando tarjetas de fidelización.', 'err');
    } finally {
      setCargando(false);
    }
  }, [query, soloActivas, pin, avisar]);

  useEffect(() => {
    cargarTarjetas();
  }, [cargarTarjetas]);

  useEffect(() => {
    const id = setInterval(() => {
      setBloqueoPorTarjeta((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v > 1) {
            next[k] = v - 1;
            changed = true;
          } else if (v === 1) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const handleGenerarLoteYExportar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generandoLote || exportandoJpgLote) return;
    const qty = Math.max(1, Math.min(100, Number(cantidadLote) || 1));
    setGenerandoLote(true);
    try {
      const creadas = await crearLoteTarjetas(qty, pin);
      setUltimoLote(creadas);
      await generarPdfTarjetas(creadas);
      avisar(
        `✅ Lote de ${creadas.length} tarjetas generado (${creadas[0]?.codigo_corto} – ${
          creadas[creadas.length - 1]?.codigo_corto
        }) y PDF descargado.`
      );
      await cargarTarjetas();
    } catch (err: any) {
      avisar(err?.message || 'Error al generar el lote de tarjetas.', 'err');
    } finally {
      setGenerandoLote(false);
    }
  };

  const handleGenerarLoteJpg = async () => {
    if (generandoLote || exportandoJpgLote) return;
    const qty = Math.max(1, Math.min(100, Number(cantidadLote) || 1));
    setExportandoJpgLote(true);
    try {
      const creadas = await crearLoteTarjetas(qty, pin);
      setUltimoLote(creadas);
      await generarJpgTarjetas(creadas);
      avisar(
        `🖼️ Lote de ${creadas.length} tarjetas generado (${creadas[0]?.codigo_corto} – ${
          creadas[creadas.length - 1]?.codigo_corto
        }) y exportado en JPG (85,6×54 mm · 381 DPI).`
      );
      await cargarTarjetas();
    } catch (err: any) {
      avisar(err?.message || 'Error al generar el lote en JPG.', 'err');
    } finally {
      setExportandoJpgLote(false);
    }
  };

  const handleSellar = async (t: TarjetaFidelizacion) => {
    if (procesandoId || (bloqueoPorTarjeta[t.id] || 0) > 0) return;
    setProcesandoId(t.id);
    try {
      const act = await registrarSello(t.token_qr, pin);
      setBloqueoPorTarjeta((prev) => ({ ...prev, [t.id]: 10 }));
      setTarjetas((prev) => prev.map((x) => (x.id === act.id ? act : x)));
      avisar(`✅ Sello registrado en ${act.codigo_corto} (${act.sellos_actuales}/9).`);
    } catch (err: any) {
      avisar(err?.message || 'Error al registrar sello.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleCanjear = async (t: TarjetaFidelizacion) => {
    if (procesandoId) return;
    setProcesandoId(t.id);
    try {
      const act = await canjearMenuGratis(t.token_qr, pin);
      setTarjetas((prev) => prev.map((x) => (x.id === act.id ? act : x)));
      avisar(`🎁 10.º Menú GRATIS canjeado en ${act.codigo_corto}. Reiniciada a 0 sellos.`);
    } catch (err: any) {
      avisar(err?.message || 'Error al canjear menú gratis.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleReimprimir = async (t: TarjetaFidelizacion) => {
    setProcesandoId(t.id);
    try {
      await generarPdfTarjetas([t], `Tarjeta_Menu_Nexus_${t.codigo_corto}.pdf`);
      avisar(`🖨️ PDF generado para ${t.codigo_corto}.`);
    } catch (err: any) {
      avisar(err?.message || 'Error generando PDF.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleExportarJpg = async (t: TarjetaFidelizacion) => {
    setProcesandoId(t.id);
    try {
      await generarJpgTarjetas([t], `Tarjeta_Menu_Nexus_${t.codigo_corto}`);
      avisar(`🖼️ JPGs de alta resolución (85,6×54 mm · 381 DPI) descargados para ${t.codigo_corto}.`);
    } catch (err: any) {
      avisar(err?.message || 'Error generando JPG.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleReemitir = async (t: TarjetaFidelizacion) => {
    const confirmado = window.confirm(
      `¿Reemitir la tarjeta ${t.codigo_corto}?\n\n` +
        `Se desactivará el QR antiguo y se creará una nueva tarjeta conservando sus ${t.sellos_actuales} sellos actuales, ` +
        `${t.total_menus_historicos} menús históricos y los datos del cliente.`
    );
    if (!confirmado) return;

    setProcesandoId(t.id);
    try {
      const nueva = await reemitirTarjeta(t.id, pin, `Recuperación de ${t.codigo_corto}`);
      await generarPdfTarjetas([nueva], `Tarjeta_Menu_Nexus_${nueva.codigo_corto}_REEMISION.pdf`);
      avisar(
        `🔄 Tarjeta reemitida: ${t.codigo_corto} → ${nueva.codigo_corto} (${nueva.sellos_actuales}/9 sellos conservados). PDF descargado.`
      );
      await cargarTarjetas();
    } catch (err: any) {
      avisar(err?.message || 'Error al reemitir tarjeta.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const abrirModalCliente = (t: TarjetaFidelizacion) => {
    setEditandoTarjeta(t);
    setEditEmail(t.cliente_email || '');
    setEditNombre(t.cliente_nombre || '');
    setEditTelefono(t.cliente_telefono || '');
  };

  const handleGuardarCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoTarjeta || procesandoId) return;
    setProcesandoId(editandoTarjeta.id);
    try {
      const act = await vincularDatosCliente(
        editandoTarjeta.id,
        { email: editEmail, nombre: editNombre, telefono: editTelefono },
        pin
      );
      setTarjetas((prev) => prev.map((x) => (x.id === act.id ? act : x)));
      setEditandoTarjeta(null);
      avisar(`✅ Datos de cliente vinculados a ${act.codigo_corto}.`);
    } catch (err: any) {
      avisar(err?.message || 'Error al vincular datos del cliente.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  return (
    <div className="space-y-6">
      {alertaLocal && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between border ${
            alertaLocal.tipo === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {alertaLocal.tipo === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{alertaLocal.texto}</span>
          </div>
          <button type="button" onClick={() => setAlertaLocal(null)} className="cursor-pointer opacity-75 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Bloque 1: Generación de lotes para imprenta */}
      <div className="rounded-3xl border border-amber-500/30 bg-slate-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-amber-300 flex items-center gap-2">
              <Award className="h-5 w-5" />
              <span>Tarjetas de Fidelización · Menú del Día (10 = 1 Gratis)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Genera lotes con QR único (nivel H) y código NX-XXXX en PDF oficial o{' '}
              <span className="text-emerald-300 font-semibold">JPG para imprenta (85,6 × 54 mm + sangrado 3 mm y marcas de corte · 1524 × 1050 px)</span>.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerarLoteYExportar} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">
              Cantidad de tarjetas (1–100)
            </label>
            <div className="flex items-center gap-1.5">
              {[5, 10, 20, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCantidadLote(preset)}
                  className={`px-3 py-2 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    cantidadLote === preset
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:border-amber-500/40'
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={100}
                value={cantidadLote}
                onChange={(e) => setCantidadLote(Number(e.target.value))}
                className="w-20 bg-black/50 border border-white/15 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={generandoLote || exportandoJpgLote}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <PlusCircle className="h-4 w-4" />
            <span>{generandoLote ? 'Generando lote y PDF...' : 'Generar Lote y Descargar PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleGenerarLoteJpg}
            disabled={generandoLote || exportandoJpgLote}
            title="Exportar lote en JPG de alta calidad (85,6 × 54 mm · ~381 DPI) listo para imprenta"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <ImageIcon className="h-4 w-4" />
            <span>{exportandoJpgLote ? 'Renderizando JPG...' : 'Generar Lote y Descargar JPG'}</span>
          </button>

          {ultimoLote.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => generarPdfTarjetas(ultimoLote)}
                className="px-4 py-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Re-descargar PDF ({ultimoLote.length})</span>
              </button>
              <button
                type="button"
                onClick={() => generarJpgTarjetas(ultimoLote)}
                title="Descargar último lote en JPG de alta resolución (85,6 × 54 mm) para imprenta"
                className="px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Descargar JPG Imprenta ({ultimoLote.length})</span>
              </button>
            </>
          )}
        </form>
      </div>

      {/* Bloque 2: Búsqueda rápida y recuperación por email / teléfono / código corto */}
      <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-white">Buscador, Recuperación y Gestión de Tarjetas</h3>
            <p className="text-xs text-slate-400">
              Busca por email, teléfono, nombre o código corto (NX-XXXX) para sellar, vincular o reemitir si se pierde el QR.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none bg-black/30 px-3 py-2 rounded-xl border border-white/10">
              <input
                type="checkbox"
                checked={soloActivas}
                onChange={(e) => setSoloActivas(e.target.checked)}
                className="accent-amber-500"
              />
              <span>Solo activas</span>
            </label>
            <button
              type="button"
              onClick={cargarTarjetas}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por email, teléfono, nombre o código NX-0001..."
            className="w-full bg-black/50 border border-white/15 focus:border-amber-400 rounded-2xl pl-10 pr-4 py-2.5 text-sm text-white outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                <th className="py-2.5 px-3">Código</th>
                <th className="py-2.5 px-3">Sellos</th>
                <th className="py-2.5 px-3">Cliente / Respaldo</th>
                <th className="py-2.5 px-3">Histórico</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {tarjetas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    {cargando ? 'Cargando tarjetas...' : 'No hay tarjetas que coincidan con la búsqueda.'}
                  </td>
                </tr>
              ) : (
                tarjetas.map((t) => {
                  const bloqueo = bloqueoPorTarjeta[t.id] || 0;
                  return (
                    <tr key={t.id} className={!t.activa ? 'opacity-50 bg-rose-950/10' : 'hover:bg-white/[0.02]'}>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg">
                            {t.codigo_corto}
                          </span>
                          {!t.activa && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                              Inactiva
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`font-black px-2.5 py-1 rounded-lg ${
                            t.sellos_actuales >= 9
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-white/5 text-white'
                          }`}
                        >
                          {t.sellos_actuales} / 9
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {t.cliente_email || t.cliente_nombre || t.cliente_telefono ? (
                          <div className="space-y-0.5">
                            {t.cliente_nombre && <div className="font-bold text-white">{t.cliente_nombre}</div>}
                            {t.cliente_email && <div className="text-cyan-300">{t.cliente_email}</div>}
                            {t.cliente_telefono && <div className="text-slate-400 font-mono">{t.cliente_telefono}</div>}
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Sin datos vinculados</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-300">
                        <div>{t.total_menus_historicos} menús</div>
                        <div className="text-[10px] text-amber-400">{t.gratis_canjeados} gratis</div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          {t.activa && t.sellos_actuales < 9 && (
                            <button
                              type="button"
                              onClick={() => handleSellar(t)}
                              disabled={procesandoId === t.id || bloqueo > 0}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-[11px] cursor-pointer"
                            >
                              {bloqueo > 0 ? `Espera ${bloqueo}s` : '+1 Menú'}
                            </button>
                          )}
                          {t.activa && t.sellos_actuales >= 9 && (
                            <button
                              type="button"
                              onClick={() => handleCanjear(t)}
                              disabled={procesandoId === t.id}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Gift className="h-3.5 w-3.5" />
                              <span>Canjear GRATIS</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => abrirModalCliente(t)}
                            title="Vincular / editar datos cliente"
                            className="p-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 cursor-pointer"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReimprimir(t)}
                            disabled={procesandoId === t.id}
                            title="Descargar PDF con plantilla"
                            className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportarJpg(t)}
                            disabled={procesandoId === t.id}
                            title="Descargar JPG alta calidad para imprenta (85,6 × 54 mm + sangrado 3 mm y marcas de corte)"
                            className="px-2 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>JPG</span>
                          </button>
                          {t.activa && (
                            <button
                              type="button"
                              onClick={() => handleReemitir(t)}
                              disabled={procesandoId === t.id}
                              title="Reemitir nuevo QR conservando sellos"
                              className="p-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <a
                            href={getFidelidadUrl(t.token_qr)}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir vista /fidelidad/:token"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal vincular/editar datos del cliente */}
      {editandoTarjeta && (
        <div className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleGuardarCliente}
            className="w-full max-w-md rounded-3xl border border-cyan-500/40 bg-[#0f172a] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-black text-white">
                Vincular Cliente · <span className="text-amber-300">{editandoTarjeta.codigo_corto}</span>
              </h4>
              <button
                type="button"
                onClick={() => setEditandoTarjeta(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">Email</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="cliente@ejemplo.com"
                  className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">Nombre</label>
                <input
                  type="text"
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  placeholder="Nombre del cliente"
                  className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">Teléfono</label>
                <input
                  type="tel"
                  value={editTelefono}
                  onChange={(e) => setEditTelefono(e.target.value)}
                  placeholder="600 000 000"
                  className="w-full bg-black/50 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-sm text-white outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditandoTarjeta(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={procesandoId === editandoTarjeta.id}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
