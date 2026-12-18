// src/BarraView.tsx
import { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';
import {
  cargarTicketsBarraAbiertos,
  generarSiguienteNumeroTicketBarra,
  crearTicketBarra,
  actualizarTicketBarra,
  cancelarTicketBarra,
  cobrarTicketBarra,
  imprimirComandaTicketBarra,
  type TicketBarra,
  type TicketBarraItem
} from './barraService';
import {
  type ConfiguracionFiscal,
  abrirCajonPortamonedasRawBT,
  redondearMoneda
} from './fiscalService';
import CobroModal from './CobroModal';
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
  esProductoPromocion,
  esVariedadRefrescoInterna,
  esVariedadZumoBatidoInterna,
  esVariedadCombinadoRefresco,
  resolverMenuHoyDesdeFilas,
  construirOpcionesComboDesdeMenu,
  TOSTADA_TIPOS,
  TOSTADA_EXTRAS,
  obtenerPrecioExtraTostada,
  calcularImporteExtrasTostada,
  PRECIOS_TOSTADA_DEFAULT,
  esProductoTostada,
  esProductoMenu,
  calcularPrecioBaseTostada,
  type PreciosTostadaMap,
  type SaborMonsterDef
} from './reservasMenuTypes';
import { esDestinoCocinaProducto } from './catalogoTpvUnificado';
import {
  Beer,
  Plus,
  Minus,
  Trash2,
  Printer,
  CreditCard,
  CheckCircle2,
  Clock,
  Search,
  X,
  Save,
  Zap,
  Edit,
  RefreshCw,
  ShoppingBag,
  PenLine,
  Check
} from 'lucide-react';

interface OpcionCombo {
  nombre: string;
  destino: 'cocina' | 'barra';
}

interface PasoCombo {
  titulo: string;
  opciones: OpcionCombo[];
}

interface ProductoSimple {
  id: number | string;
  nombre: string;
  precio: number;
  categoria: string;
  destino: 'cocina' | 'barra';
  imagen_url?: string;
  codigo_barras?: string;
  tipo_iva?: number;
  porcentaje_iva?: number;
  articulo_inventario_id?: string;
  opciones_combo?: PasoCombo[];
}

interface BarraViewProps {
  productos: ProductoSimple[];
  camareroNombre: string;
  configFiscal?: ConfiguracionFiscal | null;
  cajaHoyId?: number;
  onAlerta?: (mensaje: string, tipo: 'exito' | 'error' | 'aviso') => void;
  modoIncrustado?: boolean; // Si se muestra como pestaña dentro de TableWaiter
  preciosTostadaCarta?: PreciosTostadaMap;
  menuHoySemanal?: {
    primeros: string[];
    segundos: string[];
    postres: string[];
    precio_menu?: number;
    precio_medio_menu?: number;
  } | null;
  bebidasMenuCatalogo?: OpcionCombo[];
  menuProductosInfo?: {
    menuDia: ProductoSimple | null;
    medioMenu: ProductoSimple | null;
  };
}

export default function BarraView({
  productos,
  camareroNombre,
  configFiscal,
  cajaHoyId,
  onAlerta,
  modoIncrustado = false,
  preciosTostadaCarta: preciosTostadaCartaProp,
  menuHoySemanal: menuHoySemanalProp,
  bebidasMenuCatalogo: bebidasMenuCatalogoProp,
  menuProductosInfo: menuProductosInfoProp
}: BarraViewProps) {
  // Estado de tickets abiertos en tiempo real
  const [ticketsAbiertos, setTicketsAbiertos] = useState<TicketBarra[]>([]);
  const [cargandoTickets, setCargandoTickets] = useState(false);

  // Estado del ticket en edición / creación
  const [ticketEnEdicionId, setTicketEnEdicionId] = useState<string | null>(null);
  const [aliasInput, setAliasInput] = useState('');
  const [itemsComanda, setItemsComanda] = useState<TicketBarraItem[]>([]);

  // Filtros de productos para la comanda rápida
  const [categoriaActiva, setCategoriaActiva] = useState<string>('Todas');
  const [busqueda, setBusqueda] = useState('');

  // Modal de cobro
  const [modalCobroTicket, setModalCobroTicket] = useState<TicketBarra | null>(null);
  const [procesandoCobro, setProcesandoCobro] = useState(false);

  // Estados de impresión / acción
  const [imprimiendoId, setImprimiendoId] = useState<string | null>(null);

  // Selector de sabor Monster / variedad Refresco en Barra
  const [saboresMonster, setSaboresMonster] = useState<SaborMonsterDef[]>(MONSTER_SABORES_DEFAULT);
  const [variedadesRefresco, setVariedadesRefresco] = useState<SaborMonsterDef[]>(REFRESCOS_VARIEDADES_DEFAULT);
  const [variedadesZumoBatido, setVariedadesZumoBatido] = useState<SaborMonsterDef[]>(ZUMOS_BATIDOS_VARIEDADES_DEFAULT);
  const [modalVariedad, setModalVariedad] = useState<{
    prod: ProductoSimple;
    tipo: 'monster' | 'refresco' | 'zumo_batido' | 'combinado_refresco' | 'combinado_energetica';
  } | null>(null);
  const [modalLibre, setModalLibre] = useState<{
    nombre: string;
    precio: string;
    destino: 'barra' | 'cocina';
    cantidad: string;
    nota: string;
  } | null>(null);
  const [modalPromocion, setModalPromocion] = useState<{
    importe: string;
    motivo: string;
  } | null>(null);
  const [modalTostada, setModalTostada] = useState<{
    prod: ProductoSimple;
    tamano: 'Media' | 'Entera';
    tipo: string;
    extras: string[];
    nota: string;
  } | null>(null);
  const [menuHoySemanalLocal, setMenuHoySemanalLocal] = useState<{
    primeros: string[];
    segundos: string[];
    postres: string[];
    precio_menu?: number;
    precio_medio_menu?: number;
  } | null>(null);
  const [modalMenu, setModalMenu] = useState<{
    tipo: 'Menú del Día' | 'Medio Menú';
    selecciones: Record<number, OpcionCombo>;
    nota: string;
  } | null>(null);

  // Carga inicial y suscripción Realtime a Supabase
  const refrescarTickets = async () => {
    setCargandoTickets(true);
    try {
      const tickets = await cargarTicketsBarraAbiertos();
      setTicketsAbiertos(tickets);
    } catch (err) {
      console.warn('Error al refrescar tickets barra:', err);
    } finally {
      setCargandoTickets(false);
    }
  };

  const cargarSaboresMonster = async () => {
    try {
      const { data } = await supabase
        .from('articulos_cafeteria')
        .select('id, nombre, stock_actual, vendible_tpv, activo')
        .eq('activo', true)
        .eq('vendible_tpv', false);
      if (data && data.length > 0) {
        const monsterDb = data
          .filter((a: any) => String(a.nombre || '').toLowerCase().startsWith('monster '))
          .map((a: any) => ({
            id: a.id,
            nombre: String(a.nombre).trim(),
            stock_actual: Number(a.stock_actual ?? 0)
          }));
        if (monsterDb.length > 0) setSaboresMonster(monsterDb);

        const refrescosDb = data
          .filter((a: any) => esVariedadRefrescoInterna(a.nombre))
          .map((a: any) => ({
            id: a.id,
            nombre: String(a.nombre).trim(),
            stock_actual: Number(a.stock_actual ?? 0)
          }));
        if (refrescosDb.length > 0) setVariedadesRefresco(refrescosDb);

        const zumosBatidosDb = data
          .filter((a: any) => esVariedadZumoBatidoInterna(a.nombre))
          .map((a: any) => ({
            id: a.id,
            nombre: String(a.nombre).trim(),
            stock_actual: Number(a.stock_actual ?? 0)
          }));
        if (zumosBatidosDb.length > 0) setVariedadesZumoBatido(zumosBatidosDb);
      }
    } catch {
      // fallback default
    }
  };

  const cargarMenuSemanalLocal = async () => {
    try {
      const { data } = await supabase
        .from('menu_diario_semanal')
        .select('dia_semana, orden, primeros, segundos, postres, activo')
        .order('orden', { ascending: true });
      const resuelto = resolverMenuHoyDesdeFilas(data || []);
      setMenuHoySemanalLocal(resuelto);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refrescarTickets();
    cargarSaboresMonster();
    if (!menuHoySemanalProp) {
      cargarMenuSemanalLocal();
    }

    // Suscripción Realtime a cambios en la tabla tickets_barra, articulos_cafeteria y menu_diario_semanal
    const canal = supabase
      .channel('realtime_tickets_barra')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets_barra' },
        () => {
          refrescarTickets();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'articulos_cafeteria' },
        () => {
          cargarSaboresMonster();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_diario_semanal' },
        () => {
          if (!menuHoySemanalProp) cargarMenuSemanalLocal();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);

  // Categorías calculadas
  const categoriasDisponibles = useMemo(() => {
    const cats = Array.from(new Set(productos.map((p) => p.categoria || 'Varios'))).filter(Boolean);
    if (!cats.some((c) => c.toLowerCase() === 'libre')) {
      cats.push('Libre');
    }
    return ['Todas', ...cats];
  }, [productos]);

  // Productos filtrados
  const productosFiltrados = useMemo(() => {
    return productos.filter((p) => {
      const coincideCat = categoriaActiva === 'Todas' || p.categoria === categoriaActiva;
      const coincideBusqueda =
        !busqueda ||
        p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
        (p.codigo_barras && p.codigo_barras.includes(busqueda));
      return coincideCat && coincideBusqueda;
    });
  }, [productos, categoriaActiva, busqueda]);

  // Total de la comanda en preparación (nunca negativo por promociones)
  const totalComandaActual = useMemo(() => {
    return Math.max(
      0,
      redondearMoneda(
        itemsComanda.reduce((acc, item) => acc + Number(item.precio) * item.cantidad, 0)
      )
    );
  }, [itemsComanda]);

  const preciosTostadaCarta = preciosTostadaCartaProp || PRECIOS_TOSTADA_DEFAULT;
  const menuHoySemanal = menuHoySemanalProp !== undefined ? menuHoySemanalProp : menuHoySemanalLocal;
  const bebidasMenuCatalogo = useMemo<OpcionCombo[]>(() => {
    if (bebidasMenuCatalogoProp && bebidasMenuCatalogoProp.length > 0) return bebidasMenuCatalogoProp;
    const vistas = new Set<string>();
    const lista: OpcionCombo[] = [];
    for (const p of productos) {
      if (String(p.categoria || '').toLowerCase().includes('bebida')) {
        const nom = String(p.nombre || '').trim();
        const key = nom.toLowerCase();
        if (nom && !vistas.has(key)) {
          vistas.add(key);
          lista.push({ nombre: nom, destino: 'barra' });
        }
      }
    }
    return lista;
  }, [bebidasMenuCatalogoProp, productos]);

  const menuProductosInfo = useMemo(() => {
    if (menuProductosInfoProp && (menuProductosInfoProp.menuDia || menuProductosInfoProp.medioMenu)) {
      return menuProductosInfoProp;
    }
    const norm = (s?: string) =>
      String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const menuDia = productos.find((p) => norm(p.nombre).includes('menu del dia') || norm(p.nombre) === 'menu') || null;
    const medioMenu = productos.find((p) => norm(p.nombre).includes('medio menu')) || null;
    return { menuDia, medioMenu };
  }, [menuProductosInfoProp, productos]);

  // Añadir producto al borrador
  const agregarProducto = (p: ProductoSimple) => {
    if (esProductoMonster(p.nombre)) {
      setModalVariedad({ prod: p, tipo: 'monster' });
      return;
    }
    if (esProductoRefresco(p.nombre)) {
      setModalVariedad({ prod: p, tipo: 'refresco' });
      return;
    }
    if (esProductoZumoBatido(p.nombre)) {
      setModalVariedad({ prod: p, tipo: 'zumo_batido' });
      return;
    }
    if (esProductoCombinadoRefresco(p.nombre)) {
      setModalVariedad({ prod: p, tipo: 'combinado_refresco' });
      return;
    }
    if (esProductoCombinadoEnergetica(p.nombre)) {
      setModalVariedad({ prod: p, tipo: 'combinado_energetica' });
      return;
    }
    if (esProductoPromocion(p.nombre, p.categoria)) {
      setModalPromocion({
        importe: '',
        motivo: ''
      });
      return;
    }
    if (esProductoLibre(p.nombre, p.categoria)) {
      setModalLibre({
        nombre: '',
        precio: '',
        destino: p.destino === 'cocina' ? 'cocina' : 'barra',
        cantidad: '1',
        nota: ''
      });
      return;
    }
    if (esProductoTostada(p.nombre)) {
      setModalTostada({
        prod: p,
        tamano: 'Media',
        tipo: 'Aceite y tomate',
        extras: [],
        nota: ''
      });
      return;
    }
    if (esProductoMenu(p.nombre)) {
      const n = String(p.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      setModalMenu({
        tipo: n.includes('medio') ? 'Medio Menú' : 'Menú del Día',
        selecciones: {},
        nota: ''
      });
      return;
    }
    setItemsComanda((prev) => {
      const index = prev.findIndex((it) => it.producto_id === p.id && !it.saborMonster);
      if (index !== -1) {
        const copia = [...prev];
        copia[index] = { ...copia[index], cantidad: copia[index].cantidad + 1 };
        return copia;
      }
      return [
        ...prev,
        {
          idCarritoUnico: Date.now() + Math.random(),
          producto_id: p.id,
          articulo_inventario_id: p.articulo_inventario_id,
          nombre: p.nombre,
          precio: Number(p.precio),
          cantidad: 1,
          categoria: p.categoria,
          destino: esDestinoCocinaProducto(p) ? 'cocina' : 'barra',
          tipo_iva: p.tipo_iva,
          porcentaje_iva: p.porcentaje_iva
        }
      ];
    });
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
    setItemsComanda((prev) => {
      const index = prev.findIndex((it) => it.producto_id === prod.id && it.saborMonster === variedad.nombre);
      if (index !== -1) {
        const copia = [...prev];
        copia[index] = { ...copia[index], cantidad: copia[index].cantidad + 1 };
        return copia;
      }
      return [
        ...prev,
        {
          idCarritoUnico: Date.now() + Math.random(),
          producto_id: prod.id,
          articulo_inventario_id: prod.articulo_inventario_id,
          sabor_articulo_id: variedad.id,
          saborMonster: variedad.nombre,
          nombre: nombreConVariedad,
          precio: Number(prod.precio),
          cantidad: 1,
          destino: prod.destino,
          tipo_iva: prod.tipo_iva,
          porcentaje_iva: prod.porcentaje_iva
        }
      ];
    });
    setModalVariedad(null);
  };

  const confirmarArticuloLibre = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalLibre) return;
    const nombreLimpio = modalLibre.nombre.trim();
    const precioNum = Number(String(modalLibre.precio).replace(',', '.'));
    const cantNum = Math.max(1, parseInt(modalLibre.cantidad || '1', 10) || 1);
    if (!nombreLimpio) {
      onAlerta?.('Introduce un nombre para el artículo libre.', 'aviso');
      return;
    }
    if (!Number.isFinite(precioNum) || precioNum <= 0) {
      onAlerta?.('Introduce un precio válido mayor que 0 €.', 'aviso');
      return;
    }
    setItemsComanda((prev) => [
      ...prev,
      {
        idCarritoUnico: Date.now() + Math.random(),
        nombre: nombreLimpio,
        precio: Number(precioNum.toFixed(2)),
        cantidad: cantNum,
        destino: modalLibre.destino,
        tipo_iva: 10,
        porcentaje_iva: 10,
        notaExtra: modalLibre.nota.trim() || undefined
      }
    ]);
    setModalLibre(null);
  };

  const confirmarPromocion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPromocion) return;
    const importeNum = Number(String(modalPromocion.importe).replace(',', '.'));
    if (!Number.isFinite(importeNum) || importeNum <= 0) {
      onAlerta?.('Introduce un importe válido mayor que 0 € para la promoción.', 'aviso');
      return;
    }
    const importeRedondeado = redondearMoneda(importeNum);
    const motivoLimpio = modalPromocion.motivo.trim();
    const nombrePromo = motivoLimpio ? `🎁 Promoción (${motivoLimpio})` : '🎁 Promoción';
    const ivaDef = configFiscal?.iva_defecto === 21 ? 21 : 10;

    setItemsComanda((prev) => [
      ...prev,
      {
        idCarritoUnico: Date.now() + Math.random(),
        nombre: nombrePromo,
        precio: -importeRedondeado,
        cantidad: 1,
        destino: 'barra',
        tipo_iva: ivaDef,
        porcentaje_iva: ivaDef
      }
    ]);
    setModalPromocion(null);
    onAlerta?.(`Promoción de -${importeRedondeado.toFixed(2)} € añadida a barra.`, 'exito');
  };

  const confirmarTostada = () => {
    if (!modalTostada) return;
    const { prod, tamano, tipo, extras, nota } = modalTostada;
    const precioBase = calcularPrecioBaseTostada(tamano, tipo, preciosTostadaCarta);
    const importeExtras = redondearMoneda(calcularImporteExtrasTostada(extras, tamano));
    const precioFinal = redondearMoneda(precioBase + importeExtras);
    const sufijoExtras = extras.length > 0 ? ` (+ ${extras.join(', ')})` : '';
    const nombreCompleto = `Tostada ${tamano} · ${tipo}${sufijoExtras}`;
    const notaLimpia = nota.trim() || undefined;

    setItemsComanda((prev) => {
      const existe = prev.find(
        (p) =>
          p.nombre === nombreCompleto &&
          Number(p.precio) === precioFinal &&
          (p.notaExtra || undefined) === notaLimpia
      );
      if (existe) {
        return prev.map((p) =>
          p.idCarritoUnico === existe.idCarritoUnico ? { ...p, cantidad: p.cantidad + 1 } : p
        );
      }
      return [
        ...prev,
        {
          idCarritoUnico: Date.now() + Math.random(),
          producto_id: prod.id,
          articulo_inventario_id: prod.articulo_inventario_id,
          nombre: nombreCompleto,
          precio: precioFinal,
          cantidad: 1,
          destino: prod.destino === 'cocina' ? 'cocina' : 'barra',
          tipo_iva: 10,
          porcentaje_iva: 10,
          notaExtra: notaLimpia
        }
      ];
    });
    setModalTostada(null);
  };

  const obtenerPasosMenu = (tipo: 'Menú del Día' | 'Medio Menú'): PasoCombo[] => {
    const esMedio = tipo === 'Medio Menú';
    if (menuHoySemanal) {
      const dinamicas = construirOpcionesComboDesdeMenu(menuHoySemanal, esMedio, bebidasMenuCatalogo);
      if (dinamicas.length > 0) return dinamicas;
    }
    const prodRef = esMedio
      ? menuProductosInfo.medioMenu || menuProductosInfo.menuDia
      : menuProductosInfo.menuDia || menuProductosInfo.medioMenu;
    return Array.isArray(prodRef?.opciones_combo) ? prodRef.opciones_combo : [];
  };

  const obtenerPrecioMenu = (tipo: 'Menú del Día' | 'Medio Menú'): number => {
    const esMedio = tipo === 'Medio Menú';
    if (esMedio) {
      return Number(
        menuProductosInfo.medioMenu?.precio ??
          menuHoySemanal?.precio_medio_menu ??
          menuProductosInfo.menuDia?.precio ??
          0
      );
    }
    return Number(
      menuProductosInfo.menuDia?.precio ??
        menuHoySemanal?.precio_menu ??
        menuProductosInfo.medioMenu?.precio ??
        0
    );
  };

  const confirmarMenu = () => {
    if (!modalMenu) return;
    const pasos = obtenerPasosMenu(modalMenu.tipo);
    for (let i = 0; i < pasos.length; i++) {
      if (!modalMenu.selecciones[i]) {
        onAlerta?.(`Selecciona una opción en "${pasos[i].titulo}".`, 'aviso');
        return;
      }
    }

    const esMedio = modalMenu.tipo === 'Medio Menú';
    const prodBase =
      (esMedio ? menuProductosInfo.medioMenu : menuProductosInfo.menuDia) ||
      menuProductosInfo.menuDia ||
      menuProductosInfo.medioMenu;
    const precioFinal = redondearMoneda(obtenerPrecioMenu(modalMenu.tipo));
    const notaLimpia = modalMenu.nota.trim() || undefined;
    const baseId = Date.now() + Math.floor(Math.random() * 1000);

    const resumenSelecciones = pasos
      .map((_, idx) => modalMenu.selecciones[idx]?.nombre)
      .filter(Boolean)
      .join(' · ');
    const nombrePadre = resumenSelecciones ? `${modalMenu.tipo} (${resumenSelecciones})` : modalMenu.tipo;

    const itemsNuevos: TicketBarraItem[] = [
      {
        idCarritoUnico: baseId,
        producto_id: prodBase?.id ?? baseId,
        articulo_inventario_id: prodBase?.articulo_inventario_id,
        nombre: nombrePadre,
        precio: precioFinal,
        cantidad: 1,
        destino: prodBase?.destino || 'cocina',
        porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
        tipo_iva: prodBase?.tipo_iva ?? 10,
        notaExtra: notaLimpia
      }
    ];

    pasos.forEach((_, idx) => {
      const sel = modalMenu.selecciones[idx];
      if (sel) {
        itemsNuevos.push({
          idCarritoUnico: baseId + idx + 1,
          nombre: ` ├─ ${sel.nombre}`,
          precio: 0,
          cantidad: 1,
          destino: sel.destino,
          porcentaje_iva: prodBase?.porcentaje_iva ?? 10,
          tipo_iva: prodBase?.tipo_iva ?? 10
        });
      }
    });

    setItemsComanda((prev) => [...prev, ...itemsNuevos]);
    setModalMenu(null);
  };

  const modificarCantidad = (index: number, delta: number) => {
    setItemsComanda((prev) => {
      const item = prev[index];
      if (!item) return prev;
      const nuevaCantidad = item.cantidad + delta;
      if (nuevaCantidad <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const copia = [...prev];
      copia[index] = { ...copia[index], cantidad: nuevaCantidad };
      return copia;
    });
  };

  const eliminarItem = (index: number) => {
    setItemsComanda((prev) => prev.filter((_, i) => i !== index));
  };

  const limpiarBorrador = () => {
    setItemsComanda([]);
    setAliasInput('');
    setTicketEnEdicionId(null);
  };

  // Guardar como cuenta abierta en barra
  const guardarCuentaBarra = async () => {
    if (itemsComanda.length === 0) {
      onAlerta?.('Añade al menos un producto a la comanda de barra.', 'aviso');
      return;
    }

    try {
      if (ticketEnEdicionId) {
        // Actualizar ticket existente
        await actualizarTicketBarra(ticketEnEdicionId, {
          cliente_alias: aliasInput.trim() || 'Barra',
          items: itemsComanda,
          total: totalComandaActual
        });
        onAlerta?.('Cuenta de barra actualizada correctamente.', 'exito');
      } else {
        // Crear nuevo ticket correlativo
        const numero = await generarSiguienteNumeroTicketBarra();
        const nuevo = await crearTicketBarra({
          numero_ticket: numero,
          cliente_alias: aliasInput.trim() || 'Barra',
          items: itemsComanda,
          total: totalComandaActual,
          camarero_nombre: camareroNombre
        });
        onAlerta?.(`¡Preticket de Barra ${nuevo.numero_ticket} abierto! Puedes seguir modificándolo antes de cobrar.`, 'exito');
      }

      // Solo si tuvo éxito en Supabase limpiamos el formulario y refrescamos
      limpiarBorrador();
      await refrescarTickets();
    } catch (err: any) {
      console.error('❌ Error al guardar el ticket de barra en Supabase:', err);
      const errMsg = err?.message || 'Error desconocido al guardar en Supabase';
      onAlerta?.(`❌ Error al guardar en barra: ${errMsg}`, 'error');
    }
  };

  // Abrir modal de cobro directo desde el borrador
  const abrirCobroDirectoBorrador = async () => {
    if (itemsComanda.length === 0) {
      onAlerta?.('Añade al menos un producto antes de cobrar.', 'aviso');
      return;
    }

    // Creamos temporalmente el objeto ticket para cobrarlo de inmediato
    const numero = ticketEnEdicionId
      ? ticketsAbiertos.find((t) => t.id === ticketEnEdicionId)?.numero_ticket || 'B-01'
      : await generarSiguienteNumeroTicketBarra();

    const ticketTemporal: TicketBarra = {
      id: ticketEnEdicionId || `temp_${Date.now()}`,
      numero_ticket: numero,
      cliente_alias: aliasInput.trim() || 'Barra',
      items: itemsComanda,
      total: totalComandaActual,
      estado: 'abierto',
      camarero_nombre: camareroNombre,
      created_at: new Date().toISOString()
    };

    setModalCobroTicket(ticketTemporal);
  };

  // Abrir cobro de un ticket abierto existente
  const abrirCobroTicketExistente = (t: TicketBarra) => {
    setModalCobroTicket(t);
  };

  // Confirmar cobro y cierre de ticket
  const confirmarCobro = async (metodo: 'efectivo' | 'tarjeta' | 'bizum') => {
    if (!modalCobroTicket || procesandoCobro) return;

    setProcesandoCobro(true);
    try {
      let ticketFinal = modalCobroTicket;

      // Si el ticket aún no estaba guardado en BD, crearlo primero
      if (modalCobroTicket.id.startsWith('temp_')) {
        ticketFinal = await crearTicketBarra({
          numero_ticket: modalCobroTicket.numero_ticket,
          cliente_alias: modalCobroTicket.cliente_alias,
          items: modalCobroTicket.items,
          total: modalCobroTicket.total,
          camarero_nombre: camareroNombre
        });
      }

      const res = await cobrarTicketBarra({
        ticket: ticketFinal,
        metodo,
        camareroNombre,
        configFiscal,
        cajaHoyId
      });

      if (res.ok) {
        if (res.stockWarning) {
          onAlerta?.(res.stockWarning, 'aviso');
        } else {
          onAlerta?.(
            `¡Ticket ${ticketFinal.numero_ticket} cobrado (${ticketFinal.total.toFixed(2)} €) en ${metodo.toUpperCase()}!`,
            'exito'
          );
        }
        // Si estábamos editando este ticket en el borrador, limpiarlo
        if (ticketEnEdicionId === ticketFinal.id || modalCobroTicket.id.startsWith('temp_')) {
          limpiarBorrador();
        }
        setModalCobroTicket(null);
        await Promise.all([refrescarTickets(), cargarSaboresMonster()]);
      } else {
        onAlerta?.(`Error al procesar cobro: ${res.error || 'Desconocido'}`, 'error');
      }
    } catch (err: any) {
      console.error('❌ Error cobrando ticket de barra en Supabase:', err);
      const errMsg = err?.message || 'Error inesperado al cobrar ticket de barra';
      onAlerta?.(`❌ Error al procesar cobro: ${errMsg}`, 'error');
    } finally {
      setProcesandoCobro(false);
    }
  };

  // Cargar ticket abierto en borrador para modificarlo
  const editarTicket = (t: TicketBarra) => {
    setTicketEnEdicionId(t.id);
    setAliasInput(t.cliente_alias === 'Barra' ? '' : t.cliente_alias || '');
    setItemsComanda(t.items || []);
  };

  // Imprimir comanda / ticket previo
  const manejarImprimirComanda = (t: TicketBarra) => {
    setImprimiendoId(t.id);
    try {
      imprimirComandaTicketBarra(t, configFiscal, camareroNombre, () => {
        setImprimiendoId(null);
      });
      onAlerta?.(`Imprimiendo PRETICKET ${t.numero_ticket} (no válido como ticket definitivo)...`, 'exito');
    } catch (err) {
      console.error(err);
      setImprimiendoId(null);
    }
  };

  // Cancelar ticket
  const manejarCancelarTicket = async (t: TicketBarra) => {
    if (!window.confirm(`¿Seguro que deseas cancelar el ticket de barra ${t.numero_ticket}?`)) {
      return;
    }
    await cancelarTicketBarra(t.id);
    if (ticketEnEdicionId === t.id) {
      limpiarBorrador();
    }
    await refrescarTickets();
    onAlerta?.(`Ticket ${t.numero_ticket} cancelado.`, 'aviso');
  };

  return (
    <div className={`space-y-6 ${modoIncrustado ? '' : 'p-4 max-w-7xl mx-auto'}`}>
      {/* BARRA SUPERIOR DE ACCIONES RÁPIDAS */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#0d0f17] p-4 rounded-3xl border border-white/10 shadow-xl">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-[0_0_15px_rgba(245,158,11,0.2)]">
            <Beer className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <span>TPV DE BARRA · CUENTAS RÁPIDAS</span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs border border-amber-500/30">
                Independiente de mesas
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Gestión directa de cañas, tapas y cafés sin bloquear el plano de salón.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => setModalPromocion({ importe: '', motivo: '' })}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-black text-xs cursor-pointer transition-all"
            title="Aplicar promoción que resta importe al total"
          >
            <span>🎁 Promoción</span>
          </button>
          <button
            type="button"
            onClick={() => {
              abrirCajonPortamonedasRawBT();
              onAlerta?.('Pulso de apertura enviado al cajón portamonedas.', 'exito');
            }}
            title="Abrir cajón portamonedas (ESC/POS Raw Print)"
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold text-xs cursor-pointer transition-all"
          >
            <span>Abrir cajón</span>
          </button>
          <button
            type="button"
            onClick={refrescarTickets}
            disabled={cargandoTickets}
            title="Refrescar cuentas de barra"
            className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${cargandoTickets ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* CONTENEDOR PRINCIPAL DIVIDIDO: COMANDA RÁPIDA (IZQ) Y CUENTAS ABIERTAS (DER) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUMNA IZQUIERDA: COMANDA RÁPIDA Y CATÁLOGO DE PRODUCTOS (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* PANEL DE NUEVO TICKET / COMANDA EN CURSO */}
          <div className="bg-[#0d0f17] p-4 rounded-3xl border border-white/10 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                  {ticketEnEdicionId ? 'Modificando Ticket de Barra' : 'Comanda Rápida de Barra'}
                </span>
              </div>
              {ticketEnEdicionId && (
                <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/30">
                  Editando ticket activo
                </span>
              )}
            </div>

            {/* ALIAS / CLIENTE */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={aliasInput}
                onChange={(e) => setAliasInput(e.target.value)}
                placeholder="Alias o cliente (ej: Javier - Cerveza, Barra 3... opcional)"
                className="flex-1 bg-black/60 border border-white/15 focus:border-amber-400 rounded-2xl px-4 py-2 text-xs text-white placeholder-slate-500 outline-none transition-all"
              />
              {aliasInput && (
                <button
                  type="button"
                  onClick={() => setAliasInput('')}
                  className="p-2 rounded-xl text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* ARTÍCULOS EN LA COMANDA */}
            {itemsComanda.length === 0 ? (
              <div className="py-8 text-center border-2 border-dashed border-white/10 rounded-2xl text-slate-500 space-y-1">
                <Beer className="h-8 w-8 mx-auto opacity-30 text-amber-400" />
                <p className="text-xs font-bold">Comanda vacía</p>
                <p className="text-[11px] text-slate-500">Pulsa en cualquier artículo abajo para añadirlo a la barra</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {itemsComanda.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/5 border border-white/5 hover:border-white/15 transition-all text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white truncate">{item.nombre}</p>
                      {item.notaExtra && (
                        <p className="text-[10px] text-amber-300 truncate italic">Nota: {item.notaExtra}</p>
                      )}
                      <p className={`text-[10px] ${item.precio < 0 ? 'text-emerald-400 font-bold' : 'text-slate-400'}`}>
                        {item.precio.toFixed(2)} € · Subtotal: {(item.precio * item.cantidad).toFixed(2)} €
                        {item.destino === 'cocina' && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-semibold">
                            Cocina
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => modificarCantidad(idx, -1)}
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-black text-amber-400 text-sm">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => modificarCantidad(idx, 1)}
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminarItem(idx)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors ml-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TOTAL Y BOTONES DE ACCIÓN DE LA COMANDA */}
            {itemsComanda.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase font-bold text-slate-400">Total Comanda:</span>
                  <span className="text-2xl font-black text-amber-400">
                    {totalComandaActual.toFixed(2)} €
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={guardarCuentaBarra}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-300 font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>💾 Guardar en Barra</span>
                  </button>
                  <button
                    type="button"
                    onClick={abrirCobroDirectoBorrador}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.4)] transition-all cursor-pointer"
                  >
                    <Zap className="h-4 w-4 stroke-[3]" />
                    <span>⚡ Cobro Rápido</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* CATÁLOGO RÁPIDO DE ARTÍCULOS */}
          <div className="bg-[#0d0f17] p-4 rounded-3xl border border-white/10 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                Artículos de Cafetería y Barra:
              </span>
              <div className="relative w-full sm:w-56">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar producto..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full bg-black/60 border border-white/15 focus:border-amber-400 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            {/* PÍLDORAS DE CATEGORÍA */}
            <div className="flex flex-wrap gap-1.5">
              {categoriasDisponibles.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoriaActiva(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    categoriaActiva === cat
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'bg-white/5 hover:bg-white/10 text-slate-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* REJILLA DE PRODUCTOS */}
            {categoriaActiva.toLowerCase() === 'libre' && (
              <button
                type="button"
                onClick={() =>
                  setModalLibre({
                    nombre: '',
                    precio: '',
                    destino: 'barra',
                    cantidad: '1',
                    nota: ''
                  })
                }
                className="w-full p-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 flex items-center justify-center gap-2 font-black text-xs cursor-pointer transition-all"
              >
                <Plus className="h-4 w-4" />
                <span>Añadir Artículo Libre (Nombre y Precio)</span>
              </button>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-96 overflow-y-auto pr-1">
              {productosFiltrados.slice(0, 48).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => agregarProducto(p)}
                  className="p-3 rounded-2xl bg-white/5 hover:bg-amber-500/20 border border-white/10 hover:border-amber-500/50 text-left transition-all cursor-pointer flex flex-col justify-between group active:scale-95"
                >
                  <div>
                    <p className="font-bold text-white text-xs group-hover:text-amber-300 transition-colors line-clamp-2">
                      {p.nombre}
                    </p>
                    <span className="text-[10px] text-slate-500 block capitalize">
                      {p.categoria}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-black text-amber-400 text-xs">
                      {Number(p.precio).toFixed(2)} €
                    </span>
                    <span className="h-6 w-6 rounded-lg bg-white/10 group-hover:bg-amber-500 group-hover:text-slate-950 text-white flex items-center justify-center transition-all">
                      <Plus className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA: PANEL DE CUENTAS DE BARRA ABIERTAS (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#0d0f17] p-4 rounded-3xl border border-white/10 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-400" />
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Cuentas de Barra Abiertas
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-black">
                {ticketsAbiertos.length} activas
              </span>
            </div>

            {/* LISTA DE TICKETS ABIERTOS */}
            {ticketsAbiertos.length === 0 ? (
              <div className="py-12 text-center text-slate-500 space-y-2">
                <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500/40" />
                <p className="text-xs font-bold text-slate-400">¡Barra al día!</p>
                <p className="text-[11px] text-slate-600">
                  No hay tickets de barra pendientes de cobro en este momento.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[700px] overflow-y-auto pr-1">
                {ticketsAbiertos.map((t) => {
                  const fecha = new Date(t.created_at);
                  const hora = fecha.toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit'
                  });

                  return (
                    <div
                      key={t.id}
                      className="bg-black/60 rounded-2xl border border-white/10 hover:border-amber-500/40 p-3.5 space-y-3 transition-all shadow-md"
                    >
                      {/* CABECERA DEL TICKET */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 font-black text-xs border border-amber-500/30">
                              {t.numero_ticket}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[9px] font-black uppercase">
                              Preticket
                            </span>
                            <span className="font-bold text-white text-xs truncate max-w-[150px]">
                              {t.cliente_alias || 'Cliente Barra'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-1">
                            <Clock className="h-3 w-3" /> Abierto a las {hora}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-lg font-black text-amber-400 block">
                            {Number(t.total).toFixed(2)} €
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {t.items?.length || 0} producto(s)
                          </span>
                        </div>
                      </div>

                      {/* DETALLE COMPACTO DE ARTÍCULOS */}
                      <div className="bg-white/5 rounded-xl p-2 text-[11px] text-slate-300 space-y-1">
                        {t.items?.map((it, idx) => (
                          <div key={idx} className="flex justify-between items-center">
                            <span className="truncate pr-2">
                              {it.cantidad}x {it.nombre}
                            </span>
                            <span className="font-mono text-slate-400 shrink-0">
                              {(it.precio * it.cantidad).toFixed(2)} €
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* BOTONES DIRECTOS: COBRAR, IMPRIMIR, EDITAR Y CANCELAR */}
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/5">
                        <button
                          type="button"
                          onClick={() => manejarImprimirComanda(t)}
                          disabled={imprimiendoId === t.id}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-all cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>{imprimiendoId === t.id ? 'Imprimiendo...' : '🖨️ Pre-Ticket'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => abrirCobroTicketExistente(t)}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-all cursor-pointer shadow-md"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>💳 Cobrar</span>
                        </button>
                      </div>

                      <div className="flex justify-between items-center text-[10px] pt-1 text-slate-500">
                        <button
                          type="button"
                          onClick={() => editarTicket(t)}
                          className="hover:text-amber-400 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="h-3 w-3" /> Editar / Modificar
                        </button>
                        <button
                          type="button"
                          onClick={() => manejarCancelarTicket(t)}
                          className="hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Cancelar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL DE COBRO DE TICKET DE BARRA UNIFICADO */}
      {modalCobroTicket && (
        <CobroModal
          identificador={`TICKET ${modalCobroTicket.numero_ticket}`}
          subtitulo={modalCobroTicket.cliente_alias || 'Cliente Barra'}
          total={modalCobroTicket.total}
          procesando={procesandoCobro}
          onConfirmarCobro={(metodo) => confirmarCobro(metodo)}
          onCerrar={() => setModalCobroTicket(null)}
        />
      )}

      {/* MODAL ARTÍCULO LIBRE EN BARRA */}
      {modalLibre && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarArticuloLibre}
            className="w-full max-w-md bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <PenLine className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">Artículo Libre (Barra)</h3>
                  <p className="text-[11px] text-slate-400">IVA 10% incluido · Sin control de stock</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalLibre(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Nombre del artículo *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ej: Dulces, Chuchería..."
                  value={modalLibre.nombre}
                  onChange={(e) => setModalLibre({ ...modalLibre, nombre: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white focus:border-amber-400 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Precio (€ IVA incl.) *</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    placeholder="Ej: 1.50"
                    value={modalLibre.precio}
                    onChange={(e) => setModalLibre({ ...modalLibre, precio: e.target.value })}
                    className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:border-amber-400 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={modalLibre.cantidad}
                    onChange={(e) => setModalLibre({ ...modalLibre, cantidad: e.target.value })}
                    className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:border-amber-400 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Destino</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['barra', 'cocina'] as const).map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => setModalLibre({ ...modalLibre, destino: dest })}
                      className={`py-2 rounded-xl text-xs font-black uppercase border cursor-pointer transition-all ${
                        modalLibre.destino === dest
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-black/40 border-white/10 text-slate-400'
                      }`}
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Nota opcional</label>
                <input
                  type="text"
                  placeholder="Opcional..."
                  value={modalLibre.nota}
                  onChange={(e) => setModalLibre({ ...modalLibre, nota: e.target.value })}
                  className="w-full bg-black/60 border border-white/20 rounded-xl px-4 py-2 text-xs text-white focus:border-amber-400 outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button type="button" onClick={() => setModalLibre(null)} className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase cursor-pointer">
                Añadir a Barra
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL SELECTOR DE SABOR MONSTER / VARIEDAD REFRESCO EN BARRA */}
      {modalVariedad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <div className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Zap className="h-5 w-5" />
                <div>
                  <h3 className="font-black text-white text-base">
                    {modalVariedad.tipo === 'monster'
                      ? 'Sabor de Monster (Barra)'
                      : modalVariedad.tipo === 'refresco'
                      ? 'Variedad de Refresco (Barra)'
                      : modalVariedad.tipo === 'zumo_batido'
                      ? 'Zumo o Batido (Barra)'
                      : modalVariedad.tipo === 'combinado_refresco'
                      ? 'Refresco del Combinado (Barra)'
                      : 'Monster del Combinado (Barra)'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {Number(modalVariedad.prod.precio).toFixed(2)} € · Elige variedad disponible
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
                    onClick={() => confirmarVariedad(variedad)}
                    className={`w-full text-left px-4 py-3 rounded-2xl border transition-all flex items-center justify-between cursor-pointer ${
                      sinStock
                        ? 'bg-rose-950/20 border-rose-500/30 text-slate-300 hover:border-rose-400'
                        : 'bg-black/50 border-white/15 hover:border-emerald-400 hover:bg-emerald-950/30 text-white'
                    }`}
                  >
                    <span className="font-bold text-sm">{variedad.nombre}</span>
                    {typeof variedad.stock_actual === 'number' && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded-lg ${sinStock ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {sinStock ? 'Sin stock' : `${variedad.stock_actual} uds`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIGURADOR DE TOSTADA EN BARRA */}
      {modalTostada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4 print:hidden">
          <div className="w-full max-w-lg bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-400">Desayunos y Cafés · Barra</span>
                <h3 className="text-xl font-black text-white">Configurar Tostada</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalTostada(null)}
                className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">1. Tamaño</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['Media', 'Entera'] as const).map((tam) => {
                  const precioTam = calcularPrecioBaseTostada(tam, modalTostada.tipo, preciosTostadaCarta);
                  const activo = modalTostada.tamano === tam;
                  return (
                    <button
                      key={tam}
                      type="button"
                      onClick={() => setModalTostada((prev) => (prev ? { ...prev, tamano: tam } : null))}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        activo
                          ? 'bg-amber-500/20 border-amber-400 text-white shadow-md'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30'
                      }`}
                    >
                      <span className="font-black text-sm">{tam}</span>
                      <span className="font-mono text-xs font-bold text-amber-400">
                        {precioTam.toFixed(2)} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">2. Tipo de Tostada</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TOSTADA_TIPOS.map((tipoOp) => {
                  const activo = modalTostada.tipo === tipoOp;
                  const precioOp = calcularPrecioBaseTostada(modalTostada.tamano, tipoOp, preciosTostadaCarta);
                  return (
                    <button
                      key={tipoOp}
                      type="button"
                      onClick={() => setModalTostada((prev) => (prev ? { ...prev, tipo: tipoOp } : null))}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        activo
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                      }`}
                    >
                      <span className="text-xs">{tipoOp}</span>
                      <span className="font-mono text-[11px] text-amber-400 shrink-0">
                        {precioOp.toFixed(2)} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-slate-400 block">
                3. Extras opcionales
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TOSTADA_EXTRAS.map((extraOp) => {
                  const marcado = modalTostada.extras.includes(extraOp);
                  const precioExtra = obtenerPrecioExtraTostada(extraOp, modalTostada.tamano);
                  return (
                    <button
                      key={extraOp}
                      type="button"
                      onClick={() =>
                        setModalTostada((prev) => {
                          if (!prev) return null;
                          const ya = prev.extras.includes(extraOp);
                          return {
                            ...prev,
                            extras: ya
                              ? prev.extras.filter((x) => x !== extraOp)
                              : [...prev.extras, extraOp]
                          };
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        marcado
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-black'
                          : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                      }`}
                    >
                      <span className="text-xs">{marcado ? '✓ ' : '+ '} {extraOp}</span>
                      <span className="font-mono text-[11px] text-emerald-400">
                        +{precioExtra.toFixed(2).replace('.', ',')} €
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase text-slate-400 block">
                Nota adicional (opcional)
              </label>
              <input
                type="text"
                value={modalTostada.nota}
                onChange={(e) => setModalTostada((prev) => (prev ? { ...prev, nota: e.target.value } : null))}
                placeholder="Ej: Muy tostada, pan sin gluten, tomate aparte..."
                className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-xs text-white focus:border-amber-400 outline-none"
              />
            </div>

            {(() => {
              const precioBaseTostada = calcularPrecioBaseTostada(
                modalTostada.tamano,
                modalTostada.tipo,
                preciosTostadaCarta
              );
              const importeExtrasTostada = redondearMoneda(
                calcularImporteExtrasTostada(modalTostada.extras, modalTostada.tamano)
              );
              const precioFinalTostada = redondearMoneda(precioBaseTostada + importeExtrasTostada);
              const resumenTostada = `Tostada ${modalTostada.tamano} · ${modalTostada.tipo}${
                modalTostada.extras.length > 0 ? ` (+ ${modalTostada.extras.join(', ')})` : ''
              }`;

              return (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-slate-200 flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{resumenTostada}</span>
                    {modalTostada.extras.length > 0 && (
                      <span className="font-mono text-[11px] text-emerald-400 shrink-0">
                        {precioBaseTostada.toFixed(2)} + {importeExtrasTostada.toFixed(2)} €
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 block font-bold">Precio Final</span>
                      <span className="text-2xl font-black font-mono text-amber-400">
                        {precioFinalTostada.toFixed(2)} €
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={confirmarTostada}
                      className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg transition-all"
                    >
                      Añadir a Barra
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL CONFIGURADOR DE MENÚ EN BARRA */}
      {modalMenu && (() => {
        const pasosMenu = obtenerPasosMenu(modalMenu.tipo);
        const precioFinalMenu = obtenerPrecioMenu(modalMenu.tipo);
        const todosSeleccionados = pasosMenu.every((_, idx) => Boolean(modalMenu.selecciones[idx]));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4 print:hidden">
            <div className="w-full max-w-lg bg-[#0d0f17] border border-amber-500/40 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-amber-400">Menú Semanal · Barra</span>
                  <h3 className="text-xl font-black text-white">Configurar Menú</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMenu(null)}
                  className="text-slate-400 hover:text-white bg-white/5 p-1.5 rounded-lg cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-slate-400 block">1. Tipo de Menú</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Menú del Día', 'Medio Menú'] as const).map((tipoMenuOp) => {
                    const precioOp = obtenerPrecioMenu(tipoMenuOp);
                    const activo = modalMenu.tipo === tipoMenuOp;
                    return (
                      <button
                        key={tipoMenuOp}
                        type="button"
                        onClick={() =>
                          setModalMenu((prev) =>
                            prev ? { ...prev, tipo: tipoMenuOp, selecciones: {} } : null
                          )
                        }
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          activo
                            ? 'bg-amber-500/20 border-amber-400 text-white shadow-md'
                            : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span className="font-black text-sm">{tipoMenuOp}</span>
                        <span className="font-mono text-xs font-bold text-amber-400 shrink-0">
                          {precioOp.toFixed(2)} €
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {pasosMenu.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200">
                  No hay platos configurados para hoy en el menú semanal. Configura el menú semanal para ver los platos aquí.
                </div>
              ) : (
                pasosMenu.map((paso, pasoIdx) => (
                  <div key={`${modalMenu.tipo}_${pasoIdx}`} className="space-y-2">
                    <label className="text-xs font-black uppercase text-slate-400 block">
                      {pasoIdx + 2}. {paso.titulo}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {paso.opciones.map((opcion, opIdx) => {
                        const activo = modalMenu.selecciones[pasoIdx]?.nombre === opcion.nombre;
                        return (
                          <button
                            key={opIdx}
                            type="button"
                            onClick={() =>
                              setModalMenu((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      selecciones: { ...prev.selecciones, [pasoIdx]: opcion }
                                    }
                                  : null
                              )
                            }
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              activo
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                                : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/30 font-semibold'
                            }`}
                          >
                            <span className="text-xs">{opcion.nombre}</span>
                            {activo && <Check className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-slate-400 block">
                  Nota adicional (opcional)
                </label>
                <input
                  type="text"
                  value={modalMenu.nota}
                  onChange={(e) => setModalMenu((prev) => (prev ? { ...prev, nota: e.target.value } : null))}
                  placeholder="Ej: Sin sal, muy hecho, postre para llevar..."
                  className="w-full rounded-xl bg-black/60 border border-white/15 px-3 py-2.5 text-xs text-white focus:border-amber-400 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 block font-bold">Precio Final</span>
                  <span className="text-2xl font-black font-mono text-amber-400">
                    {precioFinalMenu.toFixed(2)} €
                  </span>
                </div>
                <button
                  type="button"
                  disabled={pasosMenu.length > 0 && !todosSeleccionados}
                  onClick={confirmarMenu}
                  className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Añadir a Barra
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* MODAL PROMOCIÓN (DESCUENTO CON IMPORTE MANUAL EN BARRA) */}
      {modalPromocion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md px-4">
          <form
            onSubmit={confirmarPromocion}
            className="w-full max-w-md bg-[#0d0f17] border border-emerald-500/40 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-black text-white text-base">🎁 Aplicar Promoción (Barra)</h3>
                <p className="text-[11px] text-slate-400">
                  Resta el importe elegido del total del ticket (ej. flyers café gratis).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPromocion(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1">
                Importe a descontar (€) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                placeholder="Ej. 1.50"
                value={modalPromocion.importe}
                onChange={(e) => setModalPromocion({ ...modalPromocion, importe: e.target.value })}
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-emerald-300 outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300 uppercase block mb-1.5">
                Concepto / Motivo (opcional)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {['Flyer Café Gratis', 'Campaña 200 Flyers', 'Invitación'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setModalPromocion({ ...modalPromocion, motivo: preset })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                      modalPromocion.motivo === preset
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Ej. Flyer Café Gratis"
                value={modalPromocion.motivo}
                onChange={(e) => setModalPromocion({ ...modalPromocion, motivo: e.target.value })}
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalPromocion(null)}
                className="py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
              >
                Restar Promoción
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
