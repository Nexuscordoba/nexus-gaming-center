import { Coffee, Home, UtensilsCrossed } from 'lucide-react';

interface NotFoundViewProps {
  onNavigate: (path: '/' | '/menu-del-dia' | '/guisos') => void;
}

export default function NotFoundView({ onNavigate }: NotFoundViewProps) {
  return (
    <main className="flex-grow flex items-center justify-center px-5 py-20">
      <div className="max-w-lg w-full rounded-3xl border border-slate-700/60 bg-[#121824]/95 p-8 sm:p-10 text-center shadow-2xl space-y-6">
        <div className="inline-flex items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-1.5 text-xs font-black uppercase tracking-widest text-amber-300">
          Error 404
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-black text-white">
          Página no encontrada
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          La dirección que buscas no existe o ha cambiado. Puedes volver al inicio de Café Bar Nexus o ir directamente a nuestra carta y guisos caseros.
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 text-xs font-bold text-white transition-colors"
          >
            <Home className="h-4 w-4 text-cyan-400" />
            <span>Inicio</span>
          </a>
          <a
            href="/menu-del-dia"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/menu-del-dia');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-xs font-black text-slate-950 hover:brightness-105 transition-all"
          >
            <Coffee className="h-4 w-4" />
            <span>Menú del día</span>
          </a>
          <a
            href="/guisos"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/guisos');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-5 py-3 text-xs font-bold text-amber-200 transition-colors"
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Guisos de la Casa</span>
          </a>
        </div>
      </div>
    </main>
  );
}
