from datetime import datetime, timezone
import uuid

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ClinicalNote(Base):
    """Post-session clinical note supporting manual, voice, and OCR capture plus SOAP/DAP."""

    __tablename__ = "clinical_notes"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    therapist_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    capture_mode: Mapped[str] = mapped_column(
        String(20), default="manual", nullable=False
    )  # manual | voice | ocr
    note_format: Mapped[str] = mapped_column(
        String(10), default="SOAP", nullable=False
    )  # SOAP | DAP
    raw_content: Mapped[str] = mapped_column(Text, nullable=False)
    # HINT (Estudiantes): `structured_content` guarda el diccionario SOAP ({S,O,A,P}) o DAP ({D,A,P})
    # en formato JSON flexible, mientras que `note_symptoms` normaliza los síntomas en filas
    # separadas para poder consultar tendencias y mapas de calor rápidamente con SQL.
    structured_content: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    context_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    session_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    patient = relationship("Patient", back_populates="clinical_notes")
    therapist = relationship("User", back_populates="clinical_notes")
    symptoms = relationship(
        "NoteSymptom", back_populates="note", cascade="all, delete-orphan"
    )


class NoteSymptom(Base):
    """Extracted symptom intensity & metadata for longitudinal heatmaps."""

    __tablename__ = "note_symptoms"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    note_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("clinical_notes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    intensity: Mapped[int] = mapped_column(Integer, default=5, nullable=False)  # 1..10
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    note = relationship("ClinicalNote", back_populates="symptoms")
    patient = relationship("Patient", back_populates="symptoms")
