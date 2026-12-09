import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db
from app.models.patient import Appointment, Patient
from app.models.user import User
from app.schemas.patient import (
    AppointmentCreate,
    AppointmentOut,
    AppointmentUpdate,
    PatientCreate,
    PatientOut,
    PatientUpdate,
)
from app.services.dropout_service import recalculate_dropout_risk

router = APIRouter()


def get_authorized_patient(db: Session, patient_id: uuid.UUID, user: User) -> Patient:
    """Fetch a patient by UUID and verify ownership or admin role."""
    # HINT (Estudiantes): Control de acceso a nivel de recurso (IDOR protection).
    # Aunque el usuario esté autenticado, un terapeuta solo puede leer/editar sus propios
    # pacientes; únicamente el rol `admin` puede ver todos los expedientes de la clínica.
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    role_name = user.role.name if user.role else "therapist"
    if role_name != "admin" and patient.therapist_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return patient


@router.get("", response_model=list[PatientOut])
def list_patients(
    include_archived: bool = Query(default=False),
    search: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PatientOut]:
    """List patients visible to the authenticated therapist or clinic admin."""
    query = db.query(Patient)
    role_name = current_user.role.name if current_user.role else "therapist"
    if role_name != "admin":
        query = query.filter(Patient.therapist_id == current_user.id)
    if not include_archived:
        query = query.filter(Patient.is_archived.is_(False))
    if search:
        query = query.filter(Patient.full_name.ilike(f"%{search.strip()}%"))
    return query.order_by(Patient.updated_at.desc()).all()


@router.post("", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientOut:
    """Create a new digital patient record with UUID identifier."""
    patient = Patient(
        therapist_id=current_user.id,
        full_name=payload.full_name.strip(),
        email=payload.email,
        phone=payload.phone,
        birth_date=payload.birth_date,
        gender=payload.gender,
        clinical_background=payload.clinical_background,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)
    return patient


@router.get("/{patient_id}", response_model=PatientOut)
def get_patient(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientOut:
    """Retrieve a single patient record by UUID."""
    return get_authorized_patient(db, patient_id, current_user)


@router.patch("/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: uuid.UUID,
    payload: PatientUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientOut:
    """Update patient demographics, background, or archive status."""
    patient = get_authorized_patient(db, patient_id, current_user)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(patient, field, value)
    db.commit()
    db.refresh(patient)
    return patient


@router.get("/{patient_id}/appointments", response_model=list[AppointmentOut])
def list_patient_appointments(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AppointmentOut]:
    """List appointment attendance history for a patient."""
    get_authorized_patient(db, patient_id, current_user)
    return (
        db.query(Appointment)
        .filter(Appointment.patient_id == patient_id)
        .order_by(Appointment.scheduled_at.desc())
        .all()
    )


@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def create_appointment(
    payload: AppointmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppointmentOut:
    """Record an appointment and recalculate the patient's dropout risk."""
    patient = get_authorized_patient(db, payload.patient_id, current_user)
    appointment = Appointment(
        patient_id=patient.id,
        therapist_id=current_user.id,
        scheduled_at=payload.scheduled_at,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(appointment)
    db.flush()
    recalculate_dropout_risk(db, patient)
    db.commit()
    db.refresh(appointment)
    return appointment


@router.patch("/appointments/{appointment_id}", response_model=AppointmentOut)
def update_appointment_status(
    appointment_id: uuid.UUID,
    payload: AppointmentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppointmentOut:
    """Update appointment attendance status and refresh dropout risk score."""
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    patient = get_authorized_patient(db, appointment.patient_id, current_user)
    appointment.status = payload.status
    if payload.notes is not None:
        appointment.notes = payload.notes
    db.flush()
    recalculate_dropout_risk(db, patient)
    db.commit()
    db.refresh(appointment)
    return appointment
