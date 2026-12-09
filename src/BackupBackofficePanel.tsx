import { useState } from 'react';
import { Download, Database, CheckCircle2, AlertTriangle, ShieldAlert, RefreshCw } from 'lucide-react';
import {
  TABLAS_CRITICAS_BACKUP,
  exportarCopiaSeguridadManual,
  type BackupResultado
} from './backupService';

interface BackupBackofficePanelProps {
  notificar: (texto: string, tipo?: 'ok' | 'error' | 'info') => void;
}

function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export default function BackupBackofficePanel({ notificar }: BackupBackofficePanelProps) {
  const [exportando, setExportando] = useState(false);
  const [progreso, setProgreso] = useState<{ actual: number; total: number; tabla: string } | null>(null);
  const [ultimoResultado, setUltimoResultado] = useState<BackupResultado | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  const manejarDescargarBackup = async () => {
    if (exportando) return;
    setExportando(true);
    setErrorGeneral(null);
    setProgreso({ actual: 0, total: TABLAS_CRITICAS_BACKUP.length, tabla: '' });

    try {
      const resultado = await exportarCopiaSeguridadManual((info) => {
        setProgreso(info);
      });
      setUltimoResultado(resultado);
      notificar(
        `Copia de seguridad descargada: ${resultado.archivo} (${resultado.totalRegistros} registros)`,
        'ok'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al generar la copia de seguridad.';
      setErrorGeneral(msg);
      notificar(`Error al generar copia de seguridad: ${msg}`, 'error');
    } finally {
      setExportando(false);
      setProgreso(null);
    }
  };

  const tablasRestringidas = ultimoResultado
    ? ultimoResultado.resumen.filter((r) => r.estado === 'restringida').length
    : 0;
  const tablasConError = ultimoResultado
    ? ultimoResultado.resumen.filter((r) => r.estado === 'error').length
    : 0;

  return (
    <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">💾 Copias de Seguridad (Backoffice + Automática)</h3>
            <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
              Exporta en un único archivo JSON ({TABLAS_CRITICAS_BACKUP.length} tablas críticas del esquema{' '}
              <code className="text-slate-300">public</code>: facturación, series, caja, movimientos generales, carta,
              artículos, stock, fidelización, reservas, menú semanal y configuración).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={manejarDescargarBackup}
          disabled={exportando}
          className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black px-5 py-3 rounded-2xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-600/20 transition-all cursor-pointer shrink-0"
        >
          {exportando ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Exportando...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>Descargar Copia de Seguridad (JSON)</span>
            </>
          )}
        </button>
      </div>

      {exportando && progreso && (
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300">
              Leyendo tabla: <code className="text-emerald-400">{progreso.tabla || 'iniciando...'}</code>
            </span>
            <span className="font-black text-slate-400">
              {progreso.actual} / {progreso.total}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-150"
              style={{ width: `${progreso.total > 0 ? Math.round((progreso.actual / progreso.total) * 100) : 0}%` }}
            />
          </div>
        </div>
      )}

      {errorGeneral && (
        <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-4 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-black">No se pudo completar la copia de seguridad</p>
            <p className="text-rose-300/90 mt-0.5">{errorGeneral}</p>
          </div>
        </div>
      )}

      {ultimoResultado && (
        <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-sm font-black text-white">Última copia generada correctamente</p>
                <p className="text-[11px] text-slate-400">
                  Archivo: <code className="text-emerald-300">{ultimoResultado.archivo}</code> · Fecha:{' '}
                  <strong className="text-slate-200">{ultimoResultado.fechaLegible}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-black">
                {ultimoResultado.tablasExportadas} / {ultimoResultado.totalTablas} tablas
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 font-black">
                {ultimoResultado.totalRegistros.toLocaleString('es-ES')} registros
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold">
                {formatearTamano(ultimoResultado.tamanoBytes)}
              </span>
            </div>
          </div>

          {(tablasRestringidas > 0 || tablasConError > 0) && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p>
                {tablasRestringidas > 0 && (
                  <span>
                    <strong>{tablasRestringidas}</strong> tabla(s) están protegidas por RLS en el cliente web. La copia
                    automática programada con <code className="text-amber-100">SUPABASE_SERVICE_ROLE_KEY</code> las
                    exporta al 100%.{' '}
                  </span>
                )}
                {tablasConError > 0 && (
                  <span>
                    <strong>{tablasConError}</strong> tabla(s) devolvieron error de consulta (revisa el detalle abajo).
                  </span>
                )}
              </p>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-900/90 sticky top-0 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 font-black">Tabla</th>
                  <th className="py-2.5 px-3 font-black">Grupo</th>
                  <th className="py-2.5 px-3 font-black text-right">Registros</th>
                  <th className="py-2.5 px-3 font-black text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {ultimoResultado.resumen.map((item) => (
                  <tr key={item.tabla} className="hover:bg-slate-900/50">
                    <td className="py-2 px-3">
                      <div className="font-bold text-slate-200">{item.etiqueta}</div>
                      <div className="text-[10px] font-mono text-slate-500">{item.tabla}</div>
                      {item.detalle && <div className="text-[10px] text-amber-300/90 mt-0.5">{item.detalle}</div>}
                    </td>
                    <td className="py-2 px-3 text-slate-400">{item.grupo}</td>
                    <td className="py-2 px-3 text-right font-black text-white">
                      {item.registros.toLocaleString('es-ES')}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {item.estado === 'ok' && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-black">
                          OK
                        </span>
                      )}
                      {item.estado === 'restringida' && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-black">
                          RLS
                        </span>
                      )}
                      {item.estado === 'error' && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-black">
                          ERROR
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
