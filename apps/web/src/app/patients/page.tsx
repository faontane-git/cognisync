"use client";

import { Avatar } from "@/components/AppShell";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  CalendarCheck2,
  Plus,
  Search,
  NotebookPen,
  ArrowDownUp,
  X,
  ListFilter,
} from "lucide-react";
import { Suspense, FormEvent, useCallback, useEffect, useState } from "react";

import { AuthGuard } from "@/components/AuthGuard";
import { ModalDialog } from "@/components/ModalDialog";
import { httpClient } from "@/lib/httpClient";
import type { Patient } from "@/types/api";

export default function PatientsPage() {
  return (
    <AuthGuard>
      {() => (
        <Suspense fallback={<p>Cargando…</p>}>
          <Patients />
        </Suspense>
      )}
    </AuthGuard>
  );
}

function Patients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const params = useSearchParams();
  const [risk, setRisk] = useState("");
  const [tab, setTab] = useState("Activos");
  const [sort, setSort] = useState(1);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Patient>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setRisk(params.get("risk") || "");
    setTab("Activos");
    setSearch("");
    setPage(0);
    if (params.get("new")) setCreateOpen(true);
  }, [params]);
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [clinicalBackground, setClinicalBackground] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const data = await httpClient.get<Patient[]>(
        "/patients?include_archived=true",
      );
      setPatients(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cargar los pacientes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      await httpClient.post<Patient>("/patients", {
        full_name: fullName,
        email: email || null,
        phone: phone || null,
        clinical_background: clinicalBackground || null,
      });
      setFullName("");
      setEmail("");
      setPhone("");
      setClinicalBackground("");
      setCreateOpen(false);
      setRisk("");
      setSearch("");
      setTab("Activos");
      setPage(0);
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear paciente.");
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (patient: Patient) => {
    await httpClient.patch<Patient>(`/patients/${patient.id}`, {
      is_archived: !patient.is_archived,
    });
    await loadPatients();
  };

  const logAppointment = async (
    patientId: string,
    status: "completed" | "cancelled" | "no_show",
  ) => {
    await httpClient.post("/patients/appointments", {
      patient_id: patientId,
      scheduled_at: new Date().toISOString(),
      status,
    });
    await loadPatients();
  };

  const active = patients.filter((p) => !p.is_archived);
  const archived = patients.length - active.length;
  const riskName: Record<string, string> = {
    low: "Bajo",
    medium: "Medio",
    high: "Alto",
  };
  const matches = patients
    .filter(
      (p) =>
        (tab === "Todos" || p.is_archived === (tab === "Archivados")) &&
        (!risk || p.dropout_risk_level === risk) &&
        [p.full_name, p.phone, p.email]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => sort * a.full_name.localeCompare(b.full_name, "es"));
  const pages = Math.max(1, Math.ceil(matches.length / 8));
  const current = Math.min(page, pages - 1);
  async function update(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setSelected(undefined);
    } catch {
      setError("No se guardó el cambio. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  const detailError = error && <p role="alert">{error}</p>;
  return (
    <div className="patients">
      <div className="welcome">
        <h1>Pacientes</h1>
        <button className="primary" onClick={() => setCreateOpen(true)}>
          <Plus />
          Nuevo paciente
        </button>
      </div>
      <div className="tabs">
        {["Activos", "Todos", "Archivados"].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => {
              setTab(t);
              setPage(0);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="summaries">
        <div>
          Total de pacientes<b>{patients.length}</b>
        </div>
        <div>
          En seguimiento<b>{active.length}</b>
          <span className="faces">
            {active.slice(0, 4).map((p) => (
              <Avatar key={p.id} person={p} />
            ))}
          </span>
        </div>
        <div>
          Archivados<b>{archived}</b>
        </div>
      </div>
      <div className="tools">
        <label className="filter">
          <ListFilter />
          <select
            aria-label="Riesgo de abandono"
            value={risk}
            onChange={(e) => {
              setRisk(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todos los riesgos</option>
            <option value="high">Riesgo alto</option>
            <option value="medium">Riesgo medio</option>
            <option value="low">Riesgo bajo</option>
          </select>
        </label>
        {risk && (
          <button
            className="icon-btn"
            aria-label="Quitar filtro"
            onClick={() => setRisk("")}
          >
            <X />
          </button>
        )}
        <label className="finder">
          <Search />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            aria-label="Buscar paciente"
            placeholder="Buscar paciente"
          />
        </label>
      </div>
      <section className="sheet" aria-label="Expedientes">
        <div className="patient-row head">
          <button onClick={() => setSort(-sort)}>
            Paciente <ArrowDownUp />
          </button>
          <span>Estado</span>
          <span>Teléfono</span>
          <span>Riesgo de abandono</span>
          <span>Acciones</span>
        </div>
        {!createOpen && !selected && detailError}
        {loading ? (
          <p role="status" className="empty">
            Cargando…
          </p>
        ) : matches.length === 0 ? (
          <p className="empty">No hay pacientes en esta vista.</p>
        ) : (
          matches.slice(current * 8, (current + 1) * 8).map((p) => (
            <div className="patient-row" key={p.id}>
              <button className="identity" onClick={() => setSelected(p)}>
                <Avatar person={p} />
                <span>
                  {p.full_name}
                  <small>{p.email}</small>
                </span>
              </button>
              <span className={"badge " + (!p.is_archived ? "active" : "")}>
                {p.is_archived ? "Archivado" : "Activo"}
              </span>
              <span className="phone">{p.phone || "—"}</span>
              <span className="risk">
                <span className="meter">
                  <i
                    style={{
                      width: Math.round(p.dropout_risk_score * 100) + "%",
                    }}
                  />
                </span>
                {riskName[p.dropout_risk_level]}
              </span>
              <div className="row-actions">
                {!p.is_archived && (
                  <>
                    <Link
                      href={"/notes?patientId=" + p.id}
                      className="icon-btn"
                      aria-label={"Notas de " + p.full_name}
                    >
                      <NotebookPen />
                    </Link>
                    <button
                      className="icon-btn"
                      aria-label={"Asistencia de " + p.full_name}
                      onClick={() => setSelected(p)}
                    >
                      <CalendarCheck2 />
                    </button>
                  </>
                )}
                <button
                  className="icon-btn"
                  disabled={busy}
                  aria-label={
                    (p.is_archived ? "Restaurar a " : "Archivar a ") +
                    p.full_name
                  }
                  onClick={() => setSelected(p)}
                >
                  {p.is_archived ? <ArchiveRestore /> : <Archive />}
                </button>
              </div>
            </div>
          ))
        )}
        <div className="pager">
          <button
            className="linebtn"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Anterior
          </button>
          <span>
            Página {current + 1} de {pages}
          </span>
          <button
            disabled={current + 1 >= pages}
            className="linebtn"
            onClick={() => setPage(current + 1)}
          >
            Siguiente
          </button>
        </div>
      </section>
      <ModalDialog
        open={!!selected}
        title={selected?.full_name || "Paciente"}
        titleId="detail-title"
        onClose={() => setSelected(undefined)}
      >
        {selected && (
          <div className="stack">
            <p>
              {selected.email} {selected.phone}
            </p>
            {selected.clinical_background && (
              <p>{selected.clinical_background}</p>
            )}
            {!selected.is_archived && (
              <>
                <Link
                  className="primary"
                  href={"/notes?patientId=" + selected.id}
                >
                  Notas y evolución
                </Link>
                <b>Registrar asistencia de hoy</b>
                <div className="row-actions">
                  <button
                    disabled={busy}
                    className="linebtn"
                    onClick={() =>
                      update(() => logAppointment(selected.id, "completed"))
                    }
                  >
                    Asistió
                  </button>
                  <button
                    disabled={busy}
                    className="linebtn"
                    onClick={() =>
                      update(() => logAppointment(selected.id, "no_show"))
                    }
                  >
                    Inasistencia
                  </button>
                </div>
              </>
            )}
            <button
              disabled={busy}
              className="linebtn"
              onClick={() => update(() => toggleArchive(selected))}
            >
              {selected.is_archived
                ? "Restaurar expediente"
                : "Archivar expediente"}
            </button>
            {detailError}
          </div>
        )}
      </ModalDialog>
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nuevo expediente de paciente"
        titleId="create-patient-title"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {detailError}
          <div>
            <label
              htmlFor="new-patient-name"
              className="mb-1 block text-sm font-medium text-slate-800"
            >
              Nombre completo
            </label>
            <input
              id="new-patient-name"
              name="full_name"
              type="text"
              required
              minLength={2}
              autoFocus
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-patient-email"
                className="mb-1 block text-sm font-medium text-slate-800"
              >
                Correo electrónico
              </label>
              <input
                id="new-patient-email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
            <div>
              <label
                htmlFor="new-patient-phone"
                className="mb-1 block text-sm font-medium text-slate-800"
              >
                Teléfono
              </label>
              <input
                id="new-patient-phone"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="new-patient-bg"
              className="mb-1 block text-sm font-medium text-slate-800"
            >
              Antecedentes de consulta
            </label>
            <textarea
              id="new-patient-bg"
              name="clinical_background"
              rows={3}
              value={clinicalBackground}
              onChange={(e) => setClinicalBackground(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="primary">
              {saving ? "Guardando..." : "Guardar expediente"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
