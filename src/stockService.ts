// src/stockService.ts
import { supabase } from './supabase';
import { descontarStockConCAS } from './concurrencyHelpers';
import { obtenerFactorConversion, type UnidadMedida } from './fiscalService';

export interface ItemVentaStock {
  id?: number | string;
  producto_id?: number | string;
  articulo_id?: string;
  articulo_inventario_id?: string | null;
  sabor_articulo_id?: string | number | null;
  saborArticuloId?: string | number | null;
  nombre: string;
  precio?: number;
  cantidad: number;
  stock_descontado?: boolean;
}

export interface ContextoVentaStock {
  usuario?: string;
  origen?: string;
}

export interface ResultadoDescuentoStock {
  ok: boolean;
  descontados: number;
  errores: string[];
}

function esIdNumerico(valor: unknown): valor is number | string {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor > 0;
  if (typeof valor === 'string') return /^\d+$/.test(valor.trim());
  return false;
}

async function registrarMovimientoVenta(params: {
  articuloId: string;
  cantidad: number;
  usuario?: string;
  observaciones: string;
}): Promise<string | null> {
  const { error } = await supabase.from('movimientos_stock').insert([
    {
      articulo_id: params.articuloId,
      tipo_movimiento: 'VENTA',
      cantidad: -Math.abs(Number(params.cantidad.toFixed(4))),
      usuario_nombre: params.usuario || 'TPV',
      observaciones: params.observaciones
    }
  ]);
  if (error) {
    console.error('Error registrando movimiento de venta en movimientos_stock:', error);
    return error.message;
  }
  return null;
}

async function sincronizarStockProductosCarta(articuloId: string, nuevoStock: number): Promise<void> {
  const { error } = await supabase
    .from('productos_carta')
    .update({ stock_actual: nuevoStock })
    .eq('articulo_inventario_id', articuloId);
  if (error) {
    console.error('Error sincronizando stock_actual en productos_carta:', error);
  }
}

/**
 * Descuenta de forma atómica (CAS) el stock de productos vendidos, sus artículos
 * maestros vinculados, variedades (Monster/Refrescos) e ingredientes de escandallos,
 * registrando además cada salida en movimientos_stock (Kardex).
 */
export async function descontarStockVenta(
  items: ItemVentaStock[],
  contexto?: ContextoVentaStock
): Promise<ResultadoDescuentoStock> {
  const errores: string[] = [];
  let descontados = 0;

  const itemsValidos = (items || []).filter(
    (item) =>
      item &&
      Number(item.cantidad) > 0 &&
      !item.stock_descontado &&
      !String(item.nombre || '').startsWith('🎁 Promoción') &&
      Number(item.precio ?? 0) >= 0
  );

  for (const item of itemsValidos) {
    const cantidadVendida = Number(item.cantidad || 0);
    if (cantidadVendida <= 0) continue;

    const nombreRaw = String(item.nombre || '').trim();
    const esSubItem = nombreRaw.includes('├─');
    const nombreLimpio = nombreRaw.replace(/^\s*├─\s*/g, '').trim();
    if (!nombreLimpio) continue;

    const prodId = esSubItem ? undefined : item.producto_id ?? item.id;
    const artIdItem = item.articulo_inventario_id || item.articulo_id || null;

    let productoDB: {
      id: number;
      nombre?: string;
      stock_actual: number | null;
      controla_stock?: boolean | null;
      es_compuesto?: boolean | null;
      escandallo_json?: any[] | null;
      articulo_inventario_id?: string | null;
    } | null = null;

    if (esIdNumerico(prodId)) {
      const { data, error } = await supabase
        .from('productos_carta')
        .select('id, nombre, stock_actual, controla_stock, es_compuesto, escandallo_json, articulo_inventario_id')
        .eq('id', Number(prodId))
        .maybeSingle();
      if (error) {
        errores.push(`Error buscando producto_id ${prodId}: ${error.message}`);
      } else {
        productoDB = data;
      }
    }

    if (!productoDB && artIdItem) {
      const { data, error } = await supabase
        .from('productos_carta')
        .select('id, nombre, stock_actual, controla_stock, es_compuesto, escandallo_json, articulo_inventario_id')
        .eq('articulo_inventario_id', artIdItem)
        .limit(1)
        .maybeSingle();
      if (error) {
        errores.push(`Error buscando producto por articulo_inventario_id ${artIdItem}: ${error.message}`);
      } else {
        productoDB = data;
      }
    }

    if (!productoDB && nombreLimpio) {
      const { data, error } = await supabase
        .from('productos_carta')
        .select('id, nombre, stock_actual, controla_stock, es_compuesto, escandallo_json, articulo_inventario_id')
        .ilike('nombre', nombreLimpio)
        .limit(1)
        .maybeSingle();
      if (error) {
        errores.push(`Error buscando producto "${nombreLimpio}": ${error.message}`);
      } else {
        productoDB = data;
      }
    }

    let artInvId: string | null = artIdItem || productoDB?.articulo_inventario_id || null;
    let articuloMaestroDB: {
      id: string;
      nombre: string;
      stock_actual: number | null;
      controla_stock?: boolean | null;
      es_compuesto?: boolean | null;
      unidad_medida?: string | null;
      coste_unitario?: number | null;
    } | null = null;

    if (artInvId) {
      const { data, error } = await supabase
        .from('articulos_cafeteria')
        .select('id, nombre, stock_actual, controla_stock, es_compuesto, unidad_medida, coste_unitario')
        .eq('id', artInvId)
        .maybeSingle();
      if (error) {
        errores.push(`Error buscando artículo ${artInvId}: ${error.message}`);
      } else {
        articuloMaestroDB = data;
      }
    }

    if (!articuloMaestroDB && nombreLimpio) {
      const { data, error } = await supabase
        .from('articulos_cafeteria')
        .select('id, nombre, stock_actual, controla_stock, es_compuesto, unidad_medida, coste_unitario')
        .ilike('nombre', nombreLimpio)
        .limit(1)
        .maybeSingle();
      if (error) {
        errores.push(`Error buscando artículo "${nombreLimpio}": ${error.message}`);
      } else if (data) {
        articuloMaestroDB = data;
        if (!artInvId) artInvId = data.id;
      }
    }

    const obsBase = contexto?.origen ? `Venta (${contexto.origen}): ${nombreLimpio}` : `Venta: ${nombreLimpio}`;

    // Resolver primero si el ítem corresponde a una variedad / materia prima concreta elegida en submenú
    // (Monster, Refrescos, Zumos/Batidos, Combinados). Si es así, el stock se descuenta del artículo
    // elegido y NO del artículo raíz/contenedor para evitar negativos y doble descuento.
    let saborArtId: string | null =
      item.sabor_articulo_id || item.saborArticuloId
        ? String(item.sabor_articulo_id || item.saborArticuloId)
        : null;
    if (!saborArtId) {
      const mVar = nombreLimpio.match(/^(?:Monster|Refresco|Zumo\s*\/\s*Batido|Combinado)\s*\((.+)\)$/i);
      if (mVar && mVar[1]) {
        const subNombre = mVar[1].trim();
        const candidatos = /^Monster\s*\(/i.test(nombreLimpio)
          ? [`Monster ${subNombre}`, subNombre]
          : [subNombre];
        for (const cand of candidatos) {
          const { data: varRow } = await supabase
            .from('articulos_cafeteria')
            .select('id')
            .ilike('nombre', cand)
            .limit(1)
            .maybeSingle();
          if (varRow?.id) {
            saborArtId = String(varRow.id);
            break;
          }
        }
      }
    }

    const tieneVariedadSubmenu = Boolean(saborArtId && String(saborArtId) !== String(artInvId || ''));

    // 1. Descontar stock directo en productos_carta y/o articulos_cafeteria
    //    (Omitido cuando el ítem proviene de un submenú con variedad/materia prima concreta)
    if (!tieneVariedadSubmenu) {
      if (artInvId && articuloMaestroDB) {
        if (articuloMaestroDB.controla_stock !== false) {
          const resArt = await descontarStockConCAS({
            tabla: 'articulos_cafeteria',
            id: artInvId,
            cantidad: cantidadVendida,
            permitirNegativo: true
          });

          if (!resArt.ok) {
            errores.push(`No se pudo descontar "${articuloMaestroDB.nombre}": ${resArt.motivo || 'ERROR'}`);
          } else {
            descontados++;
            if (resArt.nuevoStock !== undefined) {
              await sincronizarStockProductosCarta(artInvId, resArt.nuevoStock);
            }
            const errMov = await registrarMovimientoVenta({
              articuloId: artInvId,
              cantidad: cantidadVendida,
              usuario: contexto?.usuario,
              observaciones: obsBase
            });
            if (errMov) errores.push(errMov);
          }
        }

        // Si productoDB no está vinculado por articulo_inventario_id, descontarlo también
        if (productoDB && productoDB.articulo_inventario_id !== artInvId && productoDB.controla_stock !== false) {
          const resProd = await descontarStockConCAS({
            tabla: 'productos_carta',
            id: productoDB.id,
            cantidad: cantidadVendida,
            permitirNegativo: true
          });
          if (!resProd.ok) {
            errores.push(`No se pudo descontar producto_carta "${productoDB.nombre || nombreLimpio}": ${resProd.motivo || 'ERROR'}`);
          }
        }
      } else if (productoDB && productoDB.controla_stock !== false) {
        const resProd = await descontarStockConCAS({
          tabla: 'productos_carta',
          id: productoDB.id,
          cantidad: cantidadVendida,
          permitirNegativo: true
        });
        if (!resProd.ok) {
          errores.push(`No se pudo descontar producto_carta "${productoDB.nombre || nombreLimpio}": ${resProd.motivo || 'ERROR'}`);
        } else {
          descontados++;
        }
      }
    }

    // 2. Descontar variedad / sabor específico (Monster, Refrescos, Zumos/Batidos, Combinados)
    if (saborArtId && (tieneVariedadSubmenu || !artInvId)) {
      const saborArtIdStr = String(saborArtId);
      const { data: saborDB, error: errSaborDB } = await supabase
        .from('articulos_cafeteria')
        .select('id, controla_stock')
        .eq('id', saborArtIdStr)
        .maybeSingle();

      if (errSaborDB) {
        errores.push(`Error buscando variedad (${saborArtIdStr}): ${errSaborDB.message}`);
      } else if (saborDB && saborDB.controla_stock !== false) {
        const resSabor = await descontarStockConCAS({
          tabla: 'articulos_cafeteria',
          id: saborArtIdStr,
          cantidad: cantidadVendida,
          permitirNegativo: true
        });
        if (!resSabor.ok) {
          errores.push(`No se pudo descontar variedad (${saborArtIdStr}): ${resSabor.motivo || 'ERROR'}`);
        } else {
          descontados++;
          if (resSabor.nuevoStock !== undefined && resSabor.stockAnterior !== resSabor.nuevoStock) {
            console.info(`[Stock] Variedad ${saborArtIdStr}: ${resSabor.stockAnterior} -> ${resSabor.nuevoStock} (-${cantidadVendida})`);
            await sincronizarStockProductosCarta(saborArtIdStr, resSabor.nuevoStock);
            const errMov = await registrarMovimientoVenta({
              articuloId: saborArtIdStr,
              cantidad: cantidadVendida,
              usuario: contexto?.usuario,
              observaciones: obsBase
            });
            if (errMov) errores.push(errMov);
          }
        }
      }
    }

    // 3. Descontar ingredientes del escandallo / receta si existen
    //    Si se eligió una variedad en submenú, se consulta el escandallo de la variedad elegida.
    const articuloEscandalloId = tieneVariedadSubmenu ? saborArtId : artInvId;
    let lineasEscandallo: Array<{
      ingrediente_id: string;
      cantidad: number;
      unidad_uso?: string;
      merma_porcentaje?: number;
    }> = [];

    if (articuloEscandalloId) {
      const { data: escData, error: escErr } = await supabase
        .from('escandallos_cafeteria')
        .select('ingrediente_id, cantidad, unidad_uso, merma_porcentaje')
        .eq('articulo_padre_id', articuloEscandalloId);
      if (escErr) {
        errores.push(`Error leyendo escandallo de ${articuloEscandalloId}: ${escErr.message}`);
      } else if (escData && escData.length > 0) {
        lineasEscandallo = escData;
      }
    }

    if (
      !tieneVariedadSubmenu &&
      lineasEscandallo.length === 0 &&
      Array.isArray(productoDB?.escandallo_json) &&
      productoDB.escandallo_json.length > 0
    ) {
      lineasEscandallo = productoDB.escandallo_json;
    }

    for (const lineaIng of lineasEscandallo) {
      if (!lineaIng?.ingrediente_id) continue;

      const { data: ingDB, error: ingErr } = await supabase
        .from('articulos_cafeteria')
        .select('id, nombre, stock_actual, unidad_medida, controla_stock, coste_unitario')
        .eq('id', lineaIng.ingrediente_id)
        .maybeSingle();

      if (ingErr) {
        errores.push(`Error leyendo ingrediente ${lineaIng.ingrediente_id}: ${ingErr.message}`);
        continue;
      }
      if (!ingDB || ingDB.controla_stock === false) continue;

      const unidadBase = (ingDB.unidad_medida || 'ud') as UnidadMedida;
      const unidadUso = (lineaIng.unidad_uso || unidadBase) as UnidadMedida;
      const factorConversion = obtenerFactorConversion(unidadBase, unidadUso);
      const factorMerma = 1 + Number(lineaIng.merma_porcentaje || 0) / 100;
      const consumoTotalIngrediente = Number(
        (cantidadVendida * Number(lineaIng.cantidad || 0) * factorConversion * factorMerma).toFixed(4)
      );

      if (consumoTotalIngrediente <= 0) continue;

      const resIngCAS = await descontarStockConCAS({
        tabla: 'articulos_cafeteria',
        id: ingDB.id,
        cantidad: consumoTotalIngrediente,
        permitirNegativo: true
      });

      if (!resIngCAS.ok) {
        errores.push(`No se pudo descontar ingrediente "${ingDB.nombre}": ${resIngCAS.motivo || 'ERROR'}`);
      } else {
        descontados++;
        if (resIngCAS.nuevoStock !== undefined) {
          await sincronizarStockProductosCarta(ingDB.id, resIngCAS.nuevoStock);
        }
        const errMov = await registrarMovimientoVenta({
          articuloId: ingDB.id,
          cantidad: consumoTotalIngrediente,
          usuario: contexto?.usuario,
          observaciones: `${obsBase} · Ingrediente de escandallo`
        });
        if (errMov) errores.push(errMov);
      }
    }
  }

  if (errores.length > 0) {
    console.error('Errores al descontar stock de venta:', errores);
  }

  return {
    ok: errores.length === 0,
    descontados,
    errores
  };
}
