import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ConfirmModal } from './ConfirmModal';
import { InactivityLockModal } from './InactivityLockModal';
import { LayoutDashboard, CalendarRange, Wallet, RefreshCcw, MoreHorizontal, LogOut } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import logoImg from '../assets/logo.jpeg';

export const AdminLayout: React.FC = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [mostrarModalLogout, setMostrarModalLogout] = useState(false);

  const handleLogout = () => {
    setMostrarModalLogout(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between max-w-[420px] mx-auto border-x border-slate-100 shadow-sm relative">
      {/* Header Admin */}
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
            <span className="text-[10px] text-amber-700 font-semibold uppercase">
              Gerencia General
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={() => setMostrarModalLogout(true)}
            title="Cerrar sesión"
            className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Outlet con espacio seguro para tabs */}
      <main className="flex-1 p-4 overflow-y-auto pb-28">
        <Outlet />
      </main>

      {/* Tabs Admin */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-[420px] mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200 z-50 px-2 py-2 flex justify-around">
        <NavLink
          to="/admin/dashboard"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Dashboard</span>
        </NavLink>

        <NavLink
          to="/admin/reservas"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <CalendarRange className="w-5 h-5" />
          <span>Reservas</span>
        </NavLink>

        <NavLink
          to="/admin/cobros"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <Wallet className="w-5 h-5" />
          <span>Cobros</span>
        </NavLink>

        <NavLink
          to="/admin/reembolsos"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <RefreshCcw className="w-5 h-5" />
          <span>Reembolsos</span>
        </NavLink>

        <NavLink
          to="/admin/mas"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] font-semibold transition-all ${
              isActive ? 'text-[#0F4646]' : 'text-[#707978]'
            }`
          }
        >
          <MoreHorizontal className="w-5 h-5" />
          <span>Más</span>
        </NavLink>
      </nav>

      {/* Pregunta antes de Cerrar Sesión Admin */}
      <ConfirmModal
        isOpen={mostrarModalLogout}
        title="¿Deseas cerrar la sesión de Administrador?"
        message="Saldrás del panel de gerencia general de Hotel Aurora."
        confirmText="Sí, salir"
        cancelText="Permanecer"
        variant="danger"
        onConfirm={handleLogout}
        onCancel={() => setMostrarModalLogout(false)}
      />

      {/* Bloqueo por inactividad / reapertura con contraseña */}
      <InactivityLockModal />
    </div>
  );
};
