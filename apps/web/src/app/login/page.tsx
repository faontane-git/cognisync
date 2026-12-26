"use client";

import { ChevronDown, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PasswordField } from "@/components/PasswordField";
import { Brand } from "@/components/Brand";
import { saveSession } from "@/lib/auth";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { TokenResponse } from "@/types/api";

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await httpClient.post<TokenResponse>(
        "/auth/login",
        {
          email: String(form.get("email")).trim(),
          password: form.get("password"),
        },
        { skipAuth: true },
      );
      saveSession(result.access_token, result.user);
      router.replace(result.user.role === "admin" ? "/admin" : "/");
    } catch (err) {
      setError(
        err instanceof HttpError && [401, 403, 422].includes(err.status)
          ? "Credenciales inválidas"
          : "No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="work sign-in">
      <section aria-labelledby="login-title">
        <div className="login-form">
          <Brand />
          <h1 id="login-title">Iniciar sesión</h1>
          <form
            onSubmit={login}
            onInput={() => setError("")}
            className="stack"
            aria-busy={busy}
          >
            <div>
              <label htmlFor="email">Correo electrónico</label>
              <input
                className="cs-input"
                name="email"
                id="email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="nombre@clinica.com"
                required
                onBlur={(e) => setEmailError(e.target.validity.typeMismatch)}
                onChange={() => setEmailError(false)}
                aria-invalid={emailError}
                aria-describedby={emailError ? "email-error" : undefined}
              />
              {emailError && (
                <p id="email-error" role="alert" className="mt-2">
                  Escribe un correo válido.
                </p>
              )}
            </div>
            <PasswordField />
            {error && (
              <p role="alert" className="flex items-center gap-2">
                <CircleAlert aria-hidden />
                {error}
              </p>
            )}
            <button className="primary" type="submit" disabled={busy}>
              {busy ? "Iniciando sesión…" : "Iniciar sesión"}
            </button>
          </form>
          <details className="access-help">
            <summary>
              ¿No tienes cuenta? <ChevronDown aria-hidden />
            </summary>
            <p>
              Pide al administrador de tu clínica que cree tu cuenta de
              terapeuta en «Usuarios y roles».
            </p>
          </details>
        </div>
      </section>
      <div aria-hidden="true" className="login-art" />
    </main>
  );
}
