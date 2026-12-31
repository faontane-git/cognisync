import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import type { FormError } from "@/components/auth/AuthFormError";
import { saveSession } from "@/lib/auth";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { TokenResponse } from "@/types/api";

const AUTH_TIMEOUT_MS = 10_000;

const SERVER_UNAVAILABLE: FormError = {
  title: "El servidor no responde",
  message: "No fue posible conectar con CogniSync. Revisa tu conexión e inténtalo de nuevo.",
  canRetry: true,
};

export function useAuthSubmit(path: string, toFormError: (error: HttpError) => FormError) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const requestInFlight = useRef(false);

  const submit = async (body: Record<string, string>) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setError(null);
    setSubmitting(true);
    try {
      const payload = await httpClient.post<TokenResponse>(path, body, {
        skipAuth: true,
        signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
      });
      saveSession(payload.access_token, payload.user);
      router.replace(payload.user.role === "admin" ? "/admin" : "/");
    } catch (err) {
      setError(err instanceof HttpError && err.status < 500 ? toFormError(err) : SERVER_UNAVAILABLE);
      setSubmitting(false);
      requestInFlight.current = false;
    }
  };

  return { submit, submitting, error, setError };
}
