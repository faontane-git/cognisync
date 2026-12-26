"use client";

import { Brand } from "./Brand";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  CircleUserRound,
  FileText,
  LayoutGrid,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  Search,
  ShieldCheck,
  Users,
  UserRoundPlus,
  ListChecks,
  PanelLeftOpen,
} from "lucide-react";
import { clearSession } from "@/lib/auth";
import { httpClient } from "@/lib/httpClient";
import type { User, Patient, DashboardSummary } from "@/types/api";
import { ModalDialog } from "./ModalDialog";

const pictures: Record<string, string> = {
  "admin@example.com": "laura",
  "therapist@example.com": "jorgesalas",
  "cs4demo0@example.com": "ana",
  "cs4demo1@example.com": "carlos",
  "cs4demo2@example.com": "lucia",
  "cs4demo3@example.com": "pablo",
  ...Object.fromEntries(
    ["sofia", "carlos", "lucia", "pablo", "ana", "jorge"].map((n) => [
      n + ".csdemo@example.com",
      n,
    ]),
  ),
};

export function Avatar({
  person,
}: {
  person: { full_name: string; email?: string | null };
}) {
  const picture = pictures[person.email || ""];
  return (
    <span
      aria-hidden
      className="face"
      style={
        picture
          ? { backgroundImage: "url(/demo/" + picture + ".jpg)" }
          : undefined
      }
    >
      {!picture &&
        person.full_name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((n) => n[0])
          .join("")}
    </span>
  );
}

export function AppShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  const admin = user.role === "admin";
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [panel, setPanel] = useState("");
  const [term, setTerm] = useState("");
  const [records, setRecords] = useState<(User | Patient)[]>([]);
  const [alerts, setAlerts] = useState<DashboardSummary["dropout_alerts"]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hash, setHash] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const close = () => setPanel("");
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    sync();
    const key = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setPanel("Buscar");
        setTerm("");
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("hashchange", sync);
    };
  }, [pathname]);
  useEffect(() => {
    if (admin) return;
    httpClient
      .get<DashboardSummary>("/analytics/dashboard")
      .then((r) => setAlerts(r.dropout_alerts))
      .catch(() => setError(true));
  }, [admin, pathname]);
  useEffect(() => {
    if (panel !== "Buscar") return;
    input.current?.focus();
    setLoading(true);
    setRecords([]);
    httpClient
      .get<(User | Patient)[]>(admin ? "/auth/users" : "/patients")
      .then(setRecords)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [panel, admin]);
  const nav = (
    href: string,
    label: string,
    Icon: typeof Users,
    active = false,
  ) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={() => {
        close();
        setHash(href.includes("#") ? "#" + href.split("#")[1] : "");
        if (admin)
          window.dispatchEvent(new CustomEvent("office-nav", { detail: href }));
      }}
    >
      <Icon aria-hidden />
      {label}
    </Link>
  );
  const logout = () => {
    clearSession();
    router.replace("/login");
  };
  const navigation = (
    <>
      <nav aria-label="Principal">
        {admin ? (
          <>
            {nav(
              "/admin",
              "Usuarios y roles",
              ShieldCheck,
              !hash || hash === "#roles",
            )}
            {nav(
              "/admin#directorio",
              "Directorio",
              Users,
              hash === "#directorio",
            )}
            <h3>Administración</h3>
            {nav(
              "/admin#alta",
              "Crear cuenta",
              UserRoundPlus,
              hash === "#alta",
            )}
            {nav(
              "/admin#permisos",
              "Permisos",
              ListChecks,
              hash === "#permisos",
            )}
          </>
        ) : (
          <>
            {nav("/", "Mi panel", LayoutGrid, pathname === "/" && !hash)}
            {nav(
              "/#agenda",
              "Agenda",
              CalendarDays,
              pathname === "/" && hash === "#agenda",
            )}
            {nav("/patients", "Pacientes", Users, pathname === "/patients")}
            {nav("/notes", "Notas clínicas", FileText, pathname === "/notes")}
            <h3>Seguimiento</h3>
            <Link href="/patients?risk=high" onClick={close}>
              <i className="dot pink" />
              Riesgo alto
            </Link>
            <Link href="/patients?risk=medium" onClick={close}>
              <i className="dot gold" />
              Riesgo medio
            </Link>
            <Link href="/patients?risk=low" onClick={close}>
              <i className="dot green" />
              Riesgo bajo
            </Link>
          </>
        )}
      </nav>
      <nav className="bottom-nav" aria-label="Cuenta">
        <button onClick={() => setPanel("Mi cuenta")}>
          <CircleUserRound />
          Mi cuenta
        </button>
        <button onClick={logout}>
          <LogOut />
          Cerrar sesión
        </button>
      </nav>
    </>
  );
  const results = records.filter((r) =>
    (r.full_name + " " + (r.email || ""))
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <div
      className={
        "work " + (admin ? "office " : "clinic ") + (collapsed ? "folded" : "")
      }
    >
      <a className="sr-only focus:not-sr-only" href="#content">
        Saltar al contenido
      </a>
      <aside>
        <Brand />
        {admin && (
          <button
            className="collapse-nav"
            aria-label="Contraer menú"
            onClick={() => setCollapsed(true)}
          >
            <ChevronLeft size={17} />
          </button>
        )}
        {navigation}
      </aside>
      <div className="desk">
        <header className="workbar">
          <button
            className="mobile-trigger icon-btn"
            aria-label="Abrir menú"
            onClick={() => setPanel("Menú")}
          >
            <Menu />
          </button>
          {collapsed && (
            <button
              className="icon-btn"
              aria-label="Expandir menú"
              onClick={() => setCollapsed(false)}
            >
              <PanelLeftOpen />
            </button>
          )}
          <button
            className="quick"
            onClick={() => {
              setTerm("");
              setPanel("Buscar");
            }}
          >
            <Search />
            <span>{admin ? "Buscar usuario" : "Buscar paciente"}</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="bar-actions">
            {!admin && (
              <>
                <div className="split">
                  <Link href="/notes">
                    <Plus />
                    Nueva nota
                  </Link>
                  <button
                    aria-label="Más acciones"
                    onClick={() => setPanel("Acciones rápidas")}
                  >
                    <ChevronDown />
                  </button>
                </div>
                <button
                  className="icon-btn"
                  aria-label="Alertas"
                  onClick={() => setPanel("Alertas")}
                >
                  <Bell />
                  {alerts.length > 0 && <i />}
                </button>
              </>
            )}
            {admin && (
              <button
                className="icon-btn"
                aria-label="Consultar permisos"
                onClick={() => setPanel("Permisos")}
              >
                <ShieldCheck />
              </button>
            )}
            <button
              className="profile"
              aria-label="Mi cuenta"
              onClick={() => setPanel("Mi cuenta")}
            >
              <Avatar person={user} />
            </button>
          </div>
        </header>
        <main id="content">{children}</main>
      </div>
      <ModalDialog
        open={!!panel}
        title={panel}
        titleId="workspace-dialog"
        onClose={close}
      >
        {panel === "Menú" && navigation}
        {panel === "Mi cuenta" && (
          <div className="space-y-4">
            <div className="identity">
              <Avatar person={user} />
              <div>
                {user.full_name}
                <small>{user.email}</small>
              </div>
            </div>
            <p>{admin ? "Administrador" : "Terapeuta"}</p>
            <button className="linebtn" onClick={logout}>
              <LogOut />
              Cerrar sesión
            </button>
          </div>
        )}
        {panel === "Acciones rápidas" && (
          <nav>
            {nav("/notes", "Nueva nota", NotebookPen)}
            {nav("/patients?new=1", "Nuevo paciente", UserRoundPlus)}
            {nav("/#agenda", "Ver agenda", CalendarDays)}
          </nav>
        )}
        {panel === "Permisos" && <Permissions />}
        {panel === "Alertas" && (
          <div>
            {alerts.length
              ? alerts.map((a) => (
                  <Link
                    className="result"
                    key={a.patient_id}
                    href={"/notes?patientId=" + a.patient_id}
                    onClick={close}
                  >
                    {a.full_name} · Riesgo{" "}
                    {a.dropout_risk_level === "high" ? "alto" : "medio"}
                  </Link>
                ))
              : error
                ? "No se pudieron cargar las alertas."
                : "Sin alertas de seguimiento."}
          </div>
        )}
        {panel === "Buscar" && (
          <>
            <input
              type="search"
              aria-label="Nombre o correo"
              className="cs-input"
              ref={input}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Nombre o correo"
            />
            <div className="mt-4 max-h-72 overflow-y-auto" aria-live="polite">
              {loading
                ? "Buscando…"
                : results.length
                  ? results.map((r) => (
                      <Link
                        className="result identity"
                        key={r.id}
                        href={
                          admin
                            ? "/admin?account=" + r.id
                            : "/notes?patientId=" + r.id
                        }
                        onClick={close}
                      >
                        <Avatar person={r} />
                        {r.full_name}
                      </Link>
                    ))
                  : error
                    ? "No se pudo cargar el directorio."
                    : "Sin resultados"}
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}

export function Permissions() {
  return (
    <div className="space-y-4">
      <p>
        <b>Administrador</b>
        <br />
        Consulta cuentas y crea accesos para terapeutas. No puede abrir
        expedientes ni notas clínicas.
      </p>
      <p>
        <b>Terapeuta</b>
        <br />
        Gestiona sus propios pacientes, sesiones y notas. No tiene acceso a la
        administración de cuentas.
      </p>
    </div>
  );
}
