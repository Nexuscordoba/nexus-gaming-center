import { ArrowLeft, Cookie, FileText, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

export type LegalPageKind = 'aviso-legal' | 'privacidad' | 'cookies';

interface LegalViewProps {
  tipo: LegalPageKind;
  onNavigate: (path: '/' | '/menu-del-dia' | '/guisos' | '/aviso-legal' | '/privacidad' | '/cookies') => void;
}

export default function LegalView({ tipo, onNavigate }: LegalViewProps) {
  const titulos: Record<LegalPageKind, { titulo: string; subtitulo: string }> = {
    'aviso-legal': {
      titulo: 'Aviso Legal',
      subtitulo: 'Información general en cumplimiento de la Ley 34/2002 (LSSI-CE)',
    },
    privacidad: {
      titulo: 'Política de Privacidad',
      subtitulo: 'Información sobre protección de datos conforme al RGPD (UE 2016/679) y LOPDGDD',
    },
    cookies: {
      titulo: 'Política de Cookies',
      subtitulo: 'Uso de cookies y almacenamiento local en nexusgamingcenter.es',
    },
  };

  const info = titulos[tipo];

  return (
    <main className="flex-grow max-w-4xl mx-auto w-full px-5 py-12 sm:py-16 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al inicio</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href="/aviso-legal"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/aviso-legal');
            }}
            className={`px-3 py-1.5 rounded-lg border transition-colors ${
              tipo === 'aviso-legal'
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 font-bold'
                : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            Aviso Legal
          </a>
          <a
            href="/privacidad"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/privacidad');
            }}
            className={`px-3 py-1.5 rounded-lg border transition-colors ${
              tipo === 'privacidad'
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 font-bold'
                : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            Privacidad
          </a>
          <a
            href="/cookies"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/cookies');
            }}
            className={`px-3 py-1.5 rounded-lg border transition-colors ${
              tipo === 'cookies'
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 font-bold'
                : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
            }`}
          >
            Cookies
          </a>
        </div>
      </div>

      <article className="rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-6 sm:p-10 shadow-xl shadow-black/30 space-y-6 text-sm text-slate-300 leading-relaxed">
        <header className="flex items-start gap-3 border-b border-white/10 pb-5">
          <div className="h-11 w-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
            {tipo === 'cookies' ? (
              <Cookie className="h-5 w-5" />
            ) : tipo === 'aviso-legal' ? (
              <FileText className="h-5 w-5" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white">{info.titulo}</h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">{info.subtitulo}</p>
          </div>
        </header>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-amber-300">
            Datos del titular
          </h2>
          <p>
            <strong className="text-white">Nexus Córdoba SL</strong> · NIF: <strong className="text-white">B93887990</strong>
          </p>
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-cyan-400 shrink-0" />
            <span>Av. de Chinales 45 (Polígono Chinales), 14007 Córdoba, España</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="inline-flex items-center gap-2">
              <Mail className="h-4 w-4 text-cyan-400 shrink-0" />
              <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline">
                cafeterianexus26@gmail.com
              </a>
            </span>
            <span className="inline-flex items-center gap-2">
              <Phone className="h-4 w-4 text-emerald-400 shrink-0" />
              <a href="tel:624262059" className="hover:text-white">
                624 26 20 59
              </a>
            </span>
          </p>
          {/* TODO: Completar datos de inscripción en el Registro Mercantil de Córdoba (Tomo, Libro, Folio, Hoja) cuando se disponga del asiento oficial. */}
          <p className="text-xs text-amber-300/90">
            TODO: Datos de inscripción en el Registro Mercantil pendientes de confirmación oficial.
          </p>
        </section>

        {tipo === 'aviso-legal' && (
          <div className="space-y-4">
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">1. Objeto y ámbito</h2>
              <p>
                El presente Aviso Legal regula el acceso y uso del sitio web <strong className="text-white">https://www.nexusgamingcenter.es</strong>, titularidad de <strong className="text-white">Nexus Córdoba SL</strong> (Café Bar Nexus).
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">2. Propiedad intelectual e industrial</h2>
              <p>
                Todos los contenidos, textos, fotografías, logotipos, diseños y código fuente del sitio web son propiedad de Nexus Córdoba SL o se utilizan con autorización legítima, quedando prohibida su reproducción o distribución sin consentimiento previo.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">3. Condiciones de uso y enlaces</h2>
              <p>
                El usuario se compromete a hacer un uso adecuado de los servicios de reserva, preventa de guisos e inscripción a eventos. Nexus Córdoba SL no se responsabiliza del contenido de sitios externos enlazados desde este portal.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">4. Legislación aplicable</h2>
              <p>
                El presente aviso se rige por la legislación española, sometiéndose las partes a los juzgados y tribunales de Córdoba salvo fuero imperativo aplicable a consumidores.
              </p>
            </section>
          </div>
        )}

        {tipo === 'privacidad' && (
          <div className="space-y-4">
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">1. Finalidad del tratamiento</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li><strong className="text-white">Guisos de la Casa:</strong> gestión de reservas, preventas, avisos y recogida o mesa.</li>
                <li><strong className="text-white">Eventos y Comidas de Empresa:</strong> tramitación de inscripciones, aforo y reservas de grupo.</li>
                <li><strong className="text-white">Tarjetas de Fidelidad:</strong> gestión de sellos de menú del día y ventajas asociadas.</li>
                <li><strong className="text-white">Comunicaciones comerciales:</strong> envío de novedades, menús o avisos promocionales únicamente cuando el usuario haya otorgado su consentimiento expreso.</li>
              </ul>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">2. Base jurídica y conservación</h2>
              <p>
                La base legal es la ejecución del servicio solicitado o el consentimiento expreso del interesado. Los datos se conservarán durante el tiempo necesario para gestionar la solicitud y cumplir las obligaciones legales aplicables.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">3. Derechos del interesado</h2>
              <p>
                Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a{' '}
                <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline">
                  cafeterianexus26@gmail.com
                </a>{' '}
                o acudiendo a Av. de Chinales 45, 14007 Córdoba.
              </p>
              {/* TODO: Revisar esta Política de Privacidad con la asesoría jurídica/protección de datos de Nexus Córdoba SL antes de campañas comerciales. */}
              <p className="text-xs text-amber-300/90 pt-1">
                TODO: Revisión pendiente con asesoría jurídica de los textos de privacidad y consentimiento comercial.
              </p>
            </section>
          </div>
        )}

        {tipo === 'cookies' && (
          <div className="space-y-4">
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">1. Qué son las cookies</h2>
              <p>
                Las cookies y tecnologías de almacenamiento local permiten que el sitio web funcione correctamente, recuerde preferencias técnicas y mantenga la seguridad de las sesiones.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">2. Auditoría de cookies y almacenamiento en esta web</h2>
              <p>
                Esta web <strong className="text-white">no utiliza cookies analíticas, publicitarias ni de seguimiento</strong>. Únicamente se emplea almacenamiento técnico esencial en el navegador:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong className="text-white">Almacenamiento técnico / sesión (localStorage y sessionStorage):</strong> necesario para la sesión autenticada de administración/personal (Supabase Auth), cola offline de TPV y preferencias operativas internas. Está exento de consentimiento conforme al art. 22.2 LSSI-CE.
                </li>
                <li>
                  <strong className="text-white">Servicios externos incrustados:</strong> el mapa interactivo de Google Maps en la sección de ubicación puede establecer cookies técnicas propias del proveedor al mostrarse.
                </li>
              </ul>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-cyan-300">3. Cómo desactivarlas</h2>
              <p>
                Puedes configurar o bloquear las cookies en cualquier momento desde los ajustes de tu navegador (Chrome, Firefox, Safari o Edge).
              </p>
            </section>
          </div>
        )}
      </article>
    </main>
  );
}
