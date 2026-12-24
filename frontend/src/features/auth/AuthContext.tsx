import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { apiGet, apiSend, AUTH_EXPIRED_EVENT } from '../../lib/api';
import type { User } from '../../types';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMe(): Promise<User | null> {
  try {
    const { user } = await apiGet<{ user: User }>('/auth/me');
    return user;
  } catch {
    return null; // not authenticated
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data: user, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: (vars: { email: string; password: string }) =>
      apiSend<{ user: User }>('post', '/auth/login', vars),
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiSend('post', '/auth/logout'),
  });

  // Clear everything and drop to the login screen if a session expires mid-use.
  useEffect(() => {
    const handler = () => {
      queryClient.setQueryData(['me'], null);
      queryClient.clear();
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handler);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handler);
  }, [queryClient]);

  const login = async (email: string, password: string) => {
    const { user: loggedIn } = await loginMutation.mutateAsync({ email, password });
    queryClient.setQueryData(['me'], loggedIn);
    return loggedIn;
  };

  const logout = async () => {
    await logoutMutation.mutateAsync();
    queryClient.setQueryData(['me'], null);
    queryClient.clear();
  };

  return (
    <AuthContext.Provider value={{ user: user ?? null, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
