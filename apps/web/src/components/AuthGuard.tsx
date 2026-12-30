"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { getAccessToken, getStoredUser, saveSession } from "@/lib/auth";
import { httpClient } from "@/lib/httpClient";
import type { RoleName, User } from "@/types/api";

interface AuthGuardProps {
  role?: RoleName;
  children: (user: User, updateUser: (user: User) => void) => React.ReactNode;
}

export function AuthGuard({ children, role = "therapist" }: AuthGuardProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    const cached = getStoredUser();

    if (!token) {
      router.replace("/login");
      return;
    }

    if (cached) {
      setUser(cached);
    }

    httpClient
      .get<User>("/auth/me")
      .then((freshUser) => {
        saveSession(token, freshUser);
        setUser(freshUser);
      })
      .catch(() => {
        router.replace("/login");
      })
      .finally(() => {
        setChecking(false);
      });
  }, [router]);

  const updateUser = (updated: User) => {
    const token = getAccessToken();
    if (token) saveSession(token, updated);
    setUser(updated);
  };

  if (checking && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--cs-bg)]">
        <p className="text-sm font-medium text-slate-600">Validando sesión...</p>
      </div>
    );
  }

  if (!user) return null;

  if (user.role !== role) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--cs-bg)] px-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Acceso denegado</h1>
        <p className="max-w-sm text-sm text-slate-600">
          Tu cuenta no tiene permiso para ver esta página.
        </p>
        <Link
          href={user.role === "admin" ? "/admin" : "/"}
          className="inline-flex min-h-11 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Ir a mi panel
        </Link>
      </main>
    );
  }

  return <AppShell user={user}>{children(user, updateUser)}</AppShell>;
}
