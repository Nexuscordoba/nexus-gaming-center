// src/cartaOficial.ts
// Definición oficial de las familias y productos de Café Bar Nexus (carta-cafe-bar-nexus.pdf)

export type FamiliaCartaId =
  | 'menu_dia'
  | 'desayunos'
  | 'bocadillos'
  | 'pizzas'
  | 'tapas'
  | 'bebidas';

export interface FamiliaCartaDef {
  id: FamiliaCartaId;
  nombre: string;
  subtitulo: string;
  columnaPrecio1?: string;
  columnaPrecio2?: string;
}

export interface ItemCartaPublica {
  id: string;
  nombre: string;
  descripcion?: string;
  familia: FamiliaCartaId;
  categoriaNombre: string;
  precio?: number;
  precioTexto?: string;
  precio1?: number; // Media
  precio2?: number; // Entera o Ración
  imagenUrl?: string;
  esGuisosLink?: boolean;
  alergenos: string[];
  trazas: string[];
  desdeDB?: boolean;
}

export const FAMILIAS_OFICIALES: readonly FamiliaCartaDef[] = [
  {
    id: 'menu_dia',
    nombre: 'Menú del Día',
    subtitulo: '1º + 2º + pan + postre o café + bebida · Guisos de la Casa'
  },
  {
    id: 'desayunos',
    nombre: 'Desayunos y Cafés',
    subtitulo: 'Cafés, infusiones, zumos y tostadas',
    columnaPrecio1: 'Media',
    columnaPrecio2: 'Entera'
  },
  {
    id: 'bocadillos',
    nombre: 'Bocadillos',
    subtitulo: 'Siempre que lo desees, puedes añadir lechuga y tomate sin coste adicional'
  },
  {
    id: 'pizzas',
    nombre: 'Pizzas',
    subtitulo: 'Recién horneadas'
  },
  {
    id: 'tapas',
    nombre: 'Tapas y Raciones',
    subtitulo: 'Cocina tradicional casera',
    columnaPrecio1: 'Media',
    columnaPrecio2: 'Ración'
  },
  {
    id: 'bebidas',
    nombre: 'Bebidas',
    subtitulo: 'Sin alcohol, cervezas y vinos, copas y licores'
  }
] as const;

export const ITEMS_CARTA_OFICIAL: ItemCartaPublica[] = [
  // 1. MENÚ DEL DÍA
  {
    id: 'of-menu-dia',
    nombre: 'Menú del Día',
    descripcion: '1º + 2º + pan + postre o café + bebida',
    familia: 'menu_dia',
    categoriaNombre: 'Menú del Día',
    precio: 13.0,
    alergenos: ['Gluten'],
    trazas: ['Lácteos', 'Huevo']
  },
  {
    id: 'of-medio-menu',
    nombre: 'Medio Menú',
    descripcion: '1 plato + postre o café + bebida',
    familia: 'menu_dia',
    categoriaNombre: 'Menú del Día',
    precio: 9.0,
    alergenos: ['Gluten'],
    trazas: ['Lácteos', 'Huevo']
  },
  {
    id: 'of-guisos-casa',
    nombre: 'Guisos de la Casa',
    descripcion: 'Pregunta al camarero · incluye pan',
    familia: 'menu_dia',
    categoriaNombre: 'Menú del Día',
    precioTexto: 'Consultar',
    esGuisosLink: true,
    alergenos: [],
    trazas: []
  },

  // 2. DESAYUNOS Y CAFÉS
  {
    id: 'of-cafe-solo',
    nombre: 'Café solo / Cortado / Con leche',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio: 1.5,
    alergenos: ['Lácteos'],
    trazas: []
  },
  {
    id: 'of-cafe-doble',
    nombre: 'Café doble / Manchado largo / Bombón',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio: 1.8,
    alergenos: ['Lácteos'],
    trazas: []
  },
  {
    id: 'of-colacao',
    nombre: 'Cola Cao / Chocolate caliente',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio: 2.0,
    alergenos: ['Lácteos', 'Gluten'],
    trazas: ['Soja', 'Frutos de cáscara']
  },
  {
    id: 'of-infusiones',
    nombre: 'Infusiones (manzanilla, tila, poleo, té)',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio: 1.5,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-zumo-naranja',
    nombre: 'Zumo de naranja natural',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio: 2.5,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-tostada-clasica',
    nombre: 'Tostada Aceite y tomate / Mantequilla y mermelada / Paté',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio1: 1.5,
    precio2: 2.3,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Sésamo', 'Soja']
  },
  {
    id: 'of-tostada-jamon',
    nombre: 'Tostada Jamón serrano',
    descripcion: 'Con aceite y tomate',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio1: 2.3,
    precio2: 3.5,
    alergenos: ['Gluten'],
    trazas: ['Sésamo']
  },
  {
    id: 'of-tostada-bacon',
    nombre: 'Tostada Bacon con queso',
    familia: 'desayunos',
    categoriaNombre: 'Desayunos y Cafés',
    precio1: 2.5,
    precio2: 3.8,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Sésamo']
  },

  // 3. BOCADILLOS
  {
    id: 'of-boc-vegetal',
    nombre: 'Bocadillo de Vegetal',
    descripcion: 'Atún o pollo, lechuga, tomate, queso y mayonesa',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 5.0,
    alergenos: ['Gluten', 'Pescado', 'Lácteos', 'Huevo'],
    trazas: ['Sésamo', 'Soja']
  },
  {
    id: 'of-boc-jamon',
    nombre: 'Bocadillo de Jamón serrano con tomate y aceite',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 5.0,
    alergenos: ['Gluten'],
    trazas: ['Sésamo']
  },
  {
    id: 'of-boc-tortilla',
    nombre: 'Bocadillo de Tortilla de patatas',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 4.5,
    alergenos: ['Gluten', 'Huevo'],
    trazas: ['Sésamo']
  },
  {
    id: 'of-boc-lomo',
    nombre: 'Bocadillo de Lomo a la plancha',
    descripcion: 'Con queso o pimientos',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 5.0,
    alergenos: ['Gluten'],
    trazas: ['Lácteos', 'Sésamo']
  },
  {
    id: 'of-serranito',
    nombre: 'Serranito',
    descripcion: 'Lomo o pollo, jamón serrano, pimiento frito y alioli',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 5.5,
    alergenos: ['Gluten', 'Huevo'],
    trazas: ['Lácteos', 'Sésamo']
  },
  {
    id: 'of-boc-bacon',
    nombre: 'Bocadillo de Bacon con queso',
    familia: 'bocadillos',
    categoriaNombre: 'Bocadillos',
    precio: 4.5,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Sésamo']
  },

  // 4. PIZZAS
  {
    id: 'of-pizza-york',
    nombre: 'Pizza York y queso',
    familia: 'pizzas',
    categoriaNombre: 'Pizzas',
    precio: 6.0,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Soja']
  },
  {
    id: 'of-pizza-4q',
    nombre: 'Pizza 4 quesos',
    familia: 'pizzas',
    categoriaNombre: 'Pizzas',
    precio: 6.0,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Soja']
  },
  {
    id: 'of-pizza-bbq',
    nombre: 'Pizza Barbacoa',
    familia: 'pizzas',
    categoriaNombre: 'Pizzas',
    precio: 6.0,
    alergenos: ['Gluten', 'Lácteos', 'Mostaza'],
    trazas: ['Soja']
  },
  {
    id: 'of-pizza-bacon',
    nombre: 'Pizza Bacon y queso',
    familia: 'pizzas',
    categoriaNombre: 'Pizzas',
    precio: 6.0,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Soja']
  },
  {
    id: 'of-pizza-kebab',
    nombre: 'Pizza Kebab',
    familia: 'pizzas',
    categoriaNombre: 'Pizzas',
    precio: 6.0,
    alergenos: ['Gluten', 'Lácteos'],
    trazas: ['Soja']
  },

  // 5. TAPAS Y RACIONES
  {
    id: 'of-salmorejo',
    nombre: 'Salmorejo cordobés',
    descripcion: 'Con jamón y huevo',
    familia: 'tapas',
    categoriaNombre: 'Tapas y Raciones',
    precio1: 4.5,
    precio2: 7.0,
    alergenos: ['Gluten', 'Huevo'],
    trazas: []
  },
  {
    id: 'of-ensaladilla',
    nombre: 'Ensaladilla rusa',
    familia: 'tapas',
    categoriaNombre: 'Tapas y Raciones',
    precio1: 4.0,
    precio2: 6.5,
    alergenos: ['Huevo', 'Pescado'],
    trazas: ['Mostaza']
  },
  {
    id: 'of-flamenquin',
    nombre: 'Flamenquín con patatas',
    familia: 'tapas',
    categoriaNombre: 'Tapas y Raciones',
    precio2: 7.0,
    alergenos: ['Gluten', 'Huevo', 'Lácteos'],
    trazas: []
  },
  {
    id: 'of-san-jacobo',
    nombre: 'San Jacobo con patatas',
    familia: 'tapas',
    categoriaNombre: 'Tapas y Raciones',
    precio2: 7.5,
    alergenos: ['Gluten', 'Huevo', 'Lácteos'],
    trazas: []
  },

  // 6. BEBIDAS
  {
    id: 'of-agua-50',
    nombre: 'Agua mineral (50 cl)',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 1.0,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-agua-15',
    nombre: 'Agua mineral (litro y medio)',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.5,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-refrescos',
    nombre: 'Refrescos (Coca-Cola, Fanta, Nestea, Tónica)',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.0,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-aquarius',
    nombre: 'Aquarius',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.3,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-monster',
    nombre: 'Monster',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.5,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-zumos-batidos',
    nombre: 'Zumos en botella (melocotón, piña) / Batidos',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.2,
    alergenos: ['Lácteos'],
    trazas: []
  },
  {
    id: 'of-cerveza-00',
    nombre: 'Cerveza sin alcohol (lata)',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.0,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-cana',
    nombre: 'Caña de cerveza',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 1.6,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-tubo-tercio',
    nombre: 'Tubo / Copa de cerveza / Tercio',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.2,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-maceta',
    nombre: 'Maceta de cerveza',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 3.0,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-1925',
    nombre: 'Botellín de cerveza 1925',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 3.2,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-especial',
    nombre: 'Botellín de cerveza Especial',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.8,
    alergenos: ['Gluten'],
    trazas: []
  },
  {
    id: 'of-copa-vino',
    nombre: 'Copa de vino (Montilla-Moriles, Rioja, Ribera, Verdejo)',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.8,
    alergenos: ['Sulfitos'],
    trazas: []
  },
  {
    id: 'of-medio-vino',
    nombre: 'Medio de vino',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.0,
    alergenos: ['Sulfitos'],
    trazas: []
  },
  {
    id: 'of-sangria',
    nombre: 'Sangría',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.0,
    alergenos: ['Sulfitos'],
    trazas: []
  },
  {
    id: 'of-carajillo',
    nombre: 'Carajillo',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.2,
    alergenos: ['Lácteos'],
    trazas: []
  },
  {
    id: 'of-anis',
    nombre: 'Copa de anís',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 3.0,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-combinado-refresco',
    nombre: 'Combinado con refresco',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 6.0,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-combinado-energetica',
    nombre: 'Combinado con bebida energética',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 7.0,
    alergenos: [],
    trazas: []
  },
  {
    id: 'of-chupitos',
    nombre: 'Chupitos',
    familia: 'bebidas',
    categoriaNombre: 'Bebidas',
    precio: 2.0,
    alergenos: [],
    trazas: []
  }
];

function inferirFamiliaDesdeProducto(nombre: string, categoria: string): FamiliaCartaId {
  const txt = `${nombre} ${categoria}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (txt.includes('menu') || txt.includes('guiso')) return 'menu_dia';
  if (txt.includes('pizza')) return 'pizzas';
  if (
    txt.includes('tapa') ||
    txt.includes('racion') ||
    txt.includes('salmorejo') ||
    txt.includes('ensaladilla') ||
    txt.includes('flamenquin') ||
    txt.includes('san jacobo')
  ) {
    return 'tapas';
  }
  if (
    txt.includes('cafe') ||
    txt.includes('tostada') ||
    txt.includes('infusion') ||
    txt.includes('cola cao') ||
    txt.includes('chocolate') ||
    txt.includes('desayuno') ||
    txt.includes('zumo de naranja')
  ) {
    return 'desayunos';
  }
  if (
    txt.includes('agua') ||
    txt.includes('coca') ||
    txt.includes('fanta') ||
    txt.includes('nestea') ||
    txt.includes('aquarius') ||
    txt.includes('monster') ||
    txt.includes('cerveza') ||
    txt.includes('cana') ||
    txt.includes('tubo') ||
    txt.includes('maceta') ||
    txt.includes('botellin') ||
    txt.includes('refresco') ||
    txt.includes('zumo') ||
    txt.includes('batido') ||
    txt.includes('sangria') ||
    txt.includes('vino') ||
    txt.includes('copa') ||
    txt.includes('carajillo') ||
    txt.includes('anis') ||
    txt.includes('combinado') ||
    txt.includes('chupito')
  ) {
    return 'bebidas';
  }
  return 'bocadillos';
}

export function formatearPrecioEuro(precio?: number): string {
  if (typeof precio !== 'number' || Number.isNaN(precio)) return '';
  return `${precio.toFixed(2).replace('.', ',')} €`;
}

export interface ProductoCartaDB {
  id?: string | number;
  nombre?: string;
  categoria?: string;
  precio?: number;
  activo?: boolean;
  imagen_url?: string | null;
  alergenos?: string[];
  trazas?: string[];
}

/**
 * Combina los productos activos de `productos_carta` en Supabase con la carta oficial
 * de Café Bar Nexus para garantizar que las 6 familias, precios exactos y alérgenos
 * siempre se muestren completos y actualizados.
 */
export function construirCartaPublica(productosDB: ProductoCartaDB[]): ItemCartaPublica[] {
  const resultado: ItemCartaPublica[] = ITEMS_CARTA_OFICIAL.map((item) => ({ ...item }));

  const normalizar = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  for (const dbProd of productosDB || []) {
    if (dbProd.activo !== true) continue;
    const nombreDB = String(dbProd.nombre || '').trim();
    if (!nombreDB) continue;
    const nombreNorm = normalizar(nombreDB);
    const catNorm = normalizar(String(dbProd.categoria || ''));
    if (catNorm === 'libre' || nombreNorm.includes('articulo libre')) continue;

    const alergenosDB = Array.isArray(dbProd.alergenos) ? dbProd.alergenos : undefined;
    const trazasDB = Array.isArray(dbProd.trazas) ? dbProd.trazas : undefined;

    const match = resultado.find((ofItem) => {
      const ofNorm = normalizar(ofItem.nombre);
      return ofNorm === nombreNorm || ofNorm.includes(nombreNorm) || nombreNorm.includes(ofNorm);
    });

    if (match) {
      if (alergenosDB && alergenosDB.length > 0) match.alergenos = alergenosDB;
      if (trazasDB && trazasDB.length > 0) match.trazas = trazasDB;
      if (typeof dbProd.precio === 'number' && match.precio !== undefined && match.precio1 === undefined) {
        match.precio = dbProd.precio;
      }
      if (typeof dbProd.imagen_url === 'string' && dbProd.imagen_url.trim()) {
        match.imagenUrl = dbProd.imagen_url.trim();
      }
      match.desdeDB = true;
    } else {
      const familia = inferirFamiliaDesdeProducto(nombreDB, String(dbProd.categoria || ''));
      const famDef = FAMILIAS_OFICIALES.find((f) => f.id === familia);
      resultado.push({
        id: `db-${dbProd.id}`,
        nombre: nombreDB,
        familia,
        categoriaNombre: famDef?.nombre || String(dbProd.categoria || 'Carta'),
        precio: Number(dbProd.precio || 0),
        imagenUrl: typeof dbProd.imagen_url === 'string' && dbProd.imagen_url.trim() ? dbProd.imagen_url.trim() : undefined,
        alergenos: alergenosDB || [],
        trazas: trazasDB || [],
        desdeDB: true
      });
    }
  }

  return resultado;
}
