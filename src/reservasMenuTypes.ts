// src/reservasMenuTypes.ts

export type ZonaLocal = 'interior' | 'terraza_fumadores' | 'terraza_no_fumadores';

export interface MesaLocal {
  id: string;
  nombre: string;
  numero?: number;
  capacidad: number;
  activa: boolean;
  zona: ZonaLocal | 'terraza' | string;
}

export interface MenuReservadoItem {
  tipo: 'Menú del Día' | 'Medio Menú';
  primero?: string;
  segundo?: string;
  postre?: string;
  cantidad?: number;
}

export interface ReservaMesa {
  id: string;
  fecha: string;
  hora: string;
  mesa_id?: string | null;
  mesa_adicional_id?: string | null;
  nombre_cliente: string;
  telefono: string;
  comensales: number;
  origen?: 'web' | 'camarero' | 'backoffice' | string | null;
  tipo_servicio?: 'local' | 'llevar' | string | null;
  menus_reservados?: MenuReservadoItem[] | null;
  grupo_reserva_id?: string | null;
  notas?: string | null;
  estado: 'confirmada' | 'sentada' | 'finalizada' | 'cancelada' | string;
  zona?: string | null;
  created_at?: string;
}

export interface ConfiguracionLocal {
  id: number;
  cocina_abierta: boolean;
  reservas_web_activas: boolean;
  hora_corte_reservas_hoy: string;
  hora_apertura_reservas: string;
}

export interface MenuDiarioSemanal {
  id?: string | number;
  dia_semana: string;
  orden: number;
  primeros: string[];
  segundos: string[];
  postres: string[];
  activo: boolean;
}

export interface OpcionCombo {
  nombre: string;
  destino: 'cocina' | 'barra';
}

export interface PasoCombo {
  titulo: string;
  opciones: OpcionCombo[];
}

export const DIAS_SEMANA_LABORABLES: Array<{ dia_semana: string; orden: number }> = [
  { dia_semana: 'Lunes', orden: 1 },
  { dia_semana: 'Martes', orden: 2 },
  { dia_semana: 'Miércoles', orden: 3 },
  { dia_semana: 'Jueves', orden: 4 },
  { dia_semana: 'Viernes', orden: 5 }
];

const NOMBRES_DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export const obtenerFechaHoyISO = (): string => {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const generarUuidV4 = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const obtenerHoraActualHHMM = (): string => {
  const ahora = new Date();
  const hh = String(ahora.getHours()).padStart(2, '0');
  const mm = String(ahora.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

export const obtenerDiaSemanaDesdeFecha = (fechaISO: string): string => {
  if (!fechaISO) return 'Lunes';
  const [y, m, d] = fechaISO.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return 'Lunes';
  const dt = new Date(y, m - 1, d);
  return NOMBRES_DIAS[dt.getDay()] || 'Lunes';
};

export const normalizarZona = (zona?: string | null): ZonaLocal => {
  const z = String(zona || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (z.includes('no_fumador') || z.includes('no fumador') || z.includes('nofumador') || z.includes('no-fumador')) {
    return 'terraza_no_fumadores';
  }
  if (z.includes('fumador')) {
    return 'terraza_fumadores';
  }
  if (z.includes('terraza')) return 'terraza_no_fumadores';
  return 'interior';
};

export const esZonaTerraza = (zona?: string | null): boolean => normalizarZona(zona) !== 'interior';

export const etiquetaZona = (zona?: string | null): 'Salón' | 'Terraza Fumadores' | 'Terraza No Fumadores' => {
  const norm = normalizarZona(zona);
  if (norm === 'terraza_fumadores') return 'Terraza Fumadores';
  if (norm === 'terraza_no_fumadores') return 'Terraza No Fumadores';
  return 'Salón';
};

export const extraerNumeroMesa = (nombre?: string | null): number => {
  const match = String(nombre || '').match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
};

export const normalizarListaPlatos = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((x) => String(x || '').trim()).filter(Boolean);
        }
      } catch {
        // fallback split
      }
    }
    return trimmed
      .split(/\r?\n|,/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
};

export const construirOpcionesComboDesdeMenu = (
  menu: { primeros: string[]; segundos: string[]; postres: string[] },
  esMedioMenu = false,
  bebidasCatalogo: OpcionCombo[] = []
): PasoCombo[] => {
  const primeros = (menu.primeros || []).map((s) => s.trim()).filter(Boolean);
  const segundos = (menu.segundos || []).map((s) => s.trim()).filter(Boolean);
  const postres = (menu.postres || []).map((s) => s.trim()).filter(Boolean);
  const bebidasOpciones: OpcionCombo[] =
    bebidasCatalogo.length > 0
      ? bebidasCatalogo
      : [
          { nombre: 'Agua mineral (50 cl)', destino: 'barra' },
          { nombre: 'Refresco', destino: 'barra' },
          { nombre: 'Caña de cerveza', destino: 'barra' },
          { nombre: 'Copa de vino', destino: 'barra' }
        ];

  if (esMedioMenu) {
    const pasos: PasoCombo[] = [];
    const principales = [...primeros, ...segundos];
    if (principales.length > 0) {
      pasos.push({
        titulo: 'Plato Principal (1º o 2º)',
        opciones: principales.map((nombre) => ({ nombre, destino: 'cocina' }))
      });
    }
    pasos.push({
      titulo: 'Bebida',
      opciones: bebidasOpciones
    });
    pasos.push({
      titulo: 'Postre o Café',
      opciones: [
        ...postres.map((nombre): OpcionCombo => ({ nombre, destino: 'cocina' })),
        { nombre: 'Café / Infusión', destino: 'barra' }
      ]
    });
    return pasos;
  }

  const pasos: PasoCombo[] = [];
  if (primeros.length > 0) {
    pasos.push({
      titulo: 'Primer Plato',
      opciones: primeros.map((nombre) => ({ nombre, destino: 'cocina' }))
    });
  }
  if (segundos.length > 0) {
    pasos.push({
      titulo: 'Segundo Plato',
      opciones: segundos.map((nombre) => ({ nombre, destino: 'cocina' }))
    });
  }
  pasos.push({
    titulo: 'Bebida',
    opciones: bebidasOpciones
  });
  pasos.push({
    titulo: 'Postre o Café',
    opciones: [
      ...postres.map((nombre): OpcionCombo => ({ nombre, destino: 'cocina' })),
      { nombre: 'Café / Infusión', destino: 'barra' }
    ]
  });
  return pasos;
};

export interface SaborMonsterDef {
  id?: string | number;
  nombre: string;
  stock_actual?: number;
}

export const MONSTER_SABORES_DEFAULT: SaborMonsterDef[] = [
  { nombre: 'Monster Original (Green)' },
  { nombre: 'Monster Zero Sugar (Abs. Zero)' },
  { nombre: 'Monster Ultra White' },
  { nombre: 'Monster Mango Loco' },
  { nombre: 'Monster Ultra Fiesta Mango' },
  { nombre: 'Monster Ultra Paradise' },
  { nombre: 'Monster Ultra Vice Guava' },
  { nombre: 'Monster Ultra Strawberry' },
  { nombre: 'Monster Ripper' },
  { nombre: 'Monster Zero Oscar Piastri' },
  { nombre: 'Monster Lando Norris' }
];

export const esProductoMonster = (nombre?: string | null): boolean => {
  const n = String(nombre || '').trim().toLowerCase();
  return n === 'monster' || n.startsWith('monster ') || n.startsWith('monster(');
};

export const REFRESCOS_VARIEDADES_DEFAULT: SaborMonsterDef[] = [
  { nombre: 'Coca-Cola Normal Lata 33cl' },
  { nombre: 'Coca-Cola Zero Lata 33cl' },
  { nombre: 'Nestea Lata 33cl' },
  { nombre: 'Fanta Naranja Lata 33cl' },
  { nombre: 'Fanta Limón Lata 33cl' },
  { nombre: 'Tónica' }
];

export const esProductoRefresco = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!n || n.includes('combinado')) return false;
  return n === 'refrescos' || n === 'refresco' || n.startsWith('refrescos (') || n.startsWith('refresco (');
};

export const esVariedadRefrescoInterna = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    n.includes('coca-cola') ||
    n.includes('coca cola') ||
    n.includes('fanta') ||
    n.includes('nestea') ||
    n.includes('tonica')
  );
};

export const ZUMOS_BATIDOS_VARIEDADES_DEFAULT: SaborMonsterDef[] = [
  { nombre: 'Zumo Piña Cristal 200cc' },
  { nombre: 'Zumo Melocotón Cristal 200cc' },
  { nombre: 'Batido Fresa Covap 250ml' },
  { nombre: 'Batido Vainilla Covap 250ml' },
  { nombre: 'Batido Chocolate Covap 250ml' }
];

export const esProductoZumoBatido = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!n || n.includes('naranja')) return false;
  return n.includes('zumos en botella') || n.includes('zumo / batido') || (n.includes('zumo') && n.includes('batido'));
};

export const esVariedadZumoBatidoInterna = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return (
    n.includes('zumo pina') ||
    n.includes('zumo melocoton') ||
    n.includes('batido fresa') ||
    n.includes('batido vainilla') ||
    n.includes('batido chocolate')
  );
};

export const esProductoCombinadoRefresco = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return n.includes('combinado') && n.includes('refresco');
};

export const esProductoCombinadoEnergetica = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return n.includes('combinado') && (n.includes('energetica') || n.includes('monster'));
};

export const esVariedadCombinadoRefresco = (nombre?: string | null): boolean => {
  const n = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return n.includes('coca-cola') || n.includes('coca cola') || n.includes('fanta');
};

export const esProductoLibre = (nombre?: string | null, categoria?: string | null): boolean => {
  const nom = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const cat = String(categoria || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return nom === 'articulo libre' || nom.includes('articulo libre') || cat === 'libre';
};

export const esProductoPromocion = (nombre?: string | null, categoria?: string | null): boolean => {
  const nom = String(nombre || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const cat = String(categoria || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return nom === 'promocion' || nom.startsWith('promocion ') || nom.startsWith('promocion:') || cat === 'promocion';
};

export const resolverMenuHoyDesdeFilas = (
  filas: Array<{
    dia_semana?: string | null;
    orden?: number | null;
    primeros?: unknown;
    segundos?: unknown;
    postres?: unknown;
    activo?: boolean | null;
  }>
): { primeros: string[]; segundos: string[]; postres: string[] } | null => {
  if (!Array.isArray(filas) || filas.length === 0) return null;
  const hoyNombre = obtenerDiaSemanaDesdeFecha(obtenerFechaHoyISO()).toLowerCase();
  const activas = filas.filter((f) => f.activo !== false);
  const elegida =
    activas.find((f) => String(f.dia_semana || '').trim().toLowerCase() === hoyNombre) ||
    activas.find((f) => {
      const p = normalizarListaPlatos(f.primeros);
      const s = normalizarListaPlatos(f.segundos);
      return p.length > 0 || s.length > 0;
    }) ||
    activas[0];
  if (!elegida) return null;
  const primeros = normalizarListaPlatos(elegida.primeros);
  const segundos = normalizarListaPlatos(elegida.segundos);
  const postres = normalizarListaPlatos(elegida.postres);
  if (primeros.length === 0 && segundos.length === 0 && postres.length === 0) return null;
  return { primeros, segundos, postres };
};

export const TOSTADA_TIPOS = [
  'Aceite',
  'Aceite y tomate',
  'Mantequilla',
  'Mantequilla y mermelada',
  'Paté',
  'Bacon con queso'
] as const;

export const TOSTADA_EXTRAS = ['Mermelada', 'Miel', 'Mantequilla', 'Paté', 'Jamón', 'Atún'] as const;
export const EXTRA_TOSTADA_PRECIO = 0.3;
export const EXTRA_JAMON_ENTERA_PRECIO = 0.6;

export const obtenerPrecioExtraTostada = (extra: string, tamano: 'Media' | 'Entera'): number =>
  extra === 'Jamón' && tamano === 'Entera' ? EXTRA_JAMON_ENTERA_PRECIO : EXTRA_TOSTADA_PRECIO;

export const calcularImporteExtrasTostada = (extras: string[], tamano: 'Media' | 'Entera'): number =>
  extras.reduce((acc, extra) => acc + obtenerPrecioExtraTostada(extra, tamano), 0);

export interface PreciosTostadaMap {
  basicaMedia: number;
  basicaEntera: number;
  jamonMedia: number;
  jamonEntera: number;
  baconMedia: number;
  baconEntera: number;
}

export const PRECIOS_TOSTADA_DEFAULT: PreciosTostadaMap = {
  basicaMedia: 1.5,
  basicaEntera: 2.3,
  jamonMedia: 2.3,
  jamonEntera: 3.5,
  baconMedia: 2.5,
  baconEntera: 3.8
};

export const esProductoTostada = (nombre?: string): boolean => {
  const n = String(nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return n === 'tostada' || n.startsWith('tostada ');
};

export const esProductoMenu = (nombre?: string): boolean => {
  const n = String(nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return n === 'menu' || n.includes('menu del dia') || n.includes('medio menu');
};

export const calcularPrecioBaseTostada = (
  tamano: 'Media' | 'Entera',
  tipo: string,
  precios: PreciosTostadaMap
): number => {
  const t = tipo.toLowerCase();
  if (t.includes('jamon') || t.includes('jamón')) {
    return tamano === 'Entera' ? precios.jamonEntera : precios.jamonMedia;
  }
  if (t.includes('bacon')) {
    return tamano === 'Entera' ? precios.baconEntera : precios.baconMedia;
  }
  return tamano === 'Entera' ? precios.basicaEntera : precios.basicaMedia;
};
