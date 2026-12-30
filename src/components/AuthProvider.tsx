"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Role } from "@/lib/constants";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string | null;
  phone: string | null;
  isActive: boolean;
}

interface AuthContextValue {
  user: ClientUser | null;
  loading: boolean;
  unreadNotifications: number;
  refreshUser: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  unreadNotifications: 0,
  refreshUser: async () => {},
  refreshUnread: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUnreadNotifications(data.unreadCount ?? 0);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        if (data.user) {
          refreshUnread();
        } else {
          setUnreadNotifications(0);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [refreshUnread]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setUnreadNotifications(0);
    window.location.href = "/";
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, unreadNotifications, refreshUser, refreshUnread, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
