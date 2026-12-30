"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Pencil, RefreshCw, Search, ShieldCheck, Stethoscope } from "lucide-react";

import { AuthGuard } from "@/components/AuthGuard";
import { ModalDialog } from "@/components/ModalDialog";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { RoleName, User } from "@/types/api";

const ROLE_LABEL: Record<RoleName, string> = {
  admin: "Administrador",
  therapist: "Terapeuta",
};

const LABEL_CLASS = "mb-1 block text-sm font-medium text-slate-800";

const FIELD_CLASS =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/30";

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-EC", { dateStyle: "medium" });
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

function toSaveError(err: unknown): string {
  if (err instanceof HttpError) {
    if (err.status === 404 || err.status === 409) return err.detail;
    if (err.status === 422) return "Revisa el nombre y el correo.";
  }
  return "No se pudieron guardar los cambios. Inténtalo de nuevo.";
}

interface EditAccountFormProps {
  account: User;
  onSaved: (account: User) => void;
  onCancel: () => void;
}

function EditAccountForm({ account, onSaved, onCancel }: EditAccountFormProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("full_name")).trim();
    const email = String(form.get("email")).trim();
    const role = String(form.get("role_name"));
    setSaving(true);
    setError("");
    try {
      onSaved(
        await httpClient.patch<User>(`/auth/users/${account.id}`, {
          full_name: fullName === account.full_name ? undefined : fullName,
          email: email === account.email ? undefined : email,
          role_name: role === account.role ? undefined : role,
        }),
      );
    } catch (err) {
      setError(toSaveError(err));
      setSaving(false);
    }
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
        <label htmlFor="account-role" className={LABEL_CLASS}>
          Rol
        </label>
        <select
          id="account-role"
          name="role_name"
          defaultValue={account.role}
          className={`${FIELD_CLASS} w-full`}
        >
          <option value="admin">Administrador</option>
          <option value="therapist">Terapeuta</option>
        </select>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800"
        >
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {saving ? "Guardando..." : "Guardar cambios"}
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
  const [editing, setEditing] = useState<User | null>(null);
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

  const count = (target: RoleName) =>
    loading || failed ? null : people.filter((p) => p.role === target).length;

  const openEditor = (account: User) => {
    setNotice("");
    setEditing(account);
  };

  const handleSaved = (account: User) => {
    setPeople((list) => list.map((person) => (person.id === account.id ? account : person)));
    setNotice(`Cuenta de ${account.full_name} actualizada.`);
    setEditing((current) => (current?.id === account.id ? null : current));
    onAccountUpdated(account);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Usuarios y roles</h1>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <RoleCard role="admin" count={count("admin")} />
        <RoleCard role="therapist" count={count("therapist")} />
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
          <select
            aria-label="Rol"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className={FIELD_CLASS}
          >
            <option value="">Todos los roles</option>
            <option value="admin">Administrador</option>
            <option value="therapist">Terapeuta</option>
          </select>
          <select
            aria-label="Estado"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={FIELD_CLASS}
          >
            <option value="">Todos los estados</option>
            <option value="active">Activa</option>
            <option value="inactive">Inactiva</option>
          </select>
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
                      <button
                        type="button"
                        aria-label={`Editar cuenta de ${person.full_name}`}
                        onClick={() => openEditor(person)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ModalDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Editar cuenta"
        titleId="edit-account-title"
      >
        {editing && (
          <EditAccountForm
            key={editing.id}
            account={editing}
            onSaved={handleSaved}
            onCancel={() => setEditing(null)}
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
