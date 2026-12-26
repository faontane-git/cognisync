"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ initial = false }: { initial?: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = initial ? "initial-password" : "password";
  const Icon = visible ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor={id}>
        {initial ? "Contraseña inicial" : "Contraseña"}
      </label>
      <div className="password-field">
        <input
          id={id}
          className="cs-input"
          name="password"
          required
          type={visible ? "text" : "password"}
          minLength={initial ? 10 : undefined}
          autoComplete={initial ? "new-password" : "current-password"}
          aria-describedby={initial ? "password-hint" : undefined}
        />
        <button
          type="button"
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          <Icon aria-hidden />
        </button>
      </div>
      {initial && (
        <small id="password-hint">
          Mínimo 10 caracteres. Compártela por un canal privado.
        </small>
      )}
    </div>
  );
}
