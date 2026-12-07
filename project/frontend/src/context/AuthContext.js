import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';
import { DEMO_USERS } from '../utils/mockData';

export const AuthContext = createContext(null);

const extractAuthPayload = (response) => {
  const payload = response?.data?.data || response?.data || {};
  const token = payload.token || payload.accessToken || payload.jwt;
  const user = payload.user || payload.account || payload;
  return { token, user };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const persistSession = useCallback((nextToken, nextUser, demo = false) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextToken) {
      localStorage.setItem('token', nextToken);
    } else {
      localStorage.removeItem('token');
    }
    if (nextUser) {
      localStorage.setItem('user', JSON.stringify(nextUser));
    } else {
      localStorage.removeItem('user');
    }
    if (demo) {
      localStorage.setItem('abha_demo_mode', 'true');
    } else {
      localStorage.removeItem('abha_demo_mode');
    }
  }, []);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('abha_demo_mode');
  }, []);

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem('token');
        const storedUserRaw = localStorage.getItem('user');
        const isDemo = localStorage.getItem('abha_demo_mode') === 'true';

        if (storedToken && storedUserRaw) {
          const parsedUser = JSON.parse(storedUserRaw);
          if (isMounted) {
            setToken(storedToken);
            setUser(parsedUser);
          }

          // Validate live session against backend when not in offline demo mode
          if (!isDemo) {
            try {
              const res = await authAPI.getProfile();
              const freshUser = res?.data?.data?.user || res?.data?.user || res?.data?.data || res?.data;
              if (isMounted && freshUser && freshUser.role) {
                setUser(freshUser);
                localStorage.setItem('user', JSON.stringify(freshUser));
              }
            } catch (err) {
              if (err?.response?.status === 401 && isMounted) {
                clearSession();
              }
            }
          }
        }
      } catch {
        clearSession();
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initAuth();

    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('abha:unauthorized', handleUnauthorized);

    return () => {
      isMounted = false;
      window.removeEventListener('abha:unauthorized', handleUnauthorized);
    };
  }, [clearSession]);

  const login = async (email, password) => {
    const response = await authAPI.login({ email, password });
    const { token: nextToken, user: nextUser } = extractAuthPayload(response);
    if (!nextToken || !nextUser) {
      throw new Error('Invalid authentication response from server.');
    }
    persistSession(nextToken, nextUser, false);
    return { token: nextToken, user: nextUser };
  };

  const register = async (userData) => {
    const response = await authAPI.register(userData);
    const { token: nextToken, user: nextUser } = extractAuthPayload(response);
    if (nextToken && nextUser && nextUser.role) {
      persistSession(nextToken, nextUser, false);
    }
    return response?.data || { token: nextToken, user: nextUser };
  };

  const verifyRegistrationOtp = async (payloadOrEmail, maybeOtp) => {
    const body =
      typeof payloadOrEmail === 'object' && payloadOrEmail !== null
        ? payloadOrEmail
        : { email: payloadOrEmail, otp: maybeOtp };
    const response = await authAPI.verifyRegistrationOtp(body);
    const { token: nextToken, user: nextUser } = extractAuthPayload(response);
    if (!nextToken || !nextUser || !nextUser.role) {
      throw new Error('OTP verification succeeded, but user session was missing.');
    }
    persistSession(nextToken, nextUser, false);
    return { token: nextToken, user: nextUser, data: response?.data };
  };

  const abhaLogin = async (abhaId, credentialOrOtp, txnId) => {
    const response = await authAPI.abhaLogin(abhaId, credentialOrOtp, txnId);
    const { token: nextToken, user: nextUser } = extractAuthPayload(response);
    if (!nextToken || !nextUser) {
      throw new Error('ABHA sign-in succeeded, but user session was missing.');
    }
    persistSession(nextToken, nextUser, false);
    return { token: nextToken, user: nextUser };
  };

  const demoLogin = (role = 'patient') => {
    const demoUser = DEMO_USERS[role] || DEMO_USERS.patient;
    const demoToken = `demo-jwt-${role}-${Date.now()}`;
    persistSession(demoToken, demoUser, true);
    return { token: demoToken, user: demoUser };
  };

  const logout = async () => {
    const isDemo = localStorage.getItem('abha_demo_mode') === 'true';
    try {
      if (!isDemo && token) {
        await authAPI.logout();
      }
    } catch {
      // Ignore network errors on logout and always clear local session
    } finally {
      clearSession();
    }
  };

  const updateUser = (partialUser) => {
    setUser((prev) => {
      const updated = { ...(prev || {}), ...partialUser };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    isDemoMode: localStorage.getItem('abha_demo_mode') === 'true',
    login,
    register,
    verifyRegistrationOtp,
    abhaLogin,
    demoLogin,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

export default AuthContext;
