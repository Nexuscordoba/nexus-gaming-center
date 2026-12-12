import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { redondearMoneda } from './fiscalService';
import { descontarStockVenta } from './stockService';
import { Plus, Minus, Send, MapPin, ReceiptText, CheckCircle2, ShoppingCart, X, Lock, Mail, Receipt, Info, PenLine, Zap } from 'lucide-react';
import { AVISO_LEGAL_CARTA, cumpleFiltroAlergenos, normalizarListaAlergenos } from './alergenos';
import { AlergenosBadges, FiltroAlergenosBar, TablaAlergenosModal } from './AlergenosUI';
import {
  MONSTER_SABORES_DEFAULT,
  REFRESCOS_VARIEDADES_DEFAULT,
  ZUMOS_BATIDOS_VARIEDADES_DEFAULT,
  esProductoMonster,
  esProductoRefresco,
  esProductoZumoBatido,
  esProductoCombinadoRefresco,
  esProductoCombinadoEnergetica,
  esProductoLibre,
  esVariedadRefrescoInterna,
  esVariedadZumoBatidoInterna,
  esVariedadCombinadoRefresco,
  resolverMenuHoyDesdeFilas,
  construirOpcionesComboDesdeMenu,
  type SaborMonsterDef
} from './reservasMenuTypes';

interface OpcionCombo {
  nombre: string;
  destino: 'cocina' | 'barra';
}

interface PasoCombo {
  titulo: string;
  opciones: OpcionCombo[];
}

interface Producto {
  id: number;
  nombre: string;
  precio: number;
  categoria: string;
  destino: 'cocina' | 'barra';
  imagen_url?: string;
  es_combo?: boolean;
  opciones_combo?: PasoCombo[];
  loyverse_variant_id?: string;
  articulo_inventario_id?: string;
  porcentaje_iva?: number;
  tipo_iva?: number;
  alergenos?: string[];
  trazas?: string[];
  notaExtra?: string;
  saborMonster?: string;
  saborArticuloId?: string | number;
  idCarritoUnico?: number;
}

type EstadoLineaPedido = 'recibido' | 'preparando' | 'servido';

interface ItemPedido {
  id: number;
  nombre: string;
  precio: number;
  cantidad: number;
  destino: 'cocina' | 'barra';
  estado: EstadoLineaPedido;
  porcentaje_iva?: number;
  tipo_iva?: number;
  alergenos?: string[];
  trazas?: string[];
  notaExtra?: string;
  saborMonster?: string;
  saborArticuloId?: string | number;
  idCarritoUnico?: number;
}

export default function TableOrder() {
  const [mesaNum, setMesaNum] = useState<string>('1');
  const [esTerraza, setEsTerraza] = useState<boolean>(false);
  const [mesaNombre, setMesaNombre] = useState<string>('Mesa 1');
  const [productosCarta, setProductosCarta] = useState<Producto[]>([]);
  const [categoriasDisponibles, setCategoriasDisponibles] = useState<string[]>([]);
  const [categoriaActiva, setCategoriaActiva] = useState<string>('');
  const [loadingCarta, setLoadingCarta] = useState(true);
  const [cocinaAbierta, setCocinaAbierta] = useState(true);
  const [saboresMonster, setSaboresMonster] = useState<SaborMonsterDef[]>(MONSTER_SABORES_DEFAULT);
  const [variedadesRefresco, setVariedadesRefresco] = useState<SaborMonsterDef[]>(REFRESCOS_VARIEDADES_DEFAULT);
  const [variedadesZumoBatido, setVariedadesZumoBatido] = useState<SaborMonsterDef[]>(ZUMOS_BATIDOS_VARIEDADES_DEFAULT);
  const [modalVariedad, setModalVariedad] = useState<{
    prod: Producto;
    tipo: 'monster' | 'refresco' | 'zumo_batido' | 'combinado_refresco' | 'combinado_energetica';
  } | null>(null);
  const [modalNotaItem, setModalNotaItem] = useState<{ idCarritoUnico: number; nombre: string; notaActual: string } | null>(null);
  
  const [carritoActual, setCarritoActual] = useState<Array<Producto & { cantidad: number; idCarritoUnico: number }>>([]);
  const [cuentaMesa, setCuentaMesa] = useState<ItemPedido[]>([]);
  
  // Estados para Combos / Menús
  const [comboActivo, setComboActivo] = useState<Producto | null>(null);
  const [pasoComboActual, setPasoComboActual] = useState(0);
  const [seleccionesCombo, setSeleccionesCombo] = useState<Record<number, OpcionCombo>>({});
  
  const [enviando, setEnviando] = useState(false);
  const [enviandoCuenta, setEnviandoCuenta] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Estados para ticket / recibo digital enviado por correo tras cobro de mesa
  const [ultimoTicketCobrado, setUltimoTicketCobrado] = useState<any | null>(null);
  const [emailRecibo, setEmailRecibo] = useState<string>('');
  const [enviandoEmailTicket, setEnviandoEmailTicket] = useState<boolean>(false);
  const [ticketEnviadoOk, setTicketEnviadoOk] = useState<boolean>(false);
  const [errorEmailTicket, setErrorEmailTicket] = useState<string | null>(null);
  const [excluidosAlergenos, setExcluidosAlergenos] = useState<string[]>([]);
  const [incluirTrazasEnFiltro, setIncluirTrazasEnFiltro] = useState<boolean>(false);
  const [modalAlergenosAbierto, setModalAlergenosAbierto] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);

    let zonaDetectada: 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores' = 'interior';
    let mNum = '1';

    const matchTerrazaFum = hash.match(/terraza-fumadores\/(\d+)/i);
    const matchTerrazaNoFum = hash.match(/terraza-no-fumadores\/(\d+)/i);
    const matchTerraza = hash.match(/terraza\/(\d+)/i);
    const matchMesa = hash.match(/mesa\/(\d+)/i);

    if (matchTerrazaFum && matchTerrazaFum[1]) {
      zonaDetectada = 'terraza_fumadores';
      mNum = matchTerrazaFum[1];
    } else if (matchTerrazaNoFum && matchTerrazaNoFum[1]) {
      zonaDetectada = 'terraza_no_fumadores';
      mNum = matchTerrazaNoFum[1];
    } else if (matchTerraza && matchTerraza[1]) {
      zonaDetectada = 'terraza_no_fumadores';
      mNum = matchTerraza[1];
    } else if (matchMesa && matchMesa[1]) {
      zonaDetectada = 'interior';
      mNum = matchMesa[1];
    } else if (params.get('terraza_fumadores')) {
      zonaDetectada = 'terraza_fumadores';
      mNum = params.get('terraza_fumadores')!.replace(/\D+/g, '') || '1';
    } else if (params.get('terraza_no_fumadores')) {
      zonaDetectada = 'terraza_no_fumadores';
      mNum = params.get('terraza_no_fumadores')!.replace(/\D+/g, '') || '1';
    } else if (params.get('terraza')) {
      zonaDetectada = 'terraza_no_fumadores';
      mNum = params.get('terraza')!.replace(/\D+/g, '') || '1';
    } else if (params.get('mesa')) {
      const mParam = params.get('mesa')!.trim();
      if (/no.?fumadores/i.test(mParam)) {
        zonaDetectada = 'terraza_no_fumadores';
      } else if (/fumadores/i.test(mParam)) {
        zonaDetectada = 'terraza_fumadores';
      } else if (/terraza/i.test(mParam)) {
        zonaDetectada = 'terraza_no_fumadores';
      }
      mNum = mParam.replace(/\D+/g, '') || '1';
    }

    const esZonaTerraza = zonaDetectada !== 'interior';
    const nombreFallback =
      zonaDetectada === 'terraza_fumadores'
        ? `Terraza Fumadores ${mNum}`
        : zonaDetectada === 'terraza_no_fumadores'
        ? `Terraza No Fumadores ${mNum}`
        : `Mesa ${mNum}`;
    setMesaNum(mNum);
    setEsTerraza(esZonaTerraza);
    setMesaNombre(nombreFallback);

    let activo = true;
    let nombreActual = nombreFallback;

    const inicializarMesa = async () => {
      try {
        const zonasConsulta =
          zonaDetectada === 'terraza_no_fumadores'
            ? ['terraza_no_fumadores', 'terraza']
            : [zonaDetectada];
        const { data: mesasData } = await supabase
          .from('mesas_local')
          .select('id, nombre, zona, activa')
          .in('zona', zonasConsulta);

        if (activo && mesasData && mesasData.length > 0) {
          const encontrada = mesasData.find((m: any) => {
            const nom = String(m.nombre || '').trim();
            const numMatch = nom.match(/\d+/);
            return (numMatch && numMatch[0] === mNum) || nom.toLowerCase() === nombreFallback.toLowerCase();
          });
          if (encontrada && encontrada.nombre) {
            nombreActual = String(encontrada.nombre).trim();
            setMesaNombre(nombreActual);
          }
        }
      } catch (err) {
        console.warn('No se pudo resolver nombre exacto desde mesas_local:', err);
      }

      if (!activo) return;
      cargarConfiguracion();
      cargarProductosCarta();
      cargarCuentaDesdeSupabase(nombreActual);
      cargarUltimoTicketCobrado(nombreActual, mNum);
    };

    inicializarMesa();

    const channel = supabase
      .channel(`mesa-${zonaDetectada}-${mNum}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comandas_cocina' },
        (payload: any) => {
          const comanda = payload.new || payload.old;
          if (
            !comanda ||
            String(comanda.mesa || '').trim().toLowerCase() !== nombreActual.toLowerCase()
          ) {
            return;
          }
          if (
            payload.new &&
            ((payload.new.tipo_destino === 'cuenta' && payload.new.estado === 'servido') ||
              payload.new.pagado === true)
          ) {
            setCuentaMesa([]);
            setCarritoActual([]);
            localStorage.removeItem(`nexus_mesa_${zonaDetectada}_${mNum}_cuenta`);
            setMensaje('¡Cuenta cobrada con éxito! Gracias por vuestra visita.');
            cargarUltimoTicketCobrado(nombreActual, mNum);
          } else {
            cargarCuentaDesdeSupabase(nombreActual);
          }
        }
      )
      .on(
        'postgres_changes', 
        { event: '*', schema: 'public', table: 'configuracion_local' }, 
        () => {
          cargarConfiguracion();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'productos_carta' },
        () => {
          cargarProductosCarta();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'articulos_cafeteria' },
        () => {
          cargarProductosCarta();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categorias_cafeteria' },
        () => {
          cargarProductosCarta();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_diario_semanal' },
        () => {
          cargarProductosCarta();
        }
      )
      .subscribe();

    return () => {
      activo = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const cargarConfiguracion = async () => {
    try {
      const { data, error } = await supabase
        .from('configuracion_local')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        console.error('Error al cargar configuración de mesa digital:', error);
        return;
      }

      if (data) {
        setCocinaAbierta(Boolean(data.cocina_abierta));
      }
    } catch (err) {
      console.error('Excepción al cargar configuración de mesa digital:', err);
    }
  };

  const cargarProductosCarta = async () => {
    setLoadingCarta(true);
    try {
      const [{ data, error }, { data: articulosInv }, { data: catsDb }, { data: menuSemanalDb }] = await Promise.all([
        supabase
          .from('productos_carta')
          .select('*')
          .eq('activo', true)
          .order('id', { ascending: true }),
        supabase
          .from('articulos_cafeteria')
          .select('id, nombre, destino, tipo_iva, porcentaje_iva, alergenos, trazas, es_combo, opciones_combo, vendible_tpv, stock_actual, activo'),
        supabase
          .from('categorias_cafeteria')
          .select('nombre, orden')
          .eq('activo', true)
          .neq('nombre', 'Materia Prima (Interno)')
          .order('orden', { ascending: true }),
        supabase
          .from('menu_diario_semanal')
          .select('dia_semana, orden, primeros, segundos, postres, activo')
          .order('orden', { ascending: true })
      ]);

      if (error) {
        console.error('Error al cargar productos de la carta:', error);
        return;
      }

      const saboresDb = (articulosInv || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && String(a.nombre || '').toLowerCase().startsWith('monster '))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setSaboresMonster(saboresDb.length > 0 ? saboresDb : MONSTER_SABORES_DEFAULT);

      const refrescosDb = (articulosInv || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && esVariedadRefrescoInterna(a.nombre))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setVariedadesRefresco(refrescosDb.length > 0 ? refrescosDb : REFRESCOS_VARIEDADES_DEFAULT);

      const zumosBatidosDb = (articulosInv || [])
        .filter((a: any) => a.activo !== false && a.vendible_tpv === false && esVariedadZumoBatidoInterna(a.nombre))
        .map((a: any) => ({
          id: a.id,
          nombre: String(a.nombre).trim(),
          stock_actual: Number(a.stock_actual ?? 0)
        }));
      setVariedadesZumoBatido(zumosBatidosDb.length > 0 ? zumosBatidosDb : ZUMOS_BATIDOS_VARIEDADES_DEFAULT);

      const menuHoy = resolverMenuHoyDesdeFilas(menuSemanalDb || []);

      if (data && data.length > 0) {
        const mapaPorId = new Map<string, any>();
        const mapaPorNombre = new Map<string, any>();
        (articulosInv || []).forEach((art: any) => {
          if (art.id) mapaPorId.set(String(art.id), art);
          if (art.nombre) mapaPorNombre.set(String(art.nombre).trim().toLowerCase(), art);
        });

        const productosNormalizados: Producto[] = data
          .filter((p: any) => p.activo === true && !esProductoLibre(p.nombre, p.categoria))
          .map((p: any) => {
            const artVinculado =
              (p.articulo_inventario_id && mapaPorId.get(String(p.articulo_inventario_id))) ||
              mapaPorNombre.get(String(p.nombre || '').trim().toLowerCase());
            const ivaRaw = Number(
              p.porcentaje_iva ?? p.tipo_iva ?? artVinculado?.porcentaje_iva ?? artVinculado?.tipo_iva ?? 10
            );
            const ivaFinal = ivaRaw === 21 ? 21 : 10;
            const destRaw = String(p.destino || artVinculado?.destino || '').trim().toLowerCase();
            const alergenosProd = normalizarListaAlergenos(
              Array.isArray(p.alergenos) && p.alergenos.length > 0 ? p.alergenos : artVinculado?.alergenos
            );
            const trazasProd = normalizarListaAlergenos(
              Array.isArray(p.trazas) && p.trazas.length > 0 ? p.trazas : artVinculado?.trazas
            );

            const nombreNorm = String(p.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
            const esMedio = nombreNorm.includes('medio menu');
            const esMenuDia = !esMedio && (nombreNorm.includes('menu del dia') || nombreNorm === 'menu');

            let opcionesComboFinal =
              Array.isArray(p.opciones_combo) && p.opciones_combo.length > 0
                ? p.opciones_combo
                : Array.isArray(artVinculado?.opciones_combo)
                ? artVinculado.opciones_combo
                : [];

            if ((esMenuDia || esMedio) && menuHoy) {
              const dinamicas = construirOpcionesComboDesdeMenu(menuHoy, esMedio);
              if (dinamicas.length > 0) {
                opcionesComboFinal = dinamicas;
              }
            }

            return {
              ...p,
              destino: destRaw === 'cocina' ? 'cocina' : 'barra',
              porcentaje_iva: ivaFinal,
              tipo_iva: ivaFinal,
              es_combo: Boolean(p.es_combo || artVinculado?.es_combo || ((esMenuDia || esMedio) && opcionesComboFinal.length > 0)),
              opciones_combo: opcionesComboFinal,
              alergenos: alergenosProd,
              trazas: trazasProd
            };
          });

        setProductosCarta(productosNormalizados);
        const ordenDb = new Map<string, number>();
        (catsDb || []).forEach((c: any, idx: number) => {
          ordenDb.set(String(c.nombre || '').trim().toLowerCase(), Number(c.orden ?? idx + 1));
        });

        const catsUnicas = (Array.from(new Set(productosNormalizados.map((p) => p.categoria || 'Cafetería'))) as string[])
          .sort((a, b) => {
            const ordA = ordenDb.get(a.trim().toLowerCase()) ?? 999;
            const ordB = ordenDb.get(b.trim().toLowerCase()) ?? 999;
            return ordA - ordB;
          });
        if (catsUnicas.length > 0) {
          setCategoriasDisponibles(catsUnicas);
          setCategoriaActiva(prev => catsUnicas.includes(prev) ? prev : catsUnicas[0]);
        }
      } else {
        setProductosCarta([]);
      }
    } catch (err) {
      console.error('Excepción al cargar productos de la carta:', err);
    } finally {
      setLoadingCarta(false);
    }
  };

  const cargarCuentaDesdeSupabase = async (nombreMesa: string) => {
    try {
      const { data, error } = await supabase
        .from('comandas_cocina')
        .select('*')
        .ilike('mesa', nombreMesa)
        .neq('tipo_destino', 'cuenta')
        .eq('pagado', false)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Error al cargar cuenta de la mesa:', error);
        return;
      }

      if (data && data.length > 0) {
        const itemsAcumulados: ItemPedido[] = [];
        data.forEach((comanda: any) => {
          if (comanda.items && Array.isArray(comanda.items)) {
            comanda.items.forEach((it: any) => {
              const nombreItem = String(it.nombre || '');
              if (nombreItem.startsWith('🍲 LISTO PARA RECOGER:')) {
                return;
              }

              const esServido =
                Boolean(it.entregado) ||
                it.estado_cocina === 'servido' ||
                comanda.estado === 'servido';
              const esPreparando =
                !esServido &&
                (Boolean(it.listo) ||
                  it.estado_cocina === 'listo' ||
                  it.estado_cocina === 'en_preparacion' ||
                  comanda.estado === 'listo' ||
                  comanda.estado === 'en_preparacion');
              const estadoItem: EstadoLineaPedido = esServido
                ? 'servido'
                : esPreparando
                ? 'preparando'
                : 'recibido';

              const existente = itemsAcumulados.find(
                (x) =>
                  x.nombre === it.nombre &&
                  Number(x.precio) === Number(it.precio || 0) &&
                  x.estado === estadoItem
              );
              if (existente) {
                existente.cantidad += Number(it.cantidad) || 1;
              } else {
                const ivaItem = Number(it.porcentaje_iva ?? it.tipo_iva ?? 10) === 21 ? 21 : 10;
                itemsAcumulados.push({
                  id: Math.random(),
                  nombre: it.nombre,
                  precio: Number(it.precio || 0),
                  cantidad: Number(it.cantidad) || 1,
                  destino: comanda.tipo_destino === 'cocina' ? 'cocina' : 'barra',
                  estado: estadoItem,
                  porcentaje_iva: ivaItem,
                  tipo_iva: ivaItem,
                });
              }
            });
          }
        });
        setCuentaMesa(itemsAcumulados);
      } else {
        setCuentaMesa([]);
      }
    } catch (err) {
      console.error('Excepción al cargar cuenta de la mesa:', err);
    }
  };

  const cargarUltimoTicketCobrado = async (nombreMesa: string, mNum: string) => {
    try {
      const { data, error } = await supabase
        .from('facturas_tickets')
        .select('*')
        .or(`mesa.ilike.${nombreMesa},mesa.eq.${mNum}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        // Comprobar que el ticket sea de las últimas 3 horas
        const fechaTicket = new Date(data.created_at || data.fecha_expedicion).getTime();
        const ahora = Date.now();
        if (ahora - fechaTicket <= 3 * 60 * 60 * 1000) {
          setUltimoTicketCobrado(data);
          setTicketEnviadoOk(false);
          setErrorEmailTicket(null);
        }
      }
    } catch (err) {
      console.warn('No se pudo verificar el último ticket cobrado de la mesa:', err);
    }
  };

  const enviarTicketPorCorreo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailRecibo.trim() || !ultimoTicketCobrado || enviandoEmailTicket) return;

    setEnviandoEmailTicket(true);
    setErrorEmailTicket(null);

    try {
      const res = await fetch('/api/send-ticket-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailRecibo.trim(),
          ticket: ultimoTicketCobrado
        })
      });

      const resJson = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(resJson.error || 'No se pudo enviar el correo.');
      }

      setTicketEnviadoOk(true);

      // Vincular email en facturas_tickets si la columna existe
      supabase
        .from('facturas_tickets')
        .update({ cliente_email: emailRecibo.trim() })
        .eq('id', ultimoTicketCobrado.id)
        .then(() => {});
    } catch (err: any) {
      console.error('Error enviando ticket:', err);
      setErrorEmailTicket(err.message || 'Error al conectar con el servidor de correo');
    } finally {
      setEnviandoEmailTicket(false);
    }
  };

  const clickAgregarAlCarrito = (prod: Producto) => {
    if (esProductoMonster(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'monster' });
      return;
    }
    if (esProductoRefresco(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'refresco' });
      return;
    }
    if (esProductoZumoBatido(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'zumo_batido' });
      return;
    }
    if (esProductoCombinadoRefresco(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'combinado_refresco' });
      return;
    }
    if (esProductoCombinadoEnergetica(prod.nombre)) {
      setModalVariedad({ prod, tipo: 'combinado_energetica' });
      return;
    }
    if (prod.es_combo && prod.opciones_combo && prod.opciones_combo.length > 0) {
      setComboActivo(prod);
      setPasoComboActual(0);
      setSeleccionesCombo({});
    } else {
      setCarritoActual(prev => {
        const existe = prev.find(p => p.id === prod.id && !p.notaExtra && !p.saborMonster);
        if (existe) {
          return prev.map(p => p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p);
        }
        return [...prev, { ...prod, cantidad: 1, idCarritoUnico: Date.now() + Math.random() }];
      });
      setMensaje(null);
    }
  };

  const confirmarVariedad = (variedad: SaborMonsterDef) => {
    if (!modalVariedad) return;
    const { prod, tipo } = modalVariedad;
    const nombreConVariedad =
      tipo === 'monster'
        ? `Monster (${variedad.nombre.replace(/^Monster\s+/i, '')})`
        : tipo === 'refresco'
        ? `Refresco (${variedad.nombre})`
        : tipo === 'zumo_batido'
        ? `Zumo / Batido (${variedad.nombre})`
        : `Combinado (${variedad.nombre})`;
    setCarritoActual(prev => {
      const existe = prev.find(p => p.id === prod.id && p.saborMonster === variedad.nombre && !p.notaExtra);
      if (existe) {
        return prev.map(p => p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p);
      }
      return [
        ...prev,
        {
          ...prod,
          nombre: nombreConVariedad,
          saborMonster: variedad.nombre,
          saborArticuloId: variedad.id,
          cantidad: 1,
          idCarritoUnico: Date.now() + Math.random()
        }
      ];
    });
    setModalVariedad(null);
    setMensaje(null);
  };

  const confirmarCombo = (seleccionesFinales: Record<number, OpcionCombo>) => {
    if (!comboActivo) return;
    
    const baseId = Date.now();
    const itemsNuevos: Array<Producto & { cantidad: number; idCarritoUnico: number }> = [];

    itemsNuevos.push({ 
      ...comboActivo, 
      id: baseId,
      idCarritoUnico: baseId,
      cantidad: 1 
    });

    const opcionesLength = comboActivo.opciones_combo?.length || 0;
    for (let idx = 0; idx < opcionesLength; idx++) {
      const seleccion = seleccionesFinales[idx];
      if (seleccion) {
        itemsNuevos.push({
          id: baseId + idx + 1,
          idCarritoUnico: baseId + idx + 1,
          nombre: ` ├─ ${seleccion.nombre}`,
          precio: 0,
          categoria: comboActivo.categoria,
          destino: seleccion.destino,
          porcentaje_iva: comboActivo.porcentaje_iva ?? 10,
          tipo_iva: comboActivo.tipo_iva ?? 10,
          cantidad: 1
        });
      }
    }

    setCarritoActual(prev => [...prev, ...itemsNuevos]);
    setComboActivo(null);
    setSeleccionesCombo({});
    setPasoComboActual(0);
    setMensaje(`¡${comboActivo.nombre} añadido al pedido!`);
  };

  const cambiarCantidadCarrito = (idCarritoUnico: number, delta: number) => {
    setCarritoActual((prev) => {
      const idx = prev.findIndex((p) => p.idCarritoUnico === idCarritoUnico);
      if (idx === -1) return prev;

      const item = prev[idx];
      const nuevaCant = item.cantidad + delta;

      if (nuevaCant > 0) {
        return prev.map((p, i) => (i === idx ? { ...p, cantidad: nuevaCant } : p));
      }

      // Si se elimina un combo padre, eliminamos también sus sub-líneas "├─" asociadas
      const resultado: Array<Producto & { cantidad: number; idCarritoUnico: number }> = [];
      let saltandoHijosCombo = false;
      for (let i = 0; i < prev.length; i++) {
        if (i === idx) {
          saltandoHijosCombo = !prev[i].nombre.includes('├─');
          continue;
        }
        if (saltandoHijosCombo) {
          if (prev[i].nombre.includes('├─')) {
            continue;
          } else {
            saltandoHijosCombo = false;
          }
        }
        resultado.push(prev[i]);
      }
      return resultado;
    });
  };

  const obtenerCantidadEnCarrito = (prod: Producto): number => {
    if (
      prod.es_combo ||
      esProductoMonster(prod.nombre) ||
      esProductoRefresco(prod.nombre) ||
      esProductoZumoBatido(prod.nombre) ||
      esProductoCombinadoRefresco(prod.nombre) ||
      esProductoCombinadoEnergetica(prod.nombre)
    ) {
      return carritoActual
        .filter((p) => !p.nombre.includes('├─') && (p.id === prod.id || p.nombre === prod.nombre))
        .reduce((acc, p) => acc + p.cantidad, 0);
    }
    return carritoActual
      .filter((p) => p.id === prod.id)
      .reduce((acc, p) => acc + p.cantidad, 0);
  };

  const restarProductoDesdeCarta = (prod: Producto) => {
    if (
      prod.es_combo ||
      esProductoMonster(prod.nombre) ||
      esProductoRefresco(prod.nombre) ||
      esProductoZumoBatido(prod.nombre) ||
      esProductoCombinadoRefresco(prod.nombre) ||
      esProductoCombinadoEnergetica(prod.nombre)
    ) {
      const padres = carritoActual.filter(
        (p) => !p.nombre.includes('├─') && (p.id === prod.id || p.nombre === prod.nombre)
      );
      const ultimo = padres[padres.length - 1];
      if (ultimo) {
        cambiarCantidadCarrito(ultimo.idCarritoUnico, -1);
      }
      return;
    }
    const coincidencia = carritoActual.find((p) => p.id === prod.id);
    if (coincidencia) {
      cambiarCantidadCarrito(coincidencia.idCarritoUnico, -1);
    }
  };

  const totalCarritoActual = redondearMoneda(
    carritoActual.reduce((acc, item) => acc + (Number(item.precio) * item.cantidad), 0)
  );
  const totalCuentaAcumulada = redondearMoneda(
    cuentaMesa.reduce((acc, item) => acc + (Number(item.precio) * item.cantidad), 0)
  );

  const enviarPedido = async () => {
    if (carritoActual.length === 0 || enviando) return;
    
    const esDestinoCocina = (item: Producto) => {
      const dest = String(item.destino || '').trim().toLowerCase();
      const cat = String(item.categoria || '').trim().toLowerCase();
      if (dest === 'cocina') return true;
      if (
        !dest &&
        (cat.includes('cocina') ||
          cat.includes('tapa') ||
          cat.includes('comida') ||
          cat.includes('bocadillo') ||
          cat.includes('hamburguesa') ||
          cat.includes('racion') ||
          cat.includes('ración') ||
          cat.includes('plato') ||
          cat.includes('pizza') ||
          cat.includes('menu') ||
          cat.includes('menú'))
      ) {
        return true;
      }
      return false;
    };
    const itemsCocina = carritoActual.filter(i => esDestinoCocina(i));
    if (itemsCocina.length > 0 && !cocinaAbierta) {
      alert("Lo sentimos, la cocina acaba de cerrar. Por favor, retira los platos de comida de tu pedido para poder enviar las bebidas.");
      return;
    }

    setEnviando(true);
    setMensaje(null);

    const itemsBarra = carritoActual.filter(i => !esDestinoCocina(i));
    const ticketNum = Math.floor(1000 + Math.random() * 9000).toString();

    const mapearItem = (i: Producto & { cantidad: number }, destinoForzado: 'cocina' | 'barra', stockDescontado = false) => {
      const ivaProd = Number(i.porcentaje_iva ?? i.tipo_iva ?? 10) === 21 ? 21 : 10;
      return {
        producto_id: i.id,
        articulo_inventario_id: i.articulo_inventario_id || undefined,
        sabor_articulo_id: i.saborArticuloId || undefined,
        nombre: i.nombre,
        precio: Number(i.precio),
        cantidad: i.cantidad,
        variante: i.saborMonster || '',
        categoria: i.categoria || (destinoForzado === 'cocina' ? 'Cocina' : 'General'),
        destino: destinoForzado,
        porcentaje_iva: ivaProd,
        tipo_iva: ivaProd,
        notas: i.notaExtra || '',
        comentarios: i.notaExtra ? `Pedido desde QR mesa | NOTA: ${i.notaExtra}` : 'Pedido desde QR mesa',
        es_menu: (i.categoria || '').toLowerCase().includes('menu'),
        stock_descontado: stockDescontado
      };
    };

    try {
      if (!navigator.onLine) {
        throw new Error('OFFLINE_NETWORK');
      }

      const promesas = [];

      if (itemsCocina.length > 0) {
        promesas.push(
          supabase.from('comandas_cocina').insert([{
            ticket_number: ticketNum,
            mesa: mesaNombre,
            tipo_destino: 'cocina',
            estado: 'pendiente',
            pagado: false,
            items: itemsCocina.map(i => mapearItem(i, 'cocina', true))
          }])
        );
      }

      if (itemsBarra.length > 0) {
        promesas.push(
          supabase.from('comandas_cocina').insert([{
            ticket_number: ticketNum,
            mesa: mesaNombre,
            tipo_destino: 'barra',
            estado: 'pendiente',
            pagado: false,
            items: itemsBarra.map(i => mapearItem(i, esDestinoCocina(i) ? 'cocina' : 'barra', true))
          }])
        );
      }

      const resultados = await Promise.all(promesas);
      const errorInsercion = resultados.find(r => r.error)?.error;
      if (errorInsercion) throw errorInsercion;

      // Descontar stock de forma atómica (CAS), incluyendo escandallos y Kardex
      await descontarStockVenta(
        carritoActual.map(i => ({
          id: i.id,
          producto_id: i.id,
          articulo_inventario_id: i.articulo_inventario_id,
          sabor_articulo_id: i.saborArticuloId ? String(i.saborArticuloId) : null,
          nombre: i.nombre,
          precio: Number(i.precio),
          cantidad: i.cantidad
        })),
        { usuario: 'Cliente QR', origen: `QR ${mesaNombre}` }
      );
      
      setCarritoActual([]);
      await cargarCuentaDesdeSupabase(mesaNombre);
      setMensaje('¡Pedido enviado correctamente! Tu cuenta ha sido actualizada.');
    } catch (err: any) {
      try {
        const raw = localStorage.getItem('pedidos_offline');
        const cola = raw ? JSON.parse(raw) : [];
        const itemsCombinados = [
          ...itemsCocina.map(i => mapearItem(i, 'cocina')),
          ...itemsBarra.map(i => mapearItem(i, esDestinoCocina(i) ? 'cocina' : 'barra'))
        ];
        cola.push({
          id_local: `offline_qr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          fecha: new Date().toISOString(),
          tipo_operacion: 'comanda',
          mesa: mesaNombre,
          ticket_number: ticketNum,
          total: totalCarritoActual,
          pagado: false,
          items_cocina: itemsCocina.map(i => mapearItem(i, 'cocina')),
          items_barra: itemsBarra.map(i => mapearItem(i, esDestinoCocina(i) ? 'cocina' : 'barra')),
          items: itemsCombinados
        });
        localStorage.setItem('pedidos_offline', JSON.stringify(cola));
        window.dispatchEvent(new CustomEvent('pedidos-offline-actualizados'));
      } catch {
        // Ignorar fallo de cuota localStorage
      }
      setCarritoActual([]);
      setMensaje('📦 Pedido guardado en cola local offline');
    } finally {
      setEnviando(false);
    }
  };

  const pedirCuenta = async () => {
    if (totalCuentaAcumulada === 0 || enviandoCuenta) return;
    setEnviandoCuenta(true);
    try {
      const ticketNum = Math.floor(1000 + Math.random() * 9000).toString();
      const { error } = await supabase.from('comandas_cocina').insert([{
        ticket_number: ticketNum,
        mesa: mesaNombre,
        tipo_destino: 'cuenta',
        estado: 'pendiente',
        pagado: false,
        items: [{ 
          nombre: '¡EL CLIENTE PIDE LA CUENTA!', 
          cantidad: 1, 
          variante: '', 
          comentarios: `Total cuenta: ${totalCuentaAcumulada.toFixed(2)} €` 
        }]
      }]);

      if (error) throw error;

      setMensaje('¡Cuenta solicitada! Un camarero se acercará en breve.');
    } catch (err: any) {
      setMensaje('Error al solicitar la cuenta: ' + (err?.message || 'Error desconocido'));
    } finally {
      setEnviandoCuenta(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06070a] text-slate-100 flex flex-col justify-between selection:bg-cyan-500 selection:text-black relative">
      {!isOnline && (
        <div className="bg-rose-600/95 text-white text-xs font-black py-2 px-4 text-center sticky top-0 z-50 shadow-lg">
          🔴 Sin conexión · Modo Offline activo
        </div>
      )}
      
      {comboActivo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-cyan-500/30 rounded-3xl p-6 shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center mb-5 border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-cyan-400">Configurando tu pedido:</span>
                <h3 className="text-xl font-black text-white">{comboActivo.nombre}</h3>
              </div>
              <button 
                onClick={() => { 
                  setComboActivo(null); 
                  setPasoComboActual(0); 
                  setSeleccionesCombo({}); 
                }} 
                className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <X className="h-5 w-5"/>
              </button>
            </div>
            
            <div className="space-y-4">
               <h4 className="text-cyan-400 font-bold text-sm bg-cyan-950/30 p-3 rounded-xl border border-cyan-500/20">
                 Paso {pasoComboActual + 1} de {comboActivo.opciones_combo?.length}: {comboActivo.opciones_combo?.[pasoComboActual].titulo}
               </h4>
               
               <div className="grid grid-cols-1 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {comboActivo.opciones_combo?.[pasoComboActual].opciones.map((opcion, idx) => (
                    <button 
                      key={idx}
                      onClick={() => {
                         const nuevasSel = {...seleccionesCombo, [pasoComboActual]: opcion};
                         setSeleccionesCombo(nuevasSel);
                         
                         if (pasoComboActual < (comboActivo.opciones_combo?.length || 0) - 1) {
                            setPasoComboActual(prev => prev + 1);
                         } else {
                            confirmarCombo(nuevasSel);
                         }
                      }}
                      className="p-4 rounded-xl border border-white/10 bg-black/60 hover:border-cyan-400 hover:bg-cyan-950/40 text-left transition-all flex items-center justify-between group cursor-pointer"
                    >
                      <span className="font-bold text-slate-200 text-sm group-hover:text-cyan-400">{opcion.nombre}</span>
                      <Plus className="h-4 w-4 text-slate-600 group-hover:text-cyan-400" />
                    </button>
                  ))}
               </div>
            </div>
          </div>
        </div>
      )}

      <header className="border-b border-white/10 bg-[#08090d]/90 backdrop-blur px-5 py-4 sticky top-0 z-40 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center font-black">
            {esTerraza ? `T${mesaNum}` : `M${mesaNum}`}
          </div>
          <div>
            <h1 className="font-bold text-white text-base">NEXUS MESA DIGITAL</h1>
            <p className="text-[11px] text-slate-400 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-cyan-400" /> {mesaNombre} · Chinales 45
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={pedirCuenta}
          disabled={enviandoCuenta || totalCuentaAcumulada === 0}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white font-bold text-xs shadow-lg transition-all ${
            enviandoCuenta || totalCuentaAcumulada === 0 
              ? 'bg-slate-700 opacity-50 cursor-not-allowed' 
              : 'bg-gradient-to-r from-rose-600 to-orange-600 active:scale-95 cursor-pointer'
          }`}
        >
          <ReceiptText className="h-4 w-4" />
          <span>{enviandoCuenta ? 'Avisando...' : 'Pedir Cuenta'}</span>
        </button>
      </header>

      <main className={`max-w-3xl w-full mx-auto p-4 space-y-6 ${carritoActual.length > 0 ? 'pb-72' : 'pb-24'}`}>
        
        {/* RECIBO DIGITAL DE LA ÚLTIMA COMANDA COBRADA */}
        {cuentaMesa.length === 0 && ultimoTicketCobrado && (
          <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-[#0b1322] to-[#07192f] border border-cyan-500/40 space-y-3 shadow-2xl animate-slide-up">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
                  <Receipt className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400">Última Comanda Cobrada</span>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    Ticket #{ultimoTicketCobrado.numero_completo} · {Number(ultimoTicketCobrado.total_final).toFixed(2)} €
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {mesaNombre} · {new Date(ultimoTicketCobrado.fecha_expedicion || ultimoTicketCobrado.created_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUltimoTicketCobrado(null)}
                className="text-slate-500 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
                title="Cerrar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ticketEnviadoOk ? (
              <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>¡Ticket enviado con éxito a {emailRecibo}! Revisa tu bandeja de entrada o spam.</span>
              </div>
            ) : (
              <form onSubmit={enviarTicketPorCorreo} className="pt-1 space-y-2">
                <p className="text-xs text-slate-300">
                  ¿Quieres recibir el desglose de tu ticket legal y justificante de compra por email?
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    required
                    placeholder="Introduce tu correo (ej: cliente@email.com)"
                    value={emailRecibo}
                    onChange={(e) => setEmailRecibo(e.target.value)}
                    className="flex-1 bg-black/60 border border-white/20 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-cyan-400 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={enviandoEmailTicket}
                    className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="h-4 w-4" />
                    <span>{enviandoEmailTicket ? 'Enviando...' : 'Enviar Recibo'}</span>
                  </button>
                </div>
                {errorEmailTicket && (
                  <p className="text-xs text-rose-400 font-bold">{errorEmailTicket}</p>
                )}
              </form>
            )}
          </div>
        )}

        {cuentaMesa.length > 0 && (
          <div className="p-4 rounded-3xl bg-[#0d0f17] border border-cyan-500/30 space-y-3 shadow-xl animate-fade-in">
            <div className="flex items-center justify-between pb-2 border-b border-white/10 text-cyan-400 font-bold text-xs uppercase tracking-wider">
              <span className="flex items-center gap-1.5"><ShoppingCart className="h-4 w-4" /> Tu Cuenta Acumulada</span>
              <span className="font-mono text-sm">{totalCuentaAcumulada.toFixed(2)} €</span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {cuentaMesa.map((item, idx) => {
                const badgeConfig =
                  item.estado === 'servido'
                    ? {
                        label: '✅ Servido',
                        className: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      }
                    : item.estado === 'preparando'
                    ? {
                        label: '🔥 Preparando',
                        className: 'bg-amber-950/60 text-amber-300 border-amber-500/40 animate-pulse'
                      }
                    : {
                        label: '🕒 Recibido',
                        className: 'bg-cyan-950/60 text-cyan-300 border-cyan-500/30'
                      };

                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-2 text-xs bg-black/40 px-3 py-2 rounded-xl border border-white/5 ${
                      item.nombre.includes('├─') ? 'opacity-70 pl-6' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="text-white font-medium break-words">
                        <span className="text-cyan-400 font-mono font-bold mr-2">{item.cantidad}x</span>
                        {item.nombre}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border shrink-0 ${badgeConfig.className}`}
                      >
                        {badgeConfig.label}
                      </span>
                    </div>
                    <span className="font-mono text-slate-300 shrink-0">
                      {item.nombre.includes('├─')
                        ? ''
                        : `${redondearMoneda(Number(item.precio) * item.cantidad).toFixed(2)} €`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <FiltroAlergenosBar
          excluidos={excluidosAlergenos}
          onToggleExcluido={(id) =>
            setExcluidosAlergenos((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onLimpiarFiltros={() => {
            setExcluidosAlergenos([]);
            setIncluirTrazasEnFiltro(false);
          }}
          incluirTrazas={incluirTrazasEnFiltro}
          onToggleIncluirTrazas={() => setIncluirTrazasEnFiltro((v) => !v)}
          onAbrirTablaAlergenos={() => setModalAlergenosAbierto(true)}
          totalOcultos={
            productosCarta.filter(
              (p) => !cumpleFiltroAlergenos(p.alergenos, p.trazas, excluidosAlergenos, incluirTrazasEnFiltro)
            ).length
          }
        />

        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
          {categoriasDisponibles.map((cat) => {
            const esCocina = cat.toLowerCase().includes('cocina') || cat.toLowerCase().includes('tapa') || cat.toLowerCase().includes('menu');
            const bloqueado = esCocina && !cocinaAbierta;

            return (
              <button
                key={cat}
                onClick={() => {
                  if (bloqueado) return;
                  setCategoriaActiva(cat);
                }}
                disabled={bloqueado}
                className={`px-4 py-2 rounded-2xl text-xs font-bold shrink-0 transition-all flex items-center gap-1.5 ${
                  bloqueado
                    ? 'bg-rose-950/20 text-rose-500/50 border border-rose-900/30 cursor-not-allowed opacity-60'
                    : categoriaActiva === cat
                    ? 'bg-cyan-500 text-slate-950 shadow-md font-black cursor-pointer'
                    : 'bg-white/5 text-slate-400 cursor-pointer'
                }`}
              >
                <span>{cat}</span> {bloqueado && <Lock className="h-3 w-3" />}
              </button>
            );
          })}
        </div>

        {loadingCarta ? (
          <div className="text-center py-20 text-slate-500 text-sm">Cargando carta...</div>
        ) : !cocinaAbierta && (categoriaActiva.toLowerCase().includes('cocina') || categoriaActiva.toLowerCase().includes('tapa') || categoriaActiva.toLowerCase().includes('menu')) ? (
          <div className="text-center py-16 px-4 bg-rose-950/20 border border-rose-900/50 rounded-3xl">
            <Lock className="h-10 w-10 text-rose-500 mx-auto mb-3 opacity-80" />
            <h3 className="text-rose-400 font-bold text-lg mb-1">Cocina Cerrada</h3>
            <p className="text-xs text-rose-300/70">En este momento solo estamos sirviendo productos de cafetería y bebida.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {productosCarta
              .filter(p => {
                const catProd = (p.categoria || '').trim().toLowerCase();
                const catActiva = categoriaActiva.trim().toLowerCase();
                const matchCat = !catProd || catProd === catActiva || catProd.includes(catActiva) || catActiva.includes(catProd);
                if (!matchCat) return false;
                return cumpleFiltroAlergenos(p.alergenos, p.trazas, excluidosAlergenos, incluirTrazasEnFiltro);
              })
              .map((prod) => {
                const cantidadEnCarrito = obtenerCantidadEnCarrito(prod);

                return (
                  <div
                    key={prod.id}
                    className={`p-3.5 rounded-2xl bg-[#0d0f17] border flex items-center justify-between gap-3 shadow-md transition-all ${
                      cantidadEnCarrito > 0
                        ? 'border-cyan-500/60 bg-cyan-950/25 shadow-[0_0_15px_rgba(6,182,212,0.12)]'
                        : prod.es_combo
                        ? 'border-cyan-500/40 bg-cyan-950/20'
                        : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {prod.imagen_url ? (
                        <img
                          src={prod.imagen_url}
                          alt={prod.nombre}
                          className="h-14 w-14 rounded-xl object-cover border border-white/10 shrink-0"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <h4 className="font-bold text-white text-sm flex items-center gap-1.5 flex-wrap leading-tight">
                          <span className="break-words">{prod.nombre}</span>
                          {prod.es_combo && (
                            <span className="text-[9px] bg-cyan-500 text-slate-950 px-1.5 py-0.5 rounded font-black uppercase shrink-0">
                              Opciones
                            </span>
                          )}
                        </h4>
                        <span className="font-mono text-cyan-400 font-bold text-xs mt-1 block">
                          {Number(prod.precio).toFixed(2)} €
                        </span>
                        <AlergenosBadges alergenos={prod.alergenos} trazas={prod.trazas} compact />
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-1.5 rounded-xl p-1 border shrink-0 transition-colors ${
                        cantidadEnCarrito > 0
                          ? 'bg-cyan-950/60 border-cyan-500/50'
                          : 'bg-black/40 border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={cantidadEnCarrito === 0}
                        onClick={() => restarProductoDesdeCarta(prod)}
                        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-all ${
                          cantidadEnCarrito > 0
                            ? 'bg-white/10 hover:bg-white/20 text-white active:scale-95 cursor-pointer'
                            : 'text-slate-600 cursor-not-allowed opacity-40'
                        }`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>

                      <span
                        className={`font-mono font-black text-sm w-6 text-center ${
                          cantidadEnCarrito > 0 ? 'text-cyan-300' : 'text-slate-500'
                        }`}
                      >
                        {cantidadEnCarrito}
                      </span>

                      <button
                        type="button"
                        onClick={() => clickAgregarAlCarrito(prod)}
                        className="h-8 w-8 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center active:scale-95 transition-transform cursor-pointer shadow-sm font-bold"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {mensaje && (
          <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/40 text-cyan-300 text-xs text-center font-semibold flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{mensaje}</span>
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d0f17] p-3.5 flex items-start gap-2.5 text-[11px] text-slate-400 leading-relaxed">
              <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <p>{AVISO_LEGAL_CARTA}</p>
            </div>
          </div>
        )}
      </main>

      <TablaAlergenosModal
        abierto={modalAlergenosAbierto}
        onCerrar={() => setModalAlergenosAbierto(false)}
        productos={productosCarta.map((p) => ({
          id: p.id,
          nombre: p.nombre,
          categoria: p.categoria,
          precioTexto: `${Number(p.precio).toFixed(2).replace('.', ',')} €`,
          alergenos: p.alergenos,
          trazas: p.trazas
        }))}
      />

      {carritoActual.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-[#0c0e17]/95 backdrop-blur-md border-t border-cyan-500/40 p-4 shadow-2xl z-50 animate-slide-up">
          <div className="max-w-3xl mx-auto space-y-3">
            <div className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center justify-between">
              <span>Añadido al pedido:</span>
              <span className="font-mono">{totalCarritoActual.toFixed(2)} €</span>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
              {carritoActual.map((item) => (
                <div 
                  key={item.idCarritoUnico} 
                  className={`flex flex-col gap-1.5 text-xs bg-cyan-950/20 p-2.5 rounded-xl border border-cyan-500/20 ${
                    item.nombre.includes('├─') ? 'pl-6' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white truncate max-w-[160px] sm:max-w-[260px]">{item.nombre}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-cyan-400 font-bold">
                        {item.nombre.includes('├─') ? '' : `${redondearMoneda(Number(item.precio) * item.cantidad).toFixed(2)} €`}
                      </span>
                      {!item.nombre.includes('├─') && (
                        <button
                          type="button"
                          onClick={() => setModalNotaItem({ idCarritoUnico: item.idCarritoUnico, nombre: item.nombre, notaActual: item.notaExtra || '' })}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            item.notaExtra
                              ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                              : 'bg-white/5 border-white/10 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
                          }`}
                          title="Añadir nota para cocina o barra"
                        >
                          <PenLine className="h-3 w-3" />
                          <span>{item.notaExtra ? 'Editar nota' : 'Nota'}</span>
                        </button>
                      )}
                      <div className="flex items-center gap-1 bg-white/5 px-1.5 py-0.5 rounded-lg">
                        <button onClick={() => cambiarCantidadCarrito(item.idCarritoUnico, -1)} className="text-slate-400 hover:text-white cursor-pointer">
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono font-bold text-white w-4 text-center">{item.cantidad}</span>
                        <button onClick={() => cambiarCantidadCarrito(item.idCarritoUnico, 1)} className="text-slate-400 hover:text-white cursor-pointer">
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                  {item.notaExtra && (
                    <div className="text-[11px] text-amber-200 bg-amber-950/50 px-2.5 py-1 rounded-lg border border-amber-500/30 font-semibold">
                      📝 Nota: {item.notaExtra}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Total a Enviar</span>
                <span className="text-xl font-black text-cyan-300 font-mono">{totalCarritoActual.toFixed(2)} €</span>
              </div>
              <button
                type="button"
                disabled={enviando}
                onClick={enviarPedido}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg active:scale-95 transition-all disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {enviando ? 'Enviando...' : 'Enviar Pedido'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL SELECTOR DE SABOR MONSTER / VARIEDAD REFRESCO */}
      {modalVariedad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Zap className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">
                    {modalVariedad.tipo === 'monster'
                      ? 'Elige tu sabor de Monster'
                      : modalVariedad.tipo === 'refresco'
                      ? 'Elige tu refresco'
                      : modalVariedad.tipo === 'zumo_batido'
                      ? 'Elige tu zumo o batido'
                      : modalVariedad.tipo === 'combinado_refresco'
                      ? 'Elige el refresco del combinado'
                      : 'Elige el Monster del combinado'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {Number(modalVariedad.prod.precio).toFixed(2)} € · Selecciona la variedad disponible
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setModalVariedad(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 max-h-80 overflow-y-auto pr-1">
              {(modalVariedad.tipo === 'monster' || modalVariedad.tipo === 'combinado_energetica'
                ? saboresMonster
                : modalVariedad.tipo === 'zumo_batido'
                ? variedadesZumoBatido
                : modalVariedad.tipo === 'combinado_refresco'
                ? variedadesRefresco.filter((v) => esVariedadCombinadoRefresco(v.nombre))
                : variedadesRefresco
              ).map((variedad) => {
                const sinStock = typeof variedad.stock_actual === 'number' && variedad.stock_actual <= 0;
                return (
                  <button
                    key={variedad.nombre}
                    type="button"
                    disabled={sinStock}
                    onClick={() => confirmarVariedad(variedad)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border transition-all flex items-center justify-between ${
                      sinStock
                        ? 'bg-white/5 border-white/5 text-slate-500 opacity-50 cursor-not-allowed'
                        : 'bg-black/50 border-white/15 hover:border-emerald-400 hover:bg-emerald-950/30 text-white cursor-pointer'
                    }`}
                  >
                    <span className="font-bold text-sm">{variedad.nombre}</span>
                    {typeof variedad.stock_actual === 'number' && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded-lg ${sinStock ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {sinStock ? 'Agotado' : `${variedad.stock_actual} uds`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL NOTA PARA COCINA / BARRA */}
      {modalNotaItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCarritoActual((prev) =>
                prev.map((p) =>
                  p.idCarritoUnico === modalNotaItem.idCarritoUnico
                    ? { ...p, notaExtra: modalNotaItem.notaActual.trim() }
                    : p
                )
              );
              setModalNotaItem(null);
            }}
            className="w-full max-w-md bg-[#0d0f17] border border-cyan-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-cyan-400">
                <PenLine className="h-5 w-5" />
                <h3 className="font-black text-white text-base">Nota o Modificación</h3>
              </div>
              <button type="button" onClick={() => setModalNotaItem(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Artículo: <strong className="text-white">{modalNotaItem.nombre}</strong>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {['Sin cebolla', 'Bien hecho', 'Poco picante', 'Sin gluten', 'Sin tomate', 'Sin queso', 'Con lechuga y tomate'].map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() =>
                      setModalNotaItem((prev) =>
                        prev
                          ? {
                              ...prev,
                              notaActual: prev.notaActual.trim()
                                ? `${prev.notaActual.trim()}, ${sug.toLowerCase()}`
                                : sug
                            }
                          : null
                      )
                    }
                    className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/50 text-[11px] font-semibold text-slate-200 cursor-pointer transition-colors"
                  >
                    + {sug}
                  </button>
                ))}
              </div>
              <input
                type="text"
                autoFocus
                placeholder="Ej: Sin cebolla, bien hecho, alergia..."
                value={modalNotaItem.notaActual}
                onChange={(e) => setModalNotaItem({ ...modalNotaItem, notaActual: e.target.value })}
                className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-3 text-sm text-white focus:border-cyan-400 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button type="button" onClick={() => setModalNotaItem(null)} className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase cursor-pointer">
                Guardar Nota
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
