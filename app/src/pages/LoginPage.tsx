import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../api/client';
import type { LoginResponse } from '../api/types';
import { ThemeToggle } from '../components/ThemeToggle';
import { 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  ShieldAlert, 
  Sparkles, 
  User, 
  Phone, 
  Loader2,
  X
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [tab, setTab] = useState<'login' | 'registro'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Formulario Login
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');

  // Formulario Registro
  const [regNombre, setRegNombre] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regTel, setRegTel] = useState('');
  const [regPass, setRegPass] = useState('');

  // Modal Google
  const [mostrarGoogleModal, setMostrarGoogleModal] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [loadingGoogle, setLoadingGoogle] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  // Enviar Login tradicional
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPass) {
      setServerError('Por favor ingresa tu correo y contraseña.');
      return;
    }

    setServerError(null);
    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>('/auth_login.php', {
        method: 'POST',
        body: JSON.stringify({
          corr_usu: loginEmail,
          psw_usu: loginPass,
        }),
      });

      login(res.token, res.usuario);

      if (res.usuario.cod_rol_usu === 1) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/cliente/reservar', { replace: true });
      }
    } catch (err: any) {
      setServerError(err.message || 'Error al iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  // Enviar Registro Cliente
  const handleRegistroSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNombre || !regEmail || !regPass) {
      setServerError('Por favor completa nombre, correo y contraseña.');
      return;
    }
    if (regPass.length < 6) {
      setServerError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setServerError(null);
    setLoading(true);
    try {
      const res = await apiFetch<any>('/auth_registro.php', {
        method: 'POST',
        body: JSON.stringify({
          nom_usu: regNombre,
          corr_usu: regEmail,
          tel_usu: regTel || '3000000000',
          psw_usu: regPass,
        }),
      });

      // El endpoint devuelve el token y usuario creado
      const token = res.data?.token || res.token;
      const usuario = res.data?.usuario || res.usuario;

      if (token && usuario) {
        login(token, usuario);
        navigate('/cliente/reservar', { replace: true });
      } else {
        // Si no devuelve token directo, cambiar a pestaña de login
        setTab('login');
        setLoginEmail(regEmail);
        alert('Cuenta creada exitosamente. Por favor ingresa con tu contraseña.');
      }
    } catch (err: any) {
      setServerError(err.message || 'Error al crear la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  // Enviar Login con Google
  const handleGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleEmail || !googleEmail.includes('@')) {
      setServerError('Por favor ingresa un correo de Google válido.');
      return;
    }

    setServerError(null);
    setLoadingGoogle(true);
    try {
      const res = await apiFetch<any>('/auth_google.php', {
        method: 'POST',
        body: JSON.stringify({
          email: googleEmail,
          name: googleName,
        }),
      });

      const token = res.data?.token || res.token;
      const usuario = res.data?.usuario || res.usuario;

      if (token && usuario) {
        setMostrarGoogleModal(false);
        login(token, usuario);
        if (usuario.cod_rol_usu === 1) {
          navigate('/admin/dashboard', { replace: true });
        } else {
          navigate('/cliente/reservar', { replace: true });
        }
      } else {
        throw new Error('Respuesta de autenticación Google inválida.');
      }
    } catch (err: any) {
      setServerError(err.message || 'Error al autenticar con Google.');
    } finally {
      setLoadingGoogle(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F7F9FF] text-[#001D33] flex flex-col justify-between p-4 max-w-[420px] mx-auto">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>
      <div className="flex flex-col items-center pt-6">
        {/* Logo Aura */}
        <div className="w-16 h-16 rounded-full bg-[#ACEEEE]/30 p-2 shadow-sm flex items-center justify-center mb-3">
          <div className="w-12 h-12 rounded-full bg-[#0F4646] flex items-center justify-center text-white shadow-inner">
            <Sparkles className="w-6 h-6 text-[#ACEEEE]" />
          </div>
        </div>

        <h1 className="font-headline text-2xl font-bold text-center text-[#001D33]">
          Hotel Aurora
        </h1>
        <p className="text-xs text-[#404848] mt-0.5 text-center font-body">
          Santuario & Concierge · Reservas y Pagos
        </p>

        {/* Pestañas Iniciar Sesión / Crear Cuenta */}
        <div className="w-full mt-5 grid grid-cols-2 bg-[#EDF4FF] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setServerError(null);
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
              tab === 'login'
                ? 'bg-white text-[#0F4646] shadow-sm'
                : 'text-[#404848] hover:text-[#001D33]'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('registro');
              setServerError(null);
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all ${
              tab === 'registro'
                ? 'bg-white text-[#0F4646] shadow-sm'
                : 'text-[#404848] hover:text-[#001D33]'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Alerta de error */}
        {serverError && (
          <div className="w-full mt-3 bg-[#FFDAD6] text-[#93000A] p-3 rounded-xl flex items-start gap-2.5 shadow-sm animate-fadeIn">
            <ShieldAlert className="w-4 h-4 text-[#BA1A1A] shrink-0 mt-0.5" />
            <div className="flex-1 text-xs">
              <p className="font-semibold text-xs">
                {serverError.toLowerCase().includes('fetch') || serverError.toLowerCase().includes('network')
                  ? 'Error de conexión'
                  : 'Atención'}
              </p>
              <p className="mt-0.5 text-[11px] leading-tight">
                {serverError.toLowerCase().includes('fetch') || serverError.toLowerCase().includes('network')
                  ? 'No se pudo conectar al servidor (192.168.1.3). Verifica tu conexión Wi-Fi.'
                  : serverError}
              </p>
            </div>
          </div>
        )}

        {/* Tarjeta de Formulario */}
        <div className="w-full mt-3 bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          {tab === 'login' ? (
            /* =================== FORMULARIO LOGIN =================== */
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-3.5">
              {/* Correo */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Correo electrónico
                </label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="gerente@hotel.com o tu correo"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                </div>
              </div>

              {/* Contraseña */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">Contraseña</label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-10 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 text-[#707978] hover:text-[#001D33]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Info de acceso */}
              <div className="flex items-center gap-2 p-2 bg-[#EDF4FF] rounded-lg text-[10px] text-[#404848]">
                <div className="w-1.5 h-1.5 rounded-full bg-[#2C5E5E] shrink-0" />
                <span>Acceso unificado: Huésped o Administrador</span>
              </div>

              {/* Botón Ingresar */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 mt-1 bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-md disabled:opacity-50 text-xs cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Ingresar a mi cuenta</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Separador */}
              <div className="flex items-center gap-2 my-1">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-[10px] font-bold text-[#707978] uppercase">o continúa con</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              {/* Botón Google */}
              <button
                type="button"
                onClick={() => setMostrarGoogleModal(true)}
                className="w-full h-11 bg-white hover:bg-slate-50 border border-slate-200 active:scale-[0.98] transition-all text-[#001D33] font-semibold rounded-xl flex items-center justify-center gap-2.5 text-xs shadow-sm cursor-pointer"
              >
                {/* SVG Oficial Google */}
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continuar con Google</span>
              </button>
            </form>
          ) : (
            /* =================== FORMULARIO REGISTRO =================== */
            <form onSubmit={handleRegistroSubmit} className="flex flex-col gap-3">
              {/* Nombre completo */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Nombre y Apellidos
                </label>
                <div className="relative flex items-center">
                  <User className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="text"
                    value={regNombre}
                    onChange={(e) => setRegNombre(e.target.value)}
                    placeholder="Ej. María Pérez"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                </div>
              </div>

              {/* Correo */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Correo electrónico
                </label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="maria@ejemplo.com"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                </div>
              </div>

              {/* Teléfono */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Teléfono / WhatsApp
                </label>
                <div className="relative flex items-center">
                  <Phone className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="tel"
                    value={regTel}
                    onChange={(e) => setRegTel(e.target.value)}
                    placeholder="300 123 4567"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                </div>
              </div>

              {/* Contraseña */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Contraseña (mínimo 6 caracteres)
                </label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-10 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 text-[#707978] hover:text-[#001D33]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Botón Crear Cuenta */}
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 mt-1 bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-md disabled:opacity-50 text-xs cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Crear cuenta de Huésped</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Separador */}
              <div className="flex items-center gap-2 my-1">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-[10px] font-bold text-[#707978] uppercase">o regístrate con</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              {/* Botón Google Registro */}
              <button
                type="button"
                onClick={() => setMostrarGoogleModal(true)}
                className="w-full h-11 bg-white hover:bg-slate-50 border border-slate-200 active:scale-[0.98] transition-all text-[#001D33] font-semibold rounded-xl flex items-center justify-center gap-2.5 text-xs shadow-sm cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Registrarse con Google</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Modal Acceso Rápido con Google */}
      {mostrarGoogleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-100 flex flex-col gap-4 animate-scaleUp">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <h3 className="font-headline font-bold text-sm text-[#001D33]">
                  Acceso con Google
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarGoogleModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#404848] leading-relaxed">
              Ingresa tu correo de Google para vincular tu cuenta o registrarte automáticamente como huésped en Hotel Aurora.
            </p>

            <form onSubmit={handleGoogleSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#001D33]">
                  Correo de Google
                </label>
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="ejemplo@gmail.com"
                  className="w-full h-11 px-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-[#001D33]">
                  Tu Nombre (Opcional)
                </label>
                <input
                  type="text"
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Ej. Juan Pérez"
                  className="w-full h-11 px-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMostrarGoogleModal(false)}
                  className="flex-1 h-11 bg-slate-100 text-slate-600 font-semibold rounded-xl text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loadingGoogle}
                  className="flex-1 h-11 bg-[#0F4646] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  {loadingGoogle ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Continuar</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="py-4 text-center text-xs text-[#707978]">
        Hotel Aurora © 2026 · Reservas y Pagos Wompi
      </div>
    </div>
  );
};
