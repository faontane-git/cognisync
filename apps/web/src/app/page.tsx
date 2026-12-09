"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ClipboardPlus, FileText, UserCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { AuthGuard } from "@/components/AuthGuard";
import { httpClient } from "@/lib/httpClient";
import type { DashboardSummary } from "@/types/api";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    httpClient
      .get<DashboardSummary>("/analytics/dashboard")
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : "Error cargando métricas"));
  }, []);

  return (
    <AuthGuard>
      {(user) => (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Bienvenido, {user.full_name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Resumen operativo de expedientes, alertas de deserción y captura rápida post-sesión.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/patients"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Ver pacientes
              </Link>
              <Link
                href="/notes"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <ClipboardPlus className="h-4 w-4" aria-hidden="true" />
                Nueva nota clínica
              </Link>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          <section aria-label="Indicadores clínicos" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Pacientes activos
                </span>
                <UserCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary ? summary.active_patients : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                De {summary ? summary.total_patients : "—"} registrados
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Riesgo alto deserción
                </span>
                <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-rose-700">
                {summary ? summary.high_risk_patients : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">Basado en inasistencias</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Notas SOAP / DAP
                </span>
                <FileText className="h-5 w-5 text-teal-700" aria-hidden="true" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary ? summary.total_notes : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">Estructuradas con IA</p>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                Meta operativa
              </p>
              <p className="mt-2 text-lg font-bold text-teal-950">&lt; 3 min por paciente</p>
              <Link
                href="/notes"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
              >
                Iniciar volcado post-sesión
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section aria-label="Alertas de deserción" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-semibold text-slate-900">
              Alertas tempranas de deserción terapéutica
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pacientes con historial reciente de cancelaciones o inasistencias.
            </p>

            {!summary || summary.dropout_alerts.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                No existen alertas activas de deserción en este momento.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {summary.dropout_alerts.map((alert) => (
                  <li
                    key={alert.patient_id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{alert.full_name}</p>
                      <p className="text-xs text-slate-500">
                        Puntaje de riesgo: {Math.round(alert.dropout_risk_score * 100)}%
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          alert.dropout_risk_level === "high"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {alert.dropout_risk_level === "high" ? "Riesgo Alto" : "Riesgo Medio"}
                      </span>
                      <Link
                        href={`/notes?patientId=${alert.patient_id}`}
                        className="text-sm font-medium text-teal-700 hover:underline"
                      >
                        Abrir seguimiento
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AuthGuard>
  );
}
