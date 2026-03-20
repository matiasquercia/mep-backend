/**
 * AuthContext - Contexto de autenticacion para React
 * Copiar este archivo al frontend: src/contexts/AuthContext.tsx
 *
 * Reemplaza el AuthContext mock actual del frontend
 * por este que conecta con el backend real via JWT
 */

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { authApi, isAuthenticated, getAccessToken } from '../api/client';

interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  avatar_url: string | null;
  created_at: string;
  designs_count?: number;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    isAuthenticated: false,
    isAdmin: false,
  });

  const loadProfile = useCallback(async () => {
    if (!isAuthenticated()) {
      setState({ user: null, isLoading: false, isAuthenticated: false, isAdmin: false });
      return;
    }

    try {
      const profile = await authApi.getProfile();
      setState({
        user: profile,
        isLoading: false,
        isAuthenticated: true,
        isAdmin: profile.role === 'admin',
      });
    } catch {
      setState({ user: null, isLoading: false, isAuthenticated: false, isAdmin: false });
    }
  }, []);

  useEffect(() => {
    loadProfile();

    const handleExpired = () => {
      setState({ user: null, isLoading: false, isAuthenticated: false, isAdmin: false });
    };

    window.addEventListener('auth:session-expired', handleExpired);
    return () => window.removeEventListener('auth:session-expired', handleExpired);
  }, [loadProfile]);

  const login = async (email: string, password: string) => {
    setState(prev => ({ ...prev, isLoading: true }));
    try {
      const result = await authApi.login(email, password);
      setState({
        user: result.user,
        isLoading: false,
        isAuthenticated: true,
        isAdmin: result.user.role === 'admin',
      });
    } catch (error) {
      setState(prev => ({ ...prev, isLoading: false }));
      throw error;
    }
  };

  const register = async (email: string, password: string, name: string) => {
    setState(prev => ({ ...prev, isLoading: true }));
    try {
      const result = await authApi.register(email, password, name);
      setState({
        user: result.user,
        isLoading: false,
        isAuthenticated: true,
        isAdmin: false,
      });
    } catch (error) {
      setState(prev => ({ ...prev, isLoading: false }));
      throw error;
    }
  };

  const logout = async () => {
    await authApi.logout();
    setState({ user: null, isLoading: false, isAuthenticated: false, isAdmin: false });
  };

  const refreshProfile = async () => {
    await loadProfile();
  };

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}

export function ProtectedRoute({
  children,
  requiredRole,
  fallback,
}: {
  children: ReactNode;
  requiredRole?: 'user' | 'admin';
  fallback?: ReactNode;
}) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();

  if (isLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>Cargando...</div>;
  }

  if (!isAuthenticated) {
    return fallback ? <>{fallback}</> : <RedirectToLogin />;
  }

  if (requiredRole === 'admin' && !isAdmin) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <h2>Acceso denegado</h2>
        <p>No tenes permisos para acceder a esta seccion.</p>
      </div>
    );
  }

  return <>{children}</>;
}

function RedirectToLogin() {
  return (
    <div style={{ textAlign: 'center', padding: '40px' }}>
      <h2>Inicia sesion</h2>
      <p>Necesitas iniciar sesion para acceder a esta pagina.</p>
      <a href="/login" style={{ color: '#2196F3' }}>Ir a Login</a>
    </div>
  );
}
