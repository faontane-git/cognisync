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
