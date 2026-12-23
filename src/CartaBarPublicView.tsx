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
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Gift,
  MessageCircle
} from 'lucide-react';
import { supabase } from './supabase';
import ReservaWebModal from './ReservaWebModal';
import MenuDelDiaModal from './MenuDelDiaModal';
import ComidasNavidadSection, { esCampanaNavidadActiva } from './ComidasNavidadSection';
import {
  DIAS_SEMANA_LABORABLES,
  type MenuDiarioSemanal,
  normalizarListaPlatos,
  obtenerDiaSemanaDesdeFecha,
  obtenerFechaHoyISO
} from './reservasMenuTypes';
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
  const [menusSemanales, setMenusSemanales] = useState<MenuDiarioSemanal[]>([]);
  const [loadingMenuSemanal, setLoadingMenuSemanal] = useState(true);
  const [diaMenuActivo, setDiaMenuActivo] = useState<string>(() => {
    const hoy = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO());
    return DIAS_SEMANA_LABORABLES.some((d) => d.dia_semana.toLowerCase() === hoy.toLowerCase())
      ? hoy
      : 'Lunes';
  });
  const [fotoCarruselIdx, setFotoCarruselIdx] = useState(0);

  const fotosMenuDelDia = useMemo(
    () => [
      { src: '/images/plato-albondigas.jpg', label: 'Albóndigas caseras en salsa' },
      { src: '/images/plato-croquetas.jpg', label: 'Croquetas caseras' },
      { src: '/images/plato-empanado.jpg', label: 'Filete empanado con guarnición' },
      { src: '/images/plato-ensalada.jpg', label: 'Ensalada mixta de la casa' },
      { src: '/images/plato-ensaladilla.jpg', label: 'Ensaladilla rusa casera' },
      { src: '/images/plato-lomo.jpg', label: 'Lomo a la plancha' },
      { src: '/images/plato-revuelto.jpg', label: 'Revuelto casero de verduras' }
    ],
    []
  );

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

        if (error) {
          console.warn('Aviso cargando productos_carta en #bar, intentando articulos_cafeteria:', error.message);
          const { data: fallbackData, error: fallbackError } = await supabase
            .from('articulos_cafeteria')
            .select('id, nombre, categoria, precio_venta, activo, alergenos, trazas')
            .eq('activo', true)
            .eq('vendible_tpv', true)
            .order('id', { ascending: true });

          if (!fallbackError && mounted && fallbackData) {
            setProductosDB(
              fallbackData.map((a: any) => ({
                ...a,
                precio: a.precio_venta
              }))
            );
          }
        } else if (mounted && data) {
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

  useEffect(() => {
    let mounted = true;
    const cargarMenuSemanal = async () => {
      try {
        const { data, error } = await supabase
          .from('menu_diario_semanal')
          .select('id, dia_semana, orden, primeros, segundos, postres, activo')
          .order('orden', { ascending: true });

        if (!error && mounted) {
          const existentes = data || [];
          const normalizados: MenuDiarioSemanal[] = DIAS_SEMANA_LABORABLES.map((def) => {
            const found = existentes.find(
              (row: any) =>
                String(row.dia_semana || '').trim().toLowerCase() === def.dia_semana.toLowerCase() ||
                Number(row.orden) === def.orden
            );
            if (found) {
              return {
                id: found.id,
                dia_semana: def.dia_semana,
                orden: Number(found.orden || def.orden),
                primeros: normalizarListaPlatos(found.primeros),
                segundos: normalizarListaPlatos(found.segundos),
                postres: normalizarListaPlatos(found.postres),
                activo: found.activo !== false
              };
            }
            return {
              dia_semana: def.dia_semana,
              orden: def.orden,
              primeros: [],
              segundos: [],
              postres: [],
              activo: true
            };
          });
          setMenusSemanales(normalizados);
        }
      } catch (err) {
        console.error('Error cargando menú diario semanal en #bar:', err);
      } finally {
        if (mounted) setLoadingMenuSemanal(false);
      }
    };

    cargarMenuSemanal();

    const channelMenu = supabase
      .channel('public-bar-menu-semanal')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_diario_semanal' },
        () => {
          cargarMenuSemanal();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channelMenu);
    };
  }, []);

  const diasMenuActivos = useMemo(() => {
    return DIAS_SEMANA_LABORABLES.filter((d) => {
      const found = menusSemanales.find(
        (m) => m.dia_semana.toLowerCase() === d.dia_semana.toLowerCase()
      );
      return found ? found.activo !== false : true;
    });
  }, [menusSemanales]);

  useEffect(() => {
    if (loadingMenuSemanal || diasMenuActivos.length === 0) return;
    const sigueActivo = diasMenuActivos.some(
      (d) => d.dia_semana.toLowerCase() === diaMenuActivo.toLowerCase()
    );
    if (!sigueActivo) {
      setDiaMenuActivo(diasMenuActivos[0].dia_semana);
    }
  }, [loadingMenuSemanal, diasMenuActivos, diaMenuActivo]);

  const menuDiaSeleccionadoObj = useMemo(() => {
    return (
      menusSemanales.find((d) => d.dia_semana.toLowerCase() === diaMenuActivo.toLowerCase()) || {
        dia_semana: diaMenuActivo,
        orden: 1,
        primeros: [],
        segundos: [],
        postres: [],
        activo: true
      }
    );
  }, [menusSemanales, diaMenuActivo]);

  const tienePlatosMenuDia =
    menuDiaSeleccionadoObj.activo !== false &&
    (menuDiaSeleccionadoObj.primeros.length > 0 ||
      menuDiaSeleccionadoObj.segundos.length > 0 ||
      menuDiaSeleccionadoObj.postres.length > 0);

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
      {/* FRANJA COMPACTA DE REDES SOCIALES, RESEÑAS Y UBICACIÓN */}
      <section
        aria-label="Redes sociales, reseñas y ubicación de Café Bar Nexus"
        className="border-b border-white/10 bg-[#0d121c]/90 backdrop-blur-md"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-[11px] font-black uppercase tracking-widest text-amber-400/90 hidden md:inline">
            Café Bar Nexus · Conecta y encuéntranos
          </span>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <a
              href="https://www.facebook.com/cafebarnexus"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en Facebook (se abre en una pestaña nueva)"
              className="min-h-[40px] rounded-xl border border-white/10 bg-[#121824] hover:bg-[#182235] hover:border-sky-400/50 px-3 py-1.5 inline-flex items-center gap-2 text-xs font-bold text-slate-100 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current text-sky-400 shrink-0" aria-hidden="true">
                <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.5v3h2.6v8h3.4z" />
              </svg>
              <span>Facebook</span>
            </a>

            <a
              href="https://www.instagram.com/cafebarnexus/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en Instagram (se abre en una pestaña nueva)"
              className="min-h-[40px] rounded-xl border border-white/10 bg-[#121824] hover:bg-[#1f1628] hover:border-pink-400/50 px-3 py-1.5 inline-flex items-center gap-2 text-xs font-bold text-slate-100 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current text-pink-400 shrink-0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
              <span>Instagram</span>
            </a>

            <a
              href="https://www.tiktok.com/@cafebar.nexus"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Seguir a Café Bar Nexus en TikTok (se abre en una pestaña nueva)"
              className="min-h-[40px] rounded-xl border border-white/10 bg-[#121824] hover:bg-[#171d29] hover:border-cyan-400/50 px-3 py-1.5 inline-flex items-center gap-2 text-xs font-bold text-slate-100 transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current text-cyan-300 shrink-0" aria-hidden="true">
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.78 1.53V6.78a4.85 4.85 0 0 1-1.02-.09z" />
              </svg>
              <span>TikTok</span>
            </a>

            <a
              href="https://g.page/r/CaTurAcDeDB1EBM/review"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Dejar una reseña en Google sobre Café Bar Nexus (se abre en una pestaña nueva)"
              className="min-h-[40px] rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 hover:border-amber-400/60 px-3 py-1.5 inline-flex items-center gap-2 text-xs font-bold text-amber-200 transition-colors"
            >
              <Star className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Reseña en Google</span>
              <ExternalLink className="h-3 w-3 text-amber-300/70 shrink-0" aria-hidden="true" />
            </a>

            <a
              href="https://www.google.com/maps/place/?q=place_id:ChIJdxO3sb_fbQ0RpO6sBwN4MHU"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Cómo llegar a Café Bar Nexus en Google Maps (se abre en una pestaña nueva)"
              className="min-h-[40px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 hover:border-emerald-400/60 px-3 py-1.5 inline-flex items-center gap-2 text-xs font-bold text-emerald-200 transition-colors"
            >
              <MapPin className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Cómo llegar</span>
              <ExternalLink className="h-3 w-3 text-emerald-300/70 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* CABECERA COMPACTA DE ACCESO DIRECTO QR */}
      <section className="relative overflow-hidden py-14 sm:py-20 border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src="/images/barra.jpg"
            alt="Barra interior de Café Bar Nexus en Av. de Chinales 45"
            className="w-full h-full object-cover object-center opacity-70 brightness-90 contrast-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17]/70 to-[#0b0f17]/40" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.16),_transparent_55%)]" />
        </div>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-[#181410]/85 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-amber-200 mb-5 shadow-[0_0_20px_rgba(245,158,11,0.18)]">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Lunes a Viernes de 8:00 a 17:00 · Av. de Chinales 45, 14007 Córdoba</span>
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

      {/* BANNER EDITORIAL: COMIDAS DE EMPRESA Y GRUPOS (visible hasta 31/12/2026 Europe/Madrid) */}
      {esCampanaNavidadActiva() && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
        <div className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#1a1316] via-[#141925] to-[#121824] px-6 py-5 sm:px-8 sm:py-6 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]">
          <img
            src="/images/barra.jpg"
            alt="Barra y salón de Café Bar Nexus"
            loading="lazy"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-20"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1a1316]/90 via-[#141925]/80 to-[#121824]/90" />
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
                Menús especiales de 29,00 € y 32,00 € por persona · Salón hasta 50 plazas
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
      )}

      {/* BLOQUE DESTACADO: MENÚ DEL DÍA (CONECTADO AL BACKOFFICE) + TARJETA DE SELLOS + GALERÍA */}
      <section id="menu-del-dia" className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        <div className="rounded-3xl border border-amber-400/35 bg-[#121824]/95 backdrop-blur-md p-5 sm:p-8 shadow-2xl shadow-black/35 ring-1 ring-inset ring-white/[0.04] space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300 mb-2">
                <Soup className="h-3.5 w-3.5 text-amber-400" />
                <span>Cocina Casera Lunes a Viernes</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-white tracking-tight">
                Menú del Día — <span className="text-amber-400">12,00 €</span>
                {medioMenuInfo && (
                  <>
                    {' '}
                    <span className="text-sm sm:text-base font-bold text-slate-300">
                      (Medio menú {medioMenuInfo.precio !== undefined ? formatearPrecioEuro(medioMenuInfo.precio) : medioMenuInfo.precioTexto || '8,00 €'})
                    </span>
                  </>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {menuDiaInfo?.descripcion || '1º + 2º + pan + postre o café + bebida · Para tomar en local o recoger.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setModalReservaAbierto(true)}
                className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105 transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Reservar Menú</span>
              </button>
              <button
                type="button"
                onClick={() => setModalMenuDiaAbierto(true)}
                className="rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 px-4 py-2.5 text-xs font-bold text-amber-200 transition-colors cursor-pointer"
              >
                Ver en pantalla completa
              </button>
            </div>
          </div>

          {/* PROMOCIÓN TARJETA DE SELLOS (10.º MENÚ GRATIS) + PIZARRA */}
          <div className="grid gap-4 md:grid-cols-[1.35fr_0.65fr] items-stretch">
            <div className="rounded-2xl border border-white/10 bg-[#0d121c]/90 p-4 sm:p-5 flex flex-col justify-between gap-4">
              {/* Selector de días L-V */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Menú de esta semana
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {diasMenuActivos.map((d) => (
                    <button
                      key={d.dia_semana}
                      type="button"
                      onClick={() => setDiaMenuActivo(d.dia_semana)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                        diaMenuActivo.toLowerCase() === d.dia_semana.toLowerCase()
                          ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {d.dia_semana}
                    </button>
                  ))}
                </div>
              </div>

              {loadingMenuSemanal ? (
                <div className="py-6 text-xs text-slate-400 flex items-center gap-2">
                  <Soup className="h-4 w-4 animate-pulse text-amber-400" />
                  <span>Cargando menú del día actualizado desde cocina...</span>
                </div>
              ) : diasMenuActivos.length === 0 || menuDiaSeleccionadoObj.activo === false ? (
                <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    <strong className="block text-slate-100 mb-0.5">
                      Menú del día cerrado esta semana
                    </strong>
                    <span>
                      No hay días activos configurados para el menú diario en este momento. Consulta nuestra carta o pregúntanos por WhatsApp.
                    </span>
                  </div>
                  <a
                    href="https://wa.me/34624262059?text=Hola%2C%20%C2%BFten%C3%A9is%20men%C3%BA%20del%20d%C3%ADa%20disponible%20hoy%3F"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3.5 py-2 text-xs font-bold text-emerald-200 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Consultar</span>
                  </a>
                </div>
              ) : !tienePlatosMenuDia ? (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-amber-100 leading-relaxed">
                    <strong className="block text-amber-300 mb-0.5">
                      Menú de {diaMenuActivo} en preparación
                    </strong>
                    <span>
                      Aún no se han publicado los platos de {diaMenuActivo.toLowerCase()} en el panel. Puedes consultarlos en barra o preguntarnos por WhatsApp.
                    </span>
                  </div>
                  <a
                    href="https://wa.me/34624262059?text=Hola%2C%20%C2%BFme%20pod%C3%A9is%20decir%20el%20men%C3%BA%20del%20d%C3%ADa%20de%20hoy%3F"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3.5 py-2 text-xs font-bold text-emerald-200 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Consultar hoy</span>
                  </a>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-amber-400 mb-2">
                      Primeros Platos
                    </h3>
                    {menuDiaSeleccionadoObj.primeros.length > 0 ? (
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                        {menuDiaSeleccionadoObj.primeros.map((plato, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-amber-400 font-bold">•</span>
                            <span>{plato}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500 italic">Por confirmar</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-orange-400 mb-2">
                      Segundos Platos
                    </h3>
                    {menuDiaSeleccionadoObj.segundos.length > 0 ? (
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                        {menuDiaSeleccionadoObj.segundos.map((plato, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-orange-400 font-bold">•</span>
                            <span>{plato}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500 italic">Por confirmar</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-emerald-400 mb-2">
                      Postres Caseros
                    </h3>
                    {menuDiaSeleccionadoObj.postres.length > 0 ? (
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                        {menuDiaSeleccionadoObj.postres.map((plato, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="text-emerald-400 font-bold">•</span>
                            <span>{plato}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500 italic">Postre del día o café</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* TARJETA DE SELLOS + PIZARRA 12€ */}
            <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-[#151b28] to-[#0e131d] p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3">
                <img
                  src="/images/pizarra-menu-12.jpg"
                  alt="Pizarra Menú del Día 12 € en Café Bar Nexus"
                  loading="lazy"
                  className="w-20 h-24 rounded-xl object-cover border border-amber-400/40 shadow-md shrink-0"
                />
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                    <Gift className="h-3 w-3" />
                    <span>Tarjeta de Sellos</span>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-black text-white leading-tight">
                    ¡Tu 10.º menú del día es GRATIS!
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Pide tu tarjeta de fidelidad en barra. Sella cada menú de 12 € y disfruta el décimo por cuenta de la casa.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-amber-300">
                <span>Válido de lunes a viernes</span>
                <span>10 sellos = 1 menú gratis</span>
              </div>
            </div>
          </div>

          {/* CARRUSEL / GALERÍA DE PLATOS REALES DEL MENÚ DEL DÍA */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                Así son nuestros platos del menú del día (12 €)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Foto anterior del menú"
                  onClick={() =>
                    setFotoCarruselIdx((prev) => (prev - 1 + fotosMenuDelDia.length) % fotosMenuDelDia.length)
                  }
                  className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Siguiente foto del menú"
                  onClick={() =>
                    setFotoCarruselIdx((prev) => (prev + 1) % fotosMenuDelDia.length)
                  }
                  className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-200 cursor-pointer transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-[1.2fr_1.8fr] items-center">
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950 aspect-[16/10]">
                <img
                  src={fotosMenuDelDia[fotoCarruselIdx].src}
                  alt={fotosMenuDelDia[fotoCarruselIdx].label}
                  loading="lazy"
                  className="h-full w-full object-cover object-center transition-all duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    {fotosMenuDelDia[fotoCarruselIdx].label}
                  </span>
                  <span className="text-[11px] font-black text-amber-300 bg-black/50 px-2 py-0.5 rounded-full">
                    {fotoCarruselIdx + 1} / {fotosMenuDelDia.length}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {fotosMenuDelDia.map((foto, idx) => (
                  <button
                    key={foto.src}
                    type="button"
                    onClick={() => setFotoCarruselIdx(idx)}
                    aria-label={`Ver ${foto.label}`}
                    className={`relative overflow-hidden rounded-xl border aspect-square cursor-pointer transition-all ${
                      idx === fotoCarruselIdx
                        ? 'border-amber-400 ring-2 ring-amber-400/40 scale-[1.03]'
                        : 'border-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={foto.src}
                      alt={foto.label}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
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
                    {fam.id === 'desayunos' ? (
                      <img
                        src="/images/cafe.jpg"
                        alt="Desayunos y cafés en Café Bar Nexus"
                        loading="lazy"
                        className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-cover border border-amber-400/40 shadow-md shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                        {renderIconoFamilia(fam.id)}
                      </div>
                    )}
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
