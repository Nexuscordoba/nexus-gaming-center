// src/catalogoTpvUnificado.ts
import {
  esProductoCombinadoEnergetica,
  esProductoCombinadoRefresco,
  esProductoMonster,
  esProductoRefresco,
  esProductoTostada,
  esProductoZumoBatido
} from './reservasMenuTypes';

export interface ProductoCatalogoBase {
  id: number | string;
  articulo_inventario_id?: string;
  nombre: string;
  precio: number;
  categoria: string;
  destino: 'cocina' | 'barra';
  imagen_url?: string;
  es_combo?: boolean;
  opciones_combo?: any[];
  porcentaje_iva?: number;
  tipo_iva?: number;
  controla_stock?: boolean;
  stock_actual?: number;
  codigo_barras?: string;
}

export interface DefinicionItemFijo {
  nombre: string;
  precio: number;
  destino: 'barra' | 'cocina';
  keywords: string[];
  categoria: string;
}

export const normalizarTextoCatalogo = (txt?: string | null): string =>
  String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const esProductoMenuCatalogo = (nombre?: string | null): boolean => {
  const n = normalizarTextoCatalogo(nombre);
  return n.includes('menu del dia') || n.includes('medio menu') || n === 'menu';
};

export const esCategoriaMenuCocina = (categoria?: string | null, nombre?: string | null): boolean => {
  const cat = normalizarTextoCatalogo(categoria);
  const nom = normalizarTextoCatalogo(nombre);
  return (
    cat.includes('menu') ||
    nom.includes('menu navidad') ||
    nom.includes('menu del dia') ||
    nom.includes('medio menu')
  );
};

export const esCategoriaCocinaPorNombre = (categoria?: string | null, nombre?: string | null): boolean => {
  if (esCategoriaMenuCocina(categoria, nombre)) return true;
  const cat = normalizarTextoCatalogo(categoria);
  return (
    cat.includes('cocina') ||
    cat.includes('tapa') ||
    cat.includes('comida') ||
    cat.includes('bocadillo') ||
    cat.includes('hamburguesa') ||
    cat.includes('racion') ||
    cat.includes('plato') ||
    cat.includes('pizza') ||
    cat.includes('guiso')
  );
};

export const esDestinoCocinaProducto = (
  item: { destino?: string | null; categoria?: string | null; nombre?: string | null },
  tipoDestinoComanda?: string | null
): boolean => {
  const destItem = normalizarTextoCatalogo(item.destino);
  const destEfectivo = normalizarTextoCatalogo(item.destino || tipoDestinoComanda);
  if (destEfectivo === 'cocina') return true;
  // Los artículos de Menú diario / Menú del Día (incluido Menú Navidad) siempre van a cocina (KDS)
  if (esCategoriaMenuCocina(item.categoria, item.nombre)) return true;
  if (!destItem && esCategoriaCocinaPorNombre(item.categoria, item.nombre)) {
    return true;
  }
  return false;
};

export const CAFES_DESGLOSADOS: DefinicionItemFijo[] = [
  { nombre: 'Café solo', precio: 1.5, destino: 'barra', keywords: ['cafe solo', 'café solo'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Cortado', precio: 1.5, destino: 'barra', keywords: ['cortado'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Con leche', precio: 1.5, destino: 'barra', keywords: ['con leche', 'cafe con leche'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Leche manchada', precio: 1.5, destino: 'barra', keywords: ['leche manchada', 'cafe solo'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Descafeinado sobre', precio: 1.5, destino: 'barra', keywords: ['descafeinado sobre', 'cafe solo'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Descafeinado máquina', precio: 1.5, destino: 'barra', keywords: ['descafeinado maquina', 'cafe solo'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Café doble', precio: 1.8, destino: 'barra', keywords: ['cafe doble', 'café doble'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Manchado largo', precio: 1.8, destino: 'barra', keywords: ['manchado largo'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Bombón', precio: 1.8, destino: 'barra', keywords: ['bombon', 'bombón'], categoria: 'Desayunos y Cafés' }
];

export const RESTO_DESAYUNO_DESGLOSADOS: DefinicionItemFijo[] = [
  { nombre: 'Leche', precio: 1.0, destino: 'barra', keywords: ['leche'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Manzanilla', precio: 1.5, destino: 'barra', keywords: ['manzanilla', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Tila', precio: 1.5, destino: 'barra', keywords: ['tila', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Poleo', precio: 1.5, destino: 'barra', keywords: ['poleo', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Té Verde', precio: 1.5, destino: 'barra', keywords: ['te verde', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Té Negro', precio: 1.5, destino: 'barra', keywords: ['te negro', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Té Rojo', precio: 1.5, destino: 'barra', keywords: ['te rojo', 'infusiones'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Cola Cao', precio: 2.0, destino: 'barra', keywords: ['cola cao', 'chocolate caliente'], categoria: 'Desayunos y Cafés' },
  { nombre: 'Zumo de naranja', precio: 2.5, destino: 'barra', keywords: ['zumo de naranja'], categoria: 'Desayunos y Cafés' }
];

export const AGUAS_DESGLOSADAS: DefinicionItemFijo[] = [
  { nombre: 'Agua 50cl', precio: 1.0, destino: 'barra', keywords: ['agua mineral (50 cl)', 'agua 50'], categoria: 'Bebidas' },
  { nombre: 'Agua 1,5L', precio: 2.5, destino: 'barra', keywords: ['agua mineral (1,5 l)', 'agua mineral (litro y medio)', 'agua 1,5', 'agua 1.5'], categoria: 'Bebidas' }
];

export const CERVEZAS_DESGLOSADAS: DefinicionItemFijo[] = [
  { nombre: 'Cerveza sin alcohol', precio: 2.0, destino: 'barra', keywords: ['cerveza sin alcohol', 'sin alcohol'], categoria: 'Bebidas' },
  { nombre: 'Caña', precio: 1.6, destino: 'barra', keywords: ['caña de cerveza', 'cana de cerveza', 'caña'], categoria: 'Bebidas' },
  { nombre: 'Copa', precio: 2.2, destino: 'barra', keywords: ['copa de cerveza', 'copa cerveza'], categoria: 'Bebidas' },
  { nombre: 'Tercio', precio: 2.2, destino: 'barra', keywords: ['tercio'], categoria: 'Bebidas' },
  { nombre: 'Maceta', precio: 3.0, destino: 'barra', keywords: ['maceta'], categoria: 'Bebidas' },
  { nombre: 'Botellín 1925', precio: 3.2, destino: 'barra', keywords: ['1925'], categoria: 'Bebidas' },
  { nombre: 'Botellín Especial Alhambra', precio: 2.8, destino: 'barra', keywords: ['botellin de cerveza especial', 'especial alhambra', 'alhambra'], categoria: 'Bebidas' }
];

export function buscarProductoEnCarta<T extends ProductoCatalogoBase>(
  productosCarta: T[],
  keywords: string[],
  fallbackNombre: string,
  fallbackPrecio: number,
  fallbackDestino: 'barra' | 'cocina' = 'barra',
  fallbackCategoria = 'General'
): T {
  const normKeywords = keywords.map((k) => normalizarTextoCatalogo(k));
  const exacto = productosCarta.find((p) => {
    const n = normalizarTextoCatalogo(p.nombre);
    return normKeywords.some((k) => n === k);
  });
  if (exacto) {
    return {
      ...exacto,
      nombre: fallbackNombre,
      precio: Number(exacto.precio) > 0 ? Number(exacto.precio) : fallbackPrecio,
      destino: exacto.destino || fallbackDestino
    };
  }
  const parcial = productosCarta.find((p) => {
    const n = normalizarTextoCatalogo(p.nombre);
    return normKeywords.some((k) => n.includes(k));
  });
  if (parcial) {
    return {
      ...parcial,
      nombre: fallbackNombre,
      precio: fallbackPrecio,
      destino: parcial.destino || fallbackDestino
    };
  }
  return {
    id: `pda-${normalizarTextoCatalogo(fallbackNombre).replace(/[^a-z0-9]+/g, '-')}`,
    nombre: fallbackNombre,
    precio: fallbackPrecio,
    categoria: fallbackCategoria,
    destino: fallbackDestino,
    porcentaje_iva: 10,
    tipo_iva: 10,
    controla_stock: false
  } as T;
}

export function filtrarBocadillosCarta<T extends ProductoCatalogoBase>(productosCarta: T[]): T[] {
  return productosCarta.filter((p) => {
    const cat = normalizarTextoCatalogo(p.categoria);
    const nom = normalizarTextoCatalogo(p.nombre);
    return cat.includes('bocadillo') || nom.includes('bocadillo') || nom.includes('serranito');
  });
}

export function filtrarPizzasCarta<T extends ProductoCatalogoBase>(productosCarta: T[]): T[] {
  return productosCarta.filter((p) => {
    const cat = normalizarTextoCatalogo(p.categoria);
    const nom = normalizarTextoCatalogo(p.nombre);
    return cat.includes('pizza') || nom.includes('pizza');
  });
}

export function filtrarTapasRacionesCarta<T extends ProductoCatalogoBase>(productosCarta: T[]): T[] {
  return productosCarta.filter((p) => {
    const cat = normalizarTextoCatalogo(p.categoria);
    const nom = normalizarTextoCatalogo(p.nombre);
    if (esProductoTostada(p.nombre) || esProductoMenuCatalogo(p.nombre)) return false;
    if (cat.includes('bocadillo') || nom.includes('bocadillo') || nom.includes('serranito')) return false;
    if (cat.includes('pizza') || nom.includes('pizza')) return false;
    return (
      cat.includes('tapa') ||
      cat.includes('racion') ||
      cat.includes('plato') ||
      cat.includes('cocina') ||
      cat.includes('comida') ||
      (p.destino === 'cocina' && !cat.includes('desayuno') && !cat.includes('libre'))
    );
  });
}

export function obtenerProductosUnificadosPorCategoria<T extends ProductoCatalogoBase>(
  productosCarta: T[],
  categoriaActiva: string
): T[] {
  const catNorm = normalizarTextoCatalogo(categoriaActiva);

  if (catNorm.includes('desayuno') || catNorm.includes('cafe')) {
    const cafes = CAFES_DESGLOSADOS.map((c) =>
      buscarProductoEnCarta(productosCarta, c.keywords, c.nombre, c.precio, c.destino, c.categoria)
    );
    const resto = RESTO_DESAYUNO_DESGLOSADOS.map((r) =>
      buscarProductoEnCarta(productosCarta, r.keywords, r.nombre, r.precio, r.destino, r.categoria)
    );
    const prodZumoBatido =
      productosCarta.find((p) => esProductoZumoBatido(p.nombre)) ||
      buscarProductoEnCarta(productosCarta, ['zumo', 'batido'], 'Zumos y Batidos', 2.2, 'barra', 'Desayunos y Cafés');
    const prodTostada =
      productosCarta.find((p) => esProductoTostada(p.nombre)) ||
      buscarProductoEnCarta(productosCarta, ['tostada'], 'Tostada', 1.5, 'barra', 'Desayunos y Cafés');
    const prodBolleria =
      productosCarta.find((p) => {
        const n = normalizarTextoCatalogo(p.nombre);
        return n.includes('bolleria') || n.includes('croissant') || n.includes('palmera') || n.includes('magdalena');
      }) || buscarProductoEnCarta(productosCarta, ['bolleria'], 'Bollería', 1.8, 'barra', 'Desayunos y Cafés');

    return [...cafes, ...resto, prodZumoBatido, prodTostada, prodBolleria];
  }

  if (catNorm.includes('bebida')) {
    const aguas = AGUAS_DESGLOSADAS.map((a) =>
      buscarProductoEnCarta(productosCarta, a.keywords, a.nombre, a.precio, a.destino, a.categoria)
    );
    const prodRefresco =
      productosCarta.find((p) => esProductoRefresco(p.nombre)) ||
      buscarProductoEnCarta(productosCarta, ['refresco'], 'Refrescos', 2.0, 'barra', 'Bebidas');
    const prodAquarius = buscarProductoEnCarta(productosCarta, ['aquarius'], 'Aquarius', 2.0, 'barra', 'Bebidas');
    const prodSangria = buscarProductoEnCarta(productosCarta, ['sangria'], 'Sangría', 2.0, 'barra', 'Bebidas');
    const prodMonster =
      productosCarta.find((p) => esProductoMonster(p.nombre)) ||
      buscarProductoEnCarta(productosCarta, ['monster'], 'Monster', 2.5, 'barra', 'Bebidas');
    const cervezas = CERVEZAS_DESGLOSADAS.map((c) =>
      buscarProductoEnCarta(productosCarta, c.keywords, c.nombre, c.precio, c.destino, c.categoria)
    );
    const prodVinoCopa = buscarProductoEnCarta(productosCarta, ['copa de vino', 'vino'], 'Copa de vino', 2.8, 'barra', 'Bebidas');
    const prodVinoMedio = buscarProductoEnCarta(productosCarta, ['medio de vino'], 'Medio de Vino', 2.0, 'barra', 'Bebidas');
    const prodCarajillo = buscarProductoEnCarta(productosCarta, ['carajillo'], 'Carajillo', 2.2, 'barra', 'Bebidas');
    const prodAnis = buscarProductoEnCarta(productosCarta, ['copa de anis', 'copa anis', 'anis'], 'Copa Anís', 3.0, 'barra', 'Bebidas');
    const prodCombRef =
      productosCarta.find((p) => esProductoCombinadoRefresco(p.nombre)) ||
      buscarProductoEnCarta(productosCarta, ['combinado con refresco', 'combinado'], 'Combinado con refresco', 5.0, 'barra', 'Bebidas');
    const prodCombEn =
      productosCarta.find((p) => esProductoCombinadoEnergetica(p.nombre)) ||
      buscarProductoEnCarta(
        productosCarta,
        ['combinado con energetica', 'combinado con bebida energetica', 'combinado'],
        'Combinado con Bebida energética',
        5.5,
        'barra',
        'Bebidas'
      );
    const prodChupitos = buscarProductoEnCarta(productosCarta, ['chupito'], 'Chupitos', 2.0, 'barra', 'Bebidas');
    const prodBatidoProt = buscarProductoEnCarta(productosCarta, ['batido proteico'], 'Batido Proteico', 2.5, 'barra', 'Bebidas');

    return [
      ...aguas,
      prodRefresco,
      prodAquarius,
      prodSangria,
      prodMonster,
      ...cervezas,
      prodVinoCopa,
      prodVinoMedio,
      prodCarajillo,
      prodAnis,
      prodCombRef,
      prodCombEn,
      prodChupitos,
      prodBatidoProt
    ] as T[];
  }

  if (catNorm.includes('bocadillo')) {
    return filtrarBocadillosCarta(productosCarta);
  }
  if (catNorm.includes('pizza')) {
    return filtrarPizzasCarta(productosCarta);
  }
  if (catNorm.includes('tapa') || catNorm.includes('racion') || catNorm.includes('cocina')) {
    return filtrarTapasRacionesCarta(productosCarta);
  }
  if (catNorm.includes('menu')) {
    return productosCarta.filter(
      (p) => esProductoMenuCatalogo(p.nombre) || normalizarTextoCatalogo(p.categoria).includes('menu')
    );
  }

  return productosCarta.filter((p) => {
    const catProd = normalizarTextoCatalogo(p.categoria);
    if (!catProd) return true;
    return catProd === catNorm || catProd.includes(catNorm) || catNorm.includes(catProd);
  });
}

export function obtenerCatalogoCompletoUnificado<T extends ProductoCatalogoBase>(
  productosCarta: T[],
  categoriasDisponibles: string[]
): T[] {
  const resultado: T[] = [];
  const vistos = new Set<string>();
  for (const cat of categoriasDisponibles) {
    for (const item of obtenerProductosUnificadosPorCategoria(productosCarta, cat)) {
      const clave = `${item.id}__${normalizarTextoCatalogo(item.nombre)}`;
      if (!vistos.has(clave)) {
        vistos.add(clave);
        resultado.push(item);
      }
    }
  }
  return resultado;
}
