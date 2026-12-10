import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { api, authApi } from '@/services/api';
import { User, AuthTokens } from '@/types/auth';

interface AuthContextType {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (data: any) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUser: (data: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [tokens, setTokens] = useState<AuthTokens | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const stored = api.getAuth();
      if (stored.accessToken && stored.user) {
        setTokens({ accessToken: stored.accessToken, refreshToken: stored.refreshToken! });
        setUser(stored.user);
        try {
          await refreshUser();
        } catch {
          api.logout();
          setUser(null);
          setTokens(null);
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const refreshUser = async () => {
    try {
      const response = await authApi.me();
      if (response.success && response.data.user) {
        setUser(response.data.user);
        localStorage.setItem('user', JSON.stringify(response.data.user));
      }
    } catch (error) {
      throw error;
    }
  };

  const login = async (email: string, password: string, rememberMe?: boolean) => {
    const response = await authApi.login(email, password, rememberMe);
    if (response.success && response.data.user && response.data.tokens) {
      setUser(response.data.user);
      setTokens(response.data.tokens);
      api.setAuth(response.data.tokens, response.data.user);
    } else {
      throw new Error(response.message || 'Login failed');
    }
  };

  const register = async (data: any) => {
    const response = await authApi.register(data);
    if (response.success && response.data.user) {
      setUser(response.data.user);
    } else {
      throw new Error(response.message || 'Registration failed');
    }
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore errors
    } finally {
      api.logout();
      setUser(null);
      setTokens(null);
    }
  };

  const logoutAll = async () => {
    try {
      await authApi.logoutAll();
    } catch {
      // Ignore errors
    } finally {
      api.logout();
      setUser(null);
      setTokens(null);
    }
  };

  const updateUser = (data: Partial<User>) => {
    if (user) {
      const updatedUser = { ...user, ...data };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        tokens,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        logoutAll,
        refreshUser,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}