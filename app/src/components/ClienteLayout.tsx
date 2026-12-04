import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ConfirmModal } from './ConfirmModal';
import { InactivityLockModal } from './InactivityLockModal';
import { CalendarSearch, BookmarkCheck, Receipt, User, LogOut } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import logoImg from '../assets/logo.jpeg';

export const ClienteLayout: React.FC = () => {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [mostrarModalLogout, setMostrarModalLogout] = useState(false);

  const handleLogout = () => {
    setMostrarModalLogout(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between max-w-[420px] mx-auto border-x border-slate-100 shadow-sm relative">
      {/* Barra Superior */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img
            src={logoImg}
            alt="Hotel Aurora"
            className="w-9 h-9 rounded-full object-cover border border-[#0F4646]/20 shadow-2xs"
          />
          <div className="flex flex-col">
            <span className="font-headline font-bold text-sm text-[#0F4646] leading-tight">
              Hotel Aurora
            </span>
            <span className="text-[10px] text-[#404848]">Santuario & Concierge</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <div className="text-right">
            <p className="text-xs font-bold text-[#001D33] truncate max-w-[72px]">
              {usuario?.nom_usu || 'Huésped'}
            </p>
            <p className="text-[10px] text-emerald-700 font-semibold">Cliente</p>
          </div>
          <button
            onClick={() => setMostrarModalLogout(true)}
            title="Cerrar sesión"
            className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Contenido Principal con espacio seguro para tabs */}
      <main className="flex-1 p-4 overflow-y-auto pb-28">
        <Outlet />
      </main>

      {/* Navegación Inferior (Tabs) */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-[420px] mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200 z-50 px-3 py-2 flex justify-around">
        <NavLink
          to="/cliente/reservar"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <CalendarSearch className="w-5 h-5" />
          <span>Reservar</span>
        </NavLink>

        <NavLink
          to="/cliente/mis-reservas"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <BookmarkCheck className="w-5 h-5" />
          <span>Mis Reservas</span>
        </NavLink>

        <NavLink
          to="/cliente/facturas"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <Receipt className="w-5 h-5" />
          <span>Facturas</span>
        </NavLink>

        <NavLink
          to="/cliente/perfil"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <User className="w-5 h-5" />
          <span>Perfil</span>
        </NavLink>
      </nav>

      {/* Pregunta antes de Cerrar Sesión */}
      <ConfirmModal
        isOpen={mostrarModalLogout}
        title="¿Deseas cerrar tu sesión?"
        message="Tendrás que volver a ingresar tus credenciales para acceder a tus reservas y datos de huésped."
        confirmText="Sí, cerrar sesión"
        cancelText="Permanecer conectado"
        variant="danger"
        onConfirm={handleLogout}
        onCancel={() => setMostrarModalLogout(false)}
      />

      {/* Bloqueo por inactividad / reapertura con contraseña */}
      <InactivityLockModal />
    </div>
  );
};
