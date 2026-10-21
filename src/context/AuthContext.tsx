import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
} from "react";
import api from "../lib/api";

export interface AuthUser {
  email: string;
  name: string;
  sub: number;
  role?: string[];
  all_permissions?: string[];
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (user: AuthUser) => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

function parseJwt(token: string): AuthUser | null {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64)) as AuthUser;
  } catch {
    return null;
  }
}

const TOKEN_KEY = "invoice_access_token";
const USER_KEY = "invoice_user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    const storedUser = localStorage.getItem(USER_KEY);
    if (stored) {
      try {
        const user = storedUser ? JSON.parse(storedUser) : parseJwt(stored);
        return { token: stored, user };
      } catch (e) {
        return { token: stored, user: null };
      }
    }
    return { token: null, user: null };
  });

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await api.post("/auth/login", { email, password });
      const data = res.data;

      const token: string = data?.data?.token ?? data?.access_token ?? data?.token;
      const user: AuthUser = data?.data?.user ?? data?.user;

      if (!token) throw new Error("No token received from server");

      localStorage.setItem(TOKEN_KEY, token);
      if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      }
      setState({ token, user });
    } catch (err: any) {
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setState({ token: null, user: null });
  }, []);

  const updateUser = useCallback((newUser: AuthUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(newUser));
    setState(prev => ({ ...prev, user: newUser }));
  }, []);

  return (
    <AuthContext.Provider
      value={{ ...state, login, logout, updateUser, isAuthenticated: !!state.token }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
