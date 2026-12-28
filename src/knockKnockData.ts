export type KnockLang = 'es' | 'en';

/**
 * Datos fáciles de actualizar para Knock Knock.
 * Edita aquí precios, enlaces, ideas o fotos sin tocar el diseño.
 */
export const KNOCK_KNOCK_CONFIG = {
  telefonoDisplay: '665 588 645',
  telefonoHref: 'tel:+34665588645',
  whatsappHref: 'https://wa.me/34665588645',
  /** Usuario de Instagram */
  instagramHandle: '@knockknockjuegos',
  instagramUrl: 'https://www.instagram.com/knockknockjuegos/',
  /** Pendiente de definir por el cliente: precio de los packs */
  packPrecio: 'Consultar precio',
  /** Espacio colaborador en Chinales */
  espacioNombre: 'Café Bar Nexus (Chinales)',
  espacioUrl: 'https://www.nexusgamingcenter.es',
  /** Dominio y correo de contacto de Knock Knock */
  dominioPropio: 'https://escape.nexusgamingcenter.es',
  correoContacto: 'knockknockjuegos@gmail.com',
};

export interface KnockIdea {
  titulo: Record<KnockLang, string>;
  destacada?: boolean;
}

export const KNOCK_IDEAS: KnockIdea[] = [
  { titulo: { es: 'Código Hacker', en: 'Hacker Code' } },
  { titulo: { es: 'Misión Planeta Azul', en: 'Blue Planet Mission' } },
  { titulo: { es: 'La Receta Secreta', en: 'The Secret Recipe' } },
  { titulo: { es: 'La Noche del Susto', en: 'Fright Night' } },
  { titulo: { es: 'El Libro Perdido', en: 'The Lost Book' } },
  { titulo: { es: '¿Tu idea?', en: 'Your idea?' }, destacada: true },
];

export const KNOCK_FOTOS = {
  coles: {
    src: '/images/knock-knock/pantalla.jpg',
    width: 700,
    height: 700,
    alt: {
      es: 'Alumnos de espaldas resolviendo un reto frente a una pantalla en un escape room móvil',
      en: 'Students seen from behind solving a challenge in front of a screen',
    },
  },
  familias: {
    src: '/images/knock-knock/mapa.jpg',
    width: 900,
    height: 700,
    alt: {
      es: 'Niños en el suelo inclinados sobre un mapa buscando pistas',
      en: 'Children leaning over a map on the floor looking for clues',
    },
  },
  empresas: {
    src: '/images/knock-knock/mesa.jpg',
    width: 700,
    height: 700,
    alt: {
      es: 'Mesa con pistas, candados y objetos preparados para el juego',
      en: 'Table set up with clues, locks and game props',
    },
  },
  colegioSeccion: {
    src: '/images/knock-knock/frutas.jpg',
    width: 900,
    height: 700,
    alt: {
      es: 'Alumnos resolviendo pistas en una mesa con frutas y frascos en su centro escolar',
      en: 'Students solving clues at a table with fruit and jars at school',
    },
  },
  galeria: [
    {
      src: '/images/knock-knock/cofre.jpg',
      width: 900,
      height: 700,
      alt: {
        es: 'Grupo resolviendo pistas alrededor de un cofre cerrado con cadenas',
        en: 'Group solving clues around a chained chest',
      },
    },
    {
      src: '/images/knock-knock/manos.jpg',
      width: 700,
      height: 700,
      alt: {
        es: 'Manos trabajando en equipo para descifrar pistas sobre una mesa',
        en: 'Hands working together to crack clues on a table',
      },
    },
    {
      src: '/images/knock-knock/libro.jpg',
      width: 700,
      height: 700,
      alt: {
        es: 'Participantes buscando pistas escondidas entre libros',
        en: 'Participants searching for clues hidden among books',
      },
    },
    {
      src: '/images/knock-knock/mapa.jpg',
      width: 900,
      height: 700,
      alt: {
        es: 'Niños colaborando sobre un mapa desplegado en el suelo',
        en: 'Children collaborating over a map spread on the floor',
      },
    },
    {
      src: '/images/knock-knock/mesa.jpg',
      width: 700,
      height: 700,
      alt: {
        es: 'Materiales y enigmas listos sobre una mesa de estación',
        en: 'Game materials and puzzles arranged on a station table',
      },
    },
  ],
};

export interface KnockFaqItem {
  q: Record<KnockLang, string>;
  a: Record<KnockLang, string>;
}

export const KNOCK_FAQS: KnockFaqItem[] = [
  {
    q: { es: '¿Qué tipo de juego puedo pedir?', en: 'What kind of game can I request?' },
    a: {
      es: 'Escape rooms móviles, cluedos con comida o cena, juegos para celebraciones… o lo que se os ocurra. Partimos de vuestra idea, o de alguna que ya hayamos hecho, y la adaptamos a vosotros.',
      en: 'Mobile escape rooms, murder mysteries with lunch or dinner, party games… or whatever you have in mind. We start from your idea or adapt one of our proven themes.',
    },
  },
  {
    q: { es: '¿Para qué edades?', en: 'What ages is it for?' },
    a: {
      es: 'Para cualquiera: adaptamos las pruebas y la dificultad, desde peques hasta adultos.',
      en: 'All ages: we tailor the puzzles and difficulty from young kids to adults.',
    },
  },
  {
    q: { es: '¿Cuántas personas podemos ser?', en: 'How many people can play?' },
    a: {
      es: 'Adaptamos el juego al grupo. Si sois muchos, organizamos varios grupos.',
      en: 'We adapt the game to your group size. For large groups, we run multiple teams.',
    },
  },
  {
    q: { es: '¿Se puede combinar con comida o cena?', en: 'Can we combine it with lunch or dinner?' },
    a: {
      es: 'Sí, con el espacio de Chinales con el que trabajamos (Café Bar Nexus). Contadnos qué os apetece y lo organizamos.',
      en: 'Yes, at our partner venue in Chinales (Café Bar Nexus). Tell us what you fancy and we arrange everything.',
    },
  },
  {
    q: { es: '¿Se puede hacer en inglés?', en: 'Can we play in English?' },
    a: {
      es: 'Sí, también hacemos los juegos en inglés.',
      en: 'Yes, we run all our custom games in English too.',
    },
  },
  {
    q: { es: '¿Con cuánta antelación aviso?', en: 'How far in advance should we book?' },
    a: {
      es: 'Cuanto antes, mejor: así preparamos vuestro juego con calma.',
      en: 'The sooner the better, so we have plenty of time to craft your game.',
    },
  },
];
