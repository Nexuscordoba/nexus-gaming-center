// src/CartaBarPublicView.tsx
import { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Download,
  UtensilsCrossed,
  ArrowRight,
  Coffee,
  ChefHat,
  Info,
  CupSoda,
  Sandwich,
  Soup,
  CalendarDays,
  Sparkles,
  Star,
  MapPin,
  ExternalLink
} from 'lucide-react';
import { supabase } from './supabase';
import ReservaWebModal from './ReservaWebModal';
import MenuDelDiaModal from './MenuDelDiaModal';
import ComidasNavidadSection from './ComidasNavidadSection';
import {
  FAMILIAS_OFICIALES,
  construirCartaPublica,
  formatearPrecioEuro,
  type FamiliaCartaId,
  type ItemCartaPublica,
  type ProductoCartaDB
} from './cartaOficial';
import { AVISO_LEGAL_CARTA, cumpleFiltroAlergenos } from './alergenos';
import {
  AlergenosBadges,
  FiltroAlergenosBar,
  TablaAlergenosModal,
  type ProductoAlergenoTabla
} from './AlergenosUI';

interface CartaBarPublicViewProps {
  onIrAGuisos: () => void;
  abrirAlergenosInicial?: boolean;
  irANavidadInicial?: boolean;
}

export default function CartaBarPublicView({
  onIrAGuisos,
  abrirAlergenosInicial = false,
  irANavidadInicial = false
}: CartaBarPublicViewProps) {
  const [productosDB, setProductosDB] = useState<ProductoCartaDB[]>([]);
  const [loading, setLoading] = useState(true);
  const [excluidos, setExcluidos] = useState<string[]>([]);
  const [incluirTrazasEnFiltro, setIncluirTrazasEnFiltro] = useState(false);
  const [modalAlergenosAbierto, setModalAlergenosAbierto] = useState(abrirAlergenosInicial);
  const [modalReservaAbierto, setModalReservaAbierto] = useState(false);
  const [modalMenuDiaAbierto, setModalMenuDiaAbierto] = useState(false);
  const [familiaActiva, setFamiliaActiva] = useState<'TODAS' | FamiliaCartaId>('TODAS');

  useEffect(() => {
    if (irANavidadInicial) {
      const timer = setTimeout(() => {
        document.getElementById('comidas-navidad')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [irANavidadInicial]);

  useEffect(() => {
    let mounted = true;
    const cargar = async () => {
      try {
        const { data, error } = await supabase
          .from('productos_carta')
          .select('*')
          .eq('activo', true)
          .order('id', { ascending: true });

        if (!error && mounted && data) {
          setProductosDB(data);
        }
      } catch (err) {
        console.error('Error al cargar productos_carta en #bar:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    cargar();

    const channel = supabase
      .channel('public-bar-carta')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'productos_carta' },
        () => {
          cargar();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const cartaCompleta = useMemo(() => construirCartaPublica(productosDB), [productosDB]);

  const menuDiaInfo = useMemo(
    () =>
      cartaCompleta.find(
        (it) => it.id === 'of-menu-dia' || it.nombre.trim().toLowerCase() === 'menú del día'
      ) || null,
    [cartaCompleta]
  );

  const medioMenuInfo = useMemo(
    () =>
      cartaCompleta.find(
        (it) => it.id === 'of-medio-menu' || it.nombre.trim().toLowerCase() === 'medio menú'
      ) || null,
    [cartaCompleta]
  );

  const itemsVisibles = useMemo(() => {
    return cartaCompleta.filter((item) =>
      cumpleFiltroAlergenos(item.alergenos, item.trazas, excluidos, incluirTrazasEnFiltro)
    );
  }, [cartaCompleta, excluidos, incluirTrazasEnFiltro]);

  const totalOcultos = cartaCompleta.length - itemsVisibles.length;

  const productosParaTabla: ProductoAlergenoTabla[] = useMemo(() => {
    return cartaCompleta.map((item) => {
      let precioTexto = item.precioTexto || '';
      if (!precioTexto) {
        if (item.precio1 !== undefined && item.precio2 !== undefined) {
          precioTexto = `${formatearPrecioEuro(item.precio1)} / ${formatearPrecioEuro(item.precio2)}`;
        } else if (item.precio2 !== undefined) {
          precioTexto = formatearPrecioEuro(item.precio2);
        } else if (item.precio1 !== undefined) {
          precioTexto = formatearPrecioEuro(item.precio1);
        } else if (item.precio !== undefined) {
          precioTexto = formatearPrecioEuro(item.precio);
        }
      }
      return {
        id: item.id,
        nombre: item.nombre,
        categoria: item.categoriaNombre,
        precioTexto,
        alergenos: item.alergenos,
        trazas: item.trazas
      };
    });
  }, [cartaCompleta]);

  const toggleExcluido = (alergenoId: string) => {
    setExcluidos((prev) =>
      prev.includes(alergenoId) ? prev.filter((x) => x !== alergenoId) : [...prev, alergenoId]
    );
  };

  const familiasAMostrar =
    familiaActiva === 'TODAS'
      ? FAMILIAS_OFICIALES
      : FAMILIAS_OFICIALES.filter((f) => f.id === familiaActiva);

  const renderIconoFamilia = (id: FamiliaCartaId) => {
    switch (id) {
      case 'menu_dia':
        return <Soup className="h-4 w-4" />;
      case 'desayunos':
        return <Coffee className="h-4 w-4" />;
      case 'bocadillos':
        return <Sandwich className="h-4 w-4" />;
      case 'bebidas':
        return <CupSoda className="h-4 w-4" />;
      default:
        return <UtensilsCrossed className="h-4 w-4" />;
    }
  };

  return (
    <main className="flex-grow">
      {/* CABECERA COMPACTA DE ACCESO DIRECTO QR */}
      <section className="relative overflow-hidden py-14 sm:py-20 border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=2000&q=85"
            alt="Café Bar Nexus"
            className="w-full h-full object-cover object-center opacity-55 brightness-95 contrast-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17]/70 to-[#0b0f17]/40" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.16),_transparent_55%)]" />
        </div>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-[#181410]/85 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-amber-200 mb-5 shadow-[0_0_20px_rgba(245,158,11,0.18)]">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Lunes a Viernes de 7:00 a 17:00 · Polígono Chinales 45</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]">
              Café Bar{' '}
              <span className="text-amber-400 drop-shadow-[0_0_25px_rgba(245,158,11,0.45)]">
                Nexus
              </span>
            </h1>
            <p className="mt-3.5 text-sm sm:text-base text-slate-100/90 max-w-xl leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
              Carta oficial, desayunos, menú del día casero, tapas y guisos de la casa.
            </p>

            {/* ÚNICAMENTE 2 ACCIONES PRINCIPALES BIEN EQUILIBRADAS */}
            <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3.5">
              <button
                type="button"
                onClick={() => setModalReservaAbierto(true)}
                className="rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-6 py-3.5 text-slate-950 text-xs sm:text-sm font-black uppercase tracking-wider shadow-[0_8px_28px_rgba(245,158,11,0.35)] hover:brightness-105 hover:-translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CalendarDays className="h-4 w-4 shrink-0" />
                <span>Reservar Mesa / Menú del Día</span>
              </button>

              <a
                href="/carta-cafe-bar-nexus.pdf?v=2"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-[#0d121c]/65 backdrop-blur-md hover:bg-[#151d2c]/80 border border-white/20 hover:border-amber-300/45 text-slate-100 px-6 py-3.5 text-xs sm:text-sm font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 shadow-lg shadow-black/25 hover:-translate-y-0.5"
              >
                <Download className="h-4 w-4 text-amber-300 shrink-0" />
                <span>Descargar Carta PDF</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* BANNER EDITORIAL: COMIDAS DE EMPRESA Y GRUPOS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
        <div className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#1a1316] via-[#141925] to-[#121824] px-6 py-5 sm:px-8 sm:py-6 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-amber-500/10 blur-3xl" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
                <Sparkles className="h-3 w-3 text-amber-400" />
                <span>Especial Navidad</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-black text-white tracking-tight">
                Comidas de Empresa y Grupos
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Menús especiales de 29 € y 32 € por persona · Salón hasta 50 plazas
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                document.getElementById('comidas-navidad')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="rounded-xl bg-amber-400/15 hover:bg-amber-400 text-amber-200 hover:text-slate-950 border border-amber-400/45 px-5 py-3 text-xs sm:text-sm font-black uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <span>Ver menús y solicitar fecha</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* CUERPO PRINCIPAL DE LA CARTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* BARRA DE NAVEGACIÓN DE LA CARTA (MENÚ DEL DÍA, GUISOS Y FAMILIAS) */}
        <div className="rounded-2xl border border-slate-700/60 bg-[#121824]/90 backdrop-blur-md p-3 sm:p-4 space-y-3 shadow-lg shadow-black/25">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-400 px-1">
              Secciones de Cafetería
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setModalMenuDiaAbierto(true)}
                className="rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 px-3.5 py-2 text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Soup className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Menú del Día</span>
              </button>

              <button
                type="button"
                onClick={onIrAGuisos}
                className="rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 text-orange-200 px-3.5 py-2 text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChefHat className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                <span>Platos del Día y Guisos</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setFamiliaActiva('TODAS')}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold border transition-all cursor-pointer ${
                familiaActiva === 'TODAS'
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/20'
                  : 'bg-[#0e131d] text-slate-300 border-slate-700/60 hover:border-slate-500 hover:text-white'
              }`}
            >
              Todas las Familias ({FAMILIAS_OFICIALES.length})
            </button>
            {FAMILIAS_OFICIALES.map((fam) => (
              <button
                key={fam.id}
                type="button"
                onClick={() => setFamiliaActiva(fam.id)}
                className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  familiaActiva === fam.id
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/20'
                    : 'bg-[#0e131d] text-slate-300 border-slate-700/60 hover:border-slate-500 hover:text-white'
                }`}
              >
                {renderIconoFamilia(fam.id)}
                <span>{fam.nombre}</span>
              </button>
            ))}
          </div>
        </div>

        {/* FILTROS RÁPIDOS DE ALÉRGENOS */}
        <FiltroAlergenosBar
          excluidos={excluidos}
          onToggleExcluido={toggleExcluido}
          onLimpiarFiltros={() => {
            setExcluidos([]);
            setIncluirTrazasEnFiltro(false);
          }}
          incluirTrazas={incluirTrazasEnFiltro}
          onToggleIncluirTrazas={() => setIncluirTrazasEnFiltro((v) => !v)}
          onAbrirTablaAlergenos={() => setModalAlergenosAbierto(true)}
          totalOcultos={totalOcultos}
        />

        {loading && (
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Coffee className="h-4 w-4 animate-pulse text-amber-400" />
            <span>Sincronizando precios y alérgenos en tiempo real...</span>
          </div>
        )}

        {/* FAMILIAS OFICIALES */}
        <div className="grid gap-8">
          {familiasAMostrar.map((fam) => {
            const itemsFamilia = itemsVisibles.filter((it) => it.familia === fam.id);
            const tieneDobleColumna = Boolean(fam.columnaPrecio1 && fam.columnaPrecio2);

            return (
              <div
                key={fam.id}
                id={`familia-${fam.id}`}
                className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 backdrop-blur-md overflow-hidden shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]"
              >
                {/* Cabecera de familia */}
                <div className="px-6 py-5 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                      {renderIconoFamilia(fam.id)}
                    </div>
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-black uppercase tracking-wide text-white">
                        {fam.nombre}
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">{fam.subtitulo}</p>
                    </div>
                  </div>

                  {tieneDobleColumna && (
                    <div className="hidden sm:flex items-center gap-5 text-[11px] font-black uppercase tracking-wider text-amber-300/90 pr-1">
                      <span className="w-20 text-right">{fam.columnaPrecio1}</span>
                      <span className="w-20 text-right">{fam.columnaPrecio2}</span>
                    </div>
                  )}
                </div>

                {/* Lista de platos */}
                {itemsFamilia.length === 0 ? (
                  <div className="px-6 py-8 text-xs text-slate-400">
                    Todos los platos de esta familia han sido ocultados por el filtro de alérgenos activo.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.07]">
                    {itemsFamilia.map((item: ItemCartaPublica, idx: number) => {
                      const prevSubgrupo = idx > 0 ? itemsFamilia[idx - 1].subgrupo : undefined;
                      const mostrarSubgrupo = Boolean(item.subgrupo && item.subgrupo !== prevSubgrupo);

                      return (
                        <div key={item.id}>
                          {mostrarSubgrupo && (
                            <div className="px-6 py-2.5 bg-white/[0.03] border-b border-white/[0.07] text-[11px] font-black uppercase tracking-widest text-amber-300/90">
                              {item.subgrupo}
                            </div>
                          )}
                          <div className="px-6 py-4 sm:py-5 hover:bg-white/[0.03] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5">
                            <div className="flex items-start gap-4 flex-1 min-w-0">
                              {item.imagenUrl && (
                                <img
                                  src={item.imagenUrl}
                                  alt={item.nombre}
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-white/10 shadow-md shrink-0 bg-slate-900"
                                />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <span className="font-bold text-base sm:text-[17px] text-slate-50 tracking-tight leading-snug">
                                    {item.nombre}
                                  </span>
                                  {item.esGuisosLink && (
                                    <button
                                      type="button"
                                      onClick={onIrAGuisos}
                                      className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30 cursor-pointer transition-colors"
                                    >
                                      <span>🍲 Ver calendario semanal</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                                {item.descripcion && (
                                  <p className="text-xs sm:text-[13px] text-slate-400 mt-1 leading-relaxed">
                                    {item.descripcion}
                                  </p>
                                )}
                                <AlergenosBadges alergenos={item.alergenos} trazas={item.trazas} />
                              </div>
                            </div>

                            {/* Precios */}
                            <div className="flex items-center justify-end gap-4 sm:gap-5 shrink-0 pt-1 sm:pt-0">
                              {item.precio1 !== undefined || item.precio2 !== undefined ? (
                                <>
                                  {item.precio1 !== undefined ? (
                                    <div className="w-20 text-right">
                                      {fam.columnaPrecio1 && (
                                        <span className="sm:hidden block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">
                                          {fam.columnaPrecio1}
                                        </span>
                                      )}
                                      <span className="font-display font-extrabold text-base sm:text-lg text-amber-300 tabular-nums">
                                        {formatearPrecioEuro(item.precio1)}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="hidden sm:block w-20 text-right text-slate-600 text-sm font-semibold">
                                      —
                                    </div>
                                  )}
                                  {item.precio2 !== undefined && (
                                    <div className="w-20 text-right">
                                      {fam.columnaPrecio2 && (
                                        <span className="sm:hidden block text-[10px] font-semibold text-slate-400 uppercase mb-0.5">
                                          {fam.columnaPrecio2}
                                        </span>
                                      )}
                                      <span className="font-display font-extrabold text-base sm:text-lg text-amber-300 tabular-nums">
                                        {formatearPrecioEuro(item.precio2)}
                                      </span>
                                    </div>
                                  )}
                                </>
                              ) : item.precioTexto ? (
                                <span className="inline-flex items-center rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-1 font-display font-extrabold text-sm sm:text-base text-amber-300 tabular-nums">
                                  {item.precioTexto}
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-1 font-display font-extrabold text-base sm:text-lg text-amber-300 tabular-nums">
                                  {formatearPrecioEuro(item.precio)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SECCIÓN COMIDAS DE EMPRESA Y NAVIDAD */}
        <ComidasNavidadSection />

        {/* REDES SOCIALES, RESEÑAS Y UBICACIÓN DE CAFÉ BAR NEXUS */}
        <section
          aria-label="Redes sociales, reseñas y ubicación de Café Bar Nexus"
          className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 backdrop-blur-md p-6 sm:p-7 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-5 border-b border-white/10">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-400">
                Café Bar Nexus · Chinales 45
              </span>
              <h2 className="font-display text-lg sm:text-xl font-black text-white mt-0.5">
                Síguenos, opina y cómo llegar
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Novedades diarias, platos del día y acceso directo en mapa.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <a
              href="https://www.facebook.com/cafebarnexus"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en Facebook (se abre en una pestaña nueva)"
              className="group min-w-0 min-h-[56px] rounded-2xl border border-white/10 bg-[#0e131d] hover:bg-[#182235] hover:border-sky-400/50 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                    <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.5v3h2.6v8h3.4z" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-white truncate">Facebook</span>
                  <span className="block text-[11px] text-slate-400 truncate">@cafebarnexus</span>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 text-slate-500 group-hover:text-sky-300 shrink-0 transition-colors" aria-hidden="true" />
            </a>

            <a
              href="https://www.instagram.com/cafebarnexus/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en Instagram (se abre en una pestaña nueva)"
              className="group min-w-0 min-h-[56px] rounded-2xl border border-white/10 bg-[#0e131d] hover:bg-[#1f1628] hover:border-pink-400/50 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-pink-500/15 border border-pink-400/30 text-pink-400 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-white truncate">Instagram</span>
                  <span className="block text-[11px] text-slate-400 truncate">@cafebarnexus</span>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 text-slate-500 group-hover:text-pink-300 shrink-0 transition-colors" aria-hidden="true" />
            </a>

            <a
              href="https://www.tiktok.com/@cafebar.nexus"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en TikTok (se abre en una pestaña nueva)"
              className="group min-w-0 min-h-[56px] rounded-2xl border border-white/10 bg-[#0e131d] hover:bg-[#171d29] hover:border-cyan-400/50 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.78 1.53V6.78a4.85 4.85 0 0 1-1.02-.09z" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-white truncate">TikTok</span>
                  <span className="block text-[11px] text-slate-400 truncate">@cafebar.nexus</span>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 text-slate-500 group-hover:text-cyan-300 shrink-0 transition-colors" aria-hidden="true" />
            </a>

            <a
              href="https://g.page/r/CaTurAcDeDB1EBM/review"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Dejar una reseña en Google sobre Café Bar Nexus (se abre en una pestaña nueva)"
              className="group min-w-0 min-h-[56px] rounded-2xl border border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 hover:border-amber-400/60 px-4 py-3.5 flex items-center justify-between gap-3 transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                  <Star className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-amber-100 truncate">Reseña en Google</span>
                  <span className="block text-[11px] text-amber-300/80 truncate">Valora tu visita</span>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 text-amber-400/70 group-hover:text-amber-300 shrink-0 transition-colors" aria-hidden="true" />
            </a>

            <a
              href="https://www.google.com/maps/place/?q=place_id:ChIJdxO3sb_fbQ0RpO6sBwN4MHU"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Cómo llegar a Café Bar Nexus en Google Maps (se abre en una pestaña nueva)"
              className="group min-w-0 min-h-[56px] rounded-2xl border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/20 hover:border-emerald-400/60 px-4 py-3.5 flex items-center justify-between gap-3 transition-all sm:col-span-2 lg:col-span-1"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-emerald-100 truncate">Cómo llegar</span>
                  <span className="block text-[11px] text-emerald-300/80 truncate">Google Maps</span>
                </div>
              </div>
              <ExternalLink className="h-4 w-4 text-emerald-400/70 group-hover:text-emerald-300 shrink-0 transition-colors" aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* AVISO LEGAL EXACTA CARTA */}
        <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]">
          <div className="flex items-start gap-3 text-xs text-slate-300 leading-relaxed">
            <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <p>{AVISO_LEGAL_CARTA}</p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setModalAlergenosAbierto(true)}
              className="rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors"
            >
              Tabla de Alérgenos
            </button>
            <a
              href="/carta-cafe-bar-nexus.pdf"
              download="Carta_Cafe_Bar_Nexus.pdf"
              className="rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-200 px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar PDF</span>
            </a>
          </div>
        </div>
      </section>

      <TablaAlergenosModal
        abierto={modalAlergenosAbierto}
        onCerrar={() => setModalAlergenosAbierto(false)}
        productos={productosParaTabla}
      />

      <ReservaWebModal
        abierto={modalReservaAbierto}
        onCerrar={() => setModalReservaAbierto(false)}
      />

      <MenuDelDiaModal
        abierto={modalMenuDiaAbierto}
        onCerrar={() => setModalMenuDiaAbierto(false)}
        onReservar={() => setModalReservaAbierto(true)}
        menuDiaInfo={menuDiaInfo}
        medioMenuInfo={medioMenuInfo}
      />
    </main>
  );
}
