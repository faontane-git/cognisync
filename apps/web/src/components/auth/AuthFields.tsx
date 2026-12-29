"use client";

import { ChevronDown, Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

const CONTROL_CLASS =
  "min-h-13 w-full rounded-2xl border border-[#d9e0da] bg-white py-3 pr-4 text-base text-slate-900 shadow-[0_1px_2px_rgba(18,59,50,0.04)] transition placeholder:text-slate-400 hover:border-[#b8c6bd] focus:border-[#688f81] focus:outline-none focus:ring-4 focus:ring-[#688f81]/15";
const ICON_CLASS = "pointer-events-none absolute left-4 h-5 w-5 text-[#688f81]";
const LABEL_CLASS = "mb-1.5 block text-sm font-semibold text-slate-800";

interface FieldFrameProps {
  id: string;
  label: string;
  optional?: boolean;
  children: ReactNode;
}

function FieldFrame({ id, label, optional, children }: FieldFrameProps) {
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
        {optional && <span className="ml-1 font-normal text-slate-500">(opcional)</span>}
      </label>
      <div className="relative flex items-center">{children}</div>
    </div>
  );
}

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  icon?: LucideIcon;
  optional?: boolean;
}

export function AuthField({ id, label, icon: Icon, optional, className = "", ...input }: AuthFieldProps) {
  return (
    <FieldFrame id={id} label={label} optional={optional}>
      {Icon && <Icon className={ICON_CLASS} aria-hidden="true" />}
      <input
        id={id}
        required={!optional}
        {...input}
        className={`${CONTROL_CLASS} ${Icon ? "pl-12" : "pl-4"} ${className}`}
      />
    </FieldFrame>
  );
}

interface AuthPasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label: string;
}

export function AuthPasswordField({ id, label, ...input }: AuthPasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <FieldFrame id={id} label={label}>
      <Lock className={ICON_CLASS} aria-hidden="true" />
      <input
        id={id}
        required
        {...input}
        type={visible ? "text" : "password"}
        className={`${CONTROL_CLASS} pr-12 pl-12`}
      />
      <button
        type="button"
        aria-pressed={visible}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-1.5 inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
      >
        {visible ? (
          <EyeOff className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Eye className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
    </FieldFrame>
  );
}

interface AuthSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  children: ReactNode;
}

export function AuthSelect({ id, label, children, ...select }: AuthSelectProps) {
  return (
    <FieldFrame id={id} label={label}>
      <select id={id} required {...select} className={`${CONTROL_CLASS} appearance-none pl-4 pr-11`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 h-5 w-5 text-[#688f81]" aria-hidden="true" />
    </FieldFrame>
  );
}
