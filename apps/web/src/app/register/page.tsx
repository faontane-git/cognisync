"use client";

import { Mail, UserRound } from "lucide-react";
import { FormEvent, useState } from "react";

import { AuthSubmitButton, AuthSwitchLink } from "@/components/auth/AuthActions";
import { AuthField, AuthPasswordField } from "@/components/auth/AuthFields";
import { AuthFormError, type FormError } from "@/components/auth/AuthFormError";
import { AuthLoadingScreen, AuthShell, DISPLAY_FONT_CLASS } from "@/components/auth/AuthShell";
import { useAuthSubmit } from "@/components/auth/useAuthSubmit";
import type { HttpError } from "@/lib/httpClient";

const FORM_ID = "register-form";
const PASSWORD_HINT_ID = "password-hint";

const FIELD_ERRORS: Record<string, string> = {
  full_name: "Escribe tus nombres y apellidos.",
  email: "Escribe un correo electrónico válido.",
  password:
    "Usa una contraseña de entre 8 y 72 caracteres. Las tildes, la ñ y los emojis cuentan más de uno para el máximo.",
};

function toFormError(err: HttpError): FormError {
  if (err.status === 409) {
    return {
      title: "Este correo ya está registrado",
      message: "Inicia sesión con tu cuenta o usa otro correo.",
    };
  }
  if (err.status === 429) {
    return {
      title: "Demasiados intentos de registro",
      message: "Se alcanzó el límite de registros desde tu conexión. Inténtalo más tarde.",
    };
  }
  const messages = err.invalidFields.map((field) => FIELD_ERRORS[field]).filter(Boolean);
  if (messages.length > 0) {
    return { title: "Revisa tus datos", message: messages.join(" ") };
  }
  return { title: "No se pudo crear la cuenta", message: "Inténtalo de nuevo en unos minutos." };
}

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { submit, submitting, error } = useAuthSubmit("/auth/register", toFormError);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit({ full_name: fullName, email, password });
  };

  if (submitting) return <AuthLoadingScreen />;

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

      {error && <AuthFormError error={error} formId={FORM_ID} />}

      <form id={FORM_ID} onSubmit={handleSubmit} className="mt-8 space-y-5">
        <AuthField
          id="full-name"
          name="full_name"
          label="Nombres y apellidos"
          icon={UserRound}
          autoComplete="name"
          minLength={2}
          maxLength={150}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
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
        <div>
          <AuthPasswordField
            id="password"
            name="password"
            label="Contraseña"
            autoComplete="new-password"
            placeholder="Crea tu contraseña"
            minLength={8}
            aria-describedby={PASSWORD_HINT_ID}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id={PASSWORD_HINT_ID} className="mt-1.5 text-sm text-slate-600">
            Mínimo 8 caracteres.
          </p>
        </div>
        <AuthSubmitButton>Crear mi cuenta</AuthSubmitButton>
      </form>

      <AuthSwitchLink question="¿Ya tienes una cuenta?" href="/login" label="Iniciar sesión" />
    </AuthShell>
  );
}
