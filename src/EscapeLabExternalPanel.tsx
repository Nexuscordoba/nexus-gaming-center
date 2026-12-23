import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, KeyRound, Lock, LogOut, Mail } from 'lucide-react';
import { supabase } from './supabase';
import EscapeLabBackofficePanel from './EscapeLabBackofficePanel';

const esRolEscapeLabAutorizado = (role: unknown): boolean =>
  role === 'escape_lab' || role === 'admin';

export default function EscapeLabExternalPanel() {
  const [autenticado, setAutenticado] = useState(false);
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [validando, setValidando] = useState(false);
  const [errorLogin, setErrorLogin] = useState('');

  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'error' | 'info' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notificar = (texto: string, tipo: 'ok' | 'error' | 'info' = 'info') => {
    setToast({ texto, tipo });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    let mounted = true;
    const comprobarSesionGuardada = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        const role = data.session?.user?.app_metadata?.role;
        setAutenticado(esRolEscapeLabAutorizado(role));
      } catch {
        if (mounted) setAutenticado(false);
      } finally {
        if (mounted) setVerificandoSesion(false);
      }
    };
    void comprobarSesionGuardada();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const role = session?.user?.app_metadata?.role;
      setAutenticado(esRolEscapeLabAutorizado(role));
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) {
      setErrorLogin('Introduce tu correo y contraseña de acceso de Escape Lab.');
      return;
    }

    setValidando(true);
    setErrorLogin('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput
      });

      if (error) {
        throw error;
      }

      const role = data.user?.app_metadata?.role;
      if (esRolEscapeLabAutorizado(role)) {
        setAutenticado(true);
        setPasswordInput('');
      } else {
        await supabase.auth.signOut();
        setErrorLogin('Tu cuenta no tiene permisos para acceder a Escape Lab.');
      }
    } catch (err: any) {
      setErrorLogin(err?.message || 'No se pudo iniciar sesión en Escape Lab.');
    } finally {
      setValidando(false);
    }
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    setAutenticado(false);
    setPasswordInput('');
  };

  if (verificandoSesion) {
    return (
      <div className="min-h-screen bg-[#141214] text-slate-300 flex items-center justify-center p-6">
        <div className="text-xs font-bold uppercase tracking-widest text-[#facc15] animate-pulse">
          Verificando acceso ESCAPE LAB...
        </div>
      </div>
    );
  }

  if (!autenticado) {
    return (
      <div className="min-h-screen bg-[#141214] text-white flex flex-col justify-between">
        <div className="h-2.5 w-full bg-[#facc15]" />

        <div className="flex-1 flex items-center justify-center px-4 py-12 relative overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[280px] bg-[#e11d2b]/20 blur-[130px] pointer-events-none rounded-full" />

          <div className="w-full max-w-md bg-[#1c191b] border border-white/15 rounded-3xl p-7 sm:p-9 shadow-2xl relative z-10">
            <div className="text-center mb-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#e11d2b] text-white text-[11px] font-black uppercase tracking-widest mb-4">
                <Lock className="h-3.5 w-3.5" />
                Acceso Personal Externo
              </div>

              <h1 className="text-4xl font-black uppercase tracking-tight leading-none">
                <span className="text-white">ESCAPE</span>{' '}
                <span className="text-[#e11d2b]">LAB</span>
              </h1>
              <p className="mt-2 text-xs font-bold uppercase tracking-wider text-[#facc15]">
                Panel de Gestión de Reservas y Monitores
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#facc15] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoFocus
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="escapelab@nexusgamingcenter.es"
                    className="w-full rounded-xl border border-white/15 bg-[#141214] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-[#facc15] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Introduce tu contraseña"
                    className="w-full rounded-xl border border-white/15 bg-[#141214] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#facc15] focus:outline-none"
                  />
                </div>
              </div>

              {errorLogin && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                  <span>{errorLogin}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={validando}
                className="w-full py-3.5 rounded-xl bg-[#e11d2b] hover:bg-red-500 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-red-600/25 transition-all cursor-pointer disabled:opacity-50"
              >
                {validando ? 'Comprobando...' : 'Entrar al Panel Escape Lab'}
              </button>
            </form>
          </div>
        </div>

        <footer className="border-t border-white/10 bg-[#0e0c0e] text-slate-500 text-xs py-4 text-center">
          ESCAPE LAB · Panel exclusivo para coordinación y monitores
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0d14] text-slate-100 flex flex-col">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl border shadow-2xl text-xs font-bold flex items-center gap-2 ${
            toast.tipo === 'ok'
              ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
              : toast.tipo === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-slate-900/95 border-slate-700 text-slate-200'
          }`}
        >
          <span>{toast.tipo === 'ok' ? '✅' : toast.tipo === 'error' ? '⚠️' : 'ℹ️'}</span>
          <span>{toast.texto}</span>
        </div>
      )}

      <header className="border-b border-white/10 bg-[#141214]/95 backdrop-blur px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e11d2b] text-[#facc15] shadow">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <div className="font-black text-white tracking-wider text-sm sm:text-base uppercase leading-none">
              ESCAPE <span className="text-[#e11d2b]">LAB</span>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#facc15] mt-0.5">
              Panel Externo de Reservas y Monitores
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={cerrarSesion}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-[#e11d2b] hover:border-[#e11d2b] px-3.5 py-2 text-xs font-bold text-slate-200 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <EscapeLabBackofficePanel modoExterno notificar={notificar} />
      </main>
    </div>
  );
}
