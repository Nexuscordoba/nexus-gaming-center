import { useMemo, useState } from 'react';
import {
  Calculator,
  ChefHat,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  Utensils
} from 'lucide-react';

export interface IngredienteEscandalloRow {
  id: string;
  ingrediente: string;
  cantidad: string;
  coste: string;
}

interface CalculadoraEscandallosProps {
  /** Compacta ligeramente espaciados cuando se muestra dentro de un modal (ej. Cocina KDS) */
  enModal?: boolean;
}

const crearFilaVacia = (): IngredienteEscandalloRow => ({
  id:
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  ingrediente: '',
  cantidad: '',
  coste: ''
});

/**
 * Convierte una entrada numérica (aceptando coma o punto decimal) en número válido >= 0.
 */
const parseDecimalSeguro = (valor: string): number => {
  const normalizado = valor.replace(',', '.').trim();
  if (!normalizado) return 0;
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
};

const formatearEuros = (valor: number): string =>
  valor.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

export default function CalculadoraEscandallos({ enModal = false }: CalculadoraEscandallosProps) {
  const [nombrePlato, setNombrePlato] = useState<string>('');
  const [filas, setFilas] = useState<IngredienteEscandalloRow[]>(() => [crearFilaVacia()]);
  const [racionesInput, setRacionesInput] = useState<string>('1');
  const [incrementoProduccionInput, setIncrementoProduccionInput] = useState<string>('0');
  const [incrementoVentaInput, setIncrementoVentaInput] = useState<string>('0');

  const numeroRaciones = useMemo(() => {
    const parsed = Math.floor(Number(racionesInput.replace(',', '.')));
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  }, [racionesInput]);

  const pctProduccion = useMemo(
    () => parseDecimalSeguro(incrementoProduccionInput),
    [incrementoProduccionInput]
  );

  const pctVenta = useMemo(() => parseDecimalSeguro(incrementoVentaInput), [incrementoVentaInput]);

  const calculos = useMemo(() => {
    const totalIngredientes = filas.reduce(
      (acc, fila) => acc + parseDecimalSeguro(fila.coste),
      0
    );
    const costePorPlato = totalIngredientes / numeroRaciones;
    const costeConProduccion = costePorPlato * (1 + pctProduccion / 100);
    const incrementoProduccionEuros = costeConProduccion - costePorPlato;
    const importeVenta = costeConProduccion * (1 + pctVenta / 100);
    const margenEuros = importeVenta - costeConProduccion;

    return {
      totalIngredientes,
      costePorPlato,
      costeConProduccion,
      incrementoProduccionEuros,
      importeVenta,
      margenEuros
    };
  }, [filas, numeroRaciones, pctProduccion, pctVenta]);

  const actualizarFila = (
    id: string,
    campo: keyof Omit<IngredienteEscandalloRow, 'id'>,
    valor: string
  ) => {
    setFilas((prev) =>
      prev.map((fila) => (fila.id === id ? { ...fila, [campo]: valor } : fila))
    );
  };

  const anadirFila = () => {
    setFilas((prev) => [...prev, crearFilaVacia()]);
  };

  const eliminarFila = (id: string) => {
    setFilas((prev) => {
      if (prev.length <= 1) {
        return [crearFilaVacia()];
      }
      return prev.filter((fila) => fila.id !== id);
    });
  };

  const ajustarRaciones = (delta: number) => {
    const siguiente = Math.max(1, numeroRaciones + delta);
    setRacionesInput(String(siguiente));
  };

  const limpiarNuevaReceta = () => {
    setNombrePlato('');
    setFilas([crearFilaVacia()]);
    setRacionesInput('1');
    setIncrementoProduccionInput('0');
    setIncrementoVentaInput('0');
  };

  return (
    <div className={enModal ? 'space-y-4' : 'space-y-5'}>
      {/* CABECERA + BOTÓN LIMPIAR / NUEVA RECETA */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-white">
              Calculadora de Costes y Escandallos de Platos
            </h3>
            <p className="text-xs text-slate-400">
              Calcula el coste por ración, el incremento de elaboración y el importe de venta recomendado.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={limpiarNuevaReceta}
          className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Limpiar / Nueva receta</span>
        </button>
      </div>

      {/* NOMBRE OPCIONAL DEL PLATO */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-4 sm:p-5">
        <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
          Nombre del plato o receta (opcional)
        </label>
        <div className="relative">
          <Utensils className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={nombrePlato}
            onChange={(e) => setNombrePlato(e.target.value)}
            placeholder="Ej. Carrillada al Pedro Ximénez, Hamburguesa Nexus..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 min-h-[44px] text-sm font-bold text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* 1. INGREDIENTES, RACIONES Y COSTE BASE POR PLATO */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <ChefHat className="h-4 w-4" />
              <span>1. Ingredientes de la preparación</span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Indica el <strong>coste correspondiente a la cantidad empleada</strong> en la receta (puedes editarlo directamente).
            </p>
          </div>

          <button
            type="button"
            onClick={anadirFila}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Añadir ingrediente</span>
          </button>
        </div>

        {/* CABECERA COLUMNAS EN PANTALLAS MEDIANAS/GRANDES */}
        <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 px-1 text-[11px] font-black uppercase tracking-wider text-slate-400">
          <div className="sm:col-span-5">Ingrediente</div>
          <div className="sm:col-span-3">Cantidad empleada</div>
          <div className="sm:col-span-3">Coste cantidad usada (€)</div>
          <div className="sm:col-span-1 text-center">Quitar</div>
        </div>

        {/* FILAS DE INGREDIENTES */}
        <div className="space-y-2.5">
          {filas.map((fila, idx) => (
            <div
              key={fila.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-slate-950/70 border border-slate-800/80 rounded-2xl p-2.5 sm:p-2"
            >
              <div className="sm:col-span-5">
                <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Ingrediente #{idx + 1}
                </label>
                <input
                  type="text"
                  value={fila.ingrediente}
                  onChange={(e) => actualizarFila(fila.id, 'ingrediente', e.target.value)}
                  placeholder={`Ingrediente ${idx + 1} (ej. Solomillo, Patatas...)`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Cantidad empleada
                </label>
                <input
                  type="text"
                  value={fila.cantidad}
                  onChange={(e) => actualizarFila(fila.id, 'cantidad', e.target.value)}
                  placeholder="Ej. 500 g, 2 uds"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-3 flex items-center gap-2">
                <div className="flex-1">
                  <label className="sm:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Coste cantidad usada (€)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={fila.coste}
                      onChange={(e) => actualizarFila(fila.id, 'coste', e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-3 pr-8 py-2.5 min-h-[44px] text-sm font-black text-emerald-300 text-right placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                      €
                    </span>
                  </div>
                </div>

                {/* BOTÓN ELIMINAR EN MÓVIL */}
                <button
                  type="button"
                  onClick={() => eliminarFila(fila.id)}
                  title="Eliminar ingrediente"
                  aria-label="Eliminar ingrediente"
                  className="sm:hidden mt-4 sm:mt-0 h-[44px] w-[44px] shrink-0 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 flex items-center justify-center transition-all cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* BOTÓN ELIMINAR EN ESCRITORIO / TABLET */}
              <div className="hidden sm:flex sm:col-span-1 justify-center">
                <button
                  type="button"
                  onClick={() => eliminarFila(fila.id)}
                  title="Eliminar ingrediente"
                  aria-label="Eliminar ingrediente"
                  className="h-[44px] w-[44px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 flex items-center justify-center transition-all cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* BOTÓN TÁCTIL ADICIONAL ABAJO PARA AÑADIR RÁPIDO */}
        <button
          type="button"
          onClick={anadirFila}
          className="w-full py-2.5 min-h-[44px] rounded-xl border border-dashed border-slate-700 hover:border-indigo-500/60 bg-slate-950/40 hover:bg-indigo-500/10 text-slate-300 hover:text-indigo-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Añadir otro ingrediente</span>
        </button>

        {/* TOTAL INGREDIENTES + NÚMERO DE RACIONES + COSTE POR PLATO */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Total ingredientes
            </span>
            <p className="text-2xl font-black text-white mt-1">
              {formatearEuros(calculos.totalIngredientes)} €
            </p>
            <span className="text-[11px] text-slate-500 mt-1">
              Suma de {filas.length} {filas.length === 1 ? 'fila' : 'filas'}
            </span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
            <label
              htmlFor="escandallo-raciones"
              className="text-[11px] font-black uppercase tracking-wider text-slate-400"
            >
              Número de raciones (mín. 1)
            </label>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => ajustarRaciones(-1)}
                disabled={numeroRaciones <= 1}
                aria-label="Restar una ración"
                className="h-[44px] w-[44px] shrink-0 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="escandallo-raciones"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={racionesInput}
                onChange={(e) => setRacionesInput(e.target.value)}
                onBlur={() => setRacionesInput(String(numeroRaciones))}
                className="w-full bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-2 min-h-[44px] text-center text-lg font-black text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => ajustarRaciones(1)}
                aria-label="Sumar una ración"
                className="h-[44px] w-[44px] shrink-0 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="bg-slate-950 border border-indigo-500/30 rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
              Coste por plato / ración
            </span>
            <p className="text-2xl font-black text-indigo-300 mt-1">
              {formatearEuros(calculos.costePorPlato)} €
            </p>
            <span className="text-[11px] text-slate-400 mt-1">
              {formatearEuros(calculos.totalIngredientes)} € / {numeroRaciones}{' '}
              {numeroRaciones === 1 ? 'ración' : 'raciones'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. INCREMENTO POR COSTE DE PRODUCCIÓN + 3. RECUADRO IMPORTE DE VENTA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2. INCREMENTO POR COSTE DE PRODUCCIÓN (%) */}
        <div className="bg-[#0f172a] border border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-cyan-400">
              2. Incremento por coste de producción (%)
            </h4>
            <p className="text-xs text-slate-400">
              Refleja energía, mermas, mano de obra o elaboración sobre el coste base por plato.
            </p>

            <div>
              <label
                htmlFor="escandallo-produccion"
                className="block text-[11px] font-bold uppercase text-slate-300 mb-1.5"
              >
                Incremento por coste de producción (%)
              </label>
              <div className="relative">
                <input
                  id="escandallo-produccion"
                  type="text"
                  inputMode="decimal"
                  value={incrementoProduccionInput}
                  onChange={(e) => setIncrementoProduccionInput(e.target.value)}
                  placeholder="0"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-4 pr-10 py-2.5 min-h-[44px] text-lg font-black text-white focus:outline-none focus:border-cyan-500"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400 pointer-events-none">
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="bg-slate-950 border border-cyan-500/30 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                Coste por plato con producción
              </span>
              <span className="text-[11px] font-bold text-slate-400">
                +{formatearEuros(calculos.incrementoProduccionEuros)} € prod.
              </span>
            </div>
            <p className="text-3xl font-black text-cyan-300 mt-1">
              {formatearEuros(calculos.costeConProduccion)} €
            </p>
          </div>
        </div>

        {/* 3. RECUADRO DESTACADO DE CÁLCULO DE IMPORTE DE VENTA */}
        <div className="bg-gradient-to-br from-emerald-950/70 via-[#0f172a] to-amber-950/40 border-2 border-emerald-500/40 rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-lg">
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4" />
              <span>3. Cálculo de importe de venta</span>
            </h4>
            <p className="text-xs text-slate-300">
              Aplica el porcentaje de incremento deseado sobre el <strong>coste por plato con producción</strong>.
            </p>

            <div>
              <label
                htmlFor="escandallo-venta"
                className="block text-[11px] font-bold uppercase text-emerald-200 mb-1.5"
              >
                % de incremento para venta
              </label>
              <div className="relative">
                <input
                  id="escandallo-venta"
                  type="text"
                  inputMode="decimal"
                  value={incrementoVentaInput}
                  onChange={(e) => setIncrementoVentaInput(e.target.value)}
                  placeholder="0"
                  className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl pl-4 pr-10 py-2.5 min-h-[44px] text-lg font-black text-white focus:outline-none focus:border-emerald-400"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-black text-emerald-300 pointer-events-none">
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="bg-slate-950/90 border border-emerald-500/40 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 block">
                Importe de venta calculado
              </span>
              <p className="text-3xl font-black text-emerald-400 mt-1">
                {formatearEuros(calculos.importeVenta)} €
              </p>
            </div>

            <div className="sm:text-right sm:border-l sm:border-slate-800 sm:pl-4">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 block">
                Margen por plato
              </span>
              <p className="text-2xl font-black text-amber-300 mt-1">
                +{formatearEuros(calculos.margenEuros)} €
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
