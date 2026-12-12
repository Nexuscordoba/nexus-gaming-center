import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from './supabase';
import {
  Coffee,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Square,
  Wine,
  ChefHat,
  Layers,
  Lock,
  X,
  Check,
  QrCode
} from 'lucide-react';
import FidelidadScannerModal from './FidelidadScannerModal';
import {
  type GuisoProgramado,
  type ReservaGuiso,
  type MesaLocal
} from './notificacionesGuisos';

interface ItemComanda {
  id?: string | number;
  producto_id?: number;
  nombre: string;
  cantidad: number;
  comentarios?: string;
  notas?: string;
  notaExtra?: string;
  listo?: boolean;
  entregado?: boolean;
  estado_cocina?: 'pendiente' | 'en_preparacion' | 'listo' | 'servido';
  destino?: string;
  categoria?: string;
}

interface Comanda {
  id: string;
  ticket_number: string;
  mesa: string;
  created_at: string;
  items: ItemComanda[];
  estado: 'pendiente' | 'listo' | 'servido';
  tipo_destino?: string;
  camarero_nombre?: string;
}

interface ItemAgrupado extends ItemComanda {
  comandaId: string;
  itemIdx: number;
  platoUid: string;
  tipo_destino: 'barra' | 'cocina';
  comandaEstado: Comanda['estado'];
  listoEnCocina: boolean;
  entregadoEnBarra: boolean;
  ticket_number?: string;
}

interface MesaAgrupada {
  mesa: string;
  created_at: string; // La fecha más antigua para calcular la urgencia
  items: ItemAgrupado[];
  itemsBarra: ItemAgrupado[];
  itemsCocina: ItemAgrupado[];
  totalBarra: number;
  listosBarra: number;
  totalCocina: number;
  listosCocina: number;
  bebidasEnBarra: number;
  platosListosCocina: number;
  platosPendientesCocina: number;
  esComandaMixta: boolean;
}

export default function BarDisplay() {
  const [mostrarEscanerFidelidad, setMostrarEscanerFidelidad] = useState(false);
  const [comandasOriginales, setComandasOriginales] = useState<Comanda[]>([]);
  const [mesasAgrupadas, setMesasAgrupadas] = useState<MesaAgrupada[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroVista, setFiltroVista] = useState<'general' | 'barra' | 'cocina'>('general');
  const [procesandoKey, setProcesandoKey] = useState<string | null>(null);
  const [mesaModalAbierta, setMesaModalAbierta] = useState<string | null>(null);

  const platosCocinaListosPreviosRef = useRef<Set<string>>(new Set());
  const audioInicializadoRef = useRef<boolean>(false);

  const reproducirDingPlatoListo = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Primer tono armónico (B5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(987.77, now);
      gain1.gain.setValueAtTime(0.12, now);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.45);

      // Segundo tono armónico ("ding" brillante en E6)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1318.51, now + 0.09);
      gain2.gain.setValueAtTime(0.0001, now);
      gain2.gain.setValueAtTime(0.15, now + 0.09);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.09);
      osc2.stop(now + 0.7);

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 800);
    } catch (err) {
      console.warn('AudioContext no disponible o bloqueado por el navegador:', err);
    }
  }, []);

  const resolverDestinoItem = useCallback((it: ItemComanda, comandaDestino?: string): 'barra' | 'cocina' => {
    const destRaw = String(it.destino || comandaDestino || 'barra').trim().toLowerCase();
    const catRaw = String(it.categoria || '').trim().toLowerCase();
    if (destRaw === 'cocina') return 'cocina';
    if (
      !it.destino &&
      !comandaDestino &&
      (catRaw.includes('cocina') ||
        catRaw.includes('tapa') ||
        catRaw.includes('comida') ||
        catRaw.includes('bocadillo') ||
        catRaw.includes('hamburguesa') ||
        catRaw.includes('racion') ||
        catRaw.includes('ración') ||
        catRaw.includes('plato'))
    ) {
      return 'cocina';
    }
    return 'barra';
  }, []);

  const cargarComandas = useCallback(async () => {
    try {
      const hoyISO = new Date().toISOString().split('T')[0];

      const [resComandas, resGuisos, resReservas, resMesas] = await Promise.all([
        supabase
          .from('comandas_cocina')
          .select('*')
          .neq('tipo_destino', 'cuenta')
          .in('estado', ['pendiente', 'listo'])
          .order('created_at', { ascending: true }),
        supabase.from('guisos_programados').select('*').order('fecha', { ascending: true }),
        supabase.from('reservas_guisos').select('*'),
        supabase.from('mesas_local').select('*')
      ]);

      const comandasDB: Comanda[] = (!resComandas.error && resComandas.data ? resComandas.data : []) as Comanda[];

      // Construir / sincronizar comandas para reservas de guisos confirmados de hoy
      const guisosHoy = (resGuisos.data as GuisoProgramado[] || []).filter(
        (g) => g.fecha === hoyISO && g.estado === 'confirmado'
      );
      const reservasHoy = (resReservas.data as ReservaGuiso[] || []).filter(
        (r) =>
          guisosHoy.some((g) => g.id === r.guiso_id) &&
          r.estado_pago !== 'expirado' &&
          r.estado_pago !== 'cancelado'
      );

      const mapaMesas = new Map<string, MesaLocal>();
      (resMesas.data as MesaLocal[] || []).forEach((m) => mapaMesas.set(m.id, m));

      const comandasGuisosHoy: Comanda[] = [];

      for (const res of reservasHoy) {
        const yaExisteEnDB = comandasDB.some(
          (c) =>
            (c as any).reserva_guiso_id === res.id ||
            c.items?.some((it) => it.comentarios?.includes(`Reserva Guiso #${res.id.slice(0, 6)}`))
        );
        if (yaExisteEnDB) continue;

        const platoGuiso = guisosHoy.find((g) => g.id === res.guiso_id);
        if (!platoGuiso) continue;

        let etiquetaDestino = '🛍️ RECOGER';
        if (res.modalidad === 'barra') {
          if (res.mesa_id && mapaMesas.has(res.mesa_id)) {
            const mObj = mapaMesas.get(res.mesa_id)!;
            const numM = (mObj as any).numero ?? '';
            etiquetaDestino =
              mObj.zona === 'interior'
                ? `🏠 MESA ${numM} (Interior)`
                : mObj.zona === 'terraza_fumadores'
                ? `🚬 TERRAZA FUMADORES ${numM}`
                : `☀️ TERRAZA NO FUMADORES ${numM}`;
          } else {
            etiquetaDestino =
              res.zona_preferida === 'terraza_fumadores'
                ? '🚬 TERRAZA FUMADORES (Guiso)'
                : res.zona_preferida === 'terraza_no_fumadores' || res.zona_preferida === 'terraza'
                ? '☀️ TERRAZA NO FUMADORES (Guiso)'
                : '🏠 SALÓN (Guiso)';
          }
        } else {
          etiquetaDestino = `🛍️ RECOGER ${res.hora_servicio || '14:00'}`;
        }

        const idVirtual = `guiso_res_${res.id}`;
        comandasGuisosHoy.push({
          id: idVirtual,
          ticket_number: `GUISO-${res.id.slice(0, 4).toUpperCase()}`,
          mesa: etiquetaDestino,
          created_at: new Date().toISOString(),
          tipo_destino: 'cocina',
          estado: 'pendiente',
          items: [
            {
              id: idVirtual + '_item',
              nombre: `🍲 ${platoGuiso.nombre_plato}`,
              cantidad: res.raciones,
              destino: 'cocina',
              categoria: 'Guisos',
              estado_cocina: 'pendiente',
              listo: false,
              entregado: false,
              comentarios: `Cliente: ${res.nombre_cliente} · Tel: ${res.telefono} · Hora: ${
                res.hora_servicio || '14:00'
              }`
            }
          ]
        });
      }

      setComandasOriginales([...comandasDB, ...comandasGuisosHoy]);
    } catch (err) {
      console.error('Error al cargar comandas en Barra:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const agruparPorMesa = useCallback(
    (data: Comanda[], filtroActual: 'general' | 'barra' | 'cocina') => {
      const grupos: Record<string, MesaAgrupada> = {};
      const nuevosPlatosListosSet = new Set<string>();
      let huboNuevoPlatoListo = false;

      data.forEach((comanda) => {
        if (!grupos[comanda.mesa]) {
          grupos[comanda.mesa] = {
            mesa: comanda.mesa,
            created_at: comanda.created_at,
            items: [],
            itemsBarra: [],
            itemsCocina: [],
            totalBarra: 0,
            listosBarra: 0,
            totalCocina: 0,
            listosCocina: 0,
            bebidasEnBarra: 0,
            platosListosCocina: 0,
            platosPendientesCocina: 0,
            esComandaMixta: false
          };
        } else if (new Date(comanda.created_at).getTime() < new Date(grupos[comanda.mesa].created_at).getTime()) {
          grupos[comanda.mesa].created_at = comanda.created_at;
        }

        if (Array.isArray(comanda.items)) {
          comanda.items.forEach((it, idx) => {
            const nombreIt = String(it.nombre || '');
            if (nombreIt.startsWith('🍲 LISTO PARA RECOGER:')) {
              return;
            }

            const destItem = resolverDestinoItem(it, comanda.tipo_destino);
            const esCocina = destItem === 'cocina';
            const listoEnCocina = esCocina
              ? Boolean(it.listo || it.estado_cocina === 'listo' || comanda.estado === 'listo')
              : true;
            const entregadoEnBarra = esCocina
              ? Boolean(it.entregado || it.estado_cocina === 'servido')
              : Boolean(it.entregado ?? it.listo);

            const platoUid = `${comanda.id}_item_${it.id ?? it.producto_id ?? idx}_${idx}`;

            // Contabilizar progreso total de la mesa (Barra vs Cocina) excluyendo sub-líneas de combo
            if (!nombreIt.includes('├─')) {
              const cant = Number(it.cantidad) || 1;
              if (esCocina) {
                grupos[comanda.mesa].totalCocina += cant;
                if (listoEnCocina || entregadoEnBarra) {
                  grupos[comanda.mesa].listosCocina += cant;
                }
              } else {
                grupos[comanda.mesa].totalBarra += cant;
                if (listoEnCocina || entregadoEnBarra) {
                  grupos[comanda.mesa].listosBarra += cant;
                }
              }
            }

            if (esCocina && listoEnCocina && !entregadoEnBarra) {
              nuevosPlatosListosSet.add(platoUid);
              if (audioInicializadoRef.current && !platosCocinaListosPreviosRef.current.has(platoUid)) {
                huboNuevoPlatoListo = true;
              }
            }

            if (filtroActual === 'barra' && destItem !== 'barra') return;
            if (filtroActual === 'cocina' && destItem !== 'cocina') return;

            // Solo desaparece definitivamente del KDS cuando el camarero lo ha marcado como entregado
            if (entregadoEnBarra) {
              return;
            }

            const itemConstruido: ItemAgrupado = {
              ...it,
              comandaId: comanda.id,
              itemIdx: idx,
              platoUid,
              tipo_destino: destItem,
              comandaEstado: comanda.estado,
              listoEnCocina,
              entregadoEnBarra,
              ticket_number: comanda.ticket_number
            };

            grupos[comanda.mesa].items.push(itemConstruido);
            const esSubLineaCombo = nombreIt.includes('├─');
            const cantItem = Number(it.cantidad) || 1;
            if (esCocina) {
              grupos[comanda.mesa].itemsCocina.push(itemConstruido);
              if (!esSubLineaCombo) {
                if (listoEnCocina) {
                  grupos[comanda.mesa].platosListosCocina += cantItem;
                } else {
                  grupos[comanda.mesa].platosPendientesCocina += cantItem;
                }
              }
            } else {
              grupos[comanda.mesa].itemsBarra.push(itemConstruido);
              if (!esSubLineaCombo) {
                grupos[comanda.mesa].bebidasEnBarra += cantItem;
              }
            }
          });
        }
      });

      platosCocinaListosPreviosRef.current = nuevosPlatosListosSet;
      if (!audioInicializadoRef.current) {
        audioInicializadoRef.current = true;
      } else if (huboNuevoPlatoListo) {
        reproducirDingPlatoListo();
      }

      const ahoraMs = Date.now();
      const listaOrdenada = Object.values(grupos)
        .map((g) => ({
          ...g,
          esComandaMixta:
            (g.totalBarra > 0 && g.totalCocina > 0) ||
            (g.itemsBarra.length > 0 && g.itemsCocina.length > 0)
        }))
        .filter((g) => {
          if (filtroActual === 'general') {
            return g.itemsBarra.length > 0 || g.itemsCocina.some((it) => it.listoEnCocina);
          }
          return g.items.length > 0;
        })
        .sort((a, b) => {
          const aTieneCocinaLista = a.itemsCocina.some((it) => it.listoEnCocina);
          const bTieneCocinaLista = b.itemsCocina.some((it) => it.listoEnCocina);
          if (aTieneCocinaLista !== bTieneCocinaLista) {
            return aTieneCocinaLista ? -1 : 1;
          }

          const minA = Math.floor((ahoraMs - new Date(a.created_at).getTime()) / 60000);
          const minB = Math.floor((ahoraMs - new Date(b.created_at).getTime()) / 60000);
          const aUrgente = minA >= 7;
          const bUrgente = minB >= 7;
          if (aUrgente !== bUrgente) {
            return aUrgente ? -1 : 1;
          }

          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        });

      setMesasAgrupadas(listaOrdenada);
    },
    [resolverDestinoItem, reproducirDingPlatoListo]
  );

  useEffect(() => {
    agruparPorMesa(comandasOriginales, filtroVista);
  }, [comandasOriginales, filtroVista, agruparPorMesa]);

  useEffect(() => {
    if (filtroVista !== 'general') {
      setMesaModalAbierta(null);
    } else if (mesaModalAbierta && !mesasAgrupadas.some((m) => m.mesa === mesaModalAbierta)) {
      setMesaModalAbierta(null);
    }
  }, [filtroVista, mesasAgrupadas, mesaModalAbierta]);

  useEffect(() => {
    cargarComandas();

    const channel = supabase
      .channel('realtime-barra-kds-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comandas_cocina' },
        () => {
          cargarComandas();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservas_guisos' },
        () => {
          cargarComandas();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guisos_programados' },
        () => {
          cargarComandas();
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      cargarComandas();
    }, 6000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [cargarComandas]);

  // Paso 2: Marcar ítem como entregado al cliente en la mesa (solo permitido si Barra o si Cocina ya está "Listo para servir")
  const entregarItemBarra = async (item: ItemAgrupado) => {
    if (item.tipo_destino === 'cocina' && !item.listoEnCocina) {
      return;
    }
    if (procesandoKey === item.platoUid) return;
    setProcesandoKey(item.platoUid);

    try {
      const comanda = comandasOriginales.find((c) => String(c.id) === String(item.comandaId));
      if (!comanda || !Array.isArray(comanda.items)) return;

      const indicesAEntregar = new Set<number>([item.itemIdx]);
      if (!String(item.nombre || '').includes('├─')) {
        for (let i = item.itemIdx + 1; i < comanda.items.length; i++) {
          if (String(comanda.items[i]?.nombre || '').includes('├─')) {
            indicesAEntregar.add(i);
          } else {
            break;
          }
        }
      }

      const nuevosItems: ItemComanda[] = comanda.items.map((it, idx) => {
        if (!indicesAEntregar.has(idx)) return { ...it };
        return {
          ...it,
          listo: true,
          entregado: true,
          estado_cocina: 'servido'
        };
      });

      const todosEntregados = nuevosItems.every((it) => {
        const dest = resolverDestinoItem(it, comanda.tipo_destino);
        return dest === 'cocina'
          ? Boolean(it.entregado || it.estado_cocina === 'servido')
          : Boolean(it.entregado ?? it.listo);
      });

      const todosListosEnCocina = nuevosItems.every((it) =>
        Boolean(it.listo || it.estado_cocina === 'listo' || it.estado_cocina === 'servido')
      );

      const nuevoEstado: Comanda['estado'] = todosEntregados
        ? 'servido'
        : todosListosEnCocina
        ? 'listo'
        : 'pendiente';

      // Actualización optimista en React
      setComandasOriginales((prev) =>
        prev
          .map((c) =>
            String(c.id) === String(item.comandaId)
              ? { ...c, items: nuevosItems, estado: nuevoEstado }
              : c
          )
          .filter((c) => c.estado !== 'servido')
      );

      if (!String(item.comandaId).startsWith('guiso_res_')) {
        await supabase
          .from('comandas_cocina')
          .update({ items: nuevosItems, estado: nuevoEstado })
          .eq('id', item.comandaId);
      }

      await cargarComandas();
    } finally {
      setProcesandoKey(null);
    }
  };

  const archivarMesaCompleta = async (mesaGrupo: MesaAgrupada) => {
    const lockId = `archivar_${mesaGrupo.mesa}`;
    if (procesandoKey === lockId) return;
    setProcesandoKey(lockId);

    try {
      const comandasDeMesa = comandasOriginales.filter(
        (c) => c.mesa === mesaGrupo.mesa && !String(c.id).startsWith('guiso_res_')
      );

      const promesas = comandasDeMesa.map((c) => {
        const nuevosItems: ItemComanda[] = (c.items || []).map((it) => {
          const dest = resolverDestinoItem(it, c.tipo_destino);
          const listoCocina =
            dest === 'cocina'
              ? Boolean(it.listo || it.estado_cocina === 'listo' || c.estado === 'listo')
              : true;

          if (dest === 'cocina' && !listoCocina) {
            // Mantener intactos los platos que siguen en cocina pendientes
            return { ...it };
          }
          return {
            ...it,
            listo: true,
            entregado: true,
            estado_cocina: 'servido'
          };
        });

        const todosEntregados = nuevosItems.every((it) => {
          const dest = resolverDestinoItem(it, c.tipo_destino);
          return dest === 'cocina'
            ? Boolean(it.entregado || it.estado_cocina === 'servido')
            : Boolean(it.entregado ?? it.listo);
        });

        const nuevoEstado: Comanda['estado'] = todosEntregados ? 'servido' : c.estado;

        setComandasOriginales((prev) =>
          prev
            .map((orig) =>
              String(orig.id) === String(c.id)
                ? { ...orig, items: nuevosItems, estado: nuevoEstado }
                : orig
            )
            .filter((orig) => orig.estado !== 'servido')
        );

        return supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstado
          })
          .eq('id', c.id);
      });

      await Promise.all(promesas);
      await cargarComandas();
    } catch (err) {
      console.error('Error al archivar mesa completa en Barra:', err);
    } finally {
      setProcesandoKey(null);
    }
  };

  // Solo Cocina: Marcar un plato individual como "Listo para servir"
  const marcarPlatoListoCocina = async (item: ItemAgrupado) => {
    const lockId = `cocina_listo_${item.platoUid}`;
    if (procesandoKey === lockId) return;
    setProcesandoKey(lockId);

    try {
      const comanda = comandasOriginales.find((c) => String(c.id) === String(item.comandaId));
      if (!comanda || !Array.isArray(comanda.items)) return;

      const indicesAListos = new Set<number>([item.itemIdx]);
      if (!String(item.nombre || '').includes('├─')) {
        for (let i = item.itemIdx + 1; i < comanda.items.length; i++) {
          if (String(comanda.items[i]?.nombre || '').includes('├─')) {
            indicesAListos.add(i);
          } else {
            break;
          }
        }
      }

      const nuevosItems: ItemComanda[] = comanda.items.map((it, idx) => {
        if (!indicesAListos.has(idx)) return { ...it };
        return {
          ...it,
          listo: true,
          estado_cocina: 'listo',
          entregado: Boolean(it.entregado)
        };
      });

      const todosListosEnCocina = nuevosItems.every((it) =>
        Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
      );
      const nuevoEstado: Comanda['estado'] = todosListosEnCocina ? 'listo' : 'pendiente';

      setComandasOriginales((prev) =>
        prev.map((c) =>
          String(c.id) === String(item.comandaId)
            ? { ...c, items: nuevosItems, estado: nuevoEstado }
            : c
        )
      );

      if (!String(item.comandaId).startsWith('guiso_res_')) {
        await supabase
          .from('comandas_cocina')
          .update({ items: nuevosItems, estado: nuevoEstado })
          .eq('id', item.comandaId);
      }

      await cargarComandas();
    } catch (err) {
      console.error('Error al marcar plato listo en cocina:', err);
    } finally {
      setProcesandoKey(null);
    }
  };

  // Solo Cocina: Marcar todos los platos pendientes de cocina de una mesa como "Listos para servir"
  const marcarMesaListaCocina = async (mesaGrupo: MesaAgrupada) => {
    const lockId = `cocina_mesa_lista_${mesaGrupo.mesa}`;
    if (procesandoKey === lockId) return;
    setProcesandoKey(lockId);

    try {
      const comandasIds = new Set(
        mesaGrupo.itemsCocina.filter((it) => !it.listoEnCocina).map((it) => String(it.comandaId))
      );

      const comandasActualizar = comandasOriginales.filter((c) => comandasIds.has(String(c.id)));

      const promesas = comandasActualizar.map((c) => {
        const nuevosItems: ItemComanda[] = (c.items || []).map((it) => {
          const dest = resolverDestinoItem(it, c.tipo_destino);
          if (dest !== 'cocina') return { ...it };
          if (Boolean(it.entregado) || it.estado_cocina === 'servido') return { ...it };
          return {
            ...it,
            listo: true,
            estado_cocina: 'listo',
            entregado: false
          };
        });

        const todosListos = nuevosItems.every((it) =>
          Boolean(it.listo || it.estado_cocina === 'listo' || it.entregado || it.estado_cocina === 'servido')
        );
        const nuevoEstado: Comanda['estado'] = todosListos ? 'listo' : c.estado;

        setComandasOriginales((prev) =>
          prev.map((orig) =>
            String(orig.id) === String(c.id)
              ? { ...orig, items: nuevosItems, estado: nuevoEstado }
              : orig
          )
        );

        if (String(c.id).startsWith('guiso_res_')) {
          return Promise.resolve({ error: null });
        }

        return supabase
          .from('comandas_cocina')
          .update({ items: nuevosItems, estado: nuevoEstado })
          .eq('id', c.id);
      });

      await Promise.all(promesas);
      await cargarComandas();
    } catch (err) {
      console.error('Error al marcar comanda completa lista en cocina:', err);
    } finally {
      setProcesandoKey(null);
    }
  };

  // Solo Cocina -> Listos para Servir: Entregar todos los platos de cocina listos de una mesa
  const entregarListosCocinaMesa = async (mesaGrupo: MesaAgrupada) => {
    const lockId = `entregar_cocina_${mesaGrupo.mesa}`;
    if (procesandoKey === lockId) return;
    setProcesandoKey(lockId);

    try {
      const comandasIds = new Set(
        mesaGrupo.itemsCocina.filter((it) => it.listoEnCocina).map((it) => String(it.comandaId))
      );
      const comandasActualizar = comandasOriginales.filter(
        (c) => comandasIds.has(String(c.id)) && !String(c.id).startsWith('guiso_res_')
      );

      const promesas = comandasActualizar.map((c) => {
        const nuevosItems: ItemComanda[] = (c.items || []).map((it) => {
          const dest = resolverDestinoItem(it, c.tipo_destino);
          if (dest !== 'cocina') return { ...it };
          const listoCocina = Boolean(it.listo || it.estado_cocina === 'listo' || c.estado === 'listo');
          if (!listoCocina) return { ...it };
          return {
            ...it,
            listo: true,
            entregado: true,
            estado_cocina: 'servido'
          };
        });

        const todosEntregados = nuevosItems.every((it) => {
          const dest = resolverDestinoItem(it, c.tipo_destino);
          return dest === 'cocina'
            ? Boolean(it.entregado || it.estado_cocina === 'servido')
            : Boolean(it.entregado ?? it.listo);
        });

        const nuevoEstado: Comanda['estado'] = todosEntregados ? 'servido' : c.estado;

        setComandasOriginales((prev) =>
          prev
            .map((orig) =>
              String(orig.id) === String(c.id)
                ? { ...orig, items: nuevosItems, estado: nuevoEstado }
                : orig
            )
            .filter((orig) => orig.estado !== 'servido')
        );

        return supabase
          .from('comandas_cocina')
          .update({
            items: nuevosItems,
            estado: nuevoEstado
          })
          .eq('id', c.id);
      });

      await Promise.all(promesas);
      await cargarComandas();
    } catch (err) {
      console.error('Error al entregar platos listos de cocina:', err);
    } finally {
      setProcesandoKey(null);
    }
  };

  const volverAWebPrincipal = () => {
    if (window.location.hash) {
      window.location.hash = '';
    } else {
      window.location.href = 'https://nexusgamingcenter.es';
    }
  };

  const renderItemRow = (it: ItemAgrupado) => {
    const esCocina = it.tipo_destino === 'cocina';
    const bloqueadoPorCocina = esCocina && !it.listoEnCocina;
    const listoParaServirCocina = esCocina && it.listoEnCocina;

    return (
      <button
        key={it.platoUid}
        type="button"
        disabled={bloqueadoPorCocina || procesandoKey === it.platoUid}
        onClick={() => entregarItemBarra(it)}
        className={`w-full text-left p-3 rounded-xl border flex items-start justify-between gap-3 transition-all ${
          bloqueadoPorCocina
            ? 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-65 cursor-not-allowed select-none'
            : listoParaServirCocina
            ? 'bg-emerald-950/35 border-emerald-500/60 hover:border-emerald-400 hover:bg-emerald-950/50 cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.15)]'
            : 'bg-black/40 border-white/10 hover:border-cyan-500/50 cursor-pointer'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 shrink-0">
            {bloqueadoPorCocina ? (
              <Lock className="h-4 w-4 text-slate-500" />
            ) : (
              <Square
                className={`h-5 w-5 ${
                  listoParaServirCocina ? 'text-emerald-400' : 'text-cyan-400'
                }`}
              />
            )}
          </div>
          <div className="min-w-0">
            <span
              className={`font-bold text-sm block break-words ${
                bloqueadoPorCocina
                  ? 'text-slate-400'
                  : listoParaServirCocina
                  ? 'text-emerald-200'
                  : 'text-white'
              }`}
            >
              <span
                className={`font-mono mr-1.5 ${
                  bloqueadoPorCocina
                    ? 'text-slate-500'
                    : listoParaServirCocina
                    ? 'text-emerald-400'
                    : 'text-cyan-400'
                }`}
              >
                {it.cantidad}x
              </span>
              {it.nombre}
            </span>
            {(it.notas || it.notaExtra || it.comentarios) && (
              <p
                className={`text-[11px] italic mt-0.5 break-words ${
                  bloqueadoPorCocina
                    ? 'text-slate-500'
                    : listoParaServirCocina
                    ? 'text-emerald-300/80'
                    : 'text-cyan-200/80'
                }`}
              >
                {it.comentarios || `NOTA: ${it.notas || it.notaExtra}`}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-end gap-1">
          {esCocina ? (
            bloqueadoPorCocina ? (
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-slate-800 text-slate-400 border border-slate-700 whitespace-nowrap">
                Esperando a cocina
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-emerald-500 text-slate-950 shadow-md flex items-center gap-1 whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3" />
                Listo · Marcar Servido
              </span>
            )
          ) : (
            <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 whitespace-nowrap">
              Marcar Servido
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#050609] text-slate-100 p-4 sm:p-6 flex flex-col justify-between selection:bg-cyan-500 selection:text-black">
      <header className="border-b border-white/10 pb-4 mb-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sticky top-0 bg-[#050609]/90 backdrop-blur-md z-30">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 flex items-center justify-center">
            <Coffee className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-wide text-white">NEXUS KDS · PANTALLA DE BARRA</h1>
            <p className="text-xs text-slate-400">Chinales 45 · Comandas consolidadas por mesa (Barra & Cocina)</p>
          </div>
        </div>

        {/* Selector de pestaña / vista: Vista General, Solo Barra, Solo Cocina */}
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-2xl border border-white/10 flex-wrap">
          <button
            type="button"
            onClick={() => setFiltroVista('general')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
              filtroVista === 'general'
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Vista General</span>
          </button>
          <button
            type="button"
            onClick={() => setFiltroVista('barra')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
              filtroVista === 'barra'
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Coffee className="h-3.5 w-3.5" />
            <span>Solo Barra</span>
          </button>
          <button
            type="button"
            onClick={() => setFiltroVista('cocina')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
              filtroVista === 'cocina'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>Solo Cocina</span>
          </button>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setMostrarEscanerFidelidad(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg transition-all cursor-pointer"
          >
            <QrCode className="h-4 w-4" />
            <span>Escanear Tarjeta Menú</span>
          </button>

          <span className="text-xs font-mono text-cyan-400 bg-cyan-950/40 px-3.5 py-1.5 rounded-xl border border-cyan-500/20 hidden sm:inline">
            {mesasAgrupadas.length} Mesa(s) activas
          </span>

          <button
            type="button"
            onClick={volverAWebPrincipal}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs text-slate-300 hover:text-white transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver a la web</span>
          </button>
        </div>
      </header>

      <main className="flex-1">
        {loading ? (
          <div className="text-center py-20 text-slate-500 text-sm">Sincronizando barra...</div>
        ) : mesasAgrupadas.length === 0 ? (
          <div className="text-center py-24 space-y-3">
            <Wine className="h-12 w-12 text-slate-600 mx-auto" />
            <p className="text-slate-400 text-base font-semibold">
              Todo servido. No hay pedidos pendientes en esta vista.
            </p>
          </div>
        ) : filtroVista === 'general' ? (
          /* VISTA GENERAL COMPACTA EN CUADRÍCULA */
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
            {mesasAgrupadas.map((mesaGrupo) => {
              const minutosTranscurridos = Math.max(
                0,
                Math.floor((new Date().getTime() - new Date(mesaGrupo.created_at).getTime()) / 60000)
              );
              const esUrgente = minutosTranscurridos >= 7;
              const tieneCocinaLista = mesaGrupo.platosListosCocina > 0;
              const tieneBebidasBarra = mesaGrupo.bebidasEnBarra > 0;

              return (
                <button
                  key={mesaGrupo.mesa}
                  type="button"
                  onClick={() => setMesaModalAbierta(mesaGrupo.mesa)}
                  className={`text-left rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer active:scale-[0.98] ${
                    esUrgente
                      ? 'bg-rose-950/25 border-rose-500/60 hover:border-rose-400 shadow-lg shadow-rose-900/20'
                      : tieneCocinaLista
                      ? 'bg-emerald-950/20 border-emerald-500/50 hover:border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.12)]'
                      : 'bg-[#0c0e17] border-cyan-500/35 hover:border-cyan-400 shadow-[0_0_16px_rgba(0,242,254,0.06)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span
                      className={`text-xs font-black px-2.5 py-1 rounded-lg uppercase tracking-wide truncate ${
                        esUrgente
                          ? 'bg-rose-500 text-white'
                          : tieneCocinaLista
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-cyan-500 text-slate-950'
                      }`}
                    >
                      {mesaGrupo.mesa}
                    </span>

                    <div
                      className={`flex items-center gap-1 text-xs font-mono font-bold shrink-0 ${
                        esUrgente ? 'text-rose-400 animate-pulse' : 'text-slate-300'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{minutosTranscurridos} min</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 w-full">
                    {tieneBebidasBarra && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold">
                        <Coffee className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                        <span>
                          {mesaGrupo.bebidasEnBarra}{' '}
                          {mesaGrupo.bebidasEnBarra === 1 ? 'bebida en barra' : 'bebidas en barra'}
                        </span>
                      </div>
                    )}
                    {tieneCocinaLista && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>
                          {mesaGrupo.platosListosCocina}{' '}
                          {mesaGrupo.platosListosCocina === 1
                            ? 'plato listo en cocina'
                            : 'platos listos en cocina'}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : filtroVista === 'cocina' ? (
          /* SOLO COCINA: DIVIDIDO EN 2 BLOQUES (PENDIENTES DE COCINA | LISTOS PARA SERVIR) */
          (() => {
            const mesasPendientesCocina = mesasAgrupadas.filter((m) =>
              m.itemsCocina.some((it) => !it.listoEnCocina)
            );
            const mesasListasCocina = mesasAgrupadas.filter((m) =>
              m.itemsCocina.some((it) => it.listoEnCocina)
            );

            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Columna 1: Pendientes de Cocina */}
                <section className="rounded-3xl bg-amber-950/10 border border-amber-500/25 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
                    <div className="flex items-center gap-2.5 text-amber-400">
                      <ChefHat className="h-5 w-5" />
                      <h2 className="text-sm sm:text-base font-black uppercase tracking-wider">
                        Pendientes de Cocina
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {mesasPendientesCocina.length} Mesa(s)
                    </span>
                  </div>

                  {mesasPendientesCocina.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 italic">
                      No hay platos pendientes de preparar en cocina.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {mesasPendientesCocina.map((mesaGrupo) => {
                        const minutosTranscurridos = Math.max(
                          0,
                          Math.floor((new Date().getTime() - new Date(mesaGrupo.created_at).getTime()) / 60000)
                        );
                        const esUrgente = minutosTranscurridos >= 7;
                        const itemsPendientes = mesaGrupo.itemsCocina.filter((it) => !it.listoEnCocina);
                        const lockMesaKey = `cocina_mesa_lista_${mesaGrupo.mesa}`;

                        return (
                          <div
                            key={`pendiente_${mesaGrupo.mesa}`}
                            className={`rounded-2xl border p-4 space-y-3 ${
                              esUrgente
                                ? 'bg-rose-950/20 border-rose-500/50'
                                : 'bg-[#0c0e17] border-amber-500/30'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-xs font-black px-2.5 py-1 rounded-lg uppercase ${
                                    esUrgente ? 'bg-rose-500 text-white' : 'bg-amber-500 text-slate-950'
                                  }`}
                                >
                                  {mesaGrupo.mesa}
                                </span>
                                <span
                                  className={`flex items-center gap-1 text-xs font-mono font-bold ${
                                    esUrgente ? 'text-rose-400 animate-pulse' : 'text-slate-300'
                                  }`}
                                >
                                  <Clock className="h-3.5 w-3.5" />
                                  {minutosTranscurridos} min
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={procesandoKey === lockMesaKey}
                                onClick={() => marcarMesaListaCocina(mesaGrupo)}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wide flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>
                                  {procesandoKey === lockMesaKey ? 'Marcando...' : 'Marcar Listo'}
                                </span>
                              </button>
                            </div>

                            <div className="space-y-2">
                              {itemsPendientes.map((it) => {
                                const lockItemKey = `cocina_listo_${it.platoUid}`;
                                return (
                                  <div
                                    key={it.platoUid}
                                    className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-bold text-sm text-white block break-words">
                                        <span className="font-mono text-amber-400 mr-1.5">{it.cantidad}x</span>
                                        {it.nombre}
                                      </span>
                                      {it.comentarios && (
                                        <p className="text-[11px] italic text-amber-200/75 mt-0.5">
                                          {it.comentarios}
                                        </p>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      disabled={procesandoKey === lockItemKey}
                                      onClick={() => marcarPlatoListoCocina(it)}
                                      className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 font-black text-[11px] uppercase transition-all cursor-pointer disabled:opacity-50"
                                    >
                                      {procesandoKey === lockItemKey ? '...' : 'Marcar Listo'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Columna 2: Listos para Servir */}
                <section className="rounded-3xl bg-emerald-950/10 border border-emerald-500/25 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                    <div className="flex items-center gap-2.5 text-emerald-400">
                      <CheckCircle2 className="h-5 w-5" />
                      <h2 className="text-sm sm:text-base font-black uppercase tracking-wider">
                        Listos para Servir
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {mesasListasCocina.length} Mesa(s)
                    </span>
                  </div>

                  {mesasListasCocina.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 italic">
                      No hay platos listos esperando recogida.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {mesasListasCocina.map((mesaGrupo) => {
                        const minutosTranscurridos = Math.max(
                          0,
                          Math.floor((new Date().getTime() - new Date(mesaGrupo.created_at).getTime()) / 60000)
                        );
                        const itemsListos = mesaGrupo.itemsCocina.filter((it) => it.listoEnCocina);
                        const lockEntregarMesa = `entregar_cocina_${mesaGrupo.mesa}`;

                        return (
                          <div
                            key={`listo_${mesaGrupo.mesa}`}
                            className="rounded-2xl border border-emerald-500/40 bg-[#0c0e17] p-4 space-y-3 shadow-[0_0_18px_rgba(16,185,129,0.08)]"
                          >
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black px-2.5 py-1 rounded-lg uppercase bg-emerald-500 text-slate-950">
                                  {mesaGrupo.mesa}
                                </span>
                                <span className="flex items-center gap-1 text-xs font-mono font-bold text-slate-300">
                                  <Clock className="h-3.5 w-3.5" />
                                  {minutosTranscurridos} min
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={procesandoKey === lockEntregarMesa}
                                onClick={() => entregarListosCocinaMesa(mesaGrupo)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase tracking-wide flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>
                                  {procesandoKey === lockEntregarMesa ? 'Entregando...' : 'Marcar todo entregado'}
                                </span>
                              </button>
                            </div>

                            <div className="space-y-2">
                              {itemsListos.map((it) => renderItemRow(it))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            );
          })()
        ) : (
          /* SOLO BARRA */
          <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {mesasAgrupadas.map((mesaGrupo) => {
              const minutosTranscurridos = Math.max(
                0,
                Math.floor((new Date().getTime() - new Date(mesaGrupo.created_at).getTime()) / 60000)
              );
              const esUrgente = minutosTranscurridos >= 7;

              return (
                <div
                  key={mesaGrupo.mesa}
                  className={`rounded-3xl border p-5 flex flex-col justify-between transition-all ${
                    esUrgente
                      ? 'bg-rose-950/20 border-rose-500/50 shadow-lg shadow-rose-900/20'
                      : 'bg-[#0c0e17] border-cyan-500/30 shadow-[0_0_20px_rgba(0,242,254,0.05)]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-white/10 gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-black px-3 py-1 rounded-xl uppercase shadow-md ${
                            esUrgente ? 'bg-rose-500 text-white' : 'bg-cyan-500 text-slate-950'
                          }`}
                        >
                          {mesaGrupo.mesa}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold bg-white/5 px-2 py-0.5 rounded-md">
                          {mesaGrupo.items.length} Ítems pendientes
                        </span>
                      </div>

                      <div
                        className={`flex items-center gap-1.5 text-xs font-mono font-bold ${
                          esUrgente ? 'text-rose-400 animate-pulse' : 'text-slate-300'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{minutosTranscurridos} min</span>
                      </div>
                    </div>

                    <div className="space-y-2">{mesaGrupo.items.map((it) => renderItemRow(it))}</div>
                  </div>

                  <div className="mt-6 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      disabled={procesandoKey === `archivar_${mesaGrupo.mesa}`}
                      onClick={() => archivarMesaCompleta(mesaGrupo)}
                      className="w-full py-3.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {procesandoKey === `archivar_${mesaGrupo.mesa}`
                        ? 'Procesando entrega...'
                        : 'Marcar todo servido'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* MODAL DETALLE DE MESA EN VISTA GENERAL */}
      {mesaModalAbierta && (() => {
        const mesaModal = mesasAgrupadas.find((m) => m.mesa === mesaModalAbierta);
        if (!mesaModal) return null;

        const itemsPendientesServir = [
          ...mesaModal.itemsBarra,
          ...mesaModal.itemsCocina.filter((it) => it.listoEnCocina)
        ];
        const minutosTranscurridos = Math.max(
          0,
          Math.floor((new Date().getTime() - new Date(mesaModal.created_at).getTime()) / 60000)
        );
        const esUrgente = minutosTranscurridos >= 7;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setMesaModalAbierta(null)}
          >
            <div
              className="w-full max-w-lg rounded-3xl bg-[#0c0e17] border border-cyan-500/40 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`text-sm font-black px-3 py-1.5 rounded-xl uppercase ${
                      esUrgente ? 'bg-rose-500 text-white' : 'bg-cyan-500 text-slate-950'
                    }`}
                  >
                    {mesaModal.mesa}
                  </span>
                  <span
                    className={`flex items-center gap-1 text-xs font-mono font-bold ${
                      esUrgente ? 'text-rose-400' : 'text-slate-300'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {minutosTranscurridos} min
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setMesaModalAbierta(null)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  aria-label="Cerrar detalle de mesa"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-2.5 flex-1">
                <p className="text-xs text-slate-400 font-semibold mb-2">
                  Pulsa sobre cada artículo para marcarlo como servido:
                </p>
                {itemsPendientesServir.map((it) => renderItemRow(it))}
              </div>

              <div className="p-5 border-t border-white/10 bg-black/30">
                <button
                  type="button"
                  disabled={
                    itemsPendientesServir.length === 0 ||
                    procesandoKey === `archivar_${mesaModal.mesa}`
                  }
                  onClick={async () => {
                    await archivarMesaCompleta(mesaModal);
                    setMesaModalAbierta(null);
                  }}
                  className="w-full py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {procesandoKey === `archivar_${mesaModal.mesa}`
                    ? 'Procesando...'
                    : 'Marcar todo servido'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <footer className="mt-8 border-t border-white/5 pt-4 text-center text-xs text-slate-500">
        NEXUS KDS · Módulo de Cafetería & Barra Consolidado
      </footer>

      <FidelidadScannerModal
        open={mostrarEscanerFidelidad}
        onClose={() => setMostrarEscanerFidelidad(false)}
      />
    </div>
  );
}
