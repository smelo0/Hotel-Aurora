import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/LoginPage';
import { ClienteLayout } from './components/ClienteLayout';
import { ReservarPage } from './pages/cliente/ReservarPage';
import { ResumenPage } from './pages/cliente/ResumenPage';
import { MisReservasPage } from './pages/cliente/MisReservasPage';
import { FacturasPage } from './pages/cliente/FacturasPage';
import { PerfilPage } from './pages/cliente/PerfilPage';
import { AdminLayout } from './components/AdminLayout';
import { DashboardPage } from './pages/admin/DashboardPage';
import { ReservasAdminPage } from './pages/admin/ReservasAdminPage';
import { CobrosAdminPage } from './pages/admin/CobrosAdminPage';
import { ReembolsosAdminPage } from './pages/admin/ReembolsosAdminPage';
import { MasAdminPage } from './pages/admin/MasAdminPage';

export const App: React.FC = () => {
  const { estaAutenticado, usuario } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      {/* Rutas de Cliente (Rol 6) */}
      <Route
        path="/cliente"
        element={
          estaAutenticado && usuario?.cod_rol_usu === 6 ? (
            <ClienteLayout />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route index element={<Navigate to="reservar" replace />} />
        <Route path="reservar" element={<ReservarPage />} />
        <Route path="resumen" element={<ResumenPage />} />
        <Route path="mis-reservas" element={<MisReservasPage />} />
        <Route path="facturas" element={<FacturasPage />} />
        <Route path="perfil" element={<PerfilPage />} />
      </Route>

      {/* Rutas de Administrador (Rol 1) */}
      <Route
        path="/admin"
        element={
          estaAutenticado && usuario?.cod_rol_usu === 1 ? (
            <AdminLayout />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="reservas" element={<ReservasAdminPage />} />
        <Route path="cobros" element={<CobrosAdminPage />} />
        <Route path="reembolsos" element={<ReembolsosAdminPage />} />
        <Route path="mas" element={<MasAdminPage />} />
      </Route>

      {/* Redirección por defecto según rol */}
      <Route
        path="*"
        element={
          estaAutenticado ? (
            usuario?.cod_rol_usu === 1 ? (
              <Navigate to="/admin/dashboard" replace />
            ) : (
              <Navigate to="/cliente/reservar" replace />
            )
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  );
};
