from datetime import datetime
import uuid

from pydantic import BaseModel


class SymptomPoint(BaseModel):
    session_date: datetime
    intensity: int


class SymptomSeries(BaseModel):
    symptom: str
    average_intensity: float
    occurrences: int
    points: list[SymptomPoint]


class PatientHeatmapOut(BaseModel):
    patient_id: uuid.UUID
    patient_name: str
    total_notes: int
    series: list[SymptomSeries]


class DashboardSummaryOut(BaseModel):
    total_patients: int
    active_patients: int
    high_risk_patients: int
    total_notes: int
    dropout_alerts: list[dict]


class WorkspaceEntry(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    full_name: str
    email: str | None


class SessionEntry(WorkspaceEntry):
    scheduled_at: datetime
    status: str


class NoteEntry(WorkspaceEntry):
    session_date: datetime
    note_format: str


class WorkspaceOut(BaseModel):
    sessions: list[SessionEntry]
    notes: list[NoteEntry]
