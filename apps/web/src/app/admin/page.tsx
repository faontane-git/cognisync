"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, ShieldCheck, Stethoscope } from "lucide-react";

import { AuthGuard } from "@/components/AuthGuard";
import { httpClient } from "@/lib/httpClient";
import type { RoleName, User } from "@/types/api";

const ROLE_LABEL: Record<RoleName, string> = {
  admin: "Administrador",
  therapist: "Terapeuta",
};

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

function Directory() {
  const [people, setPeople] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");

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

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Usuarios y roles</h1>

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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminPage() {
  return <AuthGuard role="admin">{() => <Directory />}</AuthGuard>;
}
