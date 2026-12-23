// src/ComidasNavidadSection.tsx
import React, { useState, useMemo, useRef } from 'react';
import {
  Sparkles,
  Utensils,
  Wine,
  CakeSlice,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Users,
  CalendarDays,
  MessageCircle,
  Send,
  Info,
  Building2,
  Phone,
  Mail,
  User
} from 'lucide-react';
import { supabase } from './supabase';

export type MenuNavidadId = 'menu_29' | 'menu_32';

interface MenuNavidadDefinicion {
  id: MenuNavidadId;
  titulo: string;
  precio: number;
  subtitulo: string;
  destacado?: boolean;
  entrantes: string[];
  principales: string[];
  postre: string;
  bebida: string;
}

const MENUS_NAVIDAD: MenuNavidadDefinicion[] = [
  {
    id: 'menu_29',
    titulo: 'Menú Especial · 29,00 €',
    precio: 29,
    subtitulo: 'Precio por persona · Solo para comida (cena bajo consulta)',
    entrantes: [
      'Vaso individual de salmorejo',
      'Vaso individual de cóctel de langostinos',
      'Langostinos',
      'Croquetas de chorizo',
      'Jamón y queso'
    ],
    principales: ['Solomillo en salsa', 'Merluza a la marinera'],
    postre: 'Tiramisú',
    bebida: 'Jarra de 1/2 litro de cerveza, agua o refresco'
  },
  {
    id: 'menu_32',
    titulo: 'Menú Especial · 32,00 €',
    precio: 32,
    subtitulo: 'Precio por persona · Solo para comida (cena bajo consulta)',
    destacado: true,
    entrantes: [
      'Vaso individual de salmorejo',
      'Vaso individual de cóctel de gambas',
      'Jamón ibérico y queso',
      'Gambas',
      'Croquetas de chorizo con huevo'
    ],
    principales: ['Carrillada al vino tinto con patatas', 'Salmón con costra de naranja y boniato'],
    postre: 'Tiramisú',
    bebida: 'Jarra de 1/2 litro de cerveza, refresco o agua'
  }
];

const GALERIA_NAVIDAD = [
  {
    src: '/images/langostinos.jpg',
    alt: 'Plato de langostinos cocidos en Café Bar Nexus',
    titulo: 'Langostinos frescos',
    pie: 'Entrante clásico para compartir en mesa'
  },
  {
    src: '/images/coctel-langostinos.jpg',
    alt: 'Vaso individual de cóctel de langostinos',
    titulo: 'Cóctel de langostinos',
    pie: 'Presentación individual incluida en menú'
  },
  {
    src: '/images/migas-tapa-cerveza.jpg',
    alt: 'Tapa de migas caseras con cerveza bien fría',
    titulo: 'Tapas y cerveza fría',
    pie: 'Ambiente cercano de barra y salón'
  }
];

const WHATSAPP_NUMERO = '34624262059';
const WHATSAPP_DISPLAY = '624 26 20 59';

// Fecha límite de visibilidad de la campaña de Comidas de Navidad 2026 (zona Europe/Madrid).
// A partir del 2027-01-01 (inclusive) la sección y sus accesos se ocultan automáticamente.
const FECHA_FIN_NAVIDAD_MADRID = '2027-01-01';

export function esCampanaNavidadActiva(ahora: Date = new Date()): boolean {
  const fechaMadrid = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(ahora);
  return fechaMadrid < FECHA_FIN_NAVIDAD_MADRID;
}

function obtenerFechaMinima48hISO(): string {
  const minDate = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const y = minDate.getFullYear();
  const m = String(minDate.getMonth() + 1).padStart(2, '0');
  const d = String(minDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ComidasNavidadSection() {
  const campanaActiva = esCampanaNavidadActiva();
  const formRef = useRef<HTMLDivElement | null>(null);

  const fechaMinimaISO = useMemo(() => obtenerFechaMinima48hISO(), []);

  const [menuElegido, setMenuElegido] = useState<MenuNavidadId>('menu_29');
  const [fechaEvento, setFechaEvento] = useState<string>(fechaMinimaISO);
  const [horaEvento, setHoraEvento] = useState<string>('14:00');
  const [numPersonas, setNumPersonas] = useState<number>(10);
  const [nombreContacto, setNombreContacto] = useState<string>('');
  const [empresa, setEmpresa] = useState<string>('');
  const [telefono, setTelefono] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState<boolean>(false);

  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [envioExitoso, setEnvioExitoso] = useState<{
    fechaEvento: string;
    horaEvento: string;
    numPersonas: number;
    menuElegido: MenuNavidadId;
    nombreContacto: string;
    emailAviso?: string;
  } | null>(null);

  const cumple48Horas = useMemo(() => {
    if (!fechaEvento || !horaEvento) return false;
    const fechaHora = new Date(`${fechaEvento}T${horaEvento}:00`);
    if (Number.isNaN(fechaHora.getTime())) return false;
    return fechaHora.getTime() - Date.now() >= 48 * 60 * 60 * 1000;
  }, [fechaEvento, horaEvento]);

  const superaAforo = numPersonas > 50;

  const seleccionarMenuYScroll = (id: MenuNavidadId) => {
    setMenuElegido(id);
    setEnvioExitoso(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorForm(null);

    if (!fechaEvento || !horaEvento) {
      setErrorForm('Por favor, indica la fecha y la hora deseada.');
      return;
    }

    if (!cumple48Horas) {
      setErrorForm('Las reservas requieren al menos 48 horas de antelación.');
      return;
    }

    if (!numPersonas || numPersonas < 1) {
      setErrorForm('Indica un número válido de personas (mínimo 1).');
      return;
    }

    if (!nombreContacto.trim() || !telefono.trim() || !email.trim()) {
      setErrorForm('Por favor, completa nombre, teléfono y correo electrónico.');
      return;
    }

    const precioPorPersona = menuElegido === 'menu_32' ? 32 : 29;
    const requiereAmpliacionAforo = numPersonas > 50;

    setEnviando(true);
    try {
      const { data: insertData, error: insertError } = await supabase
        .from('reservas_navidad_empresa')
        .insert([
          {
            fecha_evento: fechaEvento,
            hora_evento: horaEvento,
            num_personas: numPersonas,
            menu_elegido: menuElegido,
            precio_por_persona: precioPorPersona,
            nombre_contacto: nombreContacto.trim(),
            empresa: empresa.trim(),
            telefono: telefono.trim(),
            email: email.trim(),
            observaciones: observaciones.trim(),
            requiere_ampliacion_aforo: requiereAmpliacionAforo,
            estado: 'Pendiente'
          }
        ])
        .select('id')
        .single();

      if (insertError) {
        throw new Error(insertError.message || 'No se pudo guardar la solicitud en Supabase.');
      }

      let emailAviso: string | undefined;
      try {
        const resEmail = await fetch('/api/send-navidad-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: insertData?.id,
            fechaEvento,
            horaEvento,
            numPersonas,
            menuElegido,
            nombreContacto: nombreContacto.trim(),
            empresa: empresa.trim(),
            telefono: telefono.trim(),
            email: email.trim(),
            observaciones: observaciones.trim(),
            requiereAmpliacionAforo
          })
        });

        if (!resEmail.ok) {
          emailAviso =
            'Tu solicitud quedó guardada en nuestro sistema, pero el aviso por correo automático no pudo enviarse en este momento. Puedes escribirnos también por WhatsApp para agilizarla.';
        }
      } catch {
        emailAviso =
          'Tu solicitud quedó guardada en nuestro sistema, pero el aviso por correo automático no pudo enviarse en este momento. Puedes escribirnos también por WhatsApp para agilizarla.';
      }

      setEnvioExitoso({
        fechaEvento,
        horaEvento,
        numPersonas,
        menuElegido,
        nombreContacto: nombreContacto.trim(),
        emailAviso
      });
    } catch (err: any) {
      setErrorForm(err?.message || 'Ocurrió un error al enviar la solicitud. Inténtalo de nuevo o escríbenos por WhatsApp.');
    } finally {
      setEnviando(false);
    }
  };

  const whatsappDirectUrl = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(
    'Hola Café Bar Nexus, me gustaría consultar disponibilidad para una Comida de Empresa / Navidad.'
  )}`;

  if (!campanaActiva) {
    return null;
  }

  return (
    <section
      id="comidas-navidad"
      className="relative scroll-mt-24 mt-4 overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-900/65 backdrop-blur-md px-4 pt-4 pb-6 sm:px-8 sm:pt-8 sm:pb-10 shadow-2xl shadow-black/30 ring-1 ring-inset ring-white/10"
    >
      <div className="relative z-10 space-y-8 min-w-0">
        {/* Cabecera principal con foto real de la mesa de Navidad */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-300/30 min-h-[250px] sm:min-h-[290px] flex items-end">
          <img
            src="/images/mesa-navidad.jpg"
            alt="Mesa preparada para comidas de empresa y Navidad en Café Bar Nexus"
            className="absolute inset-0 h-full w-full object-cover object-[50%_58%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/35 sm:bg-gradient-to-r sm:from-slate-950/88 sm:via-slate-900/65 sm:to-slate-950/35" />

          <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-slate-950/60 backdrop-blur-sm px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-200 mb-3">
                <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Especial Celebraciones · Café Bar Nexus</span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-black text-white tracking-tight leading-[1.15] py-0.5 uppercase drop-shadow-sm">
                Comidas de Empresa y{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400">
                  Navidad
                </span>
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-100 max-w-2xl leading-relaxed drop-shadow-sm">
                Dos menús especiales diseñados para grupos, empresas y celebraciones navideñas en Av. de Chinales 45, 14007 Córdoba.
              </p>
            </div>

            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-5 py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_8px_24px_rgba(16,185,129,0.35)] hover:brightness-105 hover:-translate-y-0.5 transition-all shrink-0 w-full sm:w-auto"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>WhatsApp directo · {WHATSAPP_DISPLAY}</span>
            </a>
          </div>
        </div>

        {/* Galería / carrusel compacto con fotos reales */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
              Nuestros platos y ambiente navideño
            </h3>
            <span className="text-[11px] text-slate-300 sm:hidden">Desliza para ver más →</span>
          </div>
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:pb-0">
            {GALERIA_NAVIDAD.map((foto) => (
              <figure
                key={foto.src}
                className="w-[74%] max-w-[280px] shrink-0 snap-center sm:w-auto sm:max-w-none sm:shrink rounded-2xl overflow-hidden border border-white/15 bg-slate-800/60 shadow-lg"
              >
                <div className="aspect-[4/5] w-full overflow-hidden bg-slate-800">
                  <img
                    src={foto.src}
                    alt={foto.alt}
                    loading="lazy"
                    className="h-full w-full object-cover object-center transition-transform duration-300 hover:scale-[1.03]"
                  />
                </div>
                <figcaption className="p-3 bg-slate-900/75 border-t border-white/10">
                  <div className="text-xs sm:text-sm font-bold text-white leading-snug">{foto.titulo}</div>
                  <div className="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-snug">{foto.pie}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>

        {/* Tarjetas de los dos menús */}
        <div className="grid gap-6 lg:grid-cols-2">
          {MENUS_NAVIDAD.map((menu) => {
            const seleccionado = menuElegido === menu.id;
            return (
              <div
                key={menu.id}
                className={`rounded-2xl border p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  menu.destacado
                    ? 'border-amber-400/55 bg-gradient-to-b from-[#1e1812]/90 to-[#131926]/95 shadow-xl shadow-amber-950/20'
                    : 'border-slate-700/70 bg-[#131926]/95 shadow-xl shadow-black/25'
                } ${seleccionado ? 'ring-2 ring-amber-400/70' : ''}`}
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                        {menu.destacado ? 'Selección Ibérico & Salmón' : 'Clásico de Empresa'}
                      </span>
                      <h3 className="font-display text-2xl font-black text-white mt-0.5">{menu.titulo}</h3>
                      <p className="text-xs text-slate-400 mt-1">{menu.subtitulo}</p>
                    </div>
                    <div className="rounded-2xl bg-amber-400 text-slate-950 px-4 py-2 text-center shrink-0 shadow-lg shadow-amber-500/20">
                      <div className="font-display text-2xl font-black leading-none">{menu.precio} €</div>
                      <div className="text-[10px] font-bold uppercase tracking-wider mt-0.5">/ persona</div>
                    </div>
                  </div>

                  {/* Entrantes */}
                  <div>
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300 mb-2">
                      <Utensils className="h-3.5 w-3.5" />
                      <span>Entrantes</span>
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-200">
                      {menu.entrantes.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className="text-amber-400 mt-0.5">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Plato principal */}
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300 mb-1.5">
                      Plato principal a elegir
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {menu.principales[0]}{' '}
                      <span className="text-amber-400 font-bold mx-1">o</span>{' '}
                      {menu.principales[1]}
                    </p>
                  </div>

                  {/* Postre y Bebida */}
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300 mb-1">
                        <CakeSlice className="h-3.5 w-3.5" />
                        <span>Postre</span>
                      </div>
                      <p className="text-slate-100 font-medium">{menu.postre}</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300 mb-1">
                        <Wine className="h-3.5 w-3.5" />
                        <span>Bebida incluida</span>
                      </div>
                      <p className="text-slate-100 font-medium">{menu.bebida}</p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => seleccionarMenuYScroll(menu.id)}
                  className={`mt-6 w-full rounded-xl py-3 px-4 text-xs sm:text-sm font-black uppercase tracking-wider transition-all cursor-pointer ${
                    seleccionado
                      ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/25'
                      : 'bg-white/10 text-white hover:bg-amber-400 hover:text-slate-950 border border-white/15'
                  }`}
                >
                  {seleccionado ? `✓ ${menu.titulo} seleccionado` : `Solicitar ${menu.titulo}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Bloque claro de Condiciones */}
        <div className="rounded-2xl border border-amber-400/30 bg-[#101622]/90 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300 mb-3">
            <Info className="h-4 w-4 shrink-0" />
            <span>Condiciones de las Comidas de Empresa y Navidad</span>
          </div>
          <ul className="grid gap-2.5 sm:grid-cols-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
        <li className="flex items-start gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>Últimas fechas: 28–31 de diciembre</span>
        </li>
            <li className="flex items-start gap-2">
              <Users className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Sin mínimo de personas; ocupación total del salón de <strong>50 personas</strong> (se puede ampliar si es necesario previa consulta de disponibilidad).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                El precio indicado es <strong>por persona</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Utensils className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Los menús son <strong>solo para comida</strong> (si desean <strong>cena</strong>, se puede consultar).
              </span>
            </li>
            <li className="flex items-start gap-2 sm:col-span-2">
              <Clock className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />
              <span>
                Reserva disponible con <strong>48 horas de antelación</strong>.
              </span>
            </li>
          </ul>
        </div>

        {/* Formulario de Solicitud */}
        <div
          ref={formRef}
          className="rounded-2xl border border-slate-700/70 bg-[#0d121c]/95 p-6 sm:p-8 shadow-inner"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-black text-white">
                Solicitar Reserva de Menú
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Envía tu solicitud y nos pondremos en contacto contigo lo antes posible.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
              <Clock className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Mínimo 48h de antelación</span>
            </div>
          </div>

          {/* Aviso explícito antes de enviar */}
          <div className="mb-6 rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>Importante:</strong> El envío de este formulario registra tu solicitud, pero{' '}
              <strong>la reserva queda pendiente hasta que se confirme por WhatsApp o teléfono</strong>{' '}
              ({WHATSAPP_DISPLAY}).
            </div>
          </div>

          {envioExitoso ? (
            <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/30 p-6 sm:p-7 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-lg font-black text-white">
                    ¡Solicitud enviada correctamente, {envioExitoso.nombreContacto}!
                  </h4>
                  <p className="text-sm text-slate-200 mt-1">
                    Hemos recibido tu petición para el <strong>{envioExitoso.fechaEvento}</strong> a las{' '}
                    <strong>{envioExitoso.horaEvento}</strong> ({envioExitoso.numPersonas} personas ·{' '}
                    {envioExitoso.menuElegido === 'menu_32' ? 'Menú 32 €' : 'Menú 29 €'}).
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-4 text-xs sm:text-sm text-amber-100 font-medium">
                ⏳ <strong>Recuerda: la reserva queda pendiente hasta que se confirme por WhatsApp o teléfono</strong>{' '}
                por parte del equipo de Café Bar Nexus.
              </div>

              {envioExitoso.emailAviso && (
                <div className="rounded-xl border border-slate-600 bg-slate-900/80 p-3 text-xs text-slate-300">
                  {envioExitoso.emailAviso}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href={`https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(
                    `Hola Café Bar Nexus, acabo de enviar una solicitud para ${envioExitoso.numPersonas} personas el ${envioExitoso.fechaEvento} a las ${envioExitoso.horaEvento} (${
                      envioExitoso.menuElegido === 'menu_32' ? 'Menú 32 €' : 'Menú 29 €'
                    }) a nombre de ${envioExitoso.nombreContacto}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-black uppercase tracking-wider text-slate-950 hover:brightness-105 transition-all"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Confirmar o consultar por WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => setEnvioExitoso(null)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-slate-200 hover:bg-white/10 cursor-pointer transition-colors"
                >
                  Enviar otra solicitud
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Menú elegido */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Menú elegido *
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  {MENUS_NAVIDAD.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMenuElegido(m.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer flex items-center justify-between ${
                        menuElegido === m.id
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span className="font-bold text-sm">{m.titulo}</span>
                      <span className="text-xs font-black text-amber-300">{m.precio} € / pers.</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Fecha, Hora, Personas */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-amber-400" />
                      Fecha *
                    </span>
                  </label>
                  <input
                    type="date"
                    required
                    min={fechaMinimaISO}
                    value={fechaEvento}
                    onChange={(e) => setFechaEvento(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      Hora *
                    </span>
                  </label>
                  <input
                    type="time"
                    required
                    value={horaEvento}
                    onChange={(e) => setHoraEvento(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-amber-400" />
                      Nº de personas *
                    </span>
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={250}
                    value={numPersonas}
                    onChange={(e) => setNumPersonas(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Aviso 48h si no cumple */}
              {fechaEvento && horaEvento && !cumple48Horas && (
                <div className="rounded-xl border border-red-500/50 bg-red-950/40 p-3.5 text-xs sm:text-sm text-red-200 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <span>
                    La fecha y hora elegidas deben tener al menos <strong>48 horas de antelación</strong>.
                  </span>
                </div>
              )}

              {/* Aviso > 50 personas */}
              {superaAforo && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3.5 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Has indicado <strong>{numPersonas} personas</strong>. La ocupación estándar del salón es de{' '}
                    <strong>50 plazas</strong>; se puede ampliar si es necesario{' '}
                    <strong>previa consulta de disponibilidad</strong>.
                  </span>
                </div>
              )}

              {/* Nombre, Empresa, Teléfono, Email */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-amber-400" />
                      Nombre y apellidos *
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Laura Gómez"
                    value={nombreContacto}
                    onChange={(e) => setNombreContacto(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-amber-400" />
                      Empresa / Grupo
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre de la empresa o grupo"
                    value={empresa}
                    onChange={(e) => setEmpresa(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-amber-400" />
                      Teléfono *
                    </span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej. 600 123 456"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-amber-400" />
                      Correo electrónico *
                    </span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="tu@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Observaciones */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Observaciones
                </label>
                <textarea
                  rows={3}
                  placeholder="Alergias o intolerancias, selección aproximada de principales, si deseáis consultar opción de cena, ampliación de aforo, etc."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {errorForm && (
                <div className="rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-xs sm:text-sm text-red-200">
                  {errorForm}
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={aceptaPrivacidad}
                  onChange={(e) => setAceptaPrivacidad(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/25 bg-slate-900 text-amber-400 focus:ring-amber-400 cursor-pointer"
                />
                <span>
                  Acepto la{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      window.dispatchEvent(new CustomEvent('abrir-politica-privacidad'));
                    }}
                    className="underline text-amber-300 hover:text-amber-200 cursor-pointer bg-transparent border-0 p-0 font-semibold"
                  >
                    Política de Privacidad
                  </button>{' '}
                  y que mis datos se usen para gestionar mi solicitud de reserva *
                </span>
              </label>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                <button
                  type="submit"
                  disabled={enviando || !cumple48Horas || !aceptaPrivacidad}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-7 py-3.5 text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.3)] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>{enviando ? 'Enviando solicitud...' : 'Enviar solicitud de reserva'}</span>
                </button>

                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>¿Prefieres escribir? WhatsApp {WHATSAPP_DISPLAY}</span>
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
