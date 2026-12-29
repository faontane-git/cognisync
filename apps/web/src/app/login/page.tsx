"use client";

import {
  ArrowRight,
  Brain,
  Eye,
  EyeOff,
  Lock,
  Mail,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { saveSession } from "@/lib/auth";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { TokenResponse } from "@/types/api";

interface FormError {
  title: string;
  message: string;
}

const INPUT_CLASS =
  "min-h-13 w-full rounded-2xl border border-[#d9e0da] bg-white py-3 pr-4 pl-12 text-base text-slate-900 shadow-[0_1px_2px_rgba(18,59,50,0.04)] transition placeholder:text-slate-400 hover:border-[#b8c6bd] focus:border-[#688f81] focus:outline-none focus:ring-4 focus:ring-[#688f81]/15";
const ICON_CLASS = "pointer-events-none absolute left-4 h-5 w-5 text-[#688f81]";
const DISPLAY = "font-[family-name:var(--font-display)]";

function toFormError(err: unknown): FormError {
  if (!(err instanceof HttpError)) {
    return {
      title: "Sin conexión",
      message: "No fue posible conectar con el servidor de CogniSync.",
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
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload = await httpClient.post<TokenResponse>(
        "/auth/login",
        { email, password },
        { skipAuth: true }
      );
      saveSession(payload.access_token, payload.user);
      router.replace("/");
    } catch (err) {
      setError(toFormError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#f5f7f3] font-[family-name:var(--font-body)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#123b32] p-12 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#d8f06a] text-[#123b32]">
            <Brain className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className={`${DISPLAY} text-xl font-semibold tracking-tight`}>CogniSync</span>
        </div>

        <div className="relative max-w-md">
          <h2
            className={`${DISPLAY} text-5xl leading-[1.05] font-semibold tracking-tight text-balance`}
          >
            Más tiempo para <span className="text-[#d8f06a]">escuchar.</span> Menos para documentar.
          </h2>
        </div>

        <div className="relative space-y-1 border-t border-white/15 pt-6 text-sm text-white/75">
          <p>Privacidad por diseño</p>
          <p>Datos cifrados</p>
          <p>Consentimiento informado</p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col lg:min-h-screen">
        <header className="relative overflow-hidden bg-[#123b32] px-6 pt-8 pb-14 text-white lg:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
              backgroundSize: "44px 44px",
            }}
          />
          <div className="relative mx-auto flex max-w-[450px] flex-col gap-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#d8f06a] text-[#123b32]">
                <Brain className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className={`${DISPLAY} text-lg font-semibold tracking-tight`}>CogniSync</span>
            </div>
            <p className={`${DISPLAY} text-2xl leading-tight font-semibold text-balance`}>
              Más tiempo para <span className="text-[#d8f06a]">escuchar.</span> Menos para documentar.
            </p>
          </div>
        </header>

      <main
        id="main-content"
        className="relative -mt-6 flex flex-1 flex-col rounded-t-3xl bg-[#f5f7f3] px-6 pt-8 pb-10 sm:px-10 lg:mt-0 lg:rounded-none lg:px-10 lg:pt-6"
      >
        <div className="mx-auto flex w-full max-w-[450px] flex-1 flex-col lg:justify-center lg:py-8">
          <h1
            className={`${DISPLAY} text-3xl font-semibold tracking-tight text-balance text-[#123b32] sm:text-4xl lg:text-5xl`}
          >
            Bienvenido de vuelta
          </h1>
          <p className="mt-2 text-base text-slate-600 sm:text-lg">
            Inicia sesión con tus datos para acceder a tu espacio clínico.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{error.title}</p>
                <p className="mt-0.5">{error.message}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-800">
                Correo electrónico
              </label>
              <div className="relative flex items-center">
              <Mail className={ICON_CLASS} aria-hidden="true" />
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck={false}
                placeholder="nombre@consultorio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLASS}
              />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-800">
                Contraseña
              </label>
              <div className="relative flex items-center">
                <Lock className={ICON_CLASS} aria-hidden="true" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                                    autoComplete="current-password"
                  placeholder="Tu contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT_CLASS} pr-12`}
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

            <button
              type="submit"
              disabled={submitting}
              className="group flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#123b32] px-4 py-3 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgba(18,59,50,0.6)] transition hover:bg-[#174b3f] disabled:opacity-60"
            >
              {submitting ? "Ingresando..." : "Entrar a mi espacio"}
              {!submitting && (
                <ArrowRight
                  className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-slate-600">
            ¿Primera vez aquí?{" "}
            <Link
              href="/register"
              className="inline-flex min-h-11 items-center rounded-full px-2 font-semibold text-[#123b32] underline decoration-[#688f81] underline-offset-4 transition hover:bg-[#123b32]/5"
            >
              Crear cuenta
            </Link>
          </p>


        </div>
      </main>
      </div>
    </div>
  );
}
