import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { User, Mail, Shield, CheckCircle, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmModal } from '../../components/ConfirmModal';

export const PerfilPage: React.FC = () => {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [mostrarModalLogout, setMostrarModalLogout] = useState(false);

  const handleConfirmLogout = () => {
    setMostrarModalLogout(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex flex-col gap-5 pb-20">
      <div>
        <h1 className="font-headline text-2xl font-bold text-[#001D33]">Perfil de Usuario</h1>
        <p className="text-xs text-[#404848]">Tus datos de cuenta en Hotel Aurora</p>
      </div>

      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-col items-center gap-3">
        <div className="w-20 h-20 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]">
          <User className="w-10 h-10" />
        </div>
        <div className="text-center">
          <h2 className="font-headline text-lg font-bold text-[#001D33]">{usuario?.nom_usu}</h2>
          <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider">
            {usuario?.rol_nombre}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3 text-xs text-[#001D33]">
        <div className="flex items-center gap-3 p-2 bg-[#EDF4FF] rounded-xl">
          <Mail className="w-4 h-4 text-[#2C5E5E]" />
          <div className="flex flex-col">
            <span className="text-[10px] text-[#404848]">Correo Registrado</span>
            <span className="font-semibold">{usuario?.corr_usu}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-2 bg-[#EDF4FF] rounded-xl">
          <Shield className="w-4 h-4 text-[#2C5E5E]" />
          <div className="flex flex-col">
            <span className="text-[10px] text-[#404848]">ID de Huésped</span>
            <span className="font-semibold">#{usuario?.id_usu}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-2 bg-[#EDF4FF] rounded-xl">
          <CheckCircle className="w-4 h-4 text-emerald-600" />
          <div className="flex flex-col">
            <span className="text-[10px] text-[#404848]">Estado de la Cuenta</span>
            <span className="font-semibold text-emerald-700">Activa · Verificada</span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setMostrarModalLogout(true)}
        className="w-full h-11 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Cerrar sesión</span>
      </button>

      {/* Modal de Pregunta antes de Cerrar Sesión */}
      <ConfirmModal
        isOpen={mostrarModalLogout}
        title="¿Deseas cerrar tu sesión?"
        message="¿Estás seguro de que deseas salir? Tendrás que volver a ingresar tus credenciales para administrar tus reservas."
        confirmText="Sí, cerrar sesión"
        cancelText="Permanecer conectado"
        variant="danger"
        onConfirm={handleConfirmLogout}
        onCancel={() => setMostrarModalLogout(false)}
      />
    </div>
  );
};
