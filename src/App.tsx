// src/App.tsx
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { 
  Coffee, 
  Clock, 
  MapPin, 
  ArrowRight, 
  FileText, 
  Shield, 
  Lock, 
  X, 
  Gamepad2,
  Phone,
  ArrowLeft,
  KeyRound,
  TrendingUp,
  ChefHat,
  CalendarDays,
  QrCode,
  Utensils,
  CheckCircle2,
  WifiOff,
  MessageCircle,
  ExternalLink,
  Users
} from 'lucide-react';
import { supabase } from './supabase';
import { redondearMoneda } from './fiscalService';
import { emitirDocumentoFiscalConRespaldo, esErrorSesionOPermisos, tieneCredencialesEmisionFiscal } from './fiscalRpcClient';
import { descontarStockVenta } from './stockService';
import { formatearErrorSupabase } from './concurrencyHelpers';
const StaffPortal = lazy(() => import('./StaffPortal'));
const EscapeRooms = lazy(() => import('./EscapeRooms'));
const EscapeLabExternalPanel = lazy(() => import('./EscapeLabExternalPanel'));
const LoyverseDashboard = lazy(() => import('./LoyverseDashboard'));
const KitchenDisplay = lazy(() => import('./KitchenDisplay'));
const BarDisplay = lazy(() => import('./BarDisplay'));
const TableQrGenerator = lazy(() => import('./TableQrGenerator'));
const TableOrder = lazy(() => import('./TableOrder'));
const TableWaiter = lazy(() => import('./TableWaiter'));
const GuisosPublicView = lazy(() => import('./GuisosPublicView'));
const CartaBarPublicView = lazy(() => import('./CartaBarPublicView'));
const FidelidadPublicView = lazy(() => import('./FidelidadPublicView'));
import PrivacidadModal from './PrivacidadModal';
import LegalView from './LegalView';
import NotFoundView from './NotFoundView';
import seoConfig from './seoRoutes.json';
import { esCampanaNavidadActiva } from './ComidasNavidadSection';
import EventosSection from './EventosSection';

export default function App() {
  const [currentView, setCurrentView] = useState<'home' | 'bar' | 'guisos' | 'eventos' | 'aviso-legal' | 'privacidad' | 'cookies' | 'not-found'>('home');
  const [abrirAlergenosEnBar, setAbrirAlergenosEnBar] = useState(false);
  const [irANavidadEnBar, setIrANavidadEnBar] = useState(false);
  const [subdomainRoute, setSubdomainRoute] = useState<'main' | 'staff' | 'escape' | 'escape-panel' | 'ventas' | 'cocina' | 'barra' | 'qr-generator' | 'mesa' | 'waiter' | 'fidelidad'>('main');
  const [fidelidadToken, setFidelidadToken] = useState<string>('');
  const [backofficeTab, setBackofficeTab] = useState<'resumen' | 'tickets' | 'articulos' | 'inventario' | 'guisos' | 'mesas' | 'navidad' | 'eventos' | 'escape' | 'fidelidad' | 'proyectos' | 'empleados' | 'configuracion' | 'gastos'>('resumen');
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [privacidadOpen, setPrivacidadOpen] = useState(false);

  const [adminDesbloqueado, setAdminDesbloqueado] = useState(false);
  const [modalAdminOpen, setModalAdminOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  
  // Estado para controlar el submenú de Cafetería en el Dock
  const [showCafeteriaMenu, setShowCafeteriaMenu] = useState(false);
  const [toastOfflineSync, setToastOfflineSync] = useState<string | null>(null);
  const [toastOfflineError, setToastOfflineError] = useState<string | null>(null);
  const [toastOfflineRequiereLogin, setToastOfflineRequiereLogin] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [colaOfflinePendientes, setColaOfflinePendientes] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('pedidos_offline');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const abrirPrivacidad = () => setPrivacidadOpen(true);
    window.addEventListener('abrir-politica-privacidad', abrirPrivacidad);
    return () => window.removeEventListener('abrir-politica-privacidad', abrirPrivacidad);
  }, []);

  useEffect(() => {
    let sincronizando = false;
    let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

    const actualizarContadorCola = () => {
      try {
        const raw = localStorage.getItem('pedidos_offline');
        const parsed = raw ? JSON.parse(raw) : [];
        setColaOfflinePendientes(Array.isArray(parsed) ? parsed.length : 0);
      } catch {
        setColaOfflinePendientes(0);
      }
    };

    const descontarStockPedidoOffline = async (itemsPedido: any[]) => {
      try {
        const res = await descontarStockVenta(itemsPedido || [], {
          usuario: 'Sync Offline',
          origen: 'Cola Offline'
        });
        if (!res.ok) {
          console.error('Errores al descontar stock de pedido offline:', res.errores);
        }
      } catch (stockErr) {
        console.error('Error al descontar stock de pedido offline:', stockErr);
      }
    };

    const sincronizarPedidosOffline = async () => {
      if (sincronizando || !navigator.onLine) return;

      const raw = localStorage.getItem('pedidos_offline');
      if (!raw) {
        setColaOfflinePendientes(0);
        return;
      }

      let cola: any[] = [];
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cola = parsed;
      } catch (e) {
        console.error('Error al leer pedidos_offline de localStorage:', e);
        return;
      }

      if (cola.length === 0) {
        setColaOfflinePendientes(0);
        return;
      }

      sincronizando = true;
      const pendientesRestantes = [...cola];
      let sincronizadosExito = 0;
      let ultimoErrorSync: string | null = null;
      let requiereLoginTpv = false;

      try {
        for (const pedido of cola) {
          try {
            if (pedido.tipo_operacion === 'comanda') {
              // Sincronización de comanda enviada a Cocina/Barra (enviarPedido / enviarPedidoCamarero)
              const comandasInserts = Array.isArray(pedido.comandas_inserts) ? pedido.comandas_inserts : [];
              if (comandasInserts.length > 0) {
                for (const cmdPayload of comandasInserts) {
                  const itemsMarcados = Array.isArray(cmdPayload.items)
                    ? cmdPayload.items.map((it: any) => ({ ...it, stock_descontado: true }))
                    : [];
                  const { error: insertCmdErr } = await supabase
                    .from('comandas_cocina')
                    .insert([{ ...cmdPayload, items: itemsMarcados }]);
                  if (insertCmdErr) throw insertCmdErr;
                }
              } else if (Array.isArray(pedido.items) && pedido.items.length > 0) {
                const { error: insertCmdErr } = await supabase.from('comandas_cocina').insert([
                  {
                    ticket_number: pedido.ticket_number || Math.floor(1000 + Math.random() * 9000).toString(),
                    mesa: pedido.mesa || 'BARRA',
                    tipo_destino: pedido.destino || 'barra',
                    estado: 'pendiente',
                    pagado: false,
                    camarero_nombre: pedido.vendedor || 'Camarero',
                    items: pedido.items.map((it: any) => ({ ...it, stock_descontado: true }))
                  }
                ]);
                if (insertCmdErr) throw insertCmdErr;
              }

              if (pedido.descontar_stock !== false) {
                await descontarStockPedidoOffline(pedido.items || []);
              }
            } else {
              // Verificar silenciosamente si hay sesión Supabase o PIN de turno antes de emitir documento fiscal
              const puedeEmitir = await tieneCredencialesEmisionFiscal();
              if (!puedeEmitir) {
                continue;
              }

              // Sincronización de comanda rápida / cobro de mesa / cobro parcial
              if (Array.isArray(pedido.comandas_inserts) && pedido.comandas_inserts.length > 0) {
                for (const cmdPayload of pedido.comandas_inserts) {
                  await supabase.from('comandas_cocina').insert([cmdPayload]);
                }
              }

              const totalFinal = redondearMoneda(Number(pedido?.totales?.totalFinal ?? 0));
              const subtotalBruto = redondearMoneda(Number(pedido?.totales?.subtotalBruto ?? totalFinal));
              const dtoGeneralPorc = Number(pedido?.totales?.dtoGeneralPorc ?? 0);
              const descuentoTotalImporte = redondearMoneda(Number(pedido?.totales?.descuentoTotalImporte ?? 0));
              const metodo = pedido?.metodo === 'efectivo' ? 'efectivo' : 'tarjeta';

              const { data: docEmitido, error: rpcError } = await emitirDocumentoFiscalConRespaldo(
                {
                  p_serie: 'T',
                  p_tipo_documento: 'SIMPLIFICADA',
                  p_mesa: pedido.mesa || 'BARRA',
                  p_vendedor: pedido.vendedor || 'Camarero',
                  p_metodo_pago: metodo,
                  p_importe_efectivo: metodo === 'efectivo' ? totalFinal : 0,
                  p_importe_tarjeta: metodo !== 'efectivo' ? totalFinal : 0,
                  p_subtotal_bruto: subtotalBruto,
                  p_descuento_general_porc: dtoGeneralPorc,
                  p_descuento_total_imp: descuentoTotalImporte,
                  p_autorizado_por: pedido.autorizado_por || null,
                  p_tipo_iva: Number(pedido.tipo_iva ?? 10),
                  p_total_final: totalFinal,
                  p_lineas: pedido.lineas || []
                },
                {
                  idempotencyKey: pedido.id_cola ? `cola:${pedido.id_cola}` : undefined,
                  staffId: pedido.empleado_id || undefined
                }
              );

              if (rpcError) throw rpcError;

              if (pedido.mesa && pedido.tipo_operacion !== 'cobro_parcial') {
                await supabase
                  .from('comandas_cocina')
                  .update({
                    pagado: true,
                    metodo_pago: metodo,
                    camarero_nombre: pedido.vendedor || 'Camarero',
                    total_ticket: totalFinal,
                    factura_fiscal_id: docEmitido?.id,
                    numero_factura_legal: docEmitido?.numero_completo,
                    descuento_aplicado: descuentoTotalImporte
                  })
                  .ilike('mesa', pedido.mesa)
                  .eq('pagado', false);
              }

              // Actualizar caja_diaria activa o correspondiente al turno del pedido
              const { data: cajaDestino } = pedido.caja_id
                ? await supabase.from('caja_diaria').select('*').eq('id', pedido.caja_id).maybeSingle()
                : await supabase.from('caja_diaria').select('*').eq('estado', 'abierta').order('id', { ascending: false }).limit(1).maybeSingle();

              if (cajaDestino) {
                const nuevoEfectivo = redondearMoneda(Number(cajaDestino.total_efectivo || 0) + (metodo === 'efectivo' ? totalFinal : 0));
                const nuevaTarjeta = redondearMoneda(Number(cajaDestino.total_tarjeta || 0) + (metodo === 'tarjeta' ? totalFinal : 0));
                await supabase
                  .from('caja_diaria')
                  .update({
                    total_efectivo: nuevoEfectivo,
                    total_tarjeta: nuevaTarjeta
                  })
                  .eq('id', cajaDestino.id);
              }

              // Descontar inventario e ingredientes en Supabase
              await descontarStockPedidoOffline(pedido.items || []);
            }

            // Eliminar este pedido sincronizado con éxito de la cola en localStorage
            const idx = pendientesRestantes.findIndex(
              (p) => (p.id_cola && p.id_cola === pedido.id_cola) || p === pedido
            );
            if (idx !== -1) {
              pendientesRestantes.splice(idx, 1);
            }
            if (pendientesRestantes.length === 0) {
              localStorage.removeItem('pedidos_offline');
            } else {
              localStorage.setItem('pedidos_offline', JSON.stringify(pendientesRestantes));
            }
            actualizarContadorCola();
            window.dispatchEvent(new CustomEvent('pedidos-offline-actualizados'));

            sincronizadosExito++;
          } catch (errPedido: any) {
            console.error('❌ Error sincronizando un pedido offline con Supabase:', errPedido);
            ultimoErrorSync = formatearErrorSupabase(errPedido);
            if (esErrorSesionOPermisos(errPedido)) {
              requiereLoginTpv = true;
            }
          }
        }

        if (ultimoErrorSync) {
          setToastOfflineRequiereLogin(requiereLoginTpv);
          setToastOfflineError(`❌ Error sincronizando cola offline: ${ultimoErrorSync}`);
          if (requiereLoginTpv) {
            window.dispatchEvent(
              new CustomEvent('tpv-error-sesion-offline', {
                detail: { mensaje: ultimoErrorSync }
              })
            );
          }
          if (toastTimeoutId) clearTimeout(toastTimeoutId);
          toastTimeoutId = setTimeout(() => {
            setToastOfflineError(null);
            setToastOfflineRequiereLogin(false);
          }, 9000);
        } else {
          setToastOfflineError(null);
          setToastOfflineRequiereLogin(false);
        }

        if (sincronizadosExito > 0) {
          const msgExito = `✅ Sincronización completada: ${sincronizadosExito} pedidos offline sincronizados`;
          setToastOfflineSync(msgExito);
          window.dispatchEvent(
            new CustomEvent('pedidos-offline-sincronizados', {
              detail: { cantidad: sincronizadosExito, mensaje: msgExito }
            })
          );
          if (toastTimeoutId) clearTimeout(toastTimeoutId);
          toastTimeoutId = setTimeout(() => {
            setToastOfflineSync(null);
          }, 5500);
        }
      } finally {
        sincronizando = false;
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      sincronizarPedidosOffline();
    };

    const handleOffline = () => {
      setIsOnline(false);
      actualizarContadorCola();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        sincronizarPedidosOffline();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pedidos-offline-actualizados', actualizarContadorCola);
    window.addEventListener('storage', actualizarContadorCola);
    window.addEventListener('forzar-sincronizacion-offline', sincronizarPedidosOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const retryIntervalId = window.setInterval(() => {
      if (navigator.onLine && localStorage.getItem('pedidos_offline')) {
        sincronizarPedidosOffline();
      }
    }, 30000);

    if (navigator.onLine) {
      sincronizarPedidosOffline();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pedidos-offline-actualizados', actualizarContadorCola);
      window.removeEventListener('storage', actualizarContadorCola);
      window.removeEventListener('forzar-sincronizacion-offline', sincronizarPedidosOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(retryIntervalId);
      if (toastTimeoutId) clearTimeout(toastTimeoutId);
    };
  }, []);

  useEffect(() => {
    const handleRouting = () => {
      const hostname = window.location.hostname.toLowerCase();
      const pathname = window.location.pathname;
      const hashRaw = window.location.hash;
      const hash = hashRaw.toLowerCase();

      const matchPathFidelidad = pathname.match(/^\/fidelidad\/([^/?#]+)/i);
      const matchHashFidelidad = hashRaw.match(/^#\/?fidelidad\/([^/?#]+)/i);
      if (matchPathFidelidad?.[1]) {
        setFidelidadToken(decodeURIComponent(matchPathFidelidad[1]));
        setSubdomainRoute('fidelidad');
        return;
      }
      if (matchHashFidelidad?.[1]) {
        setFidelidadToken(decodeURIComponent(matchHashFidelidad[1]));
        setSubdomainRoute('fidelidad');
        return;
      }

      if (hostname.startsWith('equipo.')) {
        setSubdomainRoute('staff');
        return;
      } else if (hostname.startsWith('escape.')) {
        setSubdomainRoute('escape');
        return;
      } else if (hostname.startsWith('ventas.') || hostname.startsWith('tpv.') || hostname.startsWith('backoffice.')) {
        setSubdomainRoute('ventas');
        return;
      } else if (hostname.startsWith('cocina.')) {
        setSubdomainRoute('cocina');
        return;
      } else if (hostname.startsWith('barra.')) {
        setSubdomainRoute('barra');
        return;
      } else if (
        hash.startsWith('#/mesa/') ||
        hash.startsWith('#mesa/') ||
        hash.startsWith('#/terraza/') ||
        hash.startsWith('#terraza/') ||
        hash.startsWith('#/terraza-fumadores/') ||
        hash.startsWith('#terraza-fumadores/') ||
        hash.startsWith('#/terraza-no-fumadores/') ||
        hash.startsWith('#terraza-no-fumadores/')
      ) {
        setSubdomainRoute('mesa');
        return;
      } else {
        setSubdomainRoute('main');
      }

      const [hashBase, hashQuery] = hash.split('?');
      const hashParams = new URLSearchParams(hashQuery || '');
      const searchParams = new URLSearchParams(window.location.search);
      const quiereAlergenos =
        hashParams.get('tab') === 'alergenos' ||
        hashParams.get('alergenos') === '1' ||
        searchParams.get('tab') === 'alergenos' ||
        searchParams.get('alergenos') === '1';

      const normalizedPath = (pathname.toLowerCase().replace(/\/+$/, '') || '/');

      if (
        hashBase === '#bar' ||
        hashBase === '#/bar' ||
        hashBase === '#redes' ||
        normalizedPath === '/bar' ||
        searchParams.has('bar')
      ) {
        if (window.location.pathname !== '/menu-del-dia' || window.location.hash) {
          window.history.replaceState({}, '', `/menu-del-dia${window.location.search}`);
        }
        setAbrirAlergenosEnBar(quiereAlergenos);
        setIrANavidadEnBar(hashParams.get('tab') === 'navidad' || searchParams.get('tab') === 'navidad');
        setCurrentView('bar');
        window.scrollTo(0, 0);
      } else if (hashBase === '#navidad' || hashBase === '#/navidad' || hashBase === '#comidas-navidad' || hashBase === '#comidas-empresa') {
        setAbrirAlergenosEnBar(false);
        setIrANavidadEnBar(esCampanaNavidadActiva());
        setCurrentView('bar');
      } else if (hashBase === '#guisos' || hashBase === '#/guisos') {
        window.history.replaceState({}, '', `/guisos${window.location.search}`);
        setAbrirAlergenosEnBar(false);
        setIrANavidadEnBar(false);
        setCurrentView('guisos');
        window.scrollTo(0, 0);
      } else if (hashBase === '#privacidad' || hashBase === '#/privacidad') {
        window.history.replaceState({}, '', '/privacidad');
        setPrivacidadOpen(false);
        setCurrentView('privacidad');
        window.scrollTo(0, 0);
      } else if (hashBase === '#aviso-legal' || hashBase === '#/aviso-legal') {
        window.history.replaceState({}, '', '/aviso-legal');
        setPrivacidadOpen(false);
        setCurrentView('aviso-legal');
        window.scrollTo(0, 0);
      } else if (hash === '#staff' || hash === '#equipo') {
        setSubdomainRoute('staff');
      } else if (hash === '#escape' || hash === '#escaperooms') {
        setSubdomainRoute('escape');
      } else if (hash === '#escape-panel' || hash === '#/escape-panel') {
        setSubdomainRoute('escape-panel');
      } else if (hash === '#backoffice-guisos' || hash === '#/backoffice-guisos') {
        setBackofficeTab('guisos');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#mesas' || hash === '#/mesas' || hash === '#reservas' || hash === '#backoffice-mesas') {
        setBackofficeTab('mesas');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#backoffice-navidad' || hash === '#/backoffice-navidad') {
        setBackofficeTab('navidad');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#backoffice-eventos' || hash === '#/backoffice-eventos') {
        setBackofficeTab('eventos');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#backoffice-escape' || hash === '#/backoffice-escape' || hash === '#escape-lab') {
        setBackofficeTab('escape');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#backoffice-fidelidad' || hash === '#/backoffice-fidelidad' || hash === '#fidelidad') {
        setBackofficeTab('fidelidad');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#proyectos' || hash === '#/proyectos' || hash === '#backoffice-proyectos' || hash === '#/backoffice-proyectos') {
        setBackofficeTab('proyectos');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#gastos' || hash === '#/gastos' || hash === '#backoffice-gastos' || hash === '#ingresos-gastos') {
        setBackofficeTab('gastos');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#empleados' || hash === '#/empleados' || hash === '#backoffice-empleados') {
        setBackofficeTab('empleados');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#tickets' || hash === '#/tickets' || hash === '#facturas') {
        setBackofficeTab('tickets');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#backoffice' || hash === '#/backoffice' || hash === '#ventas' || hash === '#tpv') {
        setBackofficeTab('resumen');
        setSubdomainRoute('ventas');
        setShowCafeteriaMenu(true);
      } else if (hash === '#cocina' || hash === '#/cocina') {
        setSubdomainRoute('cocina');
      } else if (hash === '#barra' || hash === '#/barra') {
        setSubdomainRoute('barra');
      } else if (hash === '#qr' || hash === '#/qr') {
        setSubdomainRoute('qr-generator');
      } else if (hash === '#camarero' || hash === '#/camarero' || hash === '#waiter') {
        setSubdomainRoute('waiter');
      } else if (hashBase === '#eventos' || hashBase === '#/eventos') {
        window.history.replaceState({}, '', `/eventos${window.location.search}`);
        setCurrentView('eventos');
        window.setTimeout(() => {
          document.getElementById('eventos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      } else if (normalizedPath === '/menu-del-dia') {
        setAbrirAlergenosEnBar(quiereAlergenos);
        setIrANavidadEnBar(searchParams.get('tab') === 'navidad');
        setCurrentView('bar');
        window.scrollTo(0, 0);
      } else if (normalizedPath === '/guisos') {
        setAbrirAlergenosEnBar(false);
        setIrANavidadEnBar(false);
        setCurrentView('guisos');
        window.scrollTo(0, 0);
      } else if (normalizedPath === '/eventos') {
        setCurrentView('eventos');
        window.setTimeout(() => {
          document.getElementById('eventos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      } else if (normalizedPath === '/aviso-legal') {
        setCurrentView('aviso-legal');
        window.scrollTo(0, 0);
      } else if (normalizedPath === '/privacidad') {
        setCurrentView('privacidad');
        window.scrollTo(0, 0);
      } else if (normalizedPath === '/cookies') {
        setCurrentView('cookies');
        window.scrollTo(0, 0);
      } else if (normalizedPath === '/') {
        setCurrentView('home');
      } else {
        setCurrentView('not-found');
        window.scrollTo(0, 0);
      }
    };

    handleRouting();
    window.addEventListener('hashchange', handleRouting);
    window.addEventListener('popstate', handleRouting);
    return () => {
      window.removeEventListener('hashchange', handleRouting);
      window.removeEventListener('popstate', handleRouting);
    };
  }, []);

  useEffect(() => {
    const debeNoIndexar = subdomainRoute !== 'main' || currentView === 'not-found';
    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = debeNoIndexar ? 'noindex, nofollow' : 'index, follow';

    if (debeNoIndexar) return;

    const routeSeo = seoConfig.routes.find((r) => r.view === currentView) || seoConfig.routes[0];
    if (!routeSeo) return;

    document.title = routeSeo.title;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let tag = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    upsertMeta('name', 'description', routeSeo.description);
    upsertMeta('property', 'og:title', routeSeo.title);
    upsertMeta('property', 'og:description', routeSeo.description);
    upsertMeta('property', 'og:url', routeSeo.canonical);
    upsertMeta('property', 'og:image', routeSeo.ogImage || seoConfig.defaultOgImage);

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = routeSeo.canonical;

    const existingEventLd = document.getElementById('jsonld-event');
    if (currentView === 'eventos') {
      const eventJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Event',
        name: '¡PLAN DE JUEGO! — Café Bar Nexus',
        description:
          'Torneos de cartas, tardes de juegos de mesa y eventos especiales en Café Bar Nexus, Polígono Chinales, Córdoba.',
        startDate: '2027-01-10T12:00:00+01:00',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        image: ['https://www.nexusgamingcenter.es/images/Plan-de-juego-10-enero-historia.jpg'],
        location: {
          '@type': 'Place',
          name: 'Café Bar Nexus',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Av. de Chinales 45',
            addressLocality: 'Córdoba',
            postalCode: '14007',
            addressRegion: 'Córdoba',
            addressCountry: 'ES',
          },
        },
        organizer: {
          '@type': 'Organization',
          name: 'Café Bar Nexus · Nexus Córdoba SL',
          url: 'https://www.nexusgamingcenter.es/',
        },
      };
      const script = existingEventLd || document.createElement('script');
      script.id = 'jsonld-event';
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(eventJsonLd);
      if (!existingEventLd) {
        document.head.appendChild(script);
      }
    } else if (existingEventLd) {
      existingEventLd.remove();
    }
  }, [subdomainRoute, currentView]);

  const navigateToPath = (
    path: '/' | '/menu-del-dia' | '/guisos' | '/eventos' | '/aviso-legal' | '/privacidad' | '/cookies'
  ) => {
    if (window.location.pathname !== path || window.location.hash) {
      window.history.pushState({}, '', path);
    }
    if (path === '/menu-del-dia') {
      setAbrirAlergenosEnBar(false);
      setCurrentView('bar');
      window.scrollTo(0, 0);
    } else if (path === '/guisos') {
      setAbrirAlergenosEnBar(false);
      setIrANavidadEnBar(false);
      setCurrentView('guisos');
      window.scrollTo(0, 0);
    } else if (path === '/eventos') {
      setCurrentView('eventos');
      window.setTimeout(() => {
        document.getElementById('eventos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (path === '/aviso-legal' || path === '/privacidad' || path === '/cookies') {
      setCurrentView(path.slice(1) as 'aviso-legal' | 'privacidad' | 'cookies');
      window.scrollTo(0, 0);
    } else {
      setIrANavidadEnBar(false);
      setCurrentView('home');
      window.scrollTo(0, 0);
    }
  };

  const navigateTo = (view: 'home' | 'bar' | 'guisos' | 'eventos') => {
    const pathMap: Record<'home' | 'bar' | 'guisos' | 'eventos', '/' | '/menu-del-dia' | '/guisos' | '/eventos'> = {
      home: '/',
      bar: '/menu-del-dia',
      guisos: '/guisos',
      eventos: '/eventos',
    };
    navigateToPath(pathMap[view]);
  };

  useEffect(() => {
    let mounted = true;
    const syncAdminSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      const role = data.session?.user?.app_metadata?.role;
      setAdminDesbloqueado(role === 'admin');
    };
    void syncAdminSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const role = session?.user?.app_metadata?.role;
      setAdminDesbloqueado(role === 'admin');
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setPasswordError('Introduce tu correo y contraseña de administrador.');
      return;
    }

    setAuthLoading(true);
    setPasswordError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput
      });
      if (error) {
        setPasswordError(error.message || 'Credenciales incorrectas.');
        return;
      }
      const role = data.user?.app_metadata?.role;
      if (role !== 'admin') {
        await supabase.auth.signOut();
        setPasswordError('Tu cuenta no tiene permisos de administrador.');
        return;
      }
      setAdminDesbloqueado(true);
      setModalAdminOpen(false);
      setPasswordInput('');
      setPasswordError(null);
      setShowCafeteriaMenu(false);
    } catch (err: any) {
      setPasswordError(err?.message || 'Error al iniciar sesión.');
    } finally {
      setAuthLoading(false);
    }
  };

  const routeFallback = (
    <div className="min-h-screen bg-[#0b0f17] text-slate-300 flex items-center justify-center text-sm">
      Cargando...
    </div>
  );

  if (subdomainRoute === 'fidelidad') {
    return (
      <Suspense fallback={routeFallback}>
        <FidelidadPublicView
          tokenQr={fidelidadToken}
          onBack={() => {
            if (window.location.pathname.startsWith('/fidelidad/')) {
              window.history.pushState({}, '', '/');
            }
            window.location.hash = '';
            setSubdomainRoute('main');
          }}
        />
      </Suspense>
    );
  }

  if (subdomainRoute === 'staff') {
    return (
      <Suspense fallback={routeFallback}>
        <StaffPortal />
      </Suspense>
    );
  }

  if (subdomainRoute === 'escape-panel') {
    return (
      <Suspense fallback={routeFallback}>
        <EscapeLabExternalPanel />
      </Suspense>
    );
  }

  if (subdomainRoute === 'escape') {
    return (
      <div className="min-h-screen bg-[#141214] text-slate-200 font-sans flex flex-col justify-between">
        <header className="border-b border-white/10 bg-[#110f11]/95 backdrop-blur px-6 py-4 flex items-center justify-between sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-600/20 text-yellow-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <span className="font-black text-white tracking-wider text-base uppercase">
              ESCAPE <span className="text-[#e11d2b]">LAB</span>
            </span>
          </div>

          <a
            href="https://nexusgamingcenter.es"
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-yellow-400 hover:text-[#141214] hover:border-yellow-400 font-bold text-xs text-slate-200 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver a la web principal</span>
          </a>
        </header>

        <main className="flex-1">
          <Suspense fallback={routeFallback}>
            <EscapeRooms />
          </Suspense>
        </main>

        <footer className="border-t border-white/10 bg-[#0e0c0e] text-slate-500 text-xs py-6 text-center">
          ESCAPE LAB · NEXUS CORDOBA SL · NIF: B93887990 · Av. de Chinales 45, 14007 Córdoba
        </footer>
      </div>
    );
  }

  if (subdomainRoute === 'ventas') {
    if (!adminDesbloqueado) {
      return (
        <div className="min-h-screen bg-[#0b0f17] text-slate-200 flex items-center justify-center px-4">
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0c0d14] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-cyan-400">
                <Lock className="h-5 w-5" />
                <h3 className="font-bold text-white text-sm">Acceso Backoffice · Gerencia</h3>
              </div>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <p className="text-xs text-slate-400">
                Inicia sesión con tu cuenta de administrador para entrar al panel interno:
              </p>

              <input
                type="email"
                autoFocus
                required
                placeholder="Correo de administrador..."
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setPasswordError(null);
                }}
                className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
              />

              <input
                type="password"
                required
                placeholder="Contraseña..."
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setPasswordError(null);
                }}
                className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
              />

              {passwordError && (
                <p className="text-xs text-rose-400">{passwordError}</p>
              )}

              <div className="flex justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = '';
                    setSubdomainRoute('main');
                    setPasswordInput('');
                    setPasswordError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                >
                  Volver
                </button>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer shadow-md disabled:opacity-50"
                >
                  {authLoading ? 'Entrando...' : 'Entrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      );
    }

    return (
      <Suspense fallback={routeFallback}>
        <LoyverseDashboard
          initialTab={backofficeTab}
          onBack={() => {
            window.location.hash = '';
            setSubdomainRoute('main');
          }}
        />
      </Suspense>
    );
  }

  if (subdomainRoute === 'cocina') {
    return (
      <Suspense fallback={routeFallback}>
        <KitchenDisplay />
      </Suspense>
    );
  }

  if (subdomainRoute === 'barra') {
    return (
      <Suspense fallback={routeFallback}>
        <BarDisplay />
      </Suspense>
    );
  }

  if (subdomainRoute === 'qr-generator') {
    return (
      <Suspense fallback={routeFallback}>
        <TableQrGenerator onBack={() => setSubdomainRoute('main')} />
      </Suspense>
    );
  }

  if (subdomainRoute === 'mesa') {
    return (
      <Suspense fallback={routeFallback}>
        <TableOrder />
      </Suspense>
    );
  }

  if (subdomainRoute === 'waiter') {
    return (
      <>
        {!isOnline && (
          <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[9998] px-4 py-2 rounded-2xl bg-rose-950/95 border border-rose-500/60 text-rose-200 text-xs font-black shadow-2xl flex items-center gap-2 backdrop-blur-md">
            <WifiOff className="h-4 w-4 text-rose-400 animate-pulse shrink-0" />
            <span>🔴 Sin conexión · Modo Offline activo</span>
            {colaOfflinePendientes > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500/30 text-white text-[10px] font-mono">
                {colaOfflinePendientes} en cola
              </span>
            )}
          </div>
        )}
        {toastOfflineSync && (
          <div className="fixed top-4 right-4 z-[9999] max-w-md rounded-2xl border border-emerald-500/50 bg-emerald-950/95 px-4 py-3 text-xs font-bold text-emerald-300 shadow-2xl flex items-center gap-2.5 backdrop-blur-md">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>{toastOfflineSync}</span>
          </div>
        )}
        {toastOfflineError && (
          <div className="fixed top-16 right-4 z-[9999] max-w-md rounded-2xl border border-rose-500/60 bg-rose-950/95 px-4 py-3 text-xs font-bold text-rose-200 shadow-2xl flex flex-wrap items-center gap-2.5 backdrop-blur-md">
            <X
              className="h-5 w-5 text-rose-400 shrink-0 cursor-pointer"
              onClick={() => {
                setToastOfflineError(null);
                setToastOfflineRequiereLogin(false);
              }}
            />
            <span className="flex-1 min-w-[180px]">{toastOfflineError}</span>
            {toastOfflineRequiereLogin && (
              <button
                type="button"
                onClick={() => {
                  setToastOfflineError(null);
                  setToastOfflineRequiereLogin(false);
                  window.dispatchEvent(new CustomEvent('abrir-login-tpv'));
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] shadow cursor-pointer transition-colors shrink-0"
              >
                Iniciar sesión TPV
              </button>
            )}
          </div>
        )}
        <Suspense fallback={routeFallback}>
          <TableWaiter onBack={() => setSubdomainRoute('main')} />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0b0f17] bg-[radial-gradient(ellipse_at_top,_rgba(6,182,212,0.06),_transparent_50%)] text-slate-200 font-sans selection:bg-cyan-500 selection:text-black flex flex-col justify-between">
      
      {!isOnline && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[9998] px-4 py-2 rounded-2xl bg-rose-950/95 border border-rose-500/60 text-rose-200 text-xs font-black shadow-2xl flex items-center gap-2 backdrop-blur-md">
          <WifiOff className="h-4 w-4 text-rose-400 animate-pulse shrink-0" />
          <span>🔴 Sin conexión · Modo Offline activo</span>
          {colaOfflinePendientes > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500/30 text-white text-[10px] font-mono">
              {colaOfflinePendientes} en cola
            </span>
          )}
        </div>
      )}
      {isOnline && colaOfflinePendientes > 0 && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('forzar-sincronizacion-offline'))}
          className="fixed top-3 left-4 z-[9998] px-3.5 py-2 rounded-2xl bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-200 text-xs font-black shadow-2xl flex items-center gap-2 backdrop-blur-md cursor-pointer transition-all"
          title="Sincronizar pedidos pendientes en cola local offline con Supabase"
        >
          <span>🔄 Sincronizar {colaOfflinePendientes} pedido(s) en cola</span>
        </button>
      )}
      {toastOfflineSync && (
        <div className="fixed top-4 right-4 z-[9999] max-w-md rounded-2xl border border-emerald-500/50 bg-emerald-950/95 px-4 py-3 text-xs font-bold text-emerald-300 shadow-2xl flex items-center gap-2.5 backdrop-blur-md">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          <span>{toastOfflineSync}</span>
        </div>
      )}
      {toastOfflineError && (
        <div className="fixed top-16 right-4 z-[9999] max-w-md rounded-2xl border border-rose-500/60 bg-rose-950/95 px-4 py-3 text-xs font-bold text-rose-200 shadow-2xl flex items-center gap-2.5 backdrop-blur-md">
          <X className="h-5 w-5 text-rose-400 shrink-0 cursor-pointer" onClick={() => setToastOfflineError(null)} />
          <span>{toastOfflineError}</span>
        </div>
      )}
      {/* MENÚ FLOTANTE DOCK REORGANIZADO */}
      {adminDesbloqueado && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 w-max max-w-[95%] bg-gradient-to-r from-[#0c0d14]/95 to-[#131722]/95 backdrop-blur-xl border border-cyan-500/50 p-3 sm:p-4 rounded-2xl shadow-[0_0_40px_rgba(0,242,254,0.3)] flex flex-wrap justify-center items-center gap-2 sm:gap-4 animate-slide-up">
          
          {showCafeteriaMenu ? (
            /* SUBMENÚ DE CAFETERÍA (INCLUYE BACKOFFICE Y GUISOS SOLO PARA ADMINISTRADORES) */
            <>
              <button 
                onClick={() => setShowCafeteriaMenu(false)}
                className="flex items-center gap-1 text-slate-400 hover:text-white px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Volver
              </button>
              <span className="text-slate-600 hidden sm:inline">|</span>
              
              <a 
                href="#camarero" 
                onClick={(e) => {
                  e.preventDefault();
                  window.location.hash = '#camarero';
                  setSubdomainRoute('waiter');
                }}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer text-amber-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-amber-500/10"
              >
                <Utensils className="h-4 w-4" /> Camareros
              </a>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <a 
                href="#cocina" 
                onClick={(e) => {
                  e.preventDefault();
                  window.location.hash = '#cocina';
                  setSubdomainRoute('cocina');
                }}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer text-amber-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-amber-500/10"
              >
                <ChefHat className="h-4 w-4" /> Cocina
              </a>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <a 
                href="#barra" 
                onClick={(e) => {
                  e.preventDefault();
                  window.location.hash = '#barra';
                  setSubdomainRoute('barra');
                }}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer text-amber-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-amber-500/10"
              >
                <Coffee className="h-4 w-4" /> Barra
              </a>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <a 
                href="#backoffice" 
                onClick={(e) => {
                  e.preventDefault();
                  setBackofficeTab('resumen');
                  window.location.hash = '#backoffice';
                  setSubdomainRoute('ventas');
                }}
                className="flex items-center gap-1.5 hover:text-sky-400 transition-colors cursor-pointer text-sky-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-sky-500/10"
              >
                <TrendingUp className="h-4 w-4" /> Backoffice
              </a>
            </>
          ) : (
            /* MENÚ PRINCIPAL */
            <>
              <button 
                onClick={() => setShowCafeteriaMenu(true)}
                className="flex items-center gap-1.5 hover:text-amber-400 transition-colors cursor-pointer text-amber-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-amber-500/10"
              >
                <Coffee className="h-4 w-4" /> Cafetería
              </button>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <a 
                href="https://equipo.nexusgamingcenter.es" 
                className="flex items-center gap-1.5 hover:text-rose-400 transition-colors text-rose-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-rose-500/10"
              >
                <Lock className="h-4 w-4" /> Staff
              </a>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <a 
                href="#qr" 
                onClick={(e) => {
                  e.preventDefault();
                  setSubdomainRoute('qr-generator');
                }}
                className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors cursor-pointer text-emerald-400 font-black text-xs sm:text-sm px-3 py-1.5 rounded-lg hover:bg-emerald-500/10"
              >
                <QrCode className="h-4 w-4" /> Códigos QR
              </a>
            </>
          )}
          
          <div className="pl-2 ml-auto sm:ml-0 border-l border-white/10 flex items-center">
            <button
              onClick={async () => { 
                await supabase.auth.signOut();
                setAdminDesbloqueado(false); 
                setShowCafeteriaMenu(false); 
                window.location.hash = '';
              }}
              className="flex items-center gap-1 text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[10px] uppercase font-bold cursor-pointer transition-colors"
            >
              <X className="h-3 w-3" /> Cerrar sesión
            </button>
          </div>
        </div>
      )}

      <header className="border-b border-white/10 bg-[#0b0f17]/85 backdrop-blur-xl sticky top-0 z-40 shadow-sm shadow-black/25">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 min-h-16 py-2 sm:py-0 flex flex-wrap items-center justify-between gap-2">
          <div 
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 sm:gap-3 cursor-pointer shrink-0"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/40 text-cyan-400 shadow-[0_0_15px_rgba(0,242,254,0.15)] shrink-0">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <span className="font-bold text-white tracking-wider text-sm sm:text-base whitespace-nowrap">
              NEXUS <span className="text-cyan-400 hidden sm:inline">GAMING CENTER</span>
            </span>
          </div>

          <nav className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2.5 text-sm min-w-0">
            {currentView !== 'home' && currentView !== 'eventos' ? (
              <>
                <a
                  href="/menu-del-dia"
                  onClick={(e) => {
                    e.preventDefault();
                    setIrANavidadEnBar(false);
                    navigateTo('bar');
                  }}
                  className={`h-9 px-2.5 sm:px-3.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    currentView === 'bar' && !irANavidadEnBar
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <Coffee className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="hidden sm:inline">Cafetería & Menú</span>
                  <span className="sm:hidden">Menú</span>
                </a>
                {esCampanaNavidadActiva() && (
                  <button
                    onClick={() => {
                      setIrANavidadEnBar(true);
                      if (currentView === 'bar') {
                        document.getElementById('comidas-navidad')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      } else {
                        window.location.hash = 'navidad';
                      }
                    }}
                    className={`h-9 px-2.5 sm:px-3.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      currentView === 'bar' && irANavidadEnBar
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 hover:border-white/20'
                    }`}
                  >
                    <span className="shrink-0">🎄</span>
                    <span className="hidden md:inline">Comidas Empresa & Navidad</span>
                    <span className="md:hidden">Navidad</span>
                  </button>
                )}
                <a
                  href="/guisos"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('guisos');
                  }}
                  className={`h-9 px-2.5 sm:px-3.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    currentView === 'guisos'
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <span className="shrink-0">🍲</span>
                  <span className="hidden sm:inline">Guisos de la Casa</span>
                  <span className="sm:hidden">Guisos</span>
                </a>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('home');
                  }}
                  className="h-9 px-2.5 sm:px-3.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="hidden sm:inline">Volver a la web principal</span>
                  <span className="sm:hidden">Volver</span>
                </a>
              </>
            ) : (
              <>
                <a
                  href="/menu-del-dia"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('bar');
                  }}
                  className="h-9 px-2.5 sm:px-3.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 text-slate-200 hover:text-amber-300 font-semibold transition-all flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                >
                  <Coffee className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400 shrink-0" />
                  <span className="hidden sm:inline">Cafetería & Menú</span>
                  <span className="sm:hidden">Menú</span>
                </a>
                <a
                  href="/guisos"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('guisos');
                  }}
                  className="h-9 px-2.5 sm:px-3.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 text-slate-200 hover:text-amber-300 font-semibold transition-all flex items-center gap-1.5 text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                >
                  <span className="shrink-0">🍲</span>
                  <span className="hidden sm:inline">Guisos de la Casa</span>
                  <span className="sm:hidden">Guisos</span>
                </a>
                <a 
                  href="https://escape.nexusgamingcenter.es" 
                  className="h-9 px-2.5 sm:px-3.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 text-slate-200 hover:text-cyan-300 font-semibold transition-all flex items-center gap-1.5 text-xs sm:text-sm whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-400 shrink-0" />
                  <span className="hidden sm:inline">Escape Rooms</span>
                  <span className="sm:hidden">Escape</span>
                </a>
                <a
                  href="/eventos"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('eventos');
                  }}
                  className="hidden md:inline hover:text-cyan-400 transition-colors"
                >
                  Eventos
                </a>
                <a href="#ubicacion" className="hidden md:inline hover:text-cyan-400 transition-colors">
                  Contacto
                </a>
              </>
            )}
          </nav>
        </div>
      </header>

      {currentView === 'guisos' ? (
        <Suspense fallback={routeFallback}>
          <GuisosPublicView onIrACartaBar={() => navigateTo('bar')} />
        </Suspense>
      ) : currentView === 'bar' ? (
        <Suspense fallback={routeFallback}>
          <CartaBarPublicView
            key={abrirAlergenosEnBar ? 'bar-alergenos' : irANavidadEnBar ? 'bar-navidad' : 'bar'}
            onIrAGuisos={() => navigateTo('guisos')}
            abrirAlergenosInicial={abrirAlergenosEnBar}
            irANavidadInicial={irANavidadEnBar}
          />
        </Suspense>
      ) : currentView === 'aviso-legal' || currentView === 'privacidad' || currentView === 'cookies' ? (
        <LegalView tipo={currentView} onNavigate={navigateToPath} />
      ) : currentView === 'not-found' ? (
        <NotFoundView onNavigate={navigateToPath} />
      ) : currentView === 'eventos' ? (
        <main className="flex-grow">
          <section className="max-w-6xl mx-auto px-5 pt-12 sm:pt-16 pb-4 text-center space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/10 px-4 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <CalendarDays className="h-3.5 w-3.5" />
              Próximo evento: domingo 10/01/2027 · Polígono Chinales
            </span>
            <h1 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight">
              Eventos, torneos de cartas y juegos de mesa en Córdoba
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
              Consulta el próximo evento en Café Bar Nexus (Av. de Chinales 45, 14007 Córdoba) y reserva tu plaza en directo.
            </p>
          </section>

          <EventosSection />

          {/* Estructura base para historial de eventos pasados */}
          <section className="max-w-6xl mx-auto px-5 py-12 sm:py-16">
            <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">Archivo</span>
                  <h2 className="font-display text-2xl font-bold text-white mt-1">
                    Historial de eventos pasados
                  </h2>
                </div>
                <span className="text-xs text-slate-400">
                  {/* TODO: Añadir crónicas reales (fecha, título, 2-3 fotos y resumen de 2 líneas) conforme se celebren ediciones */}
                  Próximamente crónicas y galería
                </span>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <article className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Fecha: Por confirmar (TODO)</span>
                    <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-300">Plantilla</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Torneo / Jornada de juegos en Café Bar Nexus
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="aspect-[4/3] rounded-xl border border-dashed border-white/15 bg-slate-900/60 flex items-center justify-center text-[11px] text-slate-500">
                      Foto 1
                    </div>
                    <div className="aspect-[4/3] rounded-xl border border-dashed border-white/15 bg-slate-900/60 flex items-center justify-center text-[11px] text-slate-500">
                      Foto 2
                    </div>
                    <div className="aspect-[4/3] rounded-xl border border-dashed border-white/15 bg-slate-900/60 flex items-center justify-center text-[11px] text-slate-500">
                      Foto 3
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2">
                    Espacio reservado para el resumen de dos líneas de cada evento celebrado en nuestro salón de Av. de Chinales 45.
                  </p>
                </article>
              </div>
            </div>
          </section>
        </main>
      ) : (
        /* VISTA PRINCIPAL / PORTAL GENERAL */
        <main className="flex-grow">
          <section className="relative overflow-hidden py-24 sm:py-36 border-b border-white/10">
            <div className="absolute inset-0 z-0">
              <img
                src="https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1600&q=80"
                alt="Ambiente Gaming y Competición"
                width={1600}
                height={900}
                className="w-full h-full object-cover object-center opacity-75 brightness-95 contrast-105 scale-105 transition-transform duration-1000 ease-out"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17]/50 to-[#0b0f17]/30" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_transparent_25%,_#0b0f17_95%)]" />
            </div>

            <div className="max-w-4xl mx-auto px-5 text-center relative z-10">
              <div className="flex flex-wrap items-center justify-center gap-2.5 mb-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-[#0f172a]/80 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-cyan-200 shadow-[0_0_24px_rgba(6,182,212,0.22)]">
                  <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                  El nuevo punto de encuentro en Córdoba
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('bar')}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-[#1a140d]/90 backdrop-blur-md px-4 py-1.5 text-xs font-black text-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.22)] hover:border-amber-300 hover:bg-amber-500/20 transition-all cursor-pointer"
                >
                  <Coffee className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>Desayunos y menú del día 12 € · L–V 8:00–17:00</span>
                </button>
              </div>

              <h1 className="font-display text-4xl sm:text-6xl lg:text-[3.75rem] font-black text-white tracking-tight leading-[1.08] uppercase drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
                Cafetería y menú del día en el Polígono Chinales
              </h1>

              <p className="mt-4 text-lg sm:text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-400 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                El nexo donde confluyen el juego y la comunidad
              </p>

              <p className="mt-4 text-base sm:text-lg text-slate-100/90 max-w-2xl mx-auto leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                Cafetería y cocina casera por las mañanas, torneos oficiales de cartas coleccionables y ocio gaming en eventos especiales.
              </p>

              <div className="mt-10 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4 text-xs font-bold uppercase tracking-wider">
                <button
                  onClick={() => navigateTo('bar')}
                  className="rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-7 py-3.5 text-slate-950 font-black shadow-[0_8px_30px_rgba(245,158,11,0.38)] hover:brightness-105 hover:-translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Coffee className="h-4 w-4" />
                  Ir a Cafetería & Menús
                </button>
                {esCampanaNavidadActiva() && (
                  <button
                    onClick={() => {
                      window.location.hash = 'navidad';
                    }}
                    className="rounded-xl bg-[#1a1316]/90 backdrop-blur-md border border-red-400/45 text-amber-200 px-6 py-3.5 font-bold hover:bg-[#26181c] hover:border-amber-400/70 hover:-translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-black/30"
                  >
                    <span>🎄 Comidas Empresa & Navidad</span>
                  </button>
                )}
                <button
                  onClick={() => navigateTo('guisos')}
                  className="rounded-xl bg-[#161c2a]/90 backdrop-blur-md border border-amber-400/45 text-amber-200 px-6 py-3.5 font-bold hover:bg-[#1e2638] hover:border-amber-400/70 hover:-translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-black/30"
                >
                  <span>🍲 Guisos de la Casa</span>
                </button>
                <a
                  href="https://escape.nexusgamingcenter.es"
                  className="rounded-xl bg-[#121a29]/90 backdrop-blur-md border border-cyan-400/45 text-cyan-200 px-6 py-3.5 font-bold hover:bg-[#192438] hover:border-cyan-400/70 hover:-translate-y-0.5 transition-all flex items-center gap-2 shadow-lg shadow-black/30"
                >
                  <KeyRound className="h-4 w-4 text-cyan-400" />
                  Escape Rooms
                </a>
              </div>
            </div>
          </section>

          <section className="max-w-6xl mx-auto px-5 pt-14 sm:pt-16">
            <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-8 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]">
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-300 mb-3">
                Tu cafetería de referencia en Av. de Chinales 45, Córdoba
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Café Bar Nexus es la cafetería del Polígono Chinales, en la Avenida de Chinales 45 de Córdoba. De lunes a viernes, de 8:00 a 17:00, servimos desayunos y un menú del día casero a 12 € con primero, segundo, pan, postre o café y bebida (medio menú, 8 €). Con nuestra tarjeta de sellos, el décimo menú te sale gratis. Además, preparamos guisos tradicionales por encargo, para comer aquí o para llevar, y organizamos torneos de cartas, tardes de juegos de mesa y eventos especiales. Tenemos terraza y salón para grupos y comidas de empresa.
              </p>
            </div>
          </section>

          <section className="max-w-6xl mx-auto px-5 py-16 sm:py-20">
            <div className="grid gap-7 lg:gap-8 md:grid-cols-3">
              <div 
                onClick={() => navigateTo('bar')}
                className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 backdrop-blur-md p-7 sm:p-8 flex flex-col justify-between hover:border-amber-400/60 hover:-translate-y-1 transition-all duration-300 group shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04] cursor-pointer"
              >
                <div>
                  <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-400 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                    <Coffee className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-white mb-2.5">Café Bar Nexus</h2>
                  <p className="text-sm text-slate-300/90 leading-relaxed">
                    Lunes a viernes de 8:00 a 17:00 h. Desayunos, menú casero del día (12 €) con tarjeta de sellos (10.º gratis) y guisos bajo demanda.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <a
                      href="https://www.facebook.com/cafebarnexus"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-amber-300/90 hover:text-amber-200 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-lg transition-colors"
                    >
                      Facebook
                    </a>
                    <a
                      href="https://www.instagram.com/cafebarnexus/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-amber-300/90 hover:text-amber-200 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-lg transition-colors"
                    >
                      Instagram
                    </a>
                    <a
                      href="https://www.tiktok.com/@cafebar.nexus"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-amber-300/90 hover:text-amber-200 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-lg transition-colors"
                    >
                      TikTok
                    </a>
                  </div>
                </div>
                <div className="mt-7 pt-4 border-t border-white/10 flex items-center justify-between text-xs font-bold text-amber-400">
                  <span>Entrar a la Cafetería</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              <div className="rounded-3xl border border-cyan-500/45 bg-gradient-to-b from-[#132238] to-[#121824] backdrop-blur-md p-7 sm:p-8 flex flex-col justify-between hover:border-cyan-400 hover:-translate-y-1 transition-all duration-300 group relative overflow-hidden shadow-xl shadow-cyan-950/30 ring-1 ring-inset ring-cyan-400/10">
                <div>
                  <div className="h-12 w-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                    <CalendarDays className="h-6 w-6" />
                  </div>
                  <span className="text-[10px] font-bold tracking-wider uppercase text-cyan-300 bg-cyan-950/90 border border-cyan-400/35 px-2.5 py-0.5 rounded-full mb-3 inline-block">
                    Próximo Evento · 10 Ene
                  </span>
                  <h2 className="font-display text-xl font-bold text-white mb-2.5">Eventos & Competición</h2>
                  <p className="text-sm text-slate-200/90 leading-relaxed">
                    ¡Plan de Juego! el domingo 10 de enero desde las 12:00 con perol gratis, además de torneos de cartas y tardes de juegos de mesa.
                  </p>
                </div>
                <div className="mt-7 pt-4 border-t border-cyan-400/20">
                  <a
                    href="/eventos"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('eventos');
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 py-3 text-xs font-black text-slate-950 uppercase tracking-wider hover:brightness-105 transition-all shadow-[0_6px_22px_rgba(6,182,212,0.28)]"
                  >
                    Apuntarme al evento
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 backdrop-blur-md p-7 sm:p-8 flex flex-col justify-between hover:border-purple-400/50 hover:-translate-y-1 transition-all duration-300 group shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04]">
                <div>
                  <div className="h-12 w-12 rounded-2xl bg-purple-500/15 border border-purple-400/30 text-purple-300 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                    <Gamepad2 className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-white mb-2.5">Zona Gaming & Free Play</h2>
                  <p className="text-sm text-slate-300/90 leading-relaxed">
                    Mesas acondicionadas para partidas de cartas, torneos locales y espacio libre para compartir con la comunidad.
                  </p>
                </div>
                <div className="mt-7 pt-4 border-t border-white/10 flex items-center justify-between text-xs font-bold text-purple-300">
                  <span>Espacio abierto</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          </section>

          <EventosSection />
        </main>
      )}

      {/* QUIÉNES SOMOS */}
      <section className="max-w-6xl mx-auto px-5 pb-10 w-full">
        <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-8 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04] grid gap-6 md:grid-cols-[0.95fr_1.05fr] items-center">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#050608] aspect-[4/3] flex items-center justify-center p-2">
            <picture className="h-full w-full flex items-center justify-center">
              <source
                type="image/webp"
                srcSet="/images/lateral-izq1-640w.webp 640w, /images/lateral-izq1.webp 2000w"
                sizes="(max-width: 768px) 92vw, 480px"
              />
              <img
                src="/images/lateral-izq1.jpg"
                alt="Logo de neón de Café Bar Nexus en Córdoba"
                width={2000}
                height={977}
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </picture>
          </div>
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <Users className="h-3.5 w-3.5" />
              <span>Quiénes Somos</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Cercanía, cocina casera y trato diario en Chinales
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              En <strong className="text-white">Café Bar Nexus</strong> te recibimos cada mañana desde las 8:00 con desayunos recién hechos, menú del día casero a 12 € y el trato cercano de siempre en Chinales.
            </p>
            <div className="pt-1 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigateTo('bar')}
                className="rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 px-4 py-2 text-xs font-bold text-amber-200 transition-colors cursor-pointer"
              >
                Ver carta y menú del día
              </button>
              <a
                href="https://wa.me/34624262059?text=Hola%2C%20vengo%20desde%20la%20web%20de%20Caf%C3%A9%20Bar%20Nexus"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 px-4 py-2 text-xs font-bold text-emerald-200 transition-colors inline-flex items-center gap-1.5"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Escribir por WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="ubicacion" className="max-w-6xl mx-auto px-5 pb-24 sm:pb-28 w-full">
        <div className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-10 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/[0.04] space-y-8">
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Dónde Encontrarnos</span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-1.5 mb-5">Ven a conocernos en Chinales</h2>
              
              <div className="space-y-4 text-sm text-slate-300">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-cyan-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-white block">Av. de Chinales 45</span>
                    <span className="text-slate-400">14007 Córdoba, España</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-white block">Horario Cafetería:</span>
                    <span className="text-slate-400 block">Lunes a Viernes: 8:00 a 17:00 h</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <a
                    href="https://www.google.com/maps/place/?q=place_id:ChIJdxO3sb_fbQ0RpO6sBwN4MHU"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2.5 text-xs font-bold text-emerald-200 transition-colors"
                  >
                    <MapPin className="h-4 w-4 text-emerald-300 shrink-0" />
                    <span>Cómo llegar</span>
                    <ExternalLink className="h-3 w-3 text-emerald-300/75 shrink-0" />
                  </a>
                  <a
                    href="https://wa.me/34624262059?text=Hola%2C%20vengo%20desde%20la%20web%20de%20Caf%C3%A9%20Bar%20Nexus"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 hover:bg-emerald-500/30 px-4 py-2.5 text-xs font-bold text-emerald-100 transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-300 shrink-0" />
                    <span>WhatsApp · 624 26 20 59</span>
                  </a>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 md:border-l md:border-white/10 md:pl-10">
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950 aspect-[4/3]">
                <picture className="h-full w-full block">
                  <source
                    type="image/webp"
                    srcSet="/images/fachada-640w.webp 640w, /images/fachada.webp 1280w"
                    sizes="(max-width: 768px) 92vw, 500px"
                  />
                  <img
                    src="/images/fachada.jpg"
                    alt="Fachada de Café Bar Nexus en Av. de Chinales 45, 14007 Córdoba"
                    width={1280}
                    height={1600}
                    loading="lazy"
                    className="h-full w-full object-cover object-[center_45%]"
                  />
                </picture>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-400 block">Contacto y reservas:</span>
                  <a
                    href="mailto:cafeterianexus26@gmail.com"
                    className="text-sm sm:text-base font-semibold text-cyan-400 hover:text-cyan-300 hover:underline transition-colors"
                  >
                    cafeterianexus26@gmail.com
                  </a>
                </div>
                <a
                  href="tel:624262059"
                  className="flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-cyan-300 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 rounded-xl border border-white/10 transition-colors"
                >
                  <Phone className="h-4 w-4 text-cyan-400" />
                  <span>624 26 20 59</span>
                </a>
              </div>
            </div>
          </div>

          {/* Mapa de Google incrustado */}
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950 h-64 sm:h-72">
            <iframe
              title="Mapa de ubicación de Café Bar Nexus en Av. de Chinales 45, 14007 Córdoba"
              src="https://www.google.com/maps?q=Av.+de+Chinales+45,+14007+C%C3%B3rdoba&output=embed"
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {menuModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4"
          onClick={() => setMenuModalOpen(false)}
        >
          <div 
            className="w-full max-w-lg rounded-2xl border border-amber-500/30 bg-[#0c0d14] p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5 text-amber-400">
                <FileText className="h-5 w-5" />
                <h3 className="font-bold text-white text-lg">Información y Avisos</h3>
              </div>
              <button 
                onClick={() => setMenuModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-300 leading-relaxed">
              <p>Desayunos completos y menú del día casero disponibles a diario en Av. de Chinales 45, 14007 Córdoba.</p>
            </div>

            <div className="mt-6 pt-4 border-t border-white/10 flex justify-end">
              <button 
                onClick={() => setMenuModalOpen(false)}
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-white/10 bg-[#090d14] text-slate-400 text-xs py-10 relative">
        <div className="max-w-6xl mx-auto px-5 space-y-6">
          <div className="grid gap-6 sm:grid-cols-3 text-center sm:text-left">
            <div className="space-y-1.5">
              <p className="font-bold text-white">Café Bar Nexus</p>
              <p>Av. de Chinales 45 (Polígono Chinales), 14007 Córdoba, España</p>
              <p>Horario: Lunes a viernes, 8:00–17:00 (S–D cerrado)</p>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-white">Contacto directo</p>
              <p>
                WhatsApp / Tel.:{' '}
                <a
                  href="https://wa.me/34624262059"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 hover:underline font-semibold"
                >
                  624 26 20 59
                </a>
              </p>
              <p>
                Email:{' '}
                <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline">
                  cafeterianexus26@gmail.com
                </a>
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-bold text-white">Redes sociales</p>
              <div className="flex flex-wrap justify-center sm:justify-start gap-3">
                <a
                  href="https://www.instagram.com/cafebarnexus/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 hover:underline"
                >
                  IG @cafebarnexus
                </a>
                <a
                  href="https://www.facebook.com/cafebarnexus"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 hover:underline"
                >
                  FB "Café Bar Nexus"
                </a>
                <a
                  href="https://www.tiktok.com/@cafebar.nexus"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 hover:underline"
                >
                  TT @cafebar.nexus
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p>© {new Date().getFullYear()} NEXUS CORDOBA SL. NIF: B93887990. Todos los derechos reservados.</p>

            <div className="flex items-center gap-3 text-slate-400 flex-wrap justify-center">
              <span className="flex items-center gap-1">
                <Shield className="h-3.5 w-3.5" /> Empresa registrada
              </span>
              <span>·</span>
              <a
                href="/aviso-legal"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToPath('/aviso-legal');
                }}
                className="text-slate-300 hover:text-white underline underline-offset-2 transition-colors text-xs"
              >
                Aviso Legal
              </a>
              <span>·</span>
              <a
                href="/privacidad"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToPath('/privacidad');
                }}
                className="text-slate-300 hover:text-white underline underline-offset-2 transition-colors text-xs"
              >
                Privacidad
              </a>
              <span>·</span>
              <a
                href="/cookies"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToPath('/cookies');
                }}
                className="text-slate-300 hover:text-white underline underline-offset-2 transition-colors text-xs"
              >
                Cookies
              </a>
            </div>
          </div>
        </div>

        <PrivacidadModal abierto={privacidadOpen} onCerrar={() => setPrivacidadOpen(false)} />

        {/* Botón flotante discreto y accesible de WhatsApp */}
        <a
          href="https://wa.me/34624262059?text=Hola%2C%20vengo%20desde%20la%20web%20de%20Caf%C3%A9%20Bar%20Nexus"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contactar por WhatsApp con Café Bar Nexus"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-emerald-300/50 bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-3 text-xs font-black shadow-[0_8px_28px_rgba(16,185,129,0.45)] hover:-translate-y-0.5 transition-all"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>

        {modalAdminOpen && (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4"
            onClick={() => setModalAdminOpen(false)}
          >
            <div 
              className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0c0d14] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Lock className="h-5 w-5" />
                  <h3 className="font-bold text-white text-sm">Clave de Acceso Maestro</h3>
                </div>
                <button 
                  onClick={() => setModalAdminOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <p className="text-xs text-slate-400">
                  Inicia sesión con tu cuenta de administrador para revelar los accesos internos:
                </p>

                <input
                  type="email"
                  autoFocus
                  required
                  placeholder="Correo de administrador..."
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    setPasswordError(null);
                  }}
                  className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
                />

                <input
                  type="password"
                  required
                  placeholder="Contraseña..."
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setPasswordError(null);
                  }}
                  className="w-full bg-black/50 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
                />

                {passwordError && (
                  <p className="text-xs text-rose-400">{passwordError}</p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalAdminOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer shadow-md disabled:opacity-50"
                  >
                    {authLoading ? 'Entrando...' : 'Entrar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
