"use client";

import { ArrowRight, Mail, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";

import { AuthField, AuthPasswordField } from "@/components/auth/AuthFields";
import { AuthLoadingScreen, AuthShell, DISPLAY_FONT_CLASS } from "@/components/auth/AuthShell";
import { saveSession } from "@/lib/auth";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { TokenResponse } from "@/types/api";

const FORM_ID = "login-form";
const LOGIN_TIMEOUT_MS = 10_000;
const MINUTE_MS = 60_000;

interface FormError {
  title: string;
  message: string;
  canRetry?: boolean;
}

function formatUnlockTime(lockedUntil: string): string {
  const nextFullMinute = Math.ceil(Date.parse(lockedUntil) / MINUTE_MS) * MINUTE_MS;
  return new Date(nextFullMinute).toLocaleTimeString("es-EC", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function focusOnMount(node: HTMLElement | null) {
  node?.focus();
}

function toFormError(err: unknown): FormError {
  if (!(err instanceof HttpError) || err.status >= 500) {
    return {
      title: "El servidor no responde",
      message: "No fue posible conectar con CogniSync. Revisa tu conexión e inténtalo de nuevo.",
      canRetry: true,
    };
  }
  if (err.lockedUntil) {
    return {
      title: "Cuenta bloqueada temporalmente",
      message: `Hubo demasiados intentos fallidos. Podrás volver a intentarlo a las ${formatUnlockTime(err.lockedUntil)}.`,
    };
  }
  if (err.status === 401 || err.status === 422) {
    return { title: "Credenciales inválidas", message: "Revisa el correo y la contraseña." };
  }
  if (err.status === 403) {
    return {
      title: "Cuenta inactiva",
      message: "Tu cuenta está desactivada. Contacta al administrador de tu clínica.",
    };
  }
  return { title: "No se pudo continuar", message: "Inténtalo de nuevo en unos minutos." };
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("session") === "ended") {
      setError({
        title: "Tu sesión terminó",
        message: "Vuelve a iniciar sesión o consulta al administrador de tu clínica.",
      });
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setError(null);
    setSubmitting(true);
    try {
      const payload = await httpClient.post<TokenResponse>(
        "/auth/login",
        { email, password },
        { skipAuth: true, signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS) }
      );
      saveSession(payload.access_token, payload.user);
      router.replace(payload.user.role === "admin" ? "/admin" : "/");
    } catch (err) {
      setError(toFormError(err));
      setSubmitting(false);
      requestInFlight.current = false;
    }
  };

  if (submitting) return <AuthLoadingScreen />;

  return (
    <AuthShell>
      <h1
        className={`${DISPLAY_FONT_CLASS} text-3xl font-semibold tracking-tight text-balance text-[#123b32] sm:text-4xl lg:text-5xl`}
      >
        Bienvenido de vuelta
      </h1>
      <p className="mt-2 text-base text-slate-600 sm:text-lg">
        Inicia sesión con tus datos para acceder a tu espacio clínico.
      </p>

      {error && (
        <div
          ref={focusOnMount}
          role="alert"
          tabIndex={-1}
          className="mt-6 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{error.title}</p>
            <p className="mt-0.5">{error.message}</p>
            {error.canRetry && (
              <button
                type="submit"
                form={FORM_ID}
                className="mt-2 min-h-11 rounded-lg border border-rose-300 bg-white px-4 py-2 font-semibold hover:bg-rose-100"
              >
                Reintentar
              </button>
            )}
          </div>
        </div>
      )}

      <form id={FORM_ID} onSubmit={handleSubmit} className="mt-8 space-y-5">
        <AuthField
          id="email"
          name="email"
          type="email"
          label="Correo electrónico"
          icon={Mail}
          autoComplete="username"
          spellCheck={false}
          placeholder="nombre@consultorio.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <AuthPasswordField
          id="password"
          name="password"
          label="Contraseña"
          autoComplete="current-password"
          placeholder="Tu contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="submit"
          className="group flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#123b32] px-4 py-3 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgba(18,59,50,0.6)] transition hover:bg-[#174b3f]"
        >
          Entrar a mi espacio
          <ArrowRight
            className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </form>
    </AuthShell>
  );
}
