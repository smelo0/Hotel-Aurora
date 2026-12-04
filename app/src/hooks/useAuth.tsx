import React, { createContext, useContext, useState, useEffect } from 'react';
import type { Usuario } from '../api/types';

interface AuthContextType {
  usuario: Usuario | null;
  token: string | null;
  login: (token: string, usuario: Usuario) => void;
  logout: () => void;
  estaAutenticado: boolean;
}

const AuthContext = createContext<AuthContextType>({
  usuario: null,
  token: null,
  login: () => {},
  logout: () => {},
  estaAutenticado: false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('aurora_token'));
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const raw = localStorage.getItem('aurora_usuario');
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    if (token) {
      localStorage.setItem('aurora_token', token);
    } else {
      localStorage.removeItem('aurora_token');
    }
  }, [token]);

  useEffect(() => {
    if (usuario) {
      localStorage.setItem('aurora_usuario', JSON.stringify(usuario));
    } else {
      localStorage.removeItem('aurora_usuario');
    }
  }, [usuario]);

  const login = (newToken: string, newUsuario: Usuario) => {
    localStorage.setItem('aurora_token', newToken);
    localStorage.setItem('aurora_usuario', JSON.stringify(newUsuario));
    localStorage.setItem('aurora_last_activity', String(Date.now()));
    setToken(newToken);
    setUsuario(newUsuario);
  };

  const logout = () => {
    setToken(null);
    setUsuario(null);
    localStorage.removeItem('aurora_token');
    localStorage.removeItem('aurora_usuario');
    localStorage.removeItem('aurora_last_activity');
  };

  return (
    <AuthContext.Provider
      value={{
        usuario,
        token,
        login,
        logout,
        estaAutenticado: !!token && !!usuario,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
