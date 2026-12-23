import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, loadToken, saveToken, User } from './api';

type Ctx = { user: User | null; ready: boolean; login: (e: string, p: string) => Promise<void>; register: (b: { email: string; password: string; name: string; phone: string; role: 'customer' | 'courier' }) => Promise<void>; logout: () => Promise<void> };
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      try { if (await loadToken()) setUser((await api<{ user: User }>('GET', '/me')).user); } catch { await saveToken(null); }
      setReady(true);
    })();
  }, []);
  const finish = async (r: { token: string; user: User }) => { await saveToken(r.token); setUser(r.user); };
  return (
    <AuthCtx.Provider value={{
      user, ready,
      login: async (email, password) => finish(await api('POST', '/auth/login', { email, password })),
      register: async (b) => finish(await api('POST', '/auth/register', b)),
      logout: async () => { await saveToken(null); setUser(null); },
    }}>{children}</AuthCtx.Provider>
  );
}
