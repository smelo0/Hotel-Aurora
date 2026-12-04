import React, { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../api/client';
import { Lock, Loader2, LogOut, Eye, EyeOff } from 'lucide-react';
import logoImg from '../assets/logo.jpeg';

const IDLE_LIMIT_MS = 150_000; // 2 minutos 30 segundos (igual que assets/js/inactividad.js)
const LAST_ACTIVITY_KEY = 'aurora_last_activity';

export const InactivityLockModal: React.FC = () => {
  const { usuario, estaAutenticado, logout } = useAuth();
  const [bloqueado, setBloqueado] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);

  const checkShouldLock = () => {
    if (!estaAutenticado) return false;
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!raw) {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      return false;
    }
    const last = Number(raw);
    if (!Number.isFinite(last)) return false;
    return Date.now() - last >= IDLE_LIMIT_MS;
  };

  useEffect(() => {
    if (!estaAutenticado) {
      setBloqueado(false);
      return;
    }

    // Al abrir la app, verificar si ya pasó el tiempo de inactividad
    if (checkShouldLock()) {
      setBloqueado(true);
    }

    let timerId: number | null = null;
    const resetTimer = () => {
      if (bloqueado) return;
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setBloqueado(true);
      }, IDLE_LIMIT_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (checkShouldLock()) {
          setBloqueado(true);
        } else {
          resetTimer();
        }
      }
    };

    const events = ['touchstart', 'click', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    // Chequeo periódico cada 5s por si el dispositivo se suspendió
    const watchdog = window.setInterval(() => {
      if (checkShouldLock()) {
        setBloqueado(true);
      }
    }, 5000);

    resetTimer();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibility);
      if (timerId !== null) window.clearTimeout(timerId);
      window.clearInterval(watchdog);
    };
  }, [estaAutenticado, bloqueado]);

  if (!estaAutenticado || !bloqueado) {
    return null;
  }

  const handleDesbloquear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Ingresa tu contraseña para continuar.');
      return;
    }
    setError(null);
    setVerificando(true);
    try {
      await apiFetch('/auth_verificar_clave.php', {
        method: 'POST',
        body: JSON.stringify({ psw_usu: password }),
      });
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
      setPassword('');
      setBloqueado(false);
    } catch (err: any) {
      setError(err.message || 'Contraseña incorrecta.');
    } finally {
      setVerificando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-[#091420]/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-[360px] bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 flex flex-col items-center gap-4 text-center">
        <img
          src={logoImg}
          alt="Hotel Aurora"
          className="w-16 h-16 rounded-full object-cover border-2 border-[#0F4646] shadow-sm"
        />

        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider mb-1">
            <Lock className="w-3 h-3" /> Sesión protegida
          </span>
          <h3 className="font-headline text-xl font-bold text-[#001D33]">¿Sigues ahí?</h3>
          <p className="text-xs text-[#404848] mt-1">
            Por tu seguridad, confirma la contraseña de <strong>{usuario?.nom_usu}</strong> para continuar.
          </p>
        </div>

        <form onSubmit={handleDesbloquear} className="w-full flex flex-col gap-3 text-left">
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 text-[#707978] absolute left-3" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Confirma tu contraseña"
              autoFocus
              className="w-full h-11 pl-10 pr-10 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 text-[#707978]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <p className="text-xs text-red-600 font-semibold text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={verificando}
            className="w-full h-11 rounded-xl bg-[#0F4646] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            {verificando ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Desbloquear sesión</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setBloqueado(false);
              logout();
            }}
            className="w-full h-10 rounded-xl bg-slate-100 text-slate-600 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión / Cambiar cuenta</span>
          </button>
        </form>
      </div>
    </div>
  );
};
