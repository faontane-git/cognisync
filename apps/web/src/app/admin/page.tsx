"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  CircleCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";

import { AuthGuard } from "@/components/AuthGuard";
import { ModalDialog } from "@/components/ModalDialog";
import { Select, type SelectOption } from "@/components/Select";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { RoleName, User } from "@/types/api";

const ROLE_LABEL: Record<RoleName, string> = {
  admin: "Administrador",
  therapist: "Terapeuta",
};

const LABEL_CLASS = "mb-1 block text-sm font-medium text-slate-800";

const FIELD_CLASS =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/30";

const ROLE_OPTIONS: SelectOption[] = [
  { value: "", label: "Todos los roles" },
  { value: "admin", label: "Administrador" },
  { value: "therapist", label: "Terapeuta" },
];

const ACCOUNT_ROLE_OPTIONS: SelectOption[] = ROLE_OPTIONS.slice(1);

const STATUS_OPTIONS: SelectOption[] = [
  { value: "", label: "Todos los estados" },
  { value: "active", label: "Activa" },
  { value: "inactive", label: "Inactiva" },
];

interface AccountChanges {
  full_name?: string;
  email?: string;
  role_name?: string;
}

interface NewAccount {
  full_name: string;
  email: string;
  password: string;
  role_name: string;
}

const TOAST_VISIBLE_MS = 4000;
const TOAST_EXIT_MS = 300;

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-EC", { dateStyle: "medium" });
}

function statusErrorMessage(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 409) return "El estado de la cuenta ya cambió. Actualiza el directorio.";
    if (error.status === 403) return "Solo se pueden modificar cuentas de terapeutas.";
    if (error.status === 404) return "La cuenta ya no existe.";
  }
  return "No se pudo cambiar el estado de la cuenta. Inténtalo de nuevo.";
}

function saveErrorMessage(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 404 || error.status === 409) return error.detail;
    if (error.status === 422) return "Revisa el nombre y el correo.";
  }
  return "No se pudieron guardar los cambios. Inténtalo de nuevo.";
}

function createErrorMessage(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 409) return error.detail;
    if (error.status === 422) return "Revisa el nombre, el correo y la contraseña (mínimo 8 caracteres).";
  }
  return "No se pudo crear la cuenta. Inténtalo de nuevo.";
}

function RoleCard({ role, count }: { role: RoleName; count: number | null }) {
  const Icon = role === "admin" ? ShieldCheck : Stethoscope;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-2xl font-bold text-slate-900">{count ?? "—"}</p>
        <p className="text-sm text-slate-600">
          {role === "admin" ? "Administradores" : "Terapeutas"}
        </p>
      </div>
    </div>
  );
}

function Toast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(onDismiss, TOAST_EXIT_MS);
    return () => clearTimeout(timer);
  }, [leaving, onDismiss]);

  return (
    <div
      className={`pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl bg-slate-900 py-3 pl-4 pr-2 text-sm font-medium text-white shadow-lg transition duration-300 ease-out motion-reduce:transition-none starting:translate-x-full starting:opacity-0 ${
        leaving ? "translate-x-[120%] opacity-0" : "translate-x-0 opacity-100"
      }`}
    >
      <CircleCheck className="h-5 w-5 shrink-0 text-teal-300" aria-hidden="true" />
      <span>{message}</span>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={() => setLeaving(true)}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

interface EditAccountFormProps {
  account: User;
  saving: boolean;
  error: string;
  onSave: (changes: AccountChanges) => void;
  onCancel: () => void;
}

function EditAccountForm({ account, saving, error, onSave, onCancel }: EditAccountFormProps) {
  const [role, setRole] = useState<string>(account.role);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("full_name")).trim();
    const email = String(form.get("email")).trim();
    onSave({
      full_name: fullName === account.full_name ? undefined : fullName,
      email: email === account.email ? undefined : email,
      role_name: role === account.role ? undefined : role,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="account-name" className={LABEL_CLASS}>
          Nombres y apellidos
        </label>
        <input
          id="account-name"
          name="full_name"
          type="text"
          required
          minLength={2}
          maxLength={150}
          defaultValue={account.full_name}
          className={`${FIELD_CLASS} w-full`}
        />
      </div>
      <div>
        <label htmlFor="account-email" className={LABEL_CLASS}>
          Correo electrónico
        </label>
        <input
          id="account-email"
          name="email"
          type="email"
          required
          defaultValue={account.email}
          className={`${FIELD_CLASS} w-full`}
        />
      </div>
      <div>
        <p className={LABEL_CLASS}>Rol</p>
        <Select label="Rol" value={role} options={ACCOUNT_ROLE_OPTIONS} onChange={setRole} />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-12 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {saving ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}

interface CreateAccountFormProps {
  saving: boolean;
  error: string;
  onCreate: (account: NewAccount) => void;
  onCancel: () => void;
}

function CreateAccountForm({ saving, error, onCreate, onCancel }: CreateAccountFormProps) {
  const [role, setRole] = useState("therapist");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onCreate({
      full_name: String(form.get("full_name")).trim(),
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
      role_name: role,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="new-account-name" className={LABEL_CLASS}>
          Nombres y apellidos
        </label>
        <input
          id="new-account-name"
          name="full_name"
          type="text"
          required
          minLength={2}
          maxLength={150}
          autoComplete="off"
          className={`${FIELD_CLASS} w-full`}
        />
      </div>
      <div>
        <label htmlFor="new-account-email" className={LABEL_CLASS}>
          Correo electrónico
        </label>
        <input
          id="new-account-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          className={`${FIELD_CLASS} w-full`}
        />
      </div>
      <div>
        <label htmlFor="new-account-password" className={LABEL_CLASS}>
          Contraseña inicial
        </label>
        <input
          id="new-account-password"
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          className={`${FIELD_CLASS} w-full`}
        />
        <p className="mt-1 text-xs text-slate-600">Mínimo 8 caracteres. Compártela por un canal seguro.</p>
      </div>
      <div>
        <p className={LABEL_CLASS}>Rol</p>
        <Select label="Rol" value={role} options={ACCOUNT_ROLE_OPTIONS} onChange={setRole} />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-12 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {saving ? "Creando…" : "Crear cuenta"}
        </button>
      </div>
    </form>
  );
}

function Directory({ onAccountUpdated }: { onAccountUpdated: (account: User) => void }) {
  const [people, setPeople] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [target, setTarget] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [creating, setCreating] = useState(false);
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    httpClient
      .get<User[]>("/auth/users", { signal: controller.signal })
      .then(setPeople)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    return people.filter(
      (person) =>
        (!role || person.role === role) &&
        (!status || person.is_active === (status === "active")) &&
        normalize(`${person.full_name} ${person.email}`).includes(needle),
    );
  }, [people, query, role, status]);

  const clearNotice = useCallback(() => setNotice(""), []);

  const closeConfirmation = () => {
    setTarget(null);
    setChangeError("");
  };

  const confirmChange = async () => {
    if (!target || changing) return;
    const activate = !target.is_active;
    setChanging(true);
    setChangeError("");
    try {
      const updated = await httpClient.patch<User>(`/auth/users/${target.id}/status`, {
        is_active: activate,
      });
      setPeople((list) => list.map((person) => (person.id === updated.id ? updated : person)));
      setNotice(`Cuenta de ${updated.full_name} ${activate ? "reactivada" : "desactivada"}.`);
      setTarget(null);
    } catch (error) {
      setChangeError(statusErrorMessage(error));
    } finally {
      setChanging(false);
    }
  };

  const closeEditor = () => {
    setEditing(null);
    setChangeError("");
  };

  const closeCreator = () => {
    setCreating(false);
    setChangeError("");
  };

  const createAccount = async (account: NewAccount) => {
    if (changing) return;
    setChanging(true);
    setChangeError("");
    try {
      const created = await httpClient.post<User>("/auth/users", account);
      setPeople((list) => [created, ...list]);
      setNotice(`Cuenta de ${created.full_name} creada.`);
      setCreating(false);
    } catch (error) {
      setChangeError(createErrorMessage(error));
    } finally {
      setChanging(false);
    }
  };

  const saveAccount = async (changes: AccountChanges) => {
    if (!editing || changing) return;
    setChanging(true);
    setChangeError("");
    try {
      const updated = await httpClient.patch<User>(`/auth/users/${editing.id}`, changes);
      setPeople((list) => list.map((person) => (person.id === updated.id ? updated : person)));
      setNotice(`Cuenta de ${updated.full_name} actualizada.`);
      setEditing(null);
      onAccountUpdated(updated);
    } catch (error) {
      setChangeError(saveErrorMessage(error));
    } finally {
      setChanging(false);
    }
  };

  const countByRole = (kind: RoleName) =>
    loading || failed ? null : people.filter((person) => person.role === kind).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Usuarios y roles</h1>
        <button
          type="button"
          onClick={() => {
            setNotice("");
            setCreating(true);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Crear cuenta
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <RoleCard role="admin" count={countByRole("admin")} />
        <RoleCard role="therapist" count={countByRole("therapist")} />
      </div>

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:justify-end"
      >
        {notice && <Toast key={notice} message={notice} onDismiss={clearNotice} />}
      </div>

      <section
        aria-label="Directorio de usuarios"
        className="rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <label className="relative min-w-56 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar por nombre o correo"
              placeholder="Buscar usuario"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={`${FIELD_CLASS} w-full pl-9`}
            />
          </label>
          <Select label="Rol" value={role} options={ROLE_OPTIONS} onChange={setRole} />
          <Select label="Estado" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
          <button
            type="button"
            aria-label="Actualizar usuarios"
            disabled={loading}
            onClick={() => setRevision((value) => value + 1)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <p role="status" className="p-6 text-sm text-slate-600">
            Cargando cuentas…
          </p>
        ) : failed ? (
          <p role="alert" className="p-6 text-sm text-rose-700">
            No se pudo cargar el directorio.{" "}
            <button
              type="button"
              onClick={() => setRevision((value) => value + 1)}
              className="font-semibold underline"
            >
              Reintentar
            </button>
          </p>
        ) : visible.length === 0 ? (
          <p role="status" className="p-6 text-sm text-slate-600">
            Sin coincidencias.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Usuario</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Rol</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Fecha de alta</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((person) => (
                  <tr key={person.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{person.full_name}</p>
                      <p className="text-xs text-slate-500">{person.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ROLE_LABEL[person.role]}</td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(person.created_at)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          person.is_active
                            ? "bg-teal-50 text-teal-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {person.is_active ? "Activa" : "Inactiva"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          aria-label={`Editar cuenta de ${person.full_name}`}
                          onClick={() => {
                            setNotice("");
                            setEditing(person);
                          }}
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Editar
                        </button>
                        {person.role === "therapist" && (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={person.is_active}
                            aria-label={`Cuenta de ${person.full_name}: ${person.is_active ? "desactivar" : "reactivar"}`}
                            onClick={() => {
                              setNotice("");
                              setTarget(person);
                            }}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                              person.is_active ? "bg-teal-700" : "bg-slate-300"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                                person.is_active ? "translate-x-[22px]" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalDialog
        open={target !== null}
        pending={changing}
        onClose={closeConfirmation}
        title={target?.is_active ? "Desactivar cuenta" : "Reactivar cuenta"}
        titleId="status-title"
      >
        {target && (
          <div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="font-semibold text-slate-900">{target.full_name}</p>
              <p className="text-sm text-slate-600">{target.email}</p>
            </div>
            <p className="mt-5 text-base text-slate-800">
              {target.is_active
                ? "No podrá iniciar sesión y sus sesiones abiertas se cerrarán."
                : "Podrá iniciar sesión de nuevo y verá los mismos pacientes."}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Sus expedientes y notas se conservan sin cambios.
            </p>
            {changeError && (
              <p role="alert" className="mt-4 text-sm font-medium text-rose-700">
                {changeError}
              </p>
            )}
            <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeConfirmation}
                disabled={changing}
                className="min-h-12 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmChange}
                disabled={changing}
                className={`min-h-12 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-50 ${
                  target.is_active ? "bg-rose-700 hover:bg-rose-800" : "bg-teal-700 hover:bg-teal-800"
                }`}
              >
                {changing
                  ? "Guardando…"
                  : target.is_active
                    ? "Desactivar cuenta"
                    : "Reactivar cuenta"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={creating}
        pending={changing}
        onClose={closeCreator}
        title="Crear cuenta"
        titleId="create-account-title"
      >
        {creating && (
          <CreateAccountForm
            saving={changing}
            error={changeError}
            onCreate={createAccount}
            onCancel={closeCreator}
          />
        )}
      </ModalDialog>

      <ModalDialog
        open={editing !== null}
        pending={changing}
        onClose={closeEditor}
        title="Editar cuenta"
        titleId="edit-account-title"
      >
        {editing && (
          <EditAccountForm
            account={editing}
            saving={changing}
            error={changeError}
            onSave={saveAccount}
            onCancel={closeEditor}
          />
        )}
      </ModalDialog>
    </div>
  );
}

export default function AdminPage() {
  return (
    <AuthGuard role="admin">
      {(user, updateUser) => (
        <Directory
          onAccountUpdated={(account) => {
            if (account.id === user.id) updateUser(account);
          }}
        />
      )}
    </AuthGuard>
  );
}
