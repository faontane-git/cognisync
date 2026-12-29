"use client";

import Link from "next/link";
import { AlertTriangle, Archive, ArchiveRestore, CalendarCheck2, Plus, Search } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { AuthGuard } from "@/components/AuthGuard";
import { ModalDialog } from "@/components/ModalDialog";
import { httpClient } from "@/lib/httpClient";
import type { Patient } from "@/types/api";

function riskBadge(level: Patient["dropout_risk_level"], score: number) {
  const pct = Math.round(score * 100);
  if (level === "high") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Riesgo alto ({pct}%)
      </span>
    );
  }
  if (level === "medium") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
        Riesgo medio ({pct}%)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
      Estable ({pct}%)
    </span>
  );
}

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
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
      const params = new URLSearchParams();
      if (includeArchived) params.set("include_archived", "true");
      if (search.trim()) params.set("search", search.trim());
      const data = await httpClient.get<Patient[]>(`/patients?${params.toString()}`);
      setPatients(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los pacientes.");
    } finally {
      setLoading(false);
    }
  }, [includeArchived, search]);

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
    status: "completed" | "cancelled" | "no_show"
  ) => {
    await httpClient.post("/patients/appointments", {
      patient_id: patientId,
      scheduled_at: new Date().toISOString(),
      status,
    });
    await loadPatients();
  };

  return (
    <AuthGuard>
      {() => (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Expediente Digital de Pacientes
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Identificadores UUID seguros, antecedentes y monitoreo de riesgo de deserción.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nuevo paciente
            </button>
          </div>

          <search>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadPatients();
              }}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="relative min-w-[14rem] flex-1">
                <label htmlFor="patient-search" className="visually-hidden">
                  Buscar paciente por nombre
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="patient-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre del paciente..."
                  className="min-h-11 w-full rounded-xl border border-slate-300 py-2 pr-3 pl-10 text-sm text-slate-900"
                />
              </div>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                Mostrar archivados
              </label>
              <button
                type="submit"
                className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Filtrar
              </button>
            </form>
          </search>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-slate-600">Cargando expedientes...</p>
          ) : patients.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm text-slate-600">
                No hay pacientes registrados aún. Crea el primer expediente digital para empezar.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {patients.map((patient) => (
                <article
                  key={patient.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          {patient.full_name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {patient.email || "Sin correo"} · {patient.phone || "Sin teléfono"}
                        </p>
                      </div>
                      {riskBadge(patient.dropout_risk_level, patient.dropout_risk_score)}
                    </div>
                    {patient.clinical_background && (
                      <p className="line-clamp-2 text-sm text-slate-700">
                        {patient.clinical_background}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => logAppointment(patient.id, "completed")}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Asistió
                      </button>
                      <button
                        type="button"
                        onClick={() => logAppointment(patient.id, "no_show")}
                        className="inline-flex min-h-9 items-center rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100"
                      >
                        Inasistencia
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleArchive(patient)}
                        aria-label={
                          patient.is_archived
                            ? `Restaurar a ${patient.full_name}`
                            : `Archivar a ${patient.full_name}`
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        {patient.is_archived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {patient.is_archived ? "Restaurar" : "Archivar"}
                      </button>
                      <Link
                        href={`/notes?patientId=${patient.id}`}
                        className="inline-flex min-h-9 items-center rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Notas y evolución
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <ModalDialog
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            title="Nuevo expediente de paciente"
            titleId="create-patient-title"
          >
            <form onSubmit={handleCreate} className="space-y-4">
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
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? "Guardando..." : "Guardar expediente"}
                </button>
              </div>
            </form>
          </ModalDialog>
        </div>
      )}
    </AuthGuard>
  );
}
