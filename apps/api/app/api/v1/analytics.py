from collections import defaultdict
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.v1.patients import get_authorized_patient
from app.core.deps import get_current_user, get_db
from app.models.clinical_note import ClinicalNote, NoteSymptom
from app.models.patient import Appointment, Patient
from app.models.user import User
from app.schemas.analytics import (
    DashboardSummaryOut,
    WorkspaceOut,
    PatientHeatmapOut,
    SymptomPoint,
    SymptomSeries,
)

router = APIRouter()


@router.get("/dashboard", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummaryOut:
    """Return high-level clinic KPIs and dropout alerts for the current user."""
    patient_query = db.query(Patient)
    note_query = db.query(ClinicalNote)

    patient_query = patient_query.filter(Patient.therapist_id == current_user.id)
    note_query = note_query.filter(ClinicalNote.therapist_id == current_user.id)
    patients = patient_query.all()
    active_patients = [p for p in patients if not p.is_archived]
    high_risk = [p for p in active_patients if p.dropout_risk_level in ("high", "medium")]

    alerts = [
        {
            "patient_id": str(p.id),
            "full_name": p.full_name,
            "dropout_risk_score": p.dropout_risk_score,
            "dropout_risk_level": p.dropout_risk_level,
        }
        for p in sorted(high_risk, key=lambda item: item.dropout_risk_score, reverse=True)
    ]

    return DashboardSummaryOut(
        total_patients=len(patients),
        active_patients=len(active_patients),
        high_risk_patients=sum(1 for p in active_patients if p.dropout_risk_level == "high"),
        total_notes=note_query.count(),
        dropout_alerts=alerts,
    )


@router.get("/patients/{patient_id}/symptoms", response_model=PatientHeatmapOut)
def get_patient_symptom_heatmap(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientHeatmapOut:
    """Aggregate longitudinal symptom frequency and intensity for heatmap charts."""
    patient = get_authorized_patient(db, patient_id, current_user)
    notes_count = db.query(ClinicalNote).filter(ClinicalNote.patient_id == patient_id).count()
    symptoms = (
        db.query(NoteSymptom)
        .filter(NoteSymptom.patient_id == patient_id)
        .order_by(NoteSymptom.recorded_at.asc())
        .all()
    )

    grouped: dict[str, list[SymptomPoint]] = defaultdict(list)
    for sym in symptoms:
        grouped[sym.name].append(
            SymptomPoint(session_date=sym.recorded_at, intensity=sym.intensity)
        )

    series = [
        SymptomSeries(
            symptom=name,
            average_intensity=round(sum(pt.intensity for pt in points) / len(points), 2),
            occurrences=len(points),
            points=points,
        )
        for name, points in sorted(grouped.items(), key=lambda kv: len(kv[1]), reverse=True)
    ]

    return PatientHeatmapOut(
        patient_id=patient.id,
        patient_name=patient.full_name,
        total_notes=notes_count,
        series=series,
    )


@router.get("/workspace", response_model=WorkspaceOut)
def get_workspace(
    start: datetime,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkspaceOut:
    """One week of the therapist's calendar and the latest note metadata."""
    if start.tzinfo is None:
        raise HTTPException(status_code=422, detail="Time zone required")
    start = start.astimezone(timezone.utc)
    own = (Patient.therapist_id == current_user.id, Patient.is_archived.is_(False))
    sessions = (
        db.query(Appointment.id, Appointment.patient_id, Appointment.scheduled_at,
                 Appointment.status, Patient.full_name, Patient.email)
        .join(Patient, Appointment.patient_id == Patient.id)
        .filter(*own, Appointment.therapist_id == current_user.id,
                Appointment.scheduled_at >= start, Appointment.scheduled_at < start + timedelta(days=7))
        .order_by(Appointment.scheduled_at).all()
    )
    notes = (
        db.query(ClinicalNote.id, ClinicalNote.patient_id, ClinicalNote.session_date,
                 ClinicalNote.note_format, Patient.full_name, Patient.email)
        .join(Patient, ClinicalNote.patient_id == Patient.id)
        .filter(*own, ClinicalNote.therapist_id == current_user.id)
        .order_by(ClinicalNote.session_date.desc()).limit(5).all()
    )
    return WorkspaceOut(sessions=[dict(row._mapping) for row in sessions],
                        notes=[dict(row._mapping) for row in notes])
