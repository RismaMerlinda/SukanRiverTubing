import React, { createContext, useContext, useState, useEffect } from 'react';
import { AdminService } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(() => {
    const saved = localStorage.getItem('sukan_admin_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('sukan_jwt_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      if (token) {
        try {
          const res = await AdminService.getMe();
          if (res.data?.success) {
            setAdmin(res.data.data);
            localStorage.setItem('sukan_admin_user', JSON.stringify(res.data.data));
          } else {
            logout();
          }
        } catch {
          logout();
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, [token]);

  const login = async (email, password) => {
    const res = await AdminService.login({ email, password });
    if (res.data?.success && res.data.data) {
      const { token: jwtToken, admin: adminData } = res.data.data;
      setToken(jwtToken);
      setAdmin(adminData);
      localStorage.setItem('sukan_jwt_token', jwtToken);
      localStorage.setItem('sukan_admin_user', JSON.stringify(adminData));
      return { success: true };
    }
    return { success: false, message: res.data?.message || 'Login gagal' };
  };

  const logout = async () => {
    try {
      if (token) {
        await AdminService.logout();
      }
    } catch {
      // ignore
    } finally {
      setToken(null);
      setAdmin(null);
      localStorage.removeItem('sukan_jwt_token');
      localStorage.removeItem('sukan_admin_user');
    }
  };

  return (
    <AuthContext.Provider value={{ admin, token, isAuthenticated: !!admin, loading, login, logout }}>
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
