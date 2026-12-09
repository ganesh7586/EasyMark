import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  getCurrentSession,
  loginUser,
  registerOrganization,
  logoutUser,
  acceptInvite as apiAcceptInvite,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await getCurrentSession();
      if (res?.success && res?.data?.authenticated) {
        setUser(res.data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email, password) => {
    const res = await loginUser(email, password);
    if (res?.success && res?.data?.user) {
      setUser(res.data.user);
      return res.data.user;
    }
    throw new Error(res?.error?.message || 'Sign in failed.');
  };

  const registerOrg = async (payload) => {
    const res = await registerOrganization(payload);
    if (res?.success && res?.data?.user) {
      setUser(res.data.user);
      return res.data.user;
    }
    throw new Error(res?.error?.message || 'Organization setup failed.');
  };

  const acceptInvite = async (payload) => {
    const res = await apiAcceptInvite(payload);
    if (res?.success && res?.data?.user) {
      setUser(res.data.user);
      return res.data.user;
    }
    throw new Error(res?.error?.message || 'Unable to accept invitation.');
  };

  const logout = async () => {
    await logoutUser().catch(() => {});
    setUser(null);
  };

  const hasPermission = useCallback(
    (perm) => {
      if (!user) return false;
      if (user.role === 'super_admin') return true;
      return Array.isArray(user.permissions) && user.permissions.includes(perm);
    },
    [user]
  );

  const value = {
    user,
    organization: user?.organization || null,
    loading,
    isAuthenticated: Boolean(user),
    isAdmin: Boolean(user && (user.role === 'company_admin' || user.role === 'super_admin')),
    hasPermission,
    login,
    registerOrg,
    acceptInvite,
    logout,
    refreshSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
