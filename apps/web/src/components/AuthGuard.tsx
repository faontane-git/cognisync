"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { getAccessToken, getStoredUser, saveSession } from "@/lib/auth";
import { httpClient } from "@/lib/httpClient";
import type { User } from "@/types/api";

interface AuthGuardProps {
  children: (user: User) => React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // HINT (Estudiantes): Validación optimista + revalidación real: mostramos rápido con caché
    // local si existe, pero siempre confirmamos el JWT contra `GET /auth/me` en FastAPI.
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

  if (checking && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--cs-bg)]">
        <p className="text-sm font-medium text-slate-600">Validando sesión clínica...</p>
      </div>
    );
  }

  if (!user) return null;

  return <AppShell user={user}>{children(user)}</AppShell>;
}
