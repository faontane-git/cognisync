"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Brand } from "./Brand";
import { AppShell } from "@/components/AppShell";
import { getAccessToken, saveSession } from "@/lib/auth";
import { httpClient } from "@/lib/httpClient";
import type { RoleName, User } from "@/types/api";

interface AuthGuardProps {
  role?: RoleName;
  children: (user: User) => React.ReactNode;
}

export function AuthGuard({ children, role = "therapist" }: AuthGuardProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    const checkSession = () => {
      if (token !== getAccessToken()) window.location.replace("/login");
    };
    window.addEventListener("storage", checkSession);
    httpClient
      .get<User>("/auth/me", { signal: controller.signal })
      .then((fresh) => {
        if (controller.signal.aborted || token !== getAccessToken()) return;
        saveSession(token, fresh);
        setUser(fresh);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (!getAccessToken()) router.replace("/login");
        else setFailed(true);
      });
    return () => {
      controller.abort();
      window.removeEventListener("storage", checkSession);
    };
  }, [router]);

  if (failed || (user && user.role !== role)) {
    return (
      <main className="work access-state grid place-content-center justify-items-center gap-5 px-6 text-center">
        <Brand />
        <h1 className="text-2xl font-semibold">
          {failed ? "No se pudo verificar tu sesión" : "Acceso denegado"}
        </h1>
        {failed ? (
          <button className="primary" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        ) : (
          <Link
            className="primary"
            href={user?.role === "admin" ? "/admin" : "/"}
          >
            Ir a mi panel
          </Link>
        )}
      </main>
    );
  }
  if (!user)
    return (
      <p role="status" className="work grid place-items-center">
        Verificando sesión…
      </p>
    );
  return <AppShell user={user}>{children(user)}</AppShell>;
}
