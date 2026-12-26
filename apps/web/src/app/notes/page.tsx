"use client";

import { FileImage, Mic, MicOff, Sparkles, StickyNote } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";

import { AuthGuard } from "@/components/AuthGuard";
import { SymptomHeatmap } from "@/components/SymptomHeatmap";
import { httpClient } from "@/lib/httpClient";
import type {
  ClinicalNote,
  ContextMemory,
  Patient,
  PatientHeatmap,
  StructurePreview,
} from "@/types/api";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type Draft = {
  text: string;
  mode: "manual" | "voice" | "ocr";
  format: "SOAP" | "DAP";
};

function NotesWorkspace() {
  const patientId = useSearchParams().get("patientId") || "";
  const [patients, setPatients] = useState<Patient[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [drafts] = useState(() => new Map<string, Draft>());

  useEffect(() => {
    const controller = new AbortController();
    httpClient
      .get<Patient[]>("/patients", { signal: controller.signal })
      .then((list) => {
        if (!controller.signal.aborted) setPatients(list);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [retry]);

  if (failed)
    return (
      <div className="stack">
        <p role="alert">No se pudieron cargar los pacientes.</p>
        <button
          className="linebtn"
          onClick={() => {
            setFailed(false);
            setRetry((n) => n + 1);
          }}
        >
          Reintentar
        </button>
      </div>
    );
  if (!patients) return <p role="status">Cargando pacientes…</p>;
  if (
    !patients.length ||
    (patientId && !patients.some((p) => p.id === patientId))
  ) {
    return (
      <div className="stack">
        <h1>Notas clínicas</h1>
        <p role="status">
          {patientId
            ? "Este paciente no está disponible."
            : "Para escribir una nota, primero registra o reactiva un paciente."}
        </p>
        <Link href="/patients" className="linebtn justify-self-start">
          Ir a pacientes
        </Link>
      </div>
    );
  }
  const selected = patientId || patients[0].id;
  return (
    <PatientNotes
      key={selected}
      patients={patients}
      selectedPatientId={selected}
      drafts={drafts}
    />
  );
}

function PatientNotes({
  patients,
  selectedPatientId,
  drafts,
}: {
  patients: Patient[];
  selectedPatientId: string;
  drafts: Map<string, Draft>;
}) {
  const draft = drafts.get(selectedPatientId);
  const [captureMode, setCaptureMode] = useState<Draft["mode"]>(
    draft?.mode ?? "manual",
  );
  const [noteFormat, setNoteFormat] = useState<Draft["format"]>(
    draft?.format ?? "SOAP",
  );
  const [rawContent, setRawContent] = useState(draft?.text ?? "");
  const [historyFailed, setHistoryFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [preview, setPreview] = useState<StructurePreview | null>(null);
  const [contextMemory, setContextMemory] = useState<ContextMemory | null>(
    null,
  );
  const [notes, setNotes] = useState<ClinicalNote[]>([]);
  const [heatmap, setHeatmap] = useState<PatientHeatmap | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recognitionRef, setRecognitionRef] =
    useState<BrowserSpeechRecognition | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (rawContent)
      drafts.set(selectedPatientId, {
        text: rawContent,
        mode: captureMode,
        format: noteFormat,
      });
    else drafts.delete(selectedPatientId);
    setPreview(null);
  }, [drafts, rawContent, captureMode, noteFormat, selectedPatientId]);

  useEffect(
    () => () => {
      if (recognitionRef) {
        recognitionRef.onresult =
          recognitionRef.onerror =
          recognitionRef.onend =
            null;
        recognitionRef.stop();
      }
    },
    [recognitionRef],
  );

  const loadPatientClinicalData = useCallback(
    async (patientId: string, signal: AbortSignal) => {
      if (!patientId) return;
      const [mem, patientNotes, map] = await Promise.all([
        httpClient.get<ContextMemory>(
          `/notes/patient/${patientId}/context-memory`,
        ),
        httpClient.get<ClinicalNote[]>(`/notes/patient/${patientId}`),
        httpClient.get<PatientHeatmap>(
          `/analytics/patients/${patientId}/symptoms`,
        ),
      ]);
      if (signal.aborted) return;
      setContextMemory(mem);
      setNotes(patientNotes);
      setHeatmap(map);
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadPatientClinicalData(selectedPatientId, controller.signal).catch(() => {
      if (!controller.signal.aborted) setHistoryFailed(true);
    });
    return () => controller.abort();
  }, [selectedPatientId, loadPatientClinicalData, refresh]);

  const handleToggleVoice = () => {
    if (isRecording && recognitionRef) {
      recognitionRef.stop();
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      // HINT (Estudiantes): Web Speech API solo funciona en navegadores Chromium/Edge/Safari.
      // Para soporte universal (ej. Firefox o audio grabado en móviles), graben el audio con
      // `MediaRecorder` y envíen el Blob a un nuevo endpoint `POST /notes/voice-transcribe` con Whisper.
      setStatusMsg(
        "El dictado por voz nativo requiere Chrome/Edge; puedes escribir o pegar la transcripción.",
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "es-ES";
    rec.interimResults = false;
    rec.continuous = true;
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const text = last?.[0]?.transcript || "";
      if (text) {
        setRawContent((prev) => (prev ? `${prev} ${text}` : text));
      }
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    rec.start();
    setRecognitionRef(rec);
    setCaptureMode("voice");
    setIsRecording(true);
  };

  const handleOcrUpload = async (file: File | undefined) => {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    setBusy(true);
    try {
      const res = await httpClient.post<{ extracted_text: string }>(
        "/notes/ocr-extract",
        formData,
      );
      setCaptureMode("ocr");
      setRawContent((prev) =>
        prev ? `${prev}\n${res.extracted_text}` : res.extracted_text,
      );
      setStatusMsg("Texto extraído de la imagen clínica.");
    } catch {
      setStatusMsg(
        "No se pudo completar la operación. Revisa la conexión e inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewAI = async () => {
    if (rawContent.trim().length < 5) return;
    setBusy(true);
    try {
      const res = await httpClient.post<StructurePreview>("/notes/structure", {
        raw_content: rawContent,
        note_format: noteFormat,
      });
      setPreview(res);
    } catch {
      setStatusMsg(
        "No se pudo completar la operación. Revisa la conexión e inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedPatientId || rawContent.trim().length < 5) return;
    setBusy(true);
    try {
      await httpClient.post<ClinicalNote>("/notes", {
        patient_id: selectedPatientId,
        capture_mode: captureMode,
        note_format: noteFormat,
        raw_content: rawContent,
        auto_structure: true,
      });
      setRawContent("");
      setPreview(null);
      setStatusMsg("Nota clínica estructurada y guardada con éxito.");
      drafts.delete(selectedPatientId);
      setHistoryFailed(false);
      setRefresh((n) => n + 1);
    } catch {
      setStatusMsg(
        "No se pudo completar la operación. Revisa la conexión e inténtalo de nuevo.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notas clínicas
          </h1>
        </div>
        <div className="w-full sm:w-72">
          <label
            htmlFor="select-patient"
            className="mb-1 block text-xs font-semibold text-slate-700"
          >
            Paciente activo
          </label>
          <select
            id="select-patient"
            value={selectedPatientId}
            disabled={busy || isRecording}
            onChange={(e) =>
              window.history.replaceState(
                null,
                "",
                "/notes?patientId=" + encodeURIComponent(e.target.value),
              )
            }
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {patients.length === 0 && (
              <option value="">Sin pacientes disponibles</option>
            )}
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {historyFailed && (
        <div className="stack">
          <p role="alert">No se pudo actualizar el historial.</p>
          <button
            className="linebtn justify-self-start"
            onClick={() => {
              setHistoryFailed(false);
              setRefresh((n) => n + 1);
            }}
          >
            Reintentar
          </button>
        </div>
      )}
      {contextMemory && (
        <section
          aria-label="Memoria de contexto"
          className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-blue-950">
              Contexto de la sesión anterior
            </h2>
            {contextMemory.last_session_date && (
              <span className="text-xs text-blue-800">
                Última sesión:{" "}
                {new Date(contextMemory.last_session_date).toLocaleDateString(
                  "es-EC",
                )}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-blue-900">{contextMemory.summary}</p>
          {contextMemory.recent_symptoms.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {contextMemory.recent_symptoms.map((sym) => (
                <span
                  key={sym}
                  className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-blue-800 shadow-xs"
                >
                  {sym}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <form onSubmit={handleSaveNote} className="sheet space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCaptureMode("manual")}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  captureMode === "manual"
                    ? "bg-[var(--accent)] text-white"
                    : "border border-slate-300 text-slate-700"
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                Manual
              </button>
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  isRecording
                    ? "bg-rose-600 text-white"
                    : "border border-slate-300 text-slate-700"
                }`}
              >
                {isRecording ? (
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isRecording ? "Detener dictado" : "Dictado por voz"}
              </button>
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <FileImage className="h-3.5 w-3.5" aria-hidden="true" />
                Cargar libreta (OCR)
                <input
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(e) => handleOcrUpload(e.target.files?.[0])}
                />
              </label>
            </div>

            <fieldset className="flex items-center gap-3">
              <legend className="visually-hidden">Formato clínico</legend>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-800">
                <input
                  type="radio"
                  name="note_format"
                  value="SOAP"
                  checked={noteFormat === "SOAP"}
                  onChange={() => setNoteFormat("SOAP")}
                  className="accent-blue-700"
                />
                SOAP
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-800">
                <input
                  type="radio"
                  name="note_format"
                  value="DAP"
                  checked={noteFormat === "DAP"}
                  onChange={() => setNoteFormat("DAP")}
                  className="accent-blue-700"
                />
                DAP
              </label>
            </fieldset>
          </div>

          <div>
            <label
              htmlFor="raw-note"
              className="mb-1 block text-sm font-medium text-slate-800"
            >
              Apuntes de la sesión
            </label>
            <textarea
              id="raw-note"
              name="raw_content"
              required
              minLength={5}
              readOnly={busy}
              rows={7}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="Ej. Paciente refiere insomnio severo durante la semana y estrés laboral..."
              className="w-full rounded-xl border border-slate-300 p-3.5 text-base text-slate-900"
            />
          </div>

          {statusMsg && (
            <p role="status" className="text-xs font-medium text-blue-800">
              {statusMsg}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={busy || rawContent.trim().length < 5}
              onClick={handlePreviewAI}
              className="linebtn"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Vista previa {noteFormat}
            </button>
            <button
              type="submit"
              disabled={busy || isRecording || rawContent.trim().length < 5}
              className="primary"
            >
              {busy ? "Procesando..." : "Guardar nota clínica"}
            </button>
          </div>
        </form>

        <section
          aria-label="Vista previa estructurada"
          className="sheet space-y-4 p-4 sm:p-6"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Vista previa ({preview?.note_format || noteFormat})
          </h2>
          {!preview ? (
            <p className="text-sm text-slate-600">
              Escribe o dicta tus apuntes y pulsa &ldquo;Vista previa{" "}
              {noteFormat}&rdquo; o guarda directamente para generar las
              secciones y extraer síntomas.
            </p>
          ) : (
            <div className="space-y-3">
              {Object.entries(preview.structured_content).map(
                ([section, text]) => (
                  <div key={section} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-bold uppercase text-blue-800">
                      {section}
                    </p>
                    <p className="mt-1 text-sm text-slate-800">{text}</p>
                  </div>
                ),
              )}
              {preview.extracted_symptoms.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-600">
                    Síntomas detectados automáticamente:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.extracted_symptoms.map((sym) => (
                      <span
                        key={sym.name}
                        className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
                      >
                        {sym.name} ({sym.intensity}/10)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <SymptomHeatmap heatmap={heatmap} />

      <section aria-label="Historial de notas" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Historial clínico del paciente
        </h2>
        {historyFailed ? null : notes.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Este paciente todavía no tiene notas registradas.
          </p>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                    {note.note_format} · {note.capture_mode.toUpperCase()}
                  </span>
                  <time className="text-xs text-slate-500">
                    {new Date(note.session_date).toLocaleString("es-EC")}
                  </time>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {Object.entries(note.structured_content).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs font-bold text-slate-700">{k}</p>
                      <p className="mt-0.5 text-sm text-slate-800">{v}</p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function NotesPage() {
  return (
    <AuthGuard>
      {() => (
        // HINT (Estudiantes): Next.js exige envolver componentes que llaman a `useSearchParams()`
        // dentro de `<Suspense>` cuando se compila con `output: "export"` estático.
        <Suspense
          fallback={
            <p className="text-sm text-slate-600">Cargando módulo clínico...</p>
          }
        >
          <NotesWorkspace />
        </Suspense>
      )}
    </AuthGuard>
  );
}
