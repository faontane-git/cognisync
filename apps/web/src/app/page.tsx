"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  List,
  NotebookPen,
  PencilLine,
  Plus,
  UserRound,
  Users,
  CircleDashed,
  Bell,
} from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Avatar } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { httpClient } from "@/lib/httpClient";
import type { Appointment, DashboardSummary, Patient, User } from "@/types/api";

type Entry = {
  id: string;
  patient_id: string;
  full_name: string;
  email: string | null;
};
type Session = Entry & Pick<Appointment, "status" | "scheduled_at">;
type Workspace = {
  sessions: Session[];
  notes: (Entry & { session_date: string; note_format: string })[];
};
const states = {
  scheduled: "Programada",
  completed: "Realizada",
  cancelled: "Cancelada",
  no_show: "Inasistencia",
};
const date = (iso: string) =>
  new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : iso + "Z");
const fmt = (d: Date, format: Intl.DateTimeFormatOptions) =>
  d.toLocaleString("es-EC", format);
const time = (d: Date) =>
  fmt(d, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const plus = (day: Date, n: number) => {
  const d = new Date(day);
  d.setDate(day.getDate() + n);
  return d;
};
const key = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const notesUrl = (id: string) => "/notes?patientId=" + id;

export default function DashboardPage() {
  return <AuthGuard>{(user) => <Dashboard user={user} />}</AuthGuard>;
}
function Dashboard({ user }: { user: User }) {
  const [today] = useState(() => new Date());
  const [day, setDay] = useState(today);
  const [summary, setSummary] = useState<DashboardSummary>();
  const [data, setData] = useState<Workspace>();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [week, setWeek] = useState(0);
  const [revision, setRevision] = useState(0);
  const [all, setAll] = useState(false);
  const [error, setError] = useState(false);
  const [modal, setModal] = useState("");
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState("");
  const [onlyDay, setOnlyDay] = useState(false);
  const monday = plus(today, week * 7 - ((today.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const start = monday.toISOString();
  const weekDays = Array.from({ length: 7 }, (_, i) => plus(monday, i));
  const greeting =
    today.getHours() < 12
      ? "Buenos días"
      : today.getHours() < 19
        ? "Buenas tardes"
        : "Buenas noches";
  const name = user.full_name.trim().split(/\s+/)[0];
  const pretty = fmt(today, { weekday: "long", day: "numeric", month: "long" });
  const sessions = data?.sessions || [];
  const current = sessions.filter(
    (s) => key(date(s.scheduled_at)) === key(day),
  );
  // Keep the full calendar chronological. Preview today's work before older sessions.
  const table = onlyDay ? current : sessions;
  const preview =
    !onlyDay && week === 0
      ? [
          ...sessions.filter((s) => key(date(s.scheduled_at)) >= key(today)),
          ...sessions
            .filter((s) => key(date(s.scheduled_at)) < key(today))
            .reverse(),
        ]
      : table;
  useEffect(() => {
    const ctrl = new AbortController();
    const opts = { signal: ctrl.signal };
    setData(undefined);
    setError(false);
    Promise.all([
      httpClient.get<Workspace>(
        "/analytics/workspace?start=" + encodeURIComponent(start),
        opts,
      ),
      httpClient.get<DashboardSummary>("/analytics/dashboard", opts),
      httpClient.get<Patient[]>("/patients", opts),
    ])
      .then(([workspace, stats, list]) => {
        setData(workspace);
        setSummary(stats);
        setPatients(list);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [start, revision]);
  useEffect(() => {
    if (window.location.hash === "#agenda")
      document.getElementById("agenda")?.scrollIntoView();
  }, []);
  function shift(n: number) {
    setDay(plus(day, n * 7));
    setWeek(week + n);
    setAll(false);
  }
  async function schedule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const values = new FormData(e.currentTarget);
    const when = new Date(String(values.get("when")));
    setSaving(true);
    setIssue("");
    try {
      await httpClient.post("/patients/appointments", {
        patient_id: values.get("patient"),
        scheduled_at: when.toISOString(),
        status: "scheduled",
      });
      setDay(when);
      setWeek(
        week + Math.floor((when.getTime() - monday.getTime()) / 604800000),
      );
      setModal("");
      setRevision((x) => x + 1);
      setOnlyDay(true);
    } catch {
      setIssue("No se pudo guardar la cita. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="welcome">
        <div>
          <p>{pretty[0].toUpperCase() + pretty.slice(1)}</p>
          <h1>
            ¡{greeting}, {name}!
          </h1>
        </div>
        <div className="row-actions">
          <Link href="/patients?new=1" className="linebtn">
            <Plus />
            Nuevo paciente
          </Link>
          <button
            className="linebtn"
            onClick={() => {
              setIssue("");
              setModal("Nueva cita");
            }}
          >
            <CalendarDays />
            Nueva cita
          </button>
        </div>
      </div>
      {error ? (
        <p className="empty" role="alert">
          No se pudo cargar el panel.{" "}
          <button onClick={() => setRevision((x) => x + 1)}>Reintentar</button>
        </p>
      ) : (
        <>
          <div className="pillstats">
            <Link href="/patients">
              <Users />
              <b>{summary?.active_patients ?? "–"}</b>Pacientes activos
            </Link>
            <a href="#agenda">
              <Clock3 />
              <b>{data ? sessions.length : "–"}</b>Citas de la semana
            </a>
            <Link href="/notes">
              <CheckCircle2 />
              <b>{summary?.total_notes ?? "–"}</b>Notas clínicas
            </Link>
          </div>
          <section className="sheet">
            <div className="sheet-head">
              <h2>
                <List />
                Mis sesiones
              </h2>
              <select
                aria-label="Periodo de sesiones"
                value={onlyDay ? "day" : "week"}
                onChange={(e) => {
                  setOnlyDay(e.target.value === "day");
                  setAll(false);
                }}
              >
                <option value="week">
                  {week === 0
                    ? "Esta semana"
                    : fmt(monday, { day: "numeric", month: "short" }) +
                      " – " +
                      fmt(weekDays[6], { day: "numeric", month: "short" })}
                </option>
                <option value="day">
                  {key(day) === key(today)
                    ? "Hoy"
                    : fmt(day, { day: "numeric", month: "long" })}
                </option>
              </select>
              {table.length > 3 && (
                <button className="more" onClick={() => setAll(!all)}>
                  {all ? "Ver menos" : "Ver todas"}
                </button>
              )}
            </div>
            <div className="session-grid table-title">
              <span>
                <UserRound />
                Paciente
              </span>
              <span>
                <CalendarDays />
                Fecha y hora
              </span>
              <span>
                <CircleDashed />
                Estado
              </span>
            </div>
            {!data ? (
              <p className="empty" role="status">
                Cargando sesiones…
              </p>
            ) : !table.length ? (
              <p className="empty">No hay citas en este periodo.</p>
            ) : (
              (all ? table : preview.slice(0, 3)).map((s) => (
                <Link
                  className="session-grid session"
                  href={notesUrl(s.patient_id)}
                  key={s.id}
                >
                  <span>
                    <Avatar person={s} />
                    {s.full_name}
                    <NotebookPen
                      className="edit-note"
                      aria-label="Abrir notas"
                    />
                  </span>
                  <span>
                    {fmt(date(s.scheduled_at), {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {time(date(s.scheduled_at))}
                  </span>
                  <span>
                    <b className={"tag " + s.status}>{states[s.status]}</b>
                  </span>
                </Link>
              ))
            )}
          </section>
          <div className="below">
            <section className="sheet" id="agenda">
              <div className="sheet-head">
                <h2>
                  <CalendarDays />
                  Agenda
                </h2>
                <div className="week-controls">
                  <button
                    aria-label="Semana anterior"
                    onClick={() => shift(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    onClick={() => {
                      setWeek(0);
                      setDay(today);
                    }}
                  >
                    Hoy
                  </button>
                  <button
                    aria-label="Semana siguiente"
                    onClick={() => shift(1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="week">
                {weekDays.map((d) => (
                  <button
                    key={key(d)}
                    aria-pressed={key(d) === key(day)}
                    aria-label={fmt(d, { dateStyle: "full" })}
                    onClick={() => setDay(d)}
                  >
                    {fmt(d, { weekday: "short" }).slice(0, 2)}
                    <b>{d.getDate()}</b>
                  </button>
                ))}
              </div>
              {data && !current.length && (
                <p className="empty">Sin citas este día.</p>
              )}
              {current.map((s) => (
                <Link
                  key={s.id}
                  className="agenda-row"
                  href={notesUrl(s.patient_id)}
                >
                  <i />
                  <div>
                    {s.full_name}
                    <small>
                      {time(date(s.scheduled_at))} · {states[s.status]}
                    </small>
                  </div>
                  <Avatar person={s} />
                </Link>
              ))}
            </section>
            <section className="sheet">
              <div className="sheet-head">
                <h2>
                  <FileText />
                  Notas recientes
                </h2>
                <Link
                  href="/notes"
                  className="icon-btn ml-auto"
                  aria-label="Escribir nota"
                >
                  <PencilLine />
                </Link>
              </div>
              {data && !data.notes.length && (
                <p className="empty">Todavía no hay notas.</p>
              )}
              {data?.notes.map((n) => (
                <Link
                  key={n.id}
                  className="agenda-row"
                  href={notesUrl(n.patient_id)}
                >
                  <NotebookPen />
                  <div>
                    {n.full_name}
                    <small>
                      {n.note_format} ·{" "}
                      {fmt(date(n.session_date), {
                        day: "numeric",
                        month: "long",
                      })}
                    </small>
                  </div>
                  <ChevronRight className="ml-auto" />
                </Link>
              ))}
            </section>
          </div>
          {!!summary?.dropout_alerts.length && (
            <section className="sheet mt-5">
              <div className="sheet-head">
                <h2>
                  <Bell />
                  Alertas de seguimiento
                </h2>
              </div>
              {summary.dropout_alerts.map((a) => (
                <Link
                  key={a.patient_id}
                  className="agenda-row"
                  href={notesUrl(a.patient_id)}
                >
                  {a.full_name}
                  <span className="tag no_show">
                    Riesgo {a.dropout_risk_level === "high" ? "alto" : "medio"}{" "}
                    · {Math.round(a.dropout_risk_score * 100)} %
                  </span>
                  <ChevronRight className="ml-auto" />
                </Link>
              ))}
            </section>
          )}
        </>
      )}
      <ModalDialog
        open={!!modal}
        onClose={() => setModal("")}
        title="Nueva cita"
        titleId="new-appointment"
      >
        {!patients.length ? (
          <Link className="linebtn" href="/patients?new=1">
            Añadir un paciente
          </Link>
        ) : (
          <form className="stack" onSubmit={schedule}>
            <label>
              Paciente
              <select
                className="cs-input"
                name="patient"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Selecciona un paciente
                </option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fecha y hora
              <input
                className="cs-input"
                name="when"
                type="datetime-local"
                defaultValue={key(day) + "T09:00"}
                required
              />
            </label>
            {issue && <p role="alert">{issue}</p>}
            <button className="primary" disabled={saving}>
              {saving ? "Guardando…" : "Guardar cita"}
            </button>
          </form>
        )}
      </ModalDialog>
    </>
  );
}
