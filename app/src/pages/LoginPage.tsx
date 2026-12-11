import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useAuth } from '../hooks/useAuth';
import { apiFetch } from '../api/client';
import type { LoginResponse, Usuario } from '../api/types';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldAlert,
  User,
  Phone,
  IdCard,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import logoImg from '../assets/logo.jpeg';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            ux_mode?: 'popup' | 'redirect';
            login_uri?: string;
            use_fedcm_for_prompt?: boolean;
            callback?: (res: { credential?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

interface GoogleSignInPluginInterface {
  signIn: (options: { clientId: string }) => Promise<{ idToken: string; email?: string; name?: string }>;
}

const GoogleSignInNative = registerPlugin<GoogleSignInPluginInterface>('GoogleSignIn');

const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '876447629111-o2df2qunvbbq6paamm1fjkp735psu06o.apps.googleusercontent.com';

interface GoogleAuthApiResponse {
  needs_registration?: boolean;
  email?: string;
  name?: string;
  token?: string;
  token_expira?: string;
  usuario?: Usuario;
}

export const LoginPage: React.FC = () => {
  const [tab, setTab] = useState<'login' | 'registro'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Login tradicional
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');

  // Registro completo (mismas condiciones que la web)
  const [regNombre, setRegNombre] = useState('');
  const [regTipoDoc, setRegTipoDoc] = useState('CC');
  const [regDoc, setRegDoc] = useState('');
  const [regTel, setRegTel] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [dataConsent, setDataConsent] = useState(false);

  // Google Sign-In
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleGoogleCredential = async (credential: string) => {
    setServerError(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const res = await apiFetch<GoogleAuthApiResponse>('/auth_google.php', {
        method: 'POST',
        body: JSON.stringify({ credential }),
      });

      if (res.needs_registration) {
        setTab('registro');
        if (res.name) setRegNombre(res.name);
        if (res.email) setRegEmail(res.email);
        setInfoMsg('Para crear una cuenta con Google, completa el registro y acepta el tratamiento de datos.');
        return;
      }

      if (res.token && res.usuario) {
        login(res.token, res.usuario);
        if (res.usuario.cod_rol_usu === 1) {
          navigate('/admin/dashboard', { replace: true });
        } else {
          navigate('/cliente/reservar', { replace: true });
        }
      } else {
        setServerError('No se pudo completar el acceso con Google.');
      }
    } catch (err: any) {
      setServerError(err.message || 'Error al verificar sesión con Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const isNativeAndroid = Capacitor.isNativePlatform();
  const esIpLanNoLocalhost =
    !isNativeAndroid &&
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    /^\d+\.\d+\.\d+\.\d+$/.test(window.location.hostname);

  const handleNativeGoogleSignIn = async () => {
    setServerError(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const nativeRes = await GoogleSignInNative.signIn({ clientId: GOOGLE_CLIENT_ID });
      if (!nativeRes?.idToken) {
        setServerError('Google no devolvió el token de identificación.');
        setGoogleLoading(false);
        return;
      }
      await handleGoogleCredential(nativeRes.idToken);
    } catch (err: any) {
      setServerError(err?.message || 'No se pudo iniciar sesión con Google.');
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    try {
      const rawRedirect = sessionStorage.getItem('aurora_google_redirect_result');
      if (!rawRedirect) return;
      sessionStorage.removeItem('aurora_google_redirect_result');
      const parsed = JSON.parse(rawRedirect) as {
        ok?: boolean;
        mensaje?: string;
        data?: GoogleAuthApiResponse | null;
      };
      if (!parsed.ok) {
        setServerError(parsed.mensaje || 'Error al verificar sesión con Google.');
        return;
      }
      const d = parsed.data;
      if (d?.needs_registration) {
        setTab('registro');
        if (d.name) setRegNombre(d.name);
        if (d.email) setRegEmail(d.email);
        setInfoMsg('Para crear una cuenta con Google, completa el registro y acepta el tratamiento de datos.');
        return;
      }
      if (d?.token && d?.usuario) {
        login(d.token, d.usuario);
        if (d.usuario.cod_rol_usu === 1) {
          navigate('/admin/dashboard', { replace: true });
        } else {
          navigate('/cliente/reservar', { replace: true });
        }
      }
    } catch {
      // Ignorar resultado corrupto en sessionStorage
    }
  }, [login, navigate]);

  useEffect(() => {
    if (tab !== 'login' || isNativeAndroid || esIpLanNoLocalhost) return;
    let attempts = 0;
    const tryRenderGoogle = () => {
      const gsi = window.google?.accounts?.id;
      const container = googleBtnRef.current;
      if (gsi && container && GOOGLE_CLIENT_ID) {
        try {
          container.innerHTML = '';
          const redirectUri = `${window.location.origin}/Hotel-Aurora/api/mobile/auth_google_redirect.php`;
          gsi.initialize({
            client_id: GOOGLE_CLIENT_ID,
            ux_mode: 'redirect',
            login_uri: redirectUri,
            use_fedcm_for_prompt: false,
            callback: (response) => {
              if (response?.credential) {
                handleGoogleCredential(response.credential);
              }
            },
            error_callback: (err) => {
              setServerError(
                'Google no pudo abrir el acceso desde este entorno (' +
                  (err?.type || 'origen no autorizado') +
                  '). Ingresa con tu correo y contraseña o usa la APK.'
              );
            },
          });
          gsi.renderButton(container, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'signin_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: Math.min(340, container.clientWidth || 320),
          });
          setGoogleReady(true);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    };

    if (tryRenderGoogle()) return;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (tryRenderGoogle() || attempts >= 20) {
        window.clearInterval(timer);
      }
    }, 300);

    return () => window.clearInterval(timer);
  }, [tab, isNativeAndroid, esIpLanNoLocalhost]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPass) {
      setServerError('Por favor ingresa tu correo y contraseña.');
      return;
    }

    setServerError(null);
    setInfoMsg(null);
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

  const handleRegistroSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoMsg(null);

    if (!regNombre.trim() || !regTipoDoc || !regDoc.trim() || !regTel.trim() || !regEmail.trim() || !regPass) {
      setServerError('Por favor completa todos los campos obligatorios.');
      return;
    }
    if (!/^[0-9]{4,20}$/.test(regDoc.trim())) {
      setServerError('El documento debe tener solo números (4 a 20 dígitos, sin puntos ni espacios).');
      return;
    }
    if (!/^\+?[0-9]{7,15}$/.test(regTel.trim())) {
      setServerError('El celular debe tener entre 7 y 15 dígitos (+ opcional al inicio).');
      return;
    }
    if (regPass.length < 12) {
      setServerError('La contraseña debe tener al menos 12 caracteres (igual que en la web).');
      return;
    }
    if (!dataConsent) {
      setServerError('Debes aceptar el tratamiento de tus datos personales para continuar.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>('/auth_registro.php', {
        method: 'POST',
        body: JSON.stringify({
          nom_usu: regNombre.trim(),
          tipo_doc_usu: regTipoDoc,
          doc_usu: regDoc.trim(),
          tel_usu: regTel.trim(),
          corr_usu: regEmail.trim(),
          psw_usu: regPass,
          data_consent: 1,
        }),
      });

      login(res.token, res.usuario);
      navigate('/cliente/reservar', { replace: true });
    } catch (err: any) {
      setServerError(err.message || 'Error al crear la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FF] text-[#001D33] flex flex-col justify-between p-4 max-w-[420px] mx-auto">
      <div className="flex flex-col items-center pt-5">
        {/* Logo oficial Hotel Aurora (igual a la web) */}
        <div className="w-20 h-20 rounded-full bg-[#ACEEEE]/40 p-1 shadow-sm flex items-center justify-center mb-3 overflow-hidden border border-[#0F4646]/15">
          <img
            src={logoImg}
            alt="Hotel Aurora Logo"
            className="w-full h-full rounded-full object-cover"
          />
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
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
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
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              tab === 'registro'
                ? 'bg-white text-[#0F4646] shadow-sm'
                : 'text-[#404848] hover:text-[#001D33]'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Alerta informativa (por ej. cuenta Google sin registrar) */}
        {infoMsg && (
          <div className="w-full mt-3 bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl flex items-start gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="text-[11px] font-medium leading-tight">{infoMsg}</p>
          </div>
        )}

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
                  ? 'No se pudo conectar al servidor. Verifica tu conexión Wi-Fi y XAMPP.'
                  : serverError}
              </p>
            </div>
          </div>
        )}

        {/* Tarjeta de Formulario */}
        <div className="w-full mt-3 bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          {tab === 'login' ? (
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
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 text-[#707978] hover:text-[#001D33]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 p-2 bg-[#EDF4FF] rounded-lg text-[10px] text-[#404848]">
                <div className="w-1.5 h-1.5 rounded-full bg-[#2C5E5E] shrink-0" />
                <span>Acceso unificado: Huésped o Administrador</span>
              </div>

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

              {/* Acceso con Google (Nativo en Android APK o Redirect en Web) */}
              <div className="flex flex-col items-center gap-2">
                {googleLoading && (
                  <div className="flex items-center gap-2 text-xs text-[#0F4646] font-semibold py-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verificando cuenta con Google...</span>
                  </div>
                )}
                {isNativeAndroid ? (
                  <button
                    type="button"
                    onClick={handleNativeGoogleSignIn}
                    disabled={googleLoading}
                    className="w-full h-11 bg-white hover:bg-slate-50 active:scale-[0.98] transition-all text-[#001D33] font-semibold text-xs rounded-xl border border-slate-300 flex items-center justify-center gap-2.5 shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    <span>Continuar con Google</span>
                  </button>
                ) : esIpLanNoLocalhost ? (
                  <p className="text-[10px] text-center text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-xl leading-relaxed">
                    Google Sign-In en navegador móvil no admite direcciones IP locales (<strong>{window.location.hostname}</strong>). Usa la aplicación Android instalada (<strong>Hotel-Aurora.apk</strong>), abre desde <strong>http://localhost/Hotel-Aurora/movil/</strong> o ingresa con tu correo y contraseña.
                  </p>
                ) : (
                  <>
                    <div
                      ref={googleBtnRef}
                      className="w-full flex justify-center min-h-[42px]"
                    />
                    {!googleReady && (
                      <p className="text-[10px] text-center text-[#707978]">
                        Cargando botón oficial de Google...
                      </p>
                    )}
                  </>
                )}
              </div>
            </form>
          ) : (
            /* =================== FORMULARIO REGISTRO (MISMAS REGLAS QUE LA WEB) =================== */
            <form onSubmit={handleRegistroSubmit} className="flex flex-col gap-3">
              {/* Nombre */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">Nombre completo</label>
                <div className="relative flex items-center">
                  <User className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="text"
                    value={regNombre}
                    onChange={(e) => setRegNombre(e.target.value)}
                    placeholder="Solo letras y espacios"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                  />
                </div>
              </div>

              {/* Tipo y Número de Documento */}
              <div className="grid grid-cols-5 gap-2">
                <div className="col-span-2 flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#001D33]">Tipo doc.</label>
                  <select
                    value={regTipoDoc}
                    onChange={(e) => setRegTipoDoc(e.target.value)}
                    className="w-full h-11 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
                  >
                    <option value="CC">CC</option>
                    <option value="CE">CE</option>
                    <option value="PAS">PAS</option>
                    <option value="PPT">PPT</option>
                    <option value="PEP">PEP</option>
                  </select>
                </div>
                <div className="col-span-3 flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#001D33]">N.º documento</label>
                  <div className="relative flex items-center">
                    <IdCard className="absolute left-3 text-[#707978] w-4 h-4" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={20}
                      value={regDoc}
                      onChange={(e) => setRegDoc(e.target.value.replace(/\D/g, ''))}
                      placeholder="4 a 20 dígitos"
                      className="w-full h-11 pl-9 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Celular */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">Celular</label>
                <div className="relative flex items-center">
                  <Phone className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    value={regTel}
                    onChange={(e) => setRegTel(e.target.value)}
                    placeholder="Ej. 3001234567"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                  />
                </div>
              </div>

              {/* Correo */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">Correo electrónico</label>
                <div className="relative flex items-center">
                  <Mail className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="w-full h-11 pl-10 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                  />
                </div>
              </div>

              {/* Contraseña */}
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#001D33]">
                  Contraseña (mínimo 12 caracteres)
                </label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3 text-[#707978] w-4 h-4" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    placeholder="Mínimo 12 caracteres"
                    className="w-full h-11 pl-10 pr-10 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 text-[#707978] hover:text-[#001D33]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Consentimiento */}
              <label className="flex items-start gap-2 text-[11px] text-[#404848] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={dataConsent}
                  onChange={(e) => setDataConsent(e.target.checked)}
                  className="mt-0.5 accent-[#0F4646]"
                />
                <span>Acepto la Política de Tratamiento de Datos Personales de Hotel Aurora.</span>
              </label>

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
            </form>
          )}
        </div>
      </div>

      <div className="py-4 text-center text-xs text-[#707978]">
        Hotel Aurora © 2026 · Reservas y Pagos Wompi
      </div>
    </div>
  );
};
