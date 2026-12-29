"use client";

import { ArrowRight, Mail } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";

import { AuthField, AuthPasswordField } from "@/components/auth/AuthFields";
import { AuthShell, DISPLAY_FONT_CLASS } from "@/components/auth/AuthShell";

interface RegistrationValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}

const EMPTY_VALUES: RegistrationValues = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  passwordConfirmation: "",
};

export default function RegisterPage() {
  const [values, setValues] = useState<RegistrationValues>(EMPTY_VALUES);

  const update = (key: keyof RegistrationValues, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
  };

  return (
    <AuthShell>
      <h1
        className={`${DISPLAY_FONT_CLASS} text-3xl font-semibold tracking-tight text-balance text-[#123b32] sm:text-4xl lg:text-5xl`}
      >
        Crea tu cuenta
      </h1>
      <p className="mt-2 text-base text-slate-600 sm:text-lg">
        Regístrate como terapeuta para acceder a tu espacio clínico.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <AuthField
            id="first-name"
            name="firstName"
            label="Nombres"
            autoComplete="given-name"
            value={values.firstName}
            onChange={(e) => update("firstName", e.target.value)}
          />
          <AuthField
            id="last-name"
            name="lastName"
            label="Apellidos"
            autoComplete="family-name"
            value={values.lastName}
            onChange={(e) => update("lastName", e.target.value)}
          />
        </div>
        <AuthField
          id="email"
          name="email"
          type="email"
          label="Correo electrónico"
          icon={Mail}
          autoComplete="email"
          spellCheck={false}
          placeholder="nombre@consultorio.com"
          value={values.email}
          onChange={(e) => update("email", e.target.value)}
        />
        <AuthPasswordField
          id="password"
          name="password"
          label="Contraseña"
          autoComplete="new-password"
          placeholder="Crea tu contraseña"
          value={values.password}
          onChange={(e) => update("password", e.target.value)}
        />
        <AuthPasswordField
          id="password-confirmation"
          name="passwordConfirmation"
          label="Repite tu contraseña"
          autoComplete="new-password"
          placeholder="Repite tu contraseña"
          value={values.passwordConfirmation}
          onChange={(e) => update("passwordConfirmation", e.target.value)}
        />
        <button
          type="submit"
          className="group flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#123b32] px-4 py-3 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgba(18,59,50,0.6)] transition hover:bg-[#174b3f]"
        >
          Crear mi cuenta
          <ArrowRight
            className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-slate-600">
        ¿Ya tienes una cuenta?{" "}
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-full px-2 font-semibold text-[#123b32] underline decoration-[#688f81] underline-offset-4 transition hover:bg-[#123b32]/5"
        >
          Iniciar sesión
        </Link>
      </p>
    </AuthShell>
  );
}
