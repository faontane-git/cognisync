"use client";

import { ArrowLeft, ArrowRight, Check, Circle, Mail } from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import { AuthField, AuthPasswordField } from "@/components/auth/AuthFields";
import { AuthShell, DISPLAY_FONT_CLASS } from "@/components/auth/AuthShell";

const TOTAL_STEPS = 2;
const STEP_TITLES = ["Cuéntanos sobre ti", "Protege tu cuenta"];

const PASSWORD_RULES = [
  { label: "Al menos 10 caracteres", test: (value: string) => value.length >= 10 },
  { label: "Una letra mayúscula", test: (value: string) => /[A-ZÁÉÍÓÚÑ]/.test(value) },
  { label: "Una letra minúscula", test: (value: string) => /[a-záéíóúñ]/.test(value) },
  { label: "Un número", test: (value: string) => /\d/.test(value) },
  { label: "Un símbolo (por ejemplo ! @ # $ %)", test: (value: string) => /[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ\s]/.test(value) },
];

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

function StepProgress({ step }: { step: number }) {
  return (
    <div className="mb-6">
      <p className="mb-2 text-sm font-semibold text-[#688f81]">
        Paso {step} de {TOTAL_STEPS}
      </p>
      <div className="flex gap-2" aria-hidden="true">
        {STEP_TITLES.map((title, index) => (
          <span
            key={title}
            className={`h-1.5 flex-1 rounded-full ${index < step ? "bg-[#123b32]" : "bg-[#d9e0da]"}`}
          />
        ))}
      </div>
    </div>
  );
}

function PasswordRequirements({ password }: { password: string }) {
  return (
    <ul aria-label="Requisitos de la contraseña" className="space-y-1.5 text-sm">
      {PASSWORD_RULES.map(({ label, test }) => {
        const met = test(password);
        return (
          <li
            key={label}
            className={`flex items-center gap-2 ${met ? "text-[#123b32]" : "text-slate-500"}`}
          >
            {met ? (
              <Check className="h-4 w-4 shrink-0 text-[#688f81]" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-[#b8c6bd]" aria-hidden="true" />
            )}
            {label}
            {met && <span className="visually-hidden"> (cumplido)</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<RegistrationValues>(EMPTY_VALUES);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const update = (key: keyof RegistrationValues, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < TOTAL_STEPS) {
      setStep(step + 1);
      return;
    }
    // CS-3: validar los requisitos de la contraseña y enviar el registro
  };

  return (
    <AuthShell>
      <StepProgress step={step} />
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={`${DISPLAY_FONT_CLASS} text-3xl font-semibold tracking-tight text-balance text-[#123b32] outline-none sm:text-4xl lg:text-5xl`}
      >
        {STEP_TITLES[step - 1]}
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        {step === 1 && (
          <>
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
          </>
        )}

        {step === 2 && (
          <>
            <AuthPasswordField
              id="password"
              name="password"
              label="Contraseña"
              autoComplete="new-password"
              placeholder="Crea tu contraseña"
              value={values.password}
              onChange={(e) => update("password", e.target.value)}
            />
            <PasswordRequirements password={values.password} />
            <AuthPasswordField
              id="password-confirmation"
              name="passwordConfirmation"
              label="Repite tu contraseña"
              autoComplete="new-password"
              placeholder="Repite tu contraseña"
              value={values.passwordConfirmation}
              onChange={(e) => update("passwordConfirmation", e.target.value)}
            />
          </>
        )}

        <div className="flex gap-3 pt-1">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="flex min-h-13 items-center justify-center gap-2 rounded-2xl border border-[#d9e0da] bg-white px-5 py-3 text-base font-semibold text-[#123b32] transition hover:border-[#b8c6bd] hover:bg-[#123b32]/5"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              Atrás
            </button>
          )}
          <button
            type="submit"
            className="group flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#123b32] px-4 py-3 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgba(18,59,50,0.6)] transition hover:bg-[#174b3f]"
          >
            {step < TOTAL_STEPS ? "Continuar" : "Crear mi cuenta"}
            <ArrowRight
              className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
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
