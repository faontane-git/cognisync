import type { User } from "@/types/api";

const TOKEN_KEY = "cognisync_access_token";
const USER_KEY = "cognisync_user";

// HINT (Estudiantes): Siempre verificamos `typeof window === "undefined"` antes de tocar
// `localStorage` porque Next.js pre-renderiza componentes en Node/SSR donde `window` no existe.
// En producción avanzada, evalúen migrar el JWT a cookies `HttpOnly; Secure; SameSite=Lax`.
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: User): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}
