import React, { useEffect, useState } from 'react';
import { Phone, MessageCircle, Send, CheckCircle2, AlertCircle, Globe, ArrowUpRight } from 'lucide-react';
import { supabase } from './supabase';
import {
  KNOCK_KNOCK_CONFIG,
  KNOCK_IDEAS,
  KNOCK_FOTOS,
  KNOCK_FAQS,
  type KnockLang,
} from './knockKnockData';

const COPY = {
  es: {
    pageTitle: 'Knock Knock · Escape rooms móviles, cluedos y juegos a medida en Córdoba',
    nav: {
      servicios: 'Qué hacemos',
      como: 'Cómo funciona',
      packs: 'Packs',
      coles: 'Coles',
      faq: 'Preguntas',
      contacto: 'Pedir juego',
      llamar: 'Llamar',
    },
    hero: {
      h1: 'Toc, toc.',
      q: '—¿Quién es?',
      leadBold: '—El juego que necesitas.',
      lead: 'Nos cuentas tu idea (un cumple, una clase, una cena de empresa) y creamos el juego a tu medida. Si queréis, con comida o cena.',
      ctaIdea: 'Cuéntanos tu idea',
      ctaComo: 'Cómo funciona',
      doorAria: 'Logo de Knock Knock: una puerta con el nombre dentro',
    },
    tira: 'ESCAPE ROOMS MÓVILES · CLUEDOS CON CENA · CELEBRACIONES · COLES · EMPRESAS · TAMBIÉN EN INGLÉS · ESCAPE ROOMS MÓVILES · CLUEDOS CON CENA',
    como: {
      eti: 'Cómo funciona',
      h2: 'Todo empieza llamando a una puerta',
      sub: 'No tenemos una sala que se repite: detrás de nuestra puerta siempre hay un juego distinto, el que tú necesitas.',
      pasos: [
        { n: '1', t: 'Llamas', d: 'Nos cuentas tu idea, para quién es, cuántos sois y qué celebráis.' },
        { n: '2', t: 'Abrimos', d: 'Creamos el juego a medida: la historia, las pruebas y la dificultad según la edad y el grupo.' },
        { n: '3', t: 'Entráis', d: 'Lo montamos y a jugar. Si queréis, lo combinamos con comida o cena.' },
      ],
    },
    servicios: {
      eti: 'Qué hacemos',
      h2: 'Especialistas en juegos que se mueven',
      sub: 'Somos especialistas en escape rooms móviles: los llevamos allí donde estéis y los ajustamos a cada grupo. Y no solo eso.',
      cards: [
        {
          dest: true,
          tag: 'Nuestra especialidad',
          h3: 'Escape rooms móviles para coles',
          p: 'Vamos de cole en cole con todo el material y montamos el juego en vuestro centro.',
          ul: [
            'Ajustados a cada edad: de infantil a universidad o profesorado',
            'Por materias: mates, lengua, ciencias, inglés…',
            'Por fechas: Halloween, Día del Libro, Navidad, fin de curso',
            'Por categorías y niveles de dificultad',
          ],
        },
        {
          dest: false,
          tag: 'Con mesa',
          h3: 'Cluedos con comida o cena',
          p: 'Un misterio que se resuelve entre plato y plato: sospechosos, pistas y un culpable, con la comida o la cena en el espacio de Chinales.',
          ul: ['Cenas de empresa y de amigos', 'Packs de juego + comida o cena'],
        },
        {
          dest: false,
          tag: 'Para celebrar',
          h3: 'Celebraciones',
          p: 'Convertimos vuestra fiesta en un juego hecho para vosotros.',
          ul: [
            'Cumpleaños de peques y mayores',
            'Despedidas, aniversarios y reuniones familiares',
            'Team building y celebraciones de empresa',
          ],
        },
        {
          dest: false,
          tag: 'A medida',
          h3: 'Y lo que se te ocurra',
          p: 'Juegos de rol, retos por equipos, búsquedas del tesoro… Nos cuentas la idea y la convertimos en juego. También en inglés.',
          ul: [],
        },
      ],
    },
    nuevo: {
      eti: 'Por qué es nuevo',
      h2: 'No es un escape room de siempre',
      sub: 'Es una idea nueva en Córdoba. Un escape room normal es una sala fija con una historia que no cambia: la juegas una vez y ya está. Nosotros le damos la vuelta: el juego va a donde estés y se crea para ti.',
      antesH3: 'Escape room de siempre',
      antes: [
        'Tienes que ir a su sala',
        'La misma historia para todo el mundo',
        'Grupos pequeños y edades limitadas',
        'Juegas y te vas',
      ],
      kkH3: 'Knock Knock',
      kk: [
        'Vamos a tu cole, tu casa o tu evento',
        'Creamos el juego para vosotros',
        'Cualquier edad, cualquier grupo, por categorías',
        'Juego, comida o cena y celebración en un plan',
      ],
    },
    quien: {
      eti: 'Para quién',
      h2: '¿Quién llama?',
      cards: [
        {
          foto: KNOCK_FOTOS.coles,
          h3: 'Coles',
          ul: ['Juegos para trabajar una materia', 'Días especiales: Halloween, Día del Libro…', 'Desde infantil hasta universidad'],
        },
        {
          foto: KNOCK_FOTOS.familias,
          h3: 'Familias y amigos',
          ul: ['Cumpleaños', 'Quedadas y planes diferentes', 'Con comida o cena'],
        },
        {
          foto: KNOCK_FOTOS.empresas,
          h3: 'Empresas',
          ul: ['Team building', 'Cenas y celebraciones de equipo', 'También en inglés'],
        },
      ],
    },
    ideas: {
      eti: 'Ideas que ya han funcionado',
      h2: '¿Qué hay detrás de la puerta?',
      sub: 'Lo que tú quieras. Estas son algunas ideas que ya hemos hecho; las usamos como punto de partida o creamos una nueva desde cero.',
    },
    packs: {
      eti: 'Packs',
      h2: 'Jugad, y luego a la mesa',
      sub: 'El juego se puede combinar con comida o cena en el espacio de Chinales con el que trabajamos. Nos contáis qué os apetece y lo organizamos todo.',
      cta: 'Preguntar por los packs',
      espacioLink: 'Ver espacio en Chinales',
      colgadorSmall: 'PACK',
      colgadorTitle: 'JUEGO + CENA',
      colgadorDesc: 'Vuestro juego a medida y después, la cena en el espacio.',
      colgadorPie: 'NO MOLESTAR: ESTAMOS JUGANDO',
    },
    coles: {
      eti: 'También vamos a vuestro centro',
      h2: 'Toc, toc: el juego va al cole',
      sub: 'Llevamos el juego a vuestro centro para trabajar lo que necesitéis. Solo hace falta un espacio amplio.',
      datos: [
        { b: '8–10', s: 'alumnos por grupo; dividimos la clase según la ratio' },
        { b: '30–60 MIN', s: 'por partida, según el juego' },
        { b: '30 MIN', s: 'para montar antes y 10 min entre grupos' },
        { b: '1 ESPACIO', s: 'amplio es todo lo que necesitamos' },
      ],
    },
    plan: {
      eti: 'Así lo preparamos',
      h2: 'Cada juego, bien pensado',
      sub: 'Antes de cada partida dibujamos el plano del espacio, repartimos las estaciones y preparamos una ficha de cada una. Así queda todo listo para que solo tengáis que jugar.',
      cap1: 'Plano general: así convertimos un espacio en juego',
      cap2: 'Ficha de una estación: qué hay en cada punto',
    },
    gal: {
      eti: 'Galería',
      h2: 'Así se juega',
    },
    faq: {
      eti: 'Preguntas',
      h2: 'Lo que os preguntáis',
    },
    form: {
      eti: 'Cuéntanos tu idea',
      h2: 'Abrimos la puerta a tu juego',
      sub: 'Rellena estos datos en un minuto y te respondemos para cuadrar historia, fecha y presupuesto sin compromiso.',
      nombre: 'Tu nombre *',
      nombrePh: 'Ej. Laura Gómez / CEIP...',
      telefono: 'Teléfono *',
      telefonoPh: '600 000 000',
      tipo: 'Tipo de evento *',
      tipos: [
        { value: 'colegio', label: 'Escape room móvil para cole' },
        { value: 'cluedo', label: 'Cluedo con comida o cena' },
        { value: 'celebracion', label: 'Cumpleaños o celebración' },
        { value: 'empresa', label: 'Empresa / Team building' },
        { value: 'otro', label: 'Otro / A medida' },
      ],
      fecha: 'Fecha aproximada',
      personas: 'Nº de personas y edades',
      personasPh: 'Ej. 25 alumnos de 10 años / 12 adultos',
      idea: 'Cuéntanos tu idea *',
      ideaPh: 'Temática, materia, si queréis comida/cena en Chinales, si lo queréis en inglés…',
      enviar: 'Enviar solicitud',
      enviando: 'Enviando…',
      whatsappBtn: 'Enviar por WhatsApp',
      okMsg: '¡Solicitud recibida! Te contactaremos muy pronto para abrir la puerta a tu juego.',
      errReq: 'Por favor, indica tu nombre, teléfono y cuéntanos brevemente tu idea.',
      errEnvio: 'No se pudo guardar en el servidor ahora mismo, pero puedes enviárnoslo directo por WhatsApp.',
    },
    final: {
      h2: '¿Llamáis?',
      p1: 'Cuéntanos tu idea y lo cuadramos todo.',
      p2: 'Chinales · Córdoba, o en vuestro centro',
    },
    footer: {
      brand: 'Knock Knock · Toc, toc · Juegos a medida en Córdoba',
      legal: 'Aviso legal',
      privacidad: 'Política de privacidad',
      cookies: 'Cookies',
      nexus: 'Espacio Chinales · Nexus',
    },
    floating: {
      call: 'Llamar',
      whatsapp: 'WhatsApp',
    },
  },
  en: {
    pageTitle: 'Knock Knock · Mobile escape rooms, murder mysteries & custom games in Córdoba',
    nav: {
      servicios: 'What we do',
      como: 'How it works',
      packs: 'Packs',
      coles: 'Schools',
      faq: 'FAQ',
      contacto: 'Book a game',
      llamar: 'Call',
    },
    hero: {
      h1: 'Knock, knock.',
      q: '—Who’s there?',
      leadBold: '—The game you need.',
      lead: 'Tell us your idea (a birthday, a school class, a company dinner) and we build the game around you. With lunch or dinner if you want.',
      ctaIdea: 'Tell us your idea',
      ctaComo: 'How it works',
      doorAria: 'Knock Knock logo: a door with the brand name inside',
    },
    tira: 'MOBILE ESCAPE ROOMS · DINNER MYSTERIES · CELEBRATIONS · SCHOOLS · COMPANIES · ALSO IN ENGLISH · MOBILE ESCAPE ROOMS',
    como: {
      eti: 'How it works',
      h2: 'It all starts by knocking on a door',
      sub: 'We don’t have one fixed room on repeat: behind our door there is always a different game—the one you need.',
      pasos: [
        { n: '1', t: 'You call', d: 'Tell us your idea, who it is for, how many people and what you are celebrating.' },
        { n: '2', t: 'We open', d: 'We craft the game to measure: story, puzzles and difficulty tailored to age and group.' },
        { n: '3', t: 'You step in', d: 'We set it up and you play. Combine it with lunch or dinner if you like.' },
      ],
    },
    servicios: {
      eti: 'What we do',
      h2: 'Specialists in games that travel',
      sub: 'We specialize in mobile escape rooms: we bring them wherever you are and adapt them to every group. And much more.',
      cards: [
        {
          dest: true,
          tag: 'Our specialty',
          h3: 'Mobile escape rooms for schools',
          p: 'We travel from school to school with all the gear and set up the game right on your campus.',
          ul: [
            'Tailored to every age: from preschool to university or teachers',
            'By subject: maths, language, science, English…',
            'By season: Halloween, Book Day, Christmas, end of term',
            'By categories and difficulty levels',
          ],
        },
        {
          dest: false,
          tag: 'At the table',
          h3: 'Murder mysteries with dinner',
          p: 'A mystery solved between courses: suspects, clues and a culprit, with lunch or dinner at our Chinales venue.',
          ul: ['Company & friend dinners', 'Game + lunch or dinner packs'],
        },
        {
          dest: false,
          tag: 'Celebrations',
          h3: 'Parties & events',
          p: 'We turn your celebration into a custom-built game.',
          ul: [
            'Kids & adult birthdays',
            'Hen/stag dos, anniversaries & family gatherings',
            'Team building & corporate events',
          ],
        },
        {
          dest: false,
          tag: 'Custom',
          h3: 'Whatever you imagine',
          p: 'Role-playing games, team challenges, treasure hunts… Tell us your idea and we turn it into a game. Available in English too.',
          ul: [],
        },
      ],
    },
    nuevo: {
      eti: 'Why it’s new',
      h2: 'Not your usual escape room',
      sub: 'A fresh concept in Córdoba. A standard escape room is a fixed room with one static story: you play it once and that’s it. We flip it: the game comes to you and is built for you.',
      antesH3: 'Usual escape room',
      antes: [
        'You have to travel to their venue',
        'Same story for everyone',
        'Small groups & limited ages',
        'You play and leave',
      ],
      kkH3: 'Knock Knock',
      kk: [
        'We come to your school, home or event',
        'We design the game for you',
        'Any age, any group size, by categories',
        'Game, lunch/dinner and celebration in one plan',
      ],
    },
    quien: {
      eti: 'Who it’s for',
      h2: 'Who’s knocking?',
      cards: [
        {
          foto: KNOCK_FOTOS.coles,
          h3: 'Schools',
          ul: ['Games to reinforce a subject', 'Special dates: Halloween, Book Day…', 'From preschool to university'],
        },
        {
          foto: KNOCK_FOTOS.familias,
          h3: 'Families & friends',
          ul: ['Birthdays', 'Different get-togethers', 'With lunch or dinner'],
        },
        {
          foto: KNOCK_FOTOS.empresas,
          h3: 'Companies',
          ul: ['Team building', 'Team dinners & celebrations', 'Available in English'],
        },
      ],
    },
    ideas: {
      eti: 'Ideas that worked',
      h2: 'What’s behind the door?',
      sub: 'Whatever you want. Here are some ideas we’ve already run—use them as a starting point or let’s create one from scratch.',
    },
    packs: {
      eti: 'Packs',
      h2: 'Play first, then dine',
      sub: 'Combine your game with lunch or dinner at our partner venue in Chinales. Tell us what you fancy and we organize everything.',
      cta: 'Ask about packs',
      espacioLink: 'See Chinales venue',
      colgadorSmall: 'PACK',
      colgadorTitle: 'GAME + DINNER',
      colgadorDesc: 'Your custom game followed by dinner at the venue.',
      colgadorPie: 'DO NOT DISTURB: WE ARE PLAYING',
    },
    coles: {
      eti: 'We come to your school',
      h2: 'Knock, knock: the game goes to school',
      sub: 'We bring the game to your campus to work on any topic you need. All we need is one spacious room.',
      datos: [
        { b: '8–10', s: 'students per team; we split the class to fit the ratio' },
        { b: '30–60 MIN', s: 'per session, depending on the game' },
        { b: '30 MIN', s: 'setup beforehand and 10 min reset between groups' },
        { b: '1 SPACE', s: 'spacious room is all we need' },
      ],
    },
    plan: {
      eti: 'How we prepare',
      h2: 'Every game, thoughtfully planned',
      sub: 'Before every session we map out the space, place the stations and prepare a station sheet for each one. Everything is ready so you just play.',
      cap1: 'Floor plan: how we turn a room into a game',
      cap2: 'Station sheet: what goes at each point',
    },
    gal: {
      eti: 'Gallery',
      h2: 'How it plays',
    },
    faq: {
      eti: 'FAQ',
      h2: 'Common questions',
    },
    form: {
      eti: 'Tell us your idea',
      h2: 'Open the door to your game',
      sub: 'Fill this in in a minute and we’ll get back to you with a story, date and quote—no strings attached.',
      nombre: 'Your name *',
      nombrePh: 'e.g. Laura Gómez / School...',
      telefono: 'Phone *',
      telefonoPh: '+34 600 000 000',
      tipo: 'Event type *',
      tipos: [
        { value: 'colegio', label: 'Mobile escape room for school' },
        { value: 'cluedo', label: 'Murder mystery with lunch or dinner' },
        { value: 'celebracion', label: 'Birthday or celebration' },
        { value: 'empresa', label: 'Company / Team building' },
        { value: 'otro', label: 'Other / Custom' },
      ],
      fecha: 'Approximate date',
      personas: 'Group size & ages',
      personasPh: 'e.g. 25 students aged 10 / 12 adults',
      idea: 'Tell us your idea *',
      ideaPh: 'Theme, subject, whether you want lunch/dinner in Chinales, English or Spanish…',
      enviar: 'Send request',
      enviando: 'Sending…',
      whatsappBtn: 'Send via WhatsApp',
      okMsg: 'Request received! We’ll get in touch very soon to open the door to your game.',
      errReq: 'Please enter your name, phone and a short description of your idea.',
      errEnvio: 'Could not save on the server right now, but you can send it directly via WhatsApp.',
    },
    final: {
      h2: 'Ready to knock?',
      p1: 'Tell us your idea and we’ll sort everything out.',
      p2: 'Chinales · Córdoba, or at your venue',
    },
    footer: {
      brand: 'Knock Knock · Custom games in Córdoba',
      legal: 'Legal notice',
      privacidad: 'Privacy policy',
      cookies: 'Cookies',
      nexus: 'Chinales Venue · Nexus',
    },
    floating: {
      call: 'Call',
      whatsapp: 'WhatsApp',
    },
  },
} as const;

export default function EscapeRooms() {
  const [lang, setLang] = useState<KnockLang>('es');
  const t = COPY[lang];

  // Formulario sencillo del brief
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tipoEvento, setTipoEvento] = useState('colegio');
  const [fechaAprox, setFechaAprox] = useState('');
  const [personasEdades, setPersonasEdades] = useState('');
  const [idea, setIdea] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [estadoEnvio, setEstadoEnvio] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    document.title = t.pageTitle;
  }, [t.pageTitle]);

  useEffect(() => {
    // Cargar Anton y Space Grotesk bajo demanda solo en la vista Knock Knock
    const fontId = 'kk-google-fonts';
    if (!document.getElementById(fontId)) {
      const preconnect = document.createElement('link');
      preconnect.rel = 'preconnect';
      preconnect.href = 'https://fonts.googleapis.com';
      document.head.appendChild(preconnect);

      const link = document.createElement('link');
      link.id = fontId;
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Space+Grotesk:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  const seleccionarIdea = (tituloIdea: string) => {
    setIdea((prev) => (prev.trim() ? `${prev.trim()} · ${tituloIdea}` : `Me interesa la idea: ${tituloIdea}`));
    document.getElementById('contacto')?.scrollIntoView({ behavior: 'smooth' });
  };

  const construirUrlWhatsApp = () => {
    const tipoLabel = t.form.tipos.find((item) => item.value === tipoEvento)?.label || tipoEvento;
    const lineas = [
      '¡Hola Knock Knock! Quiero pedir un juego:',
      nombre ? `• Nombre: ${nombre}` : '',
      telefono ? `• Teléfono: ${telefono}` : '',
      `• Tipo: ${tipoLabel}`,
      fechaAprox ? `• Fecha aprox.: ${fechaAprox}` : '',
      personasEdades ? `• Personas y edades: ${personasEdades}` : '',
      idea ? `• Idea: ${idea}` : '',
    ].filter(Boolean);
    return `${KNOCK_KNOCK_CONFIG.whatsappHref}?text=${encodeURIComponent(lineas.join('\n'))}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEstadoEnvio(null);

    if (!nombre.trim() || !telefono.trim() || !idea.trim()) {
      setEstadoEnvio({ tipo: 'error', texto: t.form.errReq });
      return;
    }

    setEnviando(true);
    try {
      const modalidadDb =
        tipoEvento === 'colegio'
          ? 'colegio'
          : tipoEvento === 'cluedo'
            ? 'cafeteria'
            : 'evento_privado';

      const tipoLabel = t.form.tipos.find((item) => item.value === tipoEvento)?.label || tipoEvento;
      const obsResumen = [
        `[Knock Knock Web · ${lang.toUpperCase()}]`,
        `Tipo: ${tipoLabel}`,
        personasEdades.trim() ? `Personas/Edades: ${personasEdades.trim()}` : '',
        `Idea: ${idea.trim()}`,
      ]
        .filter(Boolean)
        .join(' | ');

      const { error } = await supabase.from('reservas_escape_room').insert([
        {
          modalidad: modalidadDb,
          nombre_contacto: nombre.trim(),
          telefono_contacto: telefono.trim(),
          fecha_evento: fechaAprox || new Date().toISOString().slice(0, 10),
          observaciones: obsResumen,
          estado: 'pendiente',
          lugar_celebracion: tipoEvento === 'cluedo' ? 'Chinales (Nexus)' : 'Por confirmar',
        },
      ]);

      if (error) throw error;

      setEstadoEnvio({ tipo: 'ok', texto: t.form.okMsg });
      setNombre('');
      setTelefono('');
      setFechaAprox('');
      setPersonasEdades('');
      setIdea('');
    } catch {
      setEstadoEnvio({ tipo: 'error', texto: t.form.errEnvio });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="kk-root" lang={lang}>
      <style>{`
        .kk-root {
          --am: #FFD84D;
          --co: #2B44E0;
          --cooscuro: #1A2A8F;
          --papel: #F7F5EE;
          --coral: #FF6B5B;
          --tinta: #1C2254;
          --suave: #5A5F7A;
          --borde: #E3DFD2;
          background: var(--papel);
          color: var(--tinta);
          font-family: 'Space Grotesk', system-ui, -apple-system, sans-serif;
          font-size: 17px;
          line-height: 1.55;
          -webkit-font-smoothing: antialiased;
          min-height: 100vh;
        }
        .kk-root * { box-sizing: border-box; }
        .kk-root img { display: block; max-width: 100%; height: auto; }
        .kk-env { max-width: 1160px; margin: 0 auto; padding: 0 24px; }
        .kk-a {
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          letter-spacing: .01em;
          line-height: .98;
          text-transform: uppercase;
        }
        .kk-root h2 { margin: 0; font-size: clamp(38px, 6vw, 76px); color: var(--co); }
        .kk-eti {
          display: inline-block;
          font-weight: 700;
          font-size: 14px;
          letter-spacing: .2em;
          text-transform: uppercase;
          margin-bottom: 14px;
          color: var(--co);
        }
        .kk-sub { color: var(--suave); font-size: 19px; max-width: 680px; margin: 18px 0 0; }
        .kk-root section { padding: 96px 0; }
        .kk-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          border-radius: 999px;
          font-weight: 700;
          text-decoration: none;
          letter-spacing: .06em;
          text-transform: uppercase;
          font-size: 15px;
          padding: 16px 28px;
          transition: transform .15s, background-color .15s;
          cursor: pointer;
          border: none;
        }
        .kk-btn:hover { transform: translateY(-2px); }
        .kk-btn.co { background: var(--co); color: var(--am); }
        .kk-btn.am { background: var(--am); color: var(--co); }
        .kk-btn.li { border: 2px solid var(--co); color: var(--co); background: transparent; }
        .kk-puerta {
          border: solid var(--co);
          border-radius: 12px;
          position: relative;
          display: grid;
          place-items: center;
          text-align: center;
          color: var(--co);
        }
        .kk-puerta::after {
          content: "";
          position: absolute;
          right: 7%;
          top: 50%;
          width: 6%;
          aspect-ratio: 1;
          border-radius: 50%;
          background: currentColor;
        }

        /* Nav */
        .kk-nav {
          position: sticky;
          top: 0;
          z-index: 30;
          background: rgba(255, 216, 77, .96);
          backdrop-filter: blur(6px);
          border-bottom: 2px solid var(--co);
        }
        .kk-nav .kk-env {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 70px;
          gap: 16px;
        }
        .kk-logo {
          display: flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          color: var(--co);
          flex-shrink: 0;
        }
        .kk-logo span {
          font-family: 'Anton', Impact, sans-serif;
          font-size: 25px;
          letter-spacing: .02em;
        }
        .kk-nav ul {
          display: flex;
          gap: 22px;
          list-style: none;
          margin: 0;
          padding: 0;
          font-weight: 600;
          font-size: 15px;
        }
        .kk-nav ul a { text-decoration: none; color: var(--co); }
        .kk-nav ul a:hover { text-decoration: underline; }
        .kk-nav-actions { display: flex; align-items: center; gap: 10px; }
        .kk-nav .kk-btn { padding: 10px 20px; font-size: 13px; }
        .kk-lang-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          border: 2px solid var(--co);
          background: transparent;
          color: var(--co);
          border-radius: 999px;
          padding: 6px 12px;
          font-weight: 700;
          font-size: 12px;
          cursor: pointer;
          text-transform: uppercase;
        }
        .kk-lang-btn:hover { background: var(--co); color: var(--am); }

        /* Hero */
        .kk-hero { background: var(--am); padding: 64px 0 88px; }
        .kk-hero .kk-env {
          display: grid;
          grid-template-columns: 1.1fr .9fr;
          gap: 40px;
          align-items: center;
        }
        .kk-hero h1 { margin: 0; font-size: clamp(72px, 12vw, 164px); color: var(--co); }
        .kk-hero .kk-q { font-size: clamp(28px, 3.4vw, 42px); color: var(--co); margin: 14px 0 0; }
        .kk-hero p.kk-lead {
          font-size: clamp(18px, 2vw, 22px);
          max-width: 560px;
          margin: 24px 0 34px;
          color: var(--tinta);
        }
        .kk-hero .kk-bots { display: flex; flex-wrap: wrap; gap: 14px; }
        .kk-hero .kk-puerta {
          width: min(330px, 70vw);
          aspect-ratio: 330/470;
          border-width: 12px;
          margin: 0 auto;
        }
        .kk-hero .kk-puerta b {
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          font-size: clamp(48px, 6vw, 80px);
          line-height: 1.02;
        }
        .kk-golpes { position: absolute; left: -64px; top: 44%; width: 50px; }

        /* Tira */
        .kk-tira {
          background: var(--co);
          color: var(--am);
          overflow: hidden;
          white-space: nowrap;
          padding: 16px 0;
          font-family: 'Anton', Impact, sans-serif;
          font-size: 25px;
          letter-spacing: .08em;
          text-align: center;
        }

        /* Pasos */
        .kk-pasos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 44px; }
        .kk-paso { background: #fff; border: 2px solid var(--co); border-radius: 20px; padding: 30px 28px; }
        .kk-paso:nth-child(3) { background: var(--co); color: var(--papel); }
        .kk-paso .kk-n { font-family: 'Anton', Impact, sans-serif; font-size: 64px; color: var(--co); line-height: 1; }
        .kk-paso:nth-child(3) .kk-n, .kk-paso:nth-child(3) h3 { color: var(--am); }
        .kk-paso h3 {
          margin: 10px 0 8px;
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          font-size: 34px;
          color: var(--co);
          text-transform: uppercase;
        }
        .kk-paso p { margin: 0; font-size: 16px; }

        /* Servicios */
        .kk-servs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin-top: 44px; }
        .kk-serv {
          background: #fff;
          border: 2px solid var(--co);
          border-radius: 22px;
          padding: 30px 30px 32px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .kk-serv .kk-tag {
          align-self: flex-start;
          background: var(--am);
          color: var(--co);
          font-weight: 700;
          font-size: 13px;
          letter-spacing: .16em;
          text-transform: uppercase;
          border-radius: 999px;
          padding: 6px 14px;
        }
        .kk-serv h3 {
          margin: 0;
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          font-size: 38px;
          line-height: 1;
          color: var(--co);
          text-transform: uppercase;
        }
        .kk-serv p { margin: 0; color: var(--suave); }
        .kk-serv ul { margin: 4px 0 0; padding-left: 20px; }
        .kk-serv li { margin: 3px 0; }
        .kk-serv.dest { background: var(--co); color: var(--papel); }
        .kk-serv.dest h3 { color: var(--am); }
        .kk-serv.dest p { color: #D5DBFF; }

        /* Nuevo / Comparativa */
        .kk-nuevo { background: var(--am); }
        .kk-nuevo h2 { color: var(--co); }
        .kk-comp {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0;
          margin-top: 44px;
          border: 3px solid var(--co);
          border-radius: 22px;
          overflow: hidden;
          background: #fff;
        }
        .kk-comp > div { padding: 28px 30px; }
        .kk-comp h3 {
          margin: 0 0 18px;
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          font-size: 30px;
          text-transform: uppercase;
        }
        .kk-comp ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; font-size: 17px; }
        .kk-comp .antes { color: var(--suave); }
        .kk-comp .antes h3 { color: var(--suave); }
        .kk-comp .antes li::before { content: "✕  "; color: #B8B3A6; font-weight: 700; }
        .kk-comp .kk { background: var(--co); color: var(--papel); }
        .kk-comp .kk h3 { color: var(--am); }
        .kk-comp .kk li::before { content: "✓  "; color: var(--am); font-weight: 700; }

        /* Quien llama */
        .kk-quien { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 44px; }
        .kk-q1 {
          border-radius: 20px;
          overflow: hidden;
          background: #fff;
          border: 2px solid var(--co);
          display: flex;
          flex-direction: column;
        }
        .kk-q1 img { aspect-ratio: 9/7; object-fit: cover; width: 100%; }
        .kk-q1 div { padding: 24px 26px 28px; }
        .kk-q1 h3 {
          margin: 0 0 10px;
          font-family: 'Anton', Impact, sans-serif;
          font-weight: 400;
          font-size: 32px;
          color: var(--co);
          text-transform: uppercase;
        }
        .kk-q1 ul { margin: 0; padding-left: 20px; color: var(--suave); }

        /* Ideas */
        .kk-ideas { background: var(--co); color: var(--papel); }
        .kk-ideas h2, .kk-ideas .kk-eti { color: var(--am); }
        .kk-ideas .kk-sub { color: #D5DBFF; }
        .kk-chips { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 36px; }
        .kk-chips button {
          background: rgba(255, 255, 255, .08);
          border: 2px solid var(--am);
          color: var(--papel);
          border-radius: 999px;
          padding: 12px 22px;
          font-weight: 600;
          font-size: 16px;
          cursor: pointer;
          transition: transform .15s, background-color .15s;
        }
        .kk-chips button:hover { transform: translateY(-2px); background: rgba(255, 255, 255, .18); }
        .kk-chips button.tu { background: var(--am); color: var(--co); }

        /* Packs */
        .kk-mesa .kk-env { display: grid; grid-template-columns: 1.1fr .9fr; gap: 56px; align-items: center; }
        .kk-colgador {
          width: 260px;
          margin: 0 auto;
          background: var(--co);
          color: var(--papel);
          border-radius: 22px;
          padding: 30px 26px 34px;
          text-align: center;
        }
        .kk-colgador .ag { display: block; width: 76px; height: 76px; border-radius: 50%; background: var(--papel); margin: 0 auto 22px; }
        .kk-colgador small { display: block; font-weight: 700; letter-spacing: .2em; color: var(--am); }
        .kk-colgador b { display: block; font-family: 'Anton', Impact, sans-serif; font-weight: 400; font-size: 46px; line-height: 1; margin: 6px 0 12px; }
        .kk-colgador .pr { color: var(--am); font-weight: 700; margin-top: 14px; }
        .kk-colgador .nm { font-family: 'Anton', Impact, sans-serif; color: var(--am); font-size: 20px; margin-top: 16px; letter-spacing: .05em; }

        /* Coles */
        .kk-coles { background: #fff; border-top: 2px solid var(--borde); border-bottom: 2px solid var(--borde); }
        .kk-coles .kk-env { display: grid; grid-template-columns: .9fr 1.1fr; gap: 56px; align-items: center; }
        .kk-coles img { border-radius: 20px; border: 3px solid var(--co); aspect-ratio: 9/7; object-fit: cover; width: 100%; }
        .kk-datos { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 28px; }
        .kk-datos div { background: var(--papel); border: 2px solid var(--borde); border-radius: 16px; padding: 16px 18px; }
        .kk-datos b { display: block; font-family: 'Anton', Impact, sans-serif; font-weight: 400; font-size: 36px; color: var(--co); line-height: 1.05; }
        .kk-datos span { color: var(--suave); font-size: 15px; }

        /* Planos */
        .kk-plan { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 40px; }
        .kk-plan figure { margin: 0; background: #fff; border: 2px solid var(--borde); border-radius: 20px; padding: 14px; }
        .kk-plan figcaption { font-size: 14px; color: var(--suave); padding: 12px 6px 2px; }

        /* Galeria */
        .kk-gal { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 40px; }
        .kk-gal img { border-radius: 18px; aspect-ratio: 1/1; object-fit: cover; width: 100%; }
        .kk-gal img:first-child { grid-column: span 2; grid-row: span 2; aspect-ratio: auto; height: 100%; }

        /* FAQ */
        .kk-faq { max-width: 860px; margin-top: 36px; }
        .kk-root details { background: #fff; border: 2px solid var(--borde); border-radius: 18px; margin-bottom: 12px; }
        .kk-root summary {
          cursor: pointer;
          list-style: none;
          padding: 20px 66px 20px 24px;
          font-weight: 700;
          font-size: 19px;
          position: relative;
          color: var(--tinta);
        }
        .kk-root summary::-webkit-details-marker { display: none; }
        .kk-root summary::after {
          content: "+";
          position: absolute;
          right: 20px;
          top: 50%;
          transform: translateY(-50%);
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: var(--co);
          color: var(--am);
          display: grid;
          place-items: center;
          font-size: 22px;
          line-height: 1;
        }
        .kk-root details[open] summary::after { content: "–"; }
        .kk-root details p { margin: 0; padding: 0 24px 22px; color: var(--suave); }

        /* Formulario sencillo */
        .kk-form-card {
          margin-top: 36px;
          background: #fff;
          border: 3px solid var(--co);
          border-radius: 24px;
          padding: 32px;
          max-width: 860px;
        }
        .kk-form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 18px;
        }
        .kk-field { display: flex; flex-direction: column; gap: 6px; }
        .kk-field.full { grid-column: 1 / -1; }
        .kk-field label { font-weight: 700; font-size: 14px; color: var(--tinta); }
        .kk-field input, .kk-field select, .kk-field textarea {
          width: 100%;
          border: 2px solid var(--borde);
          border-radius: 12px;
          padding: 12px 14px;
          font-family: inherit;
          font-size: 16px;
          color: var(--tinta);
          background: var(--papel);
        }
        .kk-field input:focus, .kk-field select:focus, .kk-field textarea:focus {
          outline: none;
          border-color: var(--co);
          background: #fff;
        }

        /* Final */
        .kk-final { background: var(--co); color: var(--am); text-align: center; padding: 100px 0; }
        .kk-final h2 { color: var(--am); font-size: clamp(52px, 9vw, 116px); }
        .kk-final .kk-tel {
          display: inline-block;
          font-family: 'Anton', Impact, sans-serif;
          font-size: clamp(46px, 8vw, 92px);
          text-decoration: none;
          margin: 18px 0 8px;
          color: var(--papel);
        }
        .kk-final p { color: #D5DBFF; font-size: 19px; margin: 6px 0; }

        /* Footer */
        .kk-footer {
          padding: 28px 24px 96px;
          color: var(--suave);
          font-size: 14px;
          text-align: center;
          border-top: 1px solid var(--borde);
        }
        .kk-footer-links {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 16px;
          margin-top: 10px;
        }
        .kk-footer-links a { color: var(--co); font-weight: 600; text-decoration: none; }
        .kk-footer-links a:hover { text-decoration: underline; }

        /* Floating CTAs */
        .kk-float {
          position: fixed;
          right: 18px;
          bottom: 18px;
          z-index: 50;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .kk-float a {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 12px 18px;
          border-radius: 999px;
          font-weight: 700;
          font-size: 14px;
          text-decoration: none;
          box-shadow: 0 8px 24px rgba(28, 34, 84, .22);
          transition: transform .15s;
        }
        .kk-float a:hover { transform: translateY(-2px); }
        .kk-float-wa { background: #25D366; color: #0b2917; }
        .kk-float-tel { background: var(--co); color: var(--am); border: 2px solid var(--am); }

        @media (max-width: 900px) {
          .kk-nav ul { display: none; }
          .kk-hero .kk-env, .kk-mesa .kk-env, .kk-coles .kk-env, .kk-plan, .kk-servs, .kk-comp, .kk-pasos, .kk-quien {
            grid-template-columns: 1fr;
          }
          .kk-gal { grid-template-columns: 1fr 1fr; }
          .kk-golpes { display: none; }
          .kk-hero .kk-puerta { width: 220px; }
        }
        @media (max-width: 560px) {
          .kk-root section { padding: 68px 0; }
          .kk-datos, .kk-form-grid { grid-template-columns: 1fr; }
          .kk-form-card { padding: 20px; }
        }
      `}</style>

      {/* 1. Navegación */}
      <nav className="kk-nav" aria-label="Navegación principal Knock Knock">
        <div className="kk-env">
          <a className="kk-logo" href="#inicio" aria-label="Knock Knock, inicio">
            <img
              src="/images/knock-knock/logo-cobalto.svg"
              alt="Logo Knock Knock"
              width={30}
              height={42}
            />
            <span>KNOCK KNOCK</span>
          </a>
          <ul>
            <li><a href="#servicios">{t.nav.servicios}</a></li>
            <li><a href="#como">{t.nav.como}</a></li>
            <li><a href="#packs">{t.nav.packs}</a></li>
            <li><a href="#coles">{t.nav.coles}</a></li>
            <li><a href="#faq">{t.nav.faq}</a></li>
            <li><a href="#contacto">{t.nav.contacto}</a></li>
          </ul>
          <div className="kk-nav-actions">
            <button
              type="button"
              className="kk-lang-btn"
              onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
              aria-label={lang === 'es' ? 'Switch to English' : 'Cambiar a español'}
            >
              <Globe size={14} />
              <span>{lang === 'es' ? 'EN' : 'ES'}</span>
            </button>
            <a className="kk-btn co" href={KNOCK_KNOCK_CONFIG.telefonoHref}>
              {t.nav.llamar}
            </a>
          </div>
        </div>
      </nav>

      {/* 2. Inicio / Hero */}
      <header className="kk-hero" id="inicio">
        <div className="kk-env">
          <div>
            <h1 className="kk-a">{t.hero.h1}</h1>
            <p className="kk-q kk-a">{t.hero.q}</p>
            <p className="kk-lead">
              <b>{t.hero.leadBold}</b> {t.hero.lead}
            </p>
            <div className="kk-bots">
              <a className="kk-btn co" href="#contacto">{t.hero.ctaIdea}</a>
              <a className="kk-btn li" href="#como">{t.hero.ctaComo}</a>
            </div>
          </div>
          <div style={{ position: 'relative' }}>
            <svg className="kk-golpes" viewBox="0 0 50 80" aria-hidden="true">
              <path d="M44 14 L12 4 M44 40 L6 40 M44 66 L12 76" stroke="#2B44E0" strokeWidth="6" strokeLinecap="round" />
            </svg>
            <div className="kk-puerta" role="img" aria-label={t.hero.doorAria}>
              <b>KNOCK<br />KNOCK</b>
            </div>
          </div>
        </div>
      </header>

      <div className="kk-tira" aria-hidden="true">{t.tira}</div>

      {/* 3. Cómo funciona */}
      <section id="como">
        <div className="kk-env">
          <span className="kk-eti">{t.como.eti}</span>
          <h2 className="kk-a">{t.como.h2}</h2>
          <p className="kk-sub">{t.como.sub}</p>
          <div className="kk-pasos">
            {t.como.pasos.map((p) => (
              <div className="kk-paso" key={p.n}>
                <div className="kk-n">{p.n}</div>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Qué hacemos */}
      <section id="servicios" style={{ paddingTop: 0 }}>
        <div className="kk-env">
          <span className="kk-eti">{t.servicios.eti}</span>
          <h2 className="kk-a">{t.servicios.h2}</h2>
          <p className="kk-sub">{t.servicios.sub}</p>
          <div className="kk-servs">
            {t.servicios.cards.map((c) => (
              <article className={`kk-serv${c.dest ? ' dest' : ''}`} key={c.h3}>
                <span className="kk-tag">{c.tag}</span>
                <h3>{c.h3}</h3>
                <p>{c.p}</p>
                {c.ul.length > 0 && (
                  <ul>
                    {c.ul.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Por qué es nuevo */}
      <section className="kk-nuevo">
        <div className="kk-env">
          <span className="kk-eti">{t.nuevo.eti}</span>
          <h2 className="kk-a">{t.nuevo.h2}</h2>
          <p className="kk-sub" style={{ color: 'var(--tinta)' }}>{t.nuevo.sub}</p>
          <div className="kk-comp">
            <div className="antes">
              <h3>{t.nuevo.antesH3}</h3>
              <ul>
                {t.nuevo.antes.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
            <div className="kk">
              <h3>{t.nuevo.kkH3}</h3>
              <ul>
                {t.nuevo.kk.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ¿Quién llama? */}
      <section id="quien">
        <div className="kk-env">
          <span className="kk-eti">{t.quien.eti}</span>
          <h2 className="kk-a">{t.quien.h2}</h2>
          <div className="kk-quien">
            {t.quien.cards.map((c) => (
              <article className="kk-q1" key={c.h3}>
                <img
                  src={c.foto.src}
                  alt={c.foto.alt[lang]}
                  width={c.foto.width}
                  height={c.foto.height}
                  loading="lazy"
                  decoding="async"
                />
                <div>
                  <h3>{c.h3}</h3>
                  <ul>
                    {c.ul.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Ideas que ya han funcionado */}
      <section className="kk-ideas">
        <div className="kk-env">
          <span className="kk-eti">{t.ideas.eti}</span>
          <h2 className="kk-a">{t.ideas.h2}</h2>
          <p className="kk-sub">{t.ideas.sub}</p>
          <div className="kk-chips">
            {KNOCK_IDEAS.map((item) => (
              <button
                type="button"
                key={item.titulo.es}
                className={item.destacada ? 'tu' : undefined}
                onClick={() => seleccionarIdea(item.titulo[lang])}
              >
                {item.titulo[lang]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Packs */}
      <section className="kk-mesa" id="packs">
        <div className="kk-env">
          <div>
            <span className="kk-eti">{t.packs.eti}</span>
            <h2 className="kk-a">{t.packs.h2}</h2>
            <p className="kk-sub">{t.packs.sub}</p>
            <div style={{ marginTop: 28, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <a className="kk-btn co" href="#contacto">{t.packs.cta}</a>
              <a
                className="kk-btn li"
                href={KNOCK_KNOCK_CONFIG.espacioUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{t.packs.espacioLink}</span>
                <ArrowUpRight size={16} />
              </a>
            </div>
          </div>
          <div className="kk-colgador">
            <span className="ag" aria-hidden="true" />
            <small>{t.packs.colgadorSmall}</small>
            <b>{t.packs.colgadorTitle}</b>
            <span>{t.packs.colgadorDesc}</span>
            <div className="pr">{KNOCK_KNOCK_CONFIG.packPrecio}</div>
            <div className="nm">{t.packs.colgadorPie}</div>
          </div>
        </div>
      </section>

      {/* 9. Coles */}
      <section className="kk-coles" id="coles">
        <div className="kk-env">
          <img
            src={KNOCK_FOTOS.colegioSeccion.src}
            alt={KNOCK_FOTOS.colegioSeccion.alt[lang]}
            width={KNOCK_FOTOS.colegioSeccion.width}
            height={KNOCK_FOTOS.colegioSeccion.height}
            loading="lazy"
            decoding="async"
          />
          <div>
            <span className="kk-eti">{t.coles.eti}</span>
            <h2 className="kk-a">{t.coles.h2}</h2>
            <p className="kk-sub">{t.coles.sub}</p>
            <div className="kk-datos">
              {t.coles.datos.map((d) => (
                <div key={d.b}>
                  <b>{d.b}</b>
                  <span>{d.s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 10. Así lo preparamos */}
      <section>
        <div className="kk-env">
          <span className="kk-eti">{t.plan.eti}</span>
          <h2 className="kk-a">{t.plan.h2}</h2>
          <p className="kk-sub">{t.plan.sub}</p>
          <div className="kk-plan">
            <figure>
              <svg
                viewBox="0 0 700 500"
                role="img"
                aria-label={t.plan.cap1}
                style={{ display: 'block', width: '100%', height: 'auto', background: '#F7F5EE', borderRadius: 12 }}
              >
                <rect x="0" y="0" width="700" height="56" fill="#2B44E0" rx="12" />
                <rect x="0" y="40" width="700" height="16" fill="#2B44E0" />
                <text x="24" y="38" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 26, letterSpacing: 1 }} fill="#FFD84D">
                  {lang === 'es' ? 'TU SALÓN, CONVERTIDO EN JUEGO' : 'YOUR ROOM, TURNED INTO A GAME'}
                </text>
                <text x="676" y="36" textAnchor="end" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13, fontWeight: 600, letterSpacing: 2 }} fill="#F7F5EE">
                  {lang === 'es' ? 'PLANO GENERAL' : 'FLOOR PLAN'}
                </text>
                <rect x="24" y="78" width="500" height="390" rx="8" fill="none" stroke="#2B44E0" strokeWidth="7" />
                <g>
                  <rect x="46" y="100" width="170" height="96" rx="12" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="4" />
                  <circle cx="72" cy="126" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" />
                  <text x="72" y="133" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">1</text>
                  <text x="98" y="134" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">{lang === 'es' ? 'INICIO' : 'START'}</text>
                  <text x="62" y="166" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'Contamos la historia' : 'We tell the story'}</text>
                  <text x="62" y="184" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'y empieza el reloj' : 'and start the clock'}</text>
                </g>
                <g>
                  <rect x="332" y="100" width="170" height="96" rx="12" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="4" />
                  <circle cx="358" cy="126" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" />
                  <text x="358" y="133" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">2</text>
                  <text x="384" y="134" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">{lang === 'es' ? 'LA PISTA' : 'THE CLUE'}</text>
                  <text x="348" y="166" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'Una pista escondida' : 'A hidden clue'}</text>
                  <text x="348" y="184" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'lleva a la siguiente' : 'leads to the next'}</text>
                </g>
                <g>
                  <rect x="332" y="350" width="170" height="96" rx="12" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="4" />
                  <circle cx="358" cy="376" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" />
                  <text x="358" y="383" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">3</text>
                  <text x="384" y="384" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">{lang === 'es' ? 'EL CANDADO' : 'THE LOCK'}</text>
                  <text x="348" y="416" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'Hay que descifrar' : 'Crack the secret'}</text>
                  <text x="348" y="434" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'el código' : 'combination'}</text>
                </g>
                <g>
                  <rect x="46" y="350" width="170" height="96" rx="12" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="4" />
                  <circle cx="72" cy="376" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" />
                  <text x="72" y="383" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">4</text>
                  <text x="98" y="384" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">{lang === 'es' ? 'EL FINAL' : 'FINALE'}</text>
                  <text x="62" y="416" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'El último reto' : 'The final challenge'}</text>
                  <text x="62" y="434" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14 }} fill="#1C2254">{lang === 'es' ? 'abre la salida' : 'opens the exit'}</text>
                </g>
                <rect x="176" y="222" width="200" height="104" rx="12" fill="#FFD84D" fillOpacity=".45" stroke="#2B44E0" strokeWidth="2.5" strokeDasharray="8 7" />
                <text x="276" y="268" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">
                  {lang === 'es' ? 'ZONA DE EQUIPO' : 'TEAM ZONE'}
                </text>
                <text x="276" y="292" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13 }} fill="#1C2254">
                  {lang === 'es' ? 'mesa para pensar juntos' : 'table to think together'}
                </text>
                <path d="M216 160 H322" stroke="#FF6B5B" strokeWidth="4" strokeDasharray="9 7" fill="none" />
                <path d="M314 152 L326 160 L314 168" fill="none" stroke="#FF6B5B" strokeWidth="4" />
                <path d="M418 206 V340" stroke="#FF6B5B" strokeWidth="4" strokeDasharray="9 7" fill="none" />
                <path d="M410 332 L418 344 L426 332" fill="none" stroke="#FF6B5B" strokeWidth="4" />
                <path d="M322 410 H226" stroke="#FF6B5B" strokeWidth="4" strokeDasharray="9 7" fill="none" />
                <path d="M234 402 L222 410 L234 418" fill="none" stroke="#FF6B5B" strokeWidth="4" />
                <rect x="60" y="463" width="90" height="10" fill="#F7F5EE" />
                <text x="105" y="492" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13, fontWeight: 700, letterSpacing: 2 }} fill="#2B44E0">
                  {lang === 'es' ? 'ENTRADA' : 'ENTRY'}
                </text>
                <rect x="519" y="370" width="10" height="70" fill="#F7F5EE" />
                <rect x="532" y="372" width="40" height="66" rx="4" fill="none" stroke="#2B44E0" strokeWidth="4" />
                <circle cx="564" cy="406" r="3.5" fill="#2B44E0" />
                <text x="562" y="362" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13, fontWeight: 700, letterSpacing: 2 }} fill="#2B44E0">
                  {lang === 'es' ? 'SALIDA' : 'EXIT'}
                </text>
                <rect x="548" y="96" width="132" height="200" rx="12" fill="none" stroke="#2B44E0" strokeWidth="2.5" strokeDasharray="6 6" />
                <text x="614" y="130" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">{lang === 'es' ? 'MESA' : 'DINNER'}</text>
                <text x="614" y="154" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 20 }} fill="#2B44E0">{lang === 'es' ? 'DE LA CENA' : 'TABLE'}</text>
                <rect x="572" y="176" width="84" height="52" rx="26" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="3" />
                <text x="614" y="268" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13 }} fill="#1C2254">
                  {lang === 'es' ? 'solo en los packs' : 'in packs only'}
                </text>
              </svg>
              <figcaption>{t.plan.cap1}</figcaption>
            </figure>

            <figure>
              <svg
                viewBox="0 0 700 500"
                role="img"
                aria-label={t.plan.cap2}
                style={{ display: 'block', width: '100%', height: 'auto', background: '#F7F5EE', borderRadius: 12 }}
              >
                <rect x="0" y="0" width="700" height="56" fill="#2B44E0" rx="12" />
                <rect x="0" y="40" width="700" height="16" fill="#2B44E0" />
                <text x="24" y="38" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 26, letterSpacing: 1 }} fill="#FFD84D">
                  {lang === 'es' ? 'ESTACIÓN 2 · LA PISTA' : 'STATION 2 · THE CLUE'}
                </text>
                <text x="676" y="36" textAnchor="end" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 13, fontWeight: 600, letterSpacing: 2 }} fill="#F7F5EE">
                  {lang === 'es' ? 'FICHA DE ESTACIÓN' : 'STATION SHEET'}
                </text>
                <rect x="40" y="90" width="340" height="370" rx="8" fill="#FFFFFF" stroke="#2B44E0" strokeWidth="5" />
                <rect x="56" y="104" width="160" height="34" rx="4" fill="#2B44E0" fillOpacity=".15" stroke="#2B44E0" strokeWidth="2.5" />
                <text x="136" y="126" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 12, fontWeight: 700, letterSpacing: 1.5 }} fill="#2B44E0">
                  {lang === 'es' ? 'ESTANTERÍA' : 'BOOKSHELF'}
                </text>
                <rect x="160" y="230" width="150" height="100" rx="8" fill="#FFD84D" fillOpacity=".5" stroke="#2B44E0" strokeWidth="3" />
                <text x="235" y="286" textAnchor="middle" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 12, fontWeight: 700, letterSpacing: 1.5 }} fill="#2B44E0">
                  {lang === 'es' ? 'MESA' : 'TABLE'}
                </text>
                <rect x="90" y="170" width="56" height="40" rx="4" fill="none" stroke="#2B44E0" strokeWidth="3" />
                <circle cx="76" cy="390" r="22" fill="none" stroke="#2B44E0" strokeWidth="3" />
                <rect x="250" y="390" width="96" height="44" rx="6" fill="none" stroke="#2B44E0" strokeWidth="3" strokeDasharray="5 5" />
                <circle cx="120" cy="190" r="17" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="120" y="197" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 19 }} fill="#2B44E0">1</text>
                <circle cx="250" cy="150" r="17" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="250" y="157" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 19 }} fill="#2B44E0">2</text>
                <circle cx="330" cy="300" r="17" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="330" y="307" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 19 }} fill="#2B44E0">3</text>
                <circle cx="150" cy="360" r="17" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="150" y="367" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 19 }} fill="#2B44E0">4</text>
                <circle cx="300" cy="410" r="17" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="300" y="417" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 19 }} fill="#2B44E0">5</text>
                <text x="420" y="112" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 22 }} fill="#2B44E0">
                  {lang === 'es' ? 'QUÉ HAY EN CADA PUNTO' : 'WHAT IS AT EACH POINT'}
                </text>
                <circle cx="436" cy="150" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="436" y="157" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 18 }} fill="#2B44E0">1</text>
                <text x="464" y="156" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 16 }} fill="#1C2254">{lang === 'es' ? 'Caja con candado de 3 cifras' : '3-digit locked box'}</text>
                <circle cx="436" cy="208" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="436" y="215" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 18 }} fill="#2B44E0">2</text>
                <text x="464" y="214" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 16 }} fill="#1C2254">{lang === 'es' ? 'Libro con la primera pista' : 'Book with the first clue'}</text>
                <circle cx="436" cy="266" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="436" y="273" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 18 }} fill="#2B44E0">3</text>
                <text x="464" y="272" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 16 }} fill="#1C2254">{lang === 'es' ? 'Mensaje en tinta invisible' : 'Invisible ink message'}</text>
                <circle cx="436" cy="324" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="436" y="331" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 18 }} fill="#2B44E0">4</text>
                <text x="464" y="330" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 16 }} fill="#1C2254">{lang === 'es' ? 'Mapa en piezas para montar' : 'Jigsaw map to assemble'}</text>
                <circle cx="436" cy="382" r="16" fill="#FFD84D" stroke="#2B44E0" strokeWidth="3" /><text x="436" y="389" textAnchor="middle" style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 18 }} fill="#2B44E0">5</text>
                <text x="464" y="388" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 16 }} fill="#1C2254">{lang === 'es' ? 'Reloj: de 30 a 60 minutos' : 'Timer: 30 to 60 minutes'}</text>
                <text x="420" y="452" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14, fontStyle: 'italic' }} fill="#5A5F7A">
                  {lang === 'es' ? 'Cada juego tiene sus propias fichas,' : 'Each game has its own sheets,'}
                </text>
                <text x="420" y="472" style={{ fontFamily: "'Space Grotesk',sans-serif", fontSize: 14, fontStyle: 'italic' }} fill="#5A5F7A">
                  {lang === 'es' ? 'pensadas para vuestra edad y grupo.' : 'designed for your age and group.'}
                </text>
              </svg>
              <figcaption>{t.plan.cap2}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 11. Galería */}
      <section style={{ paddingTop: 0 }}>
        <div className="kk-env">
          <span className="kk-eti">{t.gal.eti}</span>
          <h2 className="kk-a">{t.gal.h2}</h2>
          <div className="kk-gal">
            {KNOCK_FOTOS.galeria.map((f) => (
              <img
                key={f.src}
                src={f.src}
                alt={f.alt[lang]}
                width={f.width}
                height={f.height}
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        </div>
      </section>

      {/* 12. Preguntas frecuentes */}
      <section id="faq" style={{ paddingTop: 0 }}>
        <div className="kk-env">
          <span className="kk-eti">{t.faq.eti}</span>
          <h2 className="kk-a">{t.faq.h2}</h2>
          <div className="kk-faq">
            {KNOCK_FAQS.map((item, idx) => (
              <details key={item.q.es} open={idx === 0}>
                <summary>{item.q[lang]}</summary>
                <p>{item.a[lang]}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 13. Formulario sencillo */}
      <section id="contacto" style={{ paddingTop: 0 }}>
        <div className="kk-env">
          <span className="kk-eti">{t.form.eti}</span>
          <h2 className="kk-a">{t.form.h2}</h2>
          <p className="kk-sub">{t.form.sub}</p>

          <form className="kk-form-card" onSubmit={handleSubmit}>
            <div className="kk-form-grid">
              <div className="kk-field">
                <label htmlFor="kk-nombre">{t.form.nombre}</label>
                <input
                  id="kk-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder={t.form.nombrePh}
                />
              </div>

              <div className="kk-field">
                <label htmlFor="kk-tel">{t.form.telefono}</label>
                <input
                  id="kk-tel"
                  type="tel"
                  required
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder={t.form.telefonoPh}
                />
              </div>

              <div className="kk-field">
                <label htmlFor="kk-tipo">{t.form.tipo}</label>
                <select
                  id="kk-tipo"
                  value={tipoEvento}
                  onChange={(e) => setTipoEvento(e.target.value)}
                >
                  {t.form.tipos.map((op) => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
              </div>

              <div className="kk-field">
                <label htmlFor="kk-fecha">{t.form.fecha}</label>
                <input
                  id="kk-fecha"
                  type="date"
                  value={fechaAprox}
                  onChange={(e) => setFechaAprox(e.target.value)}
                />
              </div>

              <div className="kk-field full">
                <label htmlFor="kk-personas">{t.form.personas}</label>
                <input
                  id="kk-personas"
                  type="text"
                  value={personasEdades}
                  onChange={(e) => setPersonasEdades(e.target.value)}
                  placeholder={t.form.personasPh}
                />
              </div>

              <div className="kk-field full">
                <label htmlFor="kk-idea">{t.form.idea}</label>
                <textarea
                  id="kk-idea"
                  rows={3}
                  required
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder={t.form.ideaPh}
                />
              </div>
            </div>

            {estadoEnvio && (
              <div
                role="alert"
                style={{
                  marginTop: 18,
                  padding: '12px 16px',
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontWeight: 600,
                  background: estadoEnvio.tipo === 'ok' ? '#ECFDF5' : '#FEF2F2',
                  color: estadoEnvio.tipo === 'ok' ? '#065F46' : '#991B1B',
                  border: `2px solid ${estadoEnvio.tipo === 'ok' ? '#10B981' : '#EF4444'}`,
                }}
              >
                {estadoEnvio.tipo === 'ok' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                <span>{estadoEnvio.texto}</span>
              </div>
            )}

            <div style={{ marginTop: 22, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <button type="submit" className="kk-btn co" disabled={enviando}>
                <Send size={16} />
                <span>{enviando ? t.form.enviando : t.form.enviar}</span>
              </button>
              <a
                className="kk-btn li"
                href={construirUrlWhatsApp()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} />
                <span>{t.form.whatsappBtn}</span>
              </a>
            </div>
          </form>
        </div>
      </section>

      {/* 14. Cierre */}
      <section className="kk-final">
        <div className="kk-env">
          <img
            src="/images/knock-knock/logo-amarillo.svg"
            alt=""
            aria-hidden="true"
            width={150}
            height={210}
            style={{ margin: '0 auto 30px' }}
          />
          <h2 className="kk-a">{t.final.h2}</h2>
          <a className="kk-tel" href={KNOCK_KNOCK_CONFIG.telefonoHref}>
            {KNOCK_KNOCK_CONFIG.telefonoDisplay}
          </a>
          <p>{t.final.p1}</p>
          <p>{t.final.p2}</p>
        </div>
      </section>

      {/* 15. Footer */}
      <footer className="kk-footer">
        <div>
          <b>{t.footer.brand}</b> · {KNOCK_KNOCK_CONFIG.telefonoDisplay}
        </div>
        <div className="kk-footer-links">
          <a href={`${KNOCK_KNOCK_CONFIG.espacioUrl}/aviso-legal`}>{t.footer.legal}</a>
          <a href={`${KNOCK_KNOCK_CONFIG.espacioUrl}/privacidad`}>{t.footer.privacidad}</a>
          <a href={`${KNOCK_KNOCK_CONFIG.espacioUrl}/cookies`}>{t.footer.cookies}</a>
          <a href={KNOCK_KNOCK_CONFIG.espacioUrl}>{t.footer.nexus}</a>
          {KNOCK_KNOCK_CONFIG.instagramUrl && (
            <a href={KNOCK_KNOCK_CONFIG.instagramUrl} target="_blank" rel="noopener noreferrer">
              Instagram {KNOCK_KNOCK_CONFIG.instagramHandle}
            </a>
          )}
          {KNOCK_KNOCK_CONFIG.correoContacto && (
            <a href={`mailto:${KNOCK_KNOCK_CONFIG.correoContacto}`}>
              {KNOCK_KNOCK_CONFIG.correoContacto}
            </a>
          )}
        </div>
      </footer>

      {/* Botones flotantes siempre visibles (Llamar y WhatsApp) */}
      <div className="kk-float">
        <a
          className="kk-float-wa"
          href={KNOCK_KNOCK_CONFIG.whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.floating.whatsapp}
        >
          <MessageCircle size={18} />
          <span>{t.floating.whatsapp}</span>
        </a>
        <a
          className="kk-float-tel"
          href={KNOCK_KNOCK_CONFIG.telefonoHref}
          aria-label={`${t.floating.call} ${KNOCK_KNOCK_CONFIG.telefonoDisplay}`}
        >
          <Phone size={18} />
          <span>{t.floating.call}</span>
        </a>
      </div>
    </div>
  );
}
