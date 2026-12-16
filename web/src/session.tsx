import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

export interface Me {
  user: { id: number; email: string; name: string; role: "agency" | "brand" | "creator"; team_role: string | null; brand_id: number | null; creator_id: number | null };
  creator?: any;
  brand?: any;
  unread: number;
  agency_name: string;
}

const Ctx = createContext<{ me: Me | null; loading: boolean; refresh: () => Promise<void>; setMe: (m: Me | null) => void; logout: () => Promise<void> }>({
  me: null, loading: true, refresh: async () => {}, setMe: () => {}, logout: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      setMe(await api.get<Me>("/api/auth/me"));
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);
  const logout = useCallback(async () => {
    await api.post("/api/auth/logout").catch(() => {});
    setMe(null);
  }, []);
  useEffect(() => {
    void refresh();
    const out = () => setMe(null);
    window.addEventListener("rk:logout", out);
    return () => window.removeEventListener("rk:logout", out);
  }, [refresh]);
  return <Ctx.Provider value={{ me, loading, refresh, setMe, logout }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
export const homeOf = (role?: string) => (role === "agency" ? "/agencia" : role === "brand" ? "/marca" : "/app");
