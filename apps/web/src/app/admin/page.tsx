"use client";
import { PasswordField } from "@/components/PasswordField";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import {
  ArrowDownUp,
  Eye,
  ShieldCheck,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Avatar, Permissions } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { HttpError, httpClient } from "@/lib/httpClient";
import type { User } from "@/types/api";

const roleLabel = { admin: "Administrador", therapist: "Terapeuta" };
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const date = (u: User) =>
  new Date(u.created_at).toLocaleDateString("es-EC", { dateStyle: "medium" });

function CreateAccount({ onCreated }: { onCreated: (user: User) => void }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    const full_name =
      String(form.get("first")).trim() + " " + String(form.get("last")).trim();
    if (!String(form.get("first")).trim() || !String(form.get("last")).trim())
      return setError("Escribe los nombres y apellidos.");
    if (new TextEncoder().encode(password).length > 72)
      return setError("Acorta la contraseña. El límite es de 72 bytes.");
    setError("");
    setSaving(true);
    try {
      const account = await httpClient.post<User>("/auth/register", {
        email: String(form.get("email")).trim(),
        full_name,
        password,
        role_name: "therapist",
      });
      onCreated(account);
    } catch (err) {
      setError(
        err instanceof HttpError && err.status === 409
          ? "Este correo ya tiene una cuenta."
          : err instanceof HttpError && err.status === 422
            ? "Revisa los datos de la cuenta."
            : "No se pudo crear la cuenta. Inténtalo de nuevo.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="stack" onSubmit={create}>
      <label>
        Nombres
        <input
          className="cs-input"
          required
          name="first"
          autoComplete="off"
          maxLength={74}
        />
      </label>
      <label>
        Apellidos
        <input
          className="cs-input"
          required
          name="last"
          autoComplete="off"
          maxLength={75}
        />
      </label>
      <label>
        Correo electrónico
        <input
          className="cs-input"
          name="email"
          required
          autoComplete="off"
          spellCheck={false}
          type="email"
        />
      </label>
      <PasswordField initial />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={saving}>
        {saving ? "Creando…" : "Crear cuenta de terapeuta"}
      </button>
    </form>
  );
}

function Directory() {
  const params = useSearchParams();
  const [people, setPeople] = useState<User[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(1);
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(0);
  const [modal, setModal] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<User>();
  function details(u: User) {
    setSelected(u);
    setModal("Detalle de la cuenta");
  }
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setFailed(false);
    httpClient
      .get<User[]>("/auth/users", { signal: controller.signal })
      .then((list) => {
        setPeople(list);
        setBusy(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
          setBusy(false);
        }
      });
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    const sync = () => {
      if (location.hash === "#alta") setModal("Nuevo terapeuta");
      if (location.hash === "#permisos") setModal("Permisos por rol");
    };
    const navigate = (event: Event) => {
      const href = (event as CustomEvent<string>).detail;
      if (href === "/admin#alta") setModal("Nuevo terapeuta");
      if (href === "/admin#permisos") setModal("Permisos por rol");
    };
    window.addEventListener("office-nav", navigate);
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("office-nav", navigate);
    };
  }, []);
  useEffect(() => {
    const account = people.find((p) => p.id === params.get("account"));
    if (account) details(account);
  }, [params, people]);
  function close() {
    setModal("");
    if (["#alta", "#permisos"].includes(location.hash) || params.has("account"))
      window.history.replaceState(null, "", "/admin");
  }
  function reset() {
    setPage(0);
    setRole("");
    setQuery("");
    setStatus("");
  }
  const filtered = people
    .filter(
      (u) =>
        (!role || role === u.role) &&
        (!status || u.is_active === (status === "active")) &&
        normalize(u.full_name + " " + u.email).includes(
          normalize(query.trim()),
        ),
    )
    .sort((a, b) => sort * a.full_name.localeCompare(b.full_name, "es"));
  const pages = Math.max(1, Math.ceil(filtered.length / limit));
  const current = Math.min(page, pages - 1);
  return (
    <>
      <h1 id="roles">Usuarios y roles</h1>
      <div className="role-grid">
        {(["admin", "therapist"] as const).map((r) => {
          const group = people.filter((u) => u.role === r);
          return (
            <div className="sheet rolebox" key={r}>
              <div className="role-top">
                {busy || failed ? "—" : group.length}{" "}
                {group.length === 1 ? "cuenta" : "cuentas"}
                <div className="faces">
                  {group.slice(0, 4).map((u) => (
                    <Avatar key={u.id} person={u} />
                  ))}
                </div>
              </div>
              <h2>{r === "admin" ? "Administradores" : "Terapeutas"}</h2>
              <button
                aria-label={
                  r === "admin"
                    ? "Ver usuarios administradores"
                    : "Ver usuarios terapeutas"
                }
                onClick={() => {
                  reset();
                  setRole(r);
                  document.getElementById("directorio")?.scrollIntoView();
                }}
              >
                Ver usuarios
              </button>
            </div>
          );
        })}
        <div className="sheet rolebox create-box">
          <svg viewBox="0 0 120 108" aria-hidden="true">
            <path
              fill="#dae7ff"
              d="M4 98C-4 50 29 73 43 37Q57 8 86 37T100 100Z"
            />
            <path
              fill="#769e83"
              d="M11 107Q-2 54 17 87Q26 47 26 87Q46 58 24 107Z"
            />
            <path
              fill="#f9b39a"
              d="M39 36Q38 13 57 15Q77 17 69 36L62 45V56L48 57V42Z"
            />
            <path
              fill="#353951"
              d="M41 39Q21 4 53 11Q42 -6 60 1Q70 5 62 14Q79 18 69 39L65 25Q49 34 43 26Z"
            />
            <path
              fill="var(--accent)"
              d="M27 108Q20 54 47 49Q56 62 64 49Q93 53 93 108Z"
            />
            <path fill="#454766" d="M40 69H110L101 107H48Z" />
            <circle cx="75" cy="87" r="4" fill="white" />
          </svg>
          <button
            className="primary"
            onClick={() => setModal("Nuevo terapeuta")}
          >
            <Plus />
            Crear cuenta
          </button>
          <small>Nuevo terapeuta</small>
        </div>
      </div>
      {notice && (
        <p className="mb-4 text-emerald-800" role="status">
          {notice}
        </p>
      )}
      <section
        className="sheet"
        id="directorio"
        aria-label="Directorio de usuarios"
      >
        <div className="tools">
          <select
            aria-label="Usuarios por página"
            value={limit}
            onChange={(e) => {
              setLimit(+e.target.value);
              setPage(0);
            }}
          >
            {[5, 10, 25, 50].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <button
            aria-label="Actualizar usuarios"
            className="icon-btn"
            disabled={busy}
            onClick={() => setRevision((x) => x + 1)}
          >
            <RefreshCw />
          </button>
          <label className="finder">
            <Search />
            <input
              aria-label="Buscar por nombre o correo"
              placeholder="Buscar usuario"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <select
            aria-label="Rol"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todos los roles</option>
            <option value="admin">Administrador</option>
            <option value="therapist">Terapeuta</option>
          </select>
          <select
            aria-label="Estado"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Estado</option>
            <option value="active">Activa</option>
            <option value="inactive">Inactiva</option>
          </select>
        </div>
        <div className="directory-row head">
          <button onClick={() => setSort(-sort)}>
            Usuario <ArrowDownUp />
          </button>
          <span>Rol</span>
          <span>Fecha de alta</span>
          <span>Estado</span>
          <span>Ver</span>
        </div>
        {busy ? (
          <p role="status" className="empty">
            Cargando cuentas…
          </p>
        ) : failed ? (
          <p role="alert" className="empty">
            No se pudo cargar el directorio.{" "}
            <button onClick={() => setRevision((r) => r + 1)}>
              Reintentar
            </button>
          </p>
        ) : !filtered.length ? (
          <p className="empty" role="status">
            Sin coincidencias. <button onClick={reset}>Limpiar filtros</button>
          </p>
        ) : (
          filtered.slice(current * limit, (current + 1) * limit).map((u) => (
            <button
              key={u.id}
              className="directory-row"
              aria-haspopup="dialog"
              onClick={() => details(u)}
            >
              <span className="identity">
                <Avatar person={u} />
                <span>
                  {u.full_name}
                  <small>{u.email}</small>
                </span>
              </span>
              <span className="role">
                <i className={u.role}>
                  {u.role === "admin" ? <ShieldCheck /> : <Stethoscope />}
                </i>
                {roleLabel[u.role]}
              </span>
              <span className="joined">{date(u)}</span>
              <span className={"badge " + (u.is_active ? "active" : "")}>
                {u.is_active ? "Activa" : "Inactiva"}
              </span>
              <Eye />
            </button>
          ))
        )}
        <div className="pager">
          <span aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "usuario" : "usuarios"}
          </span>
          <button
            className="icon-btn"
            aria-label="Página anterior"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft />
          </button>
          {current + 1} / {pages}
          <button
            className="icon-btn"
            aria-label="Página siguiente"
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </section>
      <ModalDialog
        open={!!modal}
        title={modal}
        titleId="directory-title"
        onClose={close}
      >
        {modal === "Nuevo terapeuta" ? (
          <CreateAccount
            onCreated={(account) => {
              reset();
              setPeople((list) => [...list, account]);
              setNotice("Cuenta creada para " + account.full_name + ".");
              close();
            }}
          />
        ) : modal === "Permisos por rol" ? (
          <Permissions />
        ) : (
          selected && (
            <div className="stack">
              <div className="identity">
                <Avatar person={selected} />
                <div>
                  {selected.full_name}
                  <small>{selected.email}</small>
                </div>
              </div>
              <p>
                {roleLabel[selected.role]} · Cuenta{" "}
                {selected.is_active ? "activa" : "inactiva"}
              </p>
              <p>Fecha de alta · {date(selected)}</p>
            </div>
          )
        )}
      </ModalDialog>
    </>
  );
}

export default function AdminPage() {
  return (
    <AuthGuard role="admin">
      {() => (
        <Suspense fallback={<p>Cargando…</p>}>
          <Directory />
        </Suspense>
      )}
    </AuthGuard>
  );
}
