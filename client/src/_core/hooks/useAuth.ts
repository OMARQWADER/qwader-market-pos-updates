import { useCallback } from "react";

type UseAuthOptions = { redirectOnUnauthenticated?: boolean; redirectPath?: string };

type LocalUser = {
  id: number;
  openId: string;
  name: string;
  email: null;
  loginMethod: string;
  role: "admin";
  createdAt: Date;
  updatedAt: Date;
  lastSignedIn: Date;
};

const now = new Date();
const localUser: LocalUser = {
  id: 1,
  openId: "local-owner",
  name: "مالك المحل",
  email: null,
  loginMethod: "local",
  role: "admin",
  createdAt: now,
  updatedAt: now,
  lastSignedIn: now,
};

export function useAuth(_options?: UseAuthOptions) {
  const logout = useCallback(async () => undefined, []);
  return {
    user: localUser,
    loading: false,
    error: null,
    isAuthenticated: true,
    logout,
    refresh: async () => localUser,
  };
}
