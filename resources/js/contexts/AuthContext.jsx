import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AdminService } from '../services/api';

const AuthContext = createContext(null);

export const isAdminRole = (role) => ['admin', 'super_admin'].includes(String(role || '').toLowerCase());

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('sukan_jwt_token'));
  const [admin, setAdmin] = useState(() => {
    const savedToken = localStorage.getItem('sukan_jwt_token');
    if (!savedToken) {
      localStorage.removeItem('sukan_admin_user');
      return null;
    }
    try {
      const saved = localStorage.getItem('sukan_admin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setToken(null);
    setAdmin(null);
    localStorage.removeItem('sukan_jwt_token');
    localStorage.removeItem('sukan_admin_user');
  }, []);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      if (!token) {
        if (active) {
          clearSession();
          setLoading(false);
        }
        return;
      }

      try {
        const res = await AdminService.getMe();
        const userData = res.data?.data;
        if (active && res.data?.success && userData && isAdminRole(userData.role)) {
          setAdmin(userData);
          localStorage.setItem('sukan_admin_user', JSON.stringify(userData));
        } else if (active) {
          clearSession();
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    checkAuth();
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  const login = async (identifier, password) => {
    const res = await AdminService.login({ login: identifier, password });
    if (res.data?.success && res.data.data) {
      const { token: jwtToken, admin: adminData } = res.data.data;
      if (!adminData || !isAdminRole(adminData.role)) {
        clearSession();
        return { success: false, message: 'Akses ditolak. Hanya admin yang diizinkan masuk.' };
      }
      setToken(jwtToken);
      setAdmin(adminData);
      localStorage.setItem('sukan_jwt_token', jwtToken);
      localStorage.setItem('sukan_admin_user', JSON.stringify(adminData));
      return { success: true };
    }
    return { success: false, message: res.data?.message || 'Login gagal.' };
  };

  const logout = async () => {
    try {
      if (token) {
        await AdminService.logout();
      }
    } catch {
      // ignore network/token expiry errors during logout
    } finally {
      clearSession();
    }
  };

  const isAuthenticated = Boolean(token && admin && isAdminRole(admin.role));

  return (
    <AuthContext.Provider value={{ admin, token, isAuthenticated, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
