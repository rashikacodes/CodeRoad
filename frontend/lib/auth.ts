"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
  goal: "placement" | "mastery";
}

const TOKEN_KEY = "cr_token";
const USER_KEY = "cr_user";

const listeners = new Set<() => void>();
let cachedRawUser: string | null = null;
let cachedUser: User | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === TOKEN_KEY || e.key === USER_KEY || e.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getUserSnapshot(): User | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  const token = window.localStorage.getItem(TOKEN_KEY);
  if (!raw || !token) {
    cachedRawUser = null;
    cachedUser = null;
    return null;
  }
  if (raw === cachedRawUser) return cachedUser;
  try {
    cachedRawUser = raw;
    cachedUser = JSON.parse(raw) as User;
    return cachedUser;
  } catch {
    cachedRawUser = null;
    cachedUser = null;
    return null;
  }
}

function getServerSnapshot(): User | null {
  return null;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
  return getUserSnapshot();
}

export function setSession(token: string, user: User): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  cachedRawUser = null;
  cachedUser = null;
  notify();
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  cachedRawUser = null;
  cachedUser = null;
  notify();
}

export function useAuthUser(): User | null {
  const router = useRouter();
  const user = useSyncExternalStore(subscribe, getUserSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!getToken() || !getUser()) {
      router.push("/login");
    }
  }, [router]);

  return user;
}
