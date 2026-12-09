"use client";

import type { PatientHeatmap } from "@/types/api";

interface SymptomHeatmapProps {
  heatmap: PatientHeatmap | null;
}

function intensityColor(intensity: number): string {
  if (intensity >= 8) return "bg-rose-600 text-white";
  if (intensity >= 6) return "bg-amber-500 text-slate-950";
  if (intensity >= 4) return "bg-teal-500 text-white";
  return "bg-emerald-200 text-emerald-950";
}

export function SymptomHeatmap({ heatmap }: SymptomHeatmapProps) {
  if (!heatmap || heatmap.series.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
        Aún no hay síntomas extraídos para graficar la evolución longitudinal de este paciente.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Mapa de Calor Longitudinal — {heatmap.patient_name}
          </h2>
          <p className="text-xs text-slate-600">
            Intensidad (1-10) y frecuencia a lo largo de {heatmap.total_notes} notas clínicas.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="inline-block h-3 w-3 rounded bg-emerald-200" aria-hidden="true" /> Leve
          <span className="inline-block h-3 w-3 rounded bg-teal-500" aria-hidden="true" /> Moderado
          <span className="inline-block h-3 w-3 rounded bg-amber-500" aria-hidden="true" /> Alto
          <span className="inline-block h-3 w-3 rounded bg-rose-600" aria-hidden="true" /> Crítico
        </div>
      </div>

      {/* Visual Heatmap Grid */}
      <div className="space-y-2.5" aria-hidden="true">
        {heatmap.series.map((row) => (
          <div
            key={row.symptom}
            className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[12rem_1fr_5rem]"
          >
            <div className="truncate text-sm font-medium text-slate-800">{row.symptom}</div>
            <div className="flex flex-wrap gap-1.5">
              {row.points.map((pt, idx) => (
                <span
                  key={`${row.symptom}-${idx}`}
                  title={`${new Date(pt.session_date).toLocaleDateString("es-EC")}: ${pt.intensity}/10`}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold ${intensityColor(
                    pt.intensity
                  )}`}
                >
                  {pt.intensity}
                </span>
              ))}
            </div>
            <div className="text-right text-xs font-semibold text-slate-600">
              Prom. {row.average_intensity}
            </div>
          </div>
        ))}
      </div>

      {/* Accessible Semantic Table Alternative */}
      {/* HINT (Estudiantes): Regla de accesibilidad: toda gráfica visual compleja debe incluir
          una alternativa tabular semántica (`<table>` con `<caption>` y `scope`) para lectores
          de pantalla. Pueden conectar además una librería como Recharts/Chart.js manteniendo esta tabla. */}
      <div className="overflow-x-auto border-t border-slate-100 pt-3">
        <table className="w-full border-collapse text-left text-xs text-slate-700">
          <caption className="sr-only">
            Evolución longitudinal de síntomas para {heatmap.patient_name}
          </caption>
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th scope="col" className="py-2 pr-4 font-semibold">
                Síntoma
              </th>
              <th scope="col" className="py-2 pr-4 font-semibold">
                Frecuencia
              </th>
              <th scope="col" className="py-2 pr-4 font-semibold">
                Intensidad promedio
              </th>
              <th scope="col" className="py-2 font-semibold">
                Última medición
              </th>
            </tr>
          </thead>
          <tbody>
            {heatmap.series.map((row) => {
              const latest = row.points[row.points.length - 1];
              return (
                <tr key={row.symptom} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className="py-2 pr-4 font-medium text-slate-900">
                    {row.symptom}
                  </th>
                  <td className="py-2 pr-4">{row.occurrences} sesiones</td>
                  <td className="py-2 pr-4">{row.average_intensity} / 10</td>
                  <td className="py-2">
                    {latest
                      ? `${latest.intensity}/10 (${new Date(latest.session_date).toLocaleDateString("es-EC")})`
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
