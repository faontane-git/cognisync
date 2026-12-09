"use client";

import { Brain, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { saveSession } from "@/lib/auth";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { RoleName, TokenResponse } from "@/types/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [roleName, setRoleName] = useState<RoleName>("therapist");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const payload =
        mode === "login"
          ? await httpClient.post<TokenResponse>(
              "/auth/login",
              { email, password },
              { skipAuth: true }
            )
          : await httpClient.post<TokenResponse>(
              "/auth/register",
              { email, password, full_name: fullName, role_name: roleName },
              { skipAuth: true }
            );

      saveSession(payload.access_token, payload.user);
      router.replace("/");
    } catch (err) {
      if (err instanceof HttpError) {
        setErrorMessage(err.detail);
      } else {
        setErrorMessage("No fue posible conectar con el servidor de CogniSync.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-[var(--cs-bg)] to-slate-100 px-4 py-10"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Brain className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {mode === "login" ? "Iniciar sesión en CogniSync" : "Crear cuenta clínica"}
            </h1>
            <p className="text-xs text-slate-600">
              Gestión clínica de salud mental con notas SOAP/DAP
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setErrorMessage(null);
            }}
            className={`min-h-11 rounded-lg text-sm font-medium transition-colors ${
              mode === "login" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"
            }`}
          >
            Ingresar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setErrorMessage(null);
            }}
            className={`min-h-11 rounded-lg text-sm font-medium transition-colors ${
              mode === "register" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"
            }`}
          >
            Registrarse
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        {/* HINT (Estudiantes): Usamos <form> nativo con labels explícitos, `autocomplete="username"`
            y `current-password` / `new-password` para compatibilidad con gestores de contraseñas.
            La validación visual en `globals.css` usa `:user-invalid` (no `:invalid`) para no mostrar
            errores rojos antes de que el usuario termine de escribir o enviar el formulario. */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="full-name" className="mb-1 block text-sm font-medium text-slate-800">
                Nombre completo
              </label>
              <input
                id="full-name"
                name="full_name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>
          )}

          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-800">
              Correo electrónico
            </label>
            <span id="email-hint" className="mb-1 block text-xs text-slate-500">
              Formato: profesional@clinica.com
            </span>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              spellCheck={false}
              aria-describedby="email-hint"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-800">
              Contraseña
            </label>
            <span id="password-hint" className="mb-1 block text-xs text-slate-500">
              Mínimo 8 caracteres.
            </span>
            <div className="relative flex items-center">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                aria-describedby="password-hint"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-slate-300 py-2.5 pr-12 pl-3.5 text-base text-slate-900"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1.5 inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Eye className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {mode === "register" && (
            <fieldset className="rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-xs font-semibold text-slate-700">
                Rol en la clínica (RBAC)
              </legend>
              <div className="mt-1 flex flex-wrap gap-4">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-800">
                  <input
                    type="radio"
                    name="role_name"
                    value="therapist"
                    checked={roleName === "therapist"}
                    onChange={() => setRoleName("therapist")}
                    className="h-4 w-4 accent-teal-700"
                  />
                  Terapeuta
                </label>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-800">
                  <input
                    type="radio"
                    name="role_name"
                    value="admin"
                    checked={roleName === "admin"}
                    onChange={() => setRoleName("admin")}
                    className="h-4 w-4 accent-teal-700"
                  />
                  Administrador / Clínica
                </label>
              </div>
            </fieldset>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting
              ? "Procesando..."
              : mode === "login"
                ? "Iniciar sesión"
                : "Registrar y entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
