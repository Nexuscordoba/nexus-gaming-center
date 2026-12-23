// src/PrivacidadModal.tsx
import { useEffect } from 'react';
import { X, ShieldCheck, Mail, MapPin, Phone } from 'lucide-react';

interface PrivacidadModalProps {
  abierto: boolean;
  onCerrar: () => void;
}

export default function PrivacidadModal({ abierto, onCerrar }: PrivacidadModalProps) {
  useEffect(() => {
    if (!abierto) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-privacidad-legal"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0c0f18] p-6 sm:p-8 shadow-2xl text-slate-300 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="titulo-privacidad-legal" className="font-display text-lg sm:text-xl font-black text-white">
                Política de Privacidad y Aviso Legal
              </h2>
              <p className="text-xs text-slate-400">
                Información conforme al RGPD (UE 2016/679), LOPDGDD y LSSI-CE
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar política de privacidad"
            className="rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-slate-300 hover:text-white cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs sm:text-sm leading-relaxed">
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
              1. Titular del sitio web y Responsable del tratamiento
            </h3>
            <p>
              <strong className="text-white">NEXUS CORDOBA SL</strong> · NIF: <strong className="text-white">B93887990</strong>
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span>Av. de Chinales 45, 14007 Córdoba, España</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline">
                  cafeterianexus26@gmail.com
                </a>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>624 26 20 59</span>
              </span>
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
              2. Finalidad del tratamiento de los datos
            </h3>
            <p>
              Los datos personales facilitados en los formularios de la web se tratan exclusivamente para gestionar el servicio solicitado por el usuario:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong className="text-white">Guisos de la Casa:</strong> gestión de reservas y preventas, avisos de confirmación del plato y coordinación de recogida o mesa.
              </li>
              <li>
                <strong className="text-white">Comidas de Empresa y Navidad:</strong> gestión de solicitudes de disponibilidad, presupuesto y organización de reservas de grupo.
              </li>
              <li>
                <strong className="text-white">Eventos y Torneos:</strong> gestión de inscripciones, control de aforo y comunicaciones operativas del evento.
              </li>
              <li>
                <strong className="text-white">Reservas de Mesa y Menú del Día:</strong> gestión de mesa, horario y preselección de platos.
              </li>
              <li>
                <strong className="text-white">Envío de ofertas y comunicaciones comerciales (Dossier de Empresas):</strong> gestión de contactos recibidos a través de la hoja de contacto del dossier de empresas para el envío de ofertas, menús corporativos, promociones y propuestas de eventos para empresas.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
              3. Imágenes y vídeos en eventos
            </h3>
            <p>
              Durante los eventos se pueden tomar imágenes para difundirlas en nuestras redes. Si no deseas aparecer, avísanos al llegar o pide su retirada en{' '}
              <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline font-semibold">
                cafeterianexus26@gmail.com
              </a>
              .
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
              4. Base jurídica y conservación
            </h3>
            <p>
              La base legal es el consentimiento expreso del interesado al marcar la casilla de aceptación y enviar el formulario (o al facilitar sus datos en la hoja de contacto del dossier de empresas para recibir ofertas y comunicaciones comerciales), así como la ejecución de la reserva o solicitud realizada. Los datos se conservarán durante el tiempo necesario para atender la solicitud o evento, mientras no revoques tu consentimiento comercial y durante los plazos exigidos por la normativa fiscal y administrativa aplicable. Puedes retirar tu consentimiento y solicitar la baja de ofertas o comunicaciones comerciales en cualquier momento escribiendo a{' '}
              <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline font-semibold">
                cafeterianexus26@gmail.com
              </a>{' '}
              (asunto «Baja comunicaciones comerciales») o por WhatsApp al <strong className="text-white">624 26 20 59</strong>.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
              5. Destinatarios y encargados del tratamiento
            </h3>
            <p>
              No se cederán datos personales a terceros salvo obligación legal. Para la prestación técnica del servicio se utilizan proveedores que actúan como encargados del tratamiento bajo sus correspondientes garantías de seguridad y confidencialidad (alojamiento y base de datos en <strong className="text-white">Supabase</strong> y servicio de envío de correos transaccionales de confirmación).
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300">
              6. Derechos de las personas interesadas
            </h3>
            <p>
              Puedes ejercer en cualquier momento tus derechos de <strong className="text-white">acceso, rectificación, supresión (borrado), oposición, limitación del tratamiento y portabilidad</strong> enviando una solicitud a{' '}
              <a href="mailto:cafeterianexus26@gmail.com" className="text-cyan-300 hover:underline font-semibold">
                cafeterianexus26@gmail.com
              </a>
              , por WhatsApp al <strong className="text-white">624 26 20 59</strong> o presencialmente en <strong className="text-white">Av. de Chinales 45, 14007 Córdoba</strong>, indicando el derecho que deseas ejercer. Asimismo, tienes derecho a presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD).
            </p>
          </section>
        </div>

        <div className="pt-3 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2.5 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
