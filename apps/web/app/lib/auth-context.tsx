import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { io, type Socket } from "socket.io-client";

import {
  API_ORIGIN,
  apiData,
  apiRequest,
  onAccessTokenChange,
  refreshSession,
  setAccessToken,
} from "./api";
import type { ApiUser, SessionData } from "./api";

type AuthContextValue = {
  user: ApiUser | null;
  accessToken: string | null;
  socket: Socket | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<ApiUser>;
  signUp: (fullName: string, email: string, password: string) => Promise<ApiUser>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  updateUser: (user: ApiUser) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAccessTokenChange(setAccessTokenState);
    let active = true;

    void refreshSession()
      .then((session) => {
        if (active) setUser(session.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!accessToken) {
      setSocket(null);
      return;
    }

    const connection = io(API_ORIGIN, {
      path: "/socket.io",
      auth: { accessToken },
      transports: ["websocket", "polling"],
      reconnection: true,
    });

    setSocket(connection);
    return () => {
      connection.disconnect();
      setSocket(null);
    };
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken && !isLoading) setUser(null);
  }, [accessToken, isLoading]);

  const signIn = useCallback(async (email: string, password: string) => {
    const session = await apiData<SessionData>("/auth/login", {
      method: "POST",
      retryOnUnauthorized: false,
      body: { email, password },
    });
    setUser(session.user);
    setAccessToken(session.accessToken);
    return session.user;
  }, []);

  const signUp = useCallback(
    async (fullName: string, email: string, password: string) => {
      const session = await apiData<SessionData>("/auth/register", {
        method: "POST",
        retryOnUnauthorized: false,
        body: { fullName, email, password },
      });
      setUser(session.user);
      setAccessToken(session.accessToken);
      return session.user;
    },
    [],
  );

  const signOut = useCallback(async () => {
    await apiRequest("/auth/logout", {
      method: "POST",
      retryOnUnauthorized: false,
    });
    setAccessToken(null);
    setUser(null);
  }, []);

  const signOutEverywhere = useCallback(async () => {
    await apiRequest("/auth/logout-all", { method: "POST" });
    setAccessToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((nextUser: ApiUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      socket,
      isLoading,
      signIn,
      signUp,
      signOut,
      signOutEverywhere,
      updateUser,
    }),
    [
      user,
      accessToken,
      socket,
      isLoading,
      signIn,
      signUp,
      signOut,
      signOutEverywhere,
      updateUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}
