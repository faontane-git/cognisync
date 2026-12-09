from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.api.v1.patients import get_authorized_patient
from app.core.deps import get_current_user, get_db
from app.models.clinical_note import ClinicalNote, NoteSymptom
from app.models.user import User
from app.schemas.clinical_note import (
    ClinicalNoteCreate,
    ClinicalNoteOut,
    ContextMemoryOut,
    StructurePreviewRequest,
    StructurePreviewResponse,
)
from app.services.ai_service import structure_clinical_note

router = APIRouter()


@router.post("/structure", response_model=StructurePreviewResponse)
async def preview_structured_note(
    payload: StructurePreviewRequest,
    _: User = Depends(get_current_user),
) -> StructurePreviewResponse:
    """Preview AI-generated SOAP/DAP structuring and symptom tags before saving."""
    return await structure_clinical_note(payload.raw_content, payload.note_format)


@router.get("/patient/{patient_id}", response_model=list[ClinicalNoteOut])
def list_patient_notes(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ClinicalNoteOut]:
    """Retrieve chronological clinical notes for a patient."""
    get_authorized_patient(db, patient_id, current_user)
    return (
        db.query(ClinicalNote)
        .options(joinedload(ClinicalNote.symptoms))
        .filter(ClinicalNote.patient_id == patient_id)
        .order_by(ClinicalNote.session_date.desc())
        .all()
    )


@router.get("/patient/{patient_id}/context-memory", response_model=ContextMemoryOut)
def get_patient_context_memory(
    patient_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ContextMemoryOut:
    """Return a concise starting-point summary from the patient's previous session."""
    get_authorized_patient(db, patient_id, current_user)
    last_note = (
        db.query(ClinicalNote)
        .options(joinedload(ClinicalNote.symptoms))
        .filter(ClinicalNote.patient_id == patient_id)
        .order_by(ClinicalNote.session_date.desc())
        .first()
    )
    if not last_note:
        return ContextMemoryOut(
            patient_id=patient_id,
            last_session_date=None,
            summary="Primera sesión registrada para este paciente. Sin notas previas.",
            recent_symptoms=[],
        )

    return ContextMemoryOut(
        patient_id=patient_id,
        last_session_date=last_note.session_date,
        summary=last_note.context_summary or last_note.raw_content[:220],
        recent_symptoms=[s.name for s in last_note.symptoms],
    )


@router.post("", response_model=ClinicalNoteOut, status_code=status.HTTP_201_CREATED)
async def create_clinical_note(
    payload: ClinicalNoteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ClinicalNoteOut:
    """Save a post-session note with optional AI SOAP/DAP structuring and symptom extraction."""
    patient = get_authorized_patient(db, payload.patient_id, current_user)
    session_date = payload.session_date or datetime.now(timezone.utc)

    structured_content: dict[str, str] = {}
    context_summary: str | None = payload.raw_content[:220]
    extracted_symptoms = []

    if payload.auto_structure:
        ai_result = await structure_clinical_note(payload.raw_content, payload.note_format)
        structured_content = ai_result.structured_content
        context_summary = ai_result.context_summary
        extracted_symptoms = ai_result.extracted_symptoms

    note = ClinicalNote(
        patient_id=patient.id,
        therapist_id=current_user.id,
        capture_mode=payload.capture_mode,
        note_format=payload.note_format,
        raw_content=payload.raw_content.strip(),
        structured_content=structured_content,
        context_summary=context_summary,
        session_date=session_date,
    )
    db.add(note)
    db.flush()

    for sym in extracted_symptoms:
        db.add(
            NoteSymptom(
                note_id=note.id,
                patient_id=patient.id,
                name=sym.name,
                intensity=sym.intensity,
                recorded_at=session_date,
            )
        )

    db.commit()
    return (
        db.query(ClinicalNote)
        .options(joinedload(ClinicalNote.symptoms))
        .filter(ClinicalNote.id == note.id)
        .first()
    )


@router.post("/ocr-extract")
async def extract_text_from_image(
    file: UploadFile = File(...),
    _: User = Depends(get_current_user),
) -> dict[str, str]:
    """Accept a notebook image upload and return extracted OCR text (ready for Vision/Tesseract)."""
    # HINT (Estudiantes): Endpoint stub listo para conectar un motor OCR real.
    # Opciones recomendadas: 1) Tesseract (`pytesseract` + `Pillow`), o 2) OpenAI Vision
    # enviando la imagen codificada en Base64 para transcribir apuntes manuscritos de libretas.
    # También pueden agregar un endpoint hermano `POST /notes/voice-transcribe` usando Whisper.
    content = await file.read()
    size_kb = max(1, len(content) // 1024)
    return {
        "filename": file.filename or "apunte.png",
        "extracted_text": (
            f"[Texto extraído de {file.filename or 'imagen'} ({size_kb} KB)] "
            "Paciente refiere episodios de insomnio intermitente y ansiedad laboral; "
            "se acuerda registro diario de sueño para próxima sesión."
        ),
    }
