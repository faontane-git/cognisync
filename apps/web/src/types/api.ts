export type RoleName = "admin" | "therapist";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: RoleName;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ErrorDetail {
  message: string;
  locked_until?: string;
}

export interface ValidationIssue {
  loc: (string | number)[];
}

export interface Patient {
  id: string;
  therapist_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  birth_date: string | null;
  gender: string | null;
  clinical_background: string | null;
  is_archived: boolean;
  dropout_risk_score: number;
  dropout_risk_level: "low" | "medium" | "high";
  created_at: string;
  updated_at: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  therapist_id: string;
  scheduled_at: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  notes: string | null;
  created_at: string;
}

export interface SymptomItem {
  name: string;
  intensity: number;
}

export interface NoteSymptom {
  id: string;
  name: string;
  intensity: number;
  recorded_at: string;
}

export interface ClinicalNote {
  id: string;
  patient_id: string;
  therapist_id: string;
  capture_mode: "manual" | "voice" | "ocr";
  note_format: "SOAP" | "DAP";
  raw_content: string;
  structured_content: Record<string, string>;
  context_summary: string | null;
  session_date: string;
  created_at: string;
  updated_at: string;
  symptoms: NoteSymptom[];
}

export interface StructurePreview {
  note_format: "SOAP" | "DAP";
  structured_content: Record<string, string>;
  context_summary: string;
  extracted_symptoms: SymptomItem[];
  ai_provider: string;
}

export interface ContextMemory {
  patient_id: string;
  last_session_date: string | null;
  summary: string;
  recent_symptoms: string[];
}

export interface SymptomPoint {
  session_date: string;
  intensity: number;
}

export interface SymptomSeries {
  symptom: string;
  average_intensity: number;
  occurrences: number;
  points: SymptomPoint[];
}

export interface PatientHeatmap {
  patient_id: string;
  patient_name: string;
  total_notes: number;
  series: SymptomSeries[];
}

export interface DropoutAlert {
  patient_id: string;
  full_name: string;
  dropout_risk_score: number;
  dropout_risk_level: "low" | "medium" | "high";
}

export interface DashboardSummary {
  total_patients: number;
  active_patients: number;
  high_risk_patients: number;
  total_notes: number;
  dropout_alerts: DropoutAlert[];
}
