"use client";

import { Mail } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

import { AuthSubmitButton, AuthSwitchLink } from "@/components/auth/AuthActions";
import { AuthField, AuthPasswordField } from "@/components/auth/AuthFields";
import { AuthFormError, type FormError } from "@/components/auth/AuthFormError";
import { AuthLoadingScreen, AuthShell, DISPLAY_FONT_CLASS } from "@/components/auth/AuthShell";
import { useAuthSubmit } from "@/components/auth/useAuthSubmit";
import type { HttpError } from "@/lib/httpClient";

const FORM_ID = "login-form";
const MINUTE_MS = 60_000;

function formatUnlockTime(lockedUntil: string): string {
  const nextFullMinute = Math.ceil(Date.parse(lockedUntil) / MINUTE_MS) * MINUTE_MS;
  return new Date(nextFullMinute).toLocaleTimeString("es-EC", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function toFormError(err: HttpError): FormError {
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { submit, submitting, error, setError } = useAuthSubmit("/auth/login", toFormError);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("session") === "ended") {
      setError({
        title: "Tu sesión terminó",
        message: "Vuelve a iniciar sesión o consulta al administrador de tu clínica.",
      });
    }
  }, [setError]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit({ email, password });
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

      {error && <AuthFormError error={error} formId={FORM_ID} />}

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
        <AuthSubmitButton>Entrar a mi espacio</AuthSubmitButton>
      </form>

      <AuthSwitchLink question="¿Primera vez aquí?" href="/register" label="Crear cuenta" />
    </AuthShell>
  );
}
