from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, Field


class SymptomItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    intensity: int = Field(ge=1, le=10, default=5)


class NoteSymptomOut(BaseModel):
    id: uuid.UUID
    name: str
    intensity: int
    recorded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ClinicalNoteCreate(BaseModel):
    patient_id: uuid.UUID
    capture_mode: Literal["manual", "voice", "ocr"] = "manual"
    note_format: Literal["SOAP", "DAP"] = "SOAP"
    raw_content: str = Field(min_length=5)
    session_date: datetime | None = None
    auto_structure: bool = True


class StructurePreviewRequest(BaseModel):
    raw_content: str = Field(min_length=5)
    note_format: Literal["SOAP", "DAP"] = "SOAP"


class StructurePreviewResponse(BaseModel):
    note_format: Literal["SOAP", "DAP"]
    structured_content: dict[str, str]
    context_summary: str
    extracted_symptoms: list[SymptomItem]
    ai_provider: str


class ClinicalNoteOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    therapist_id: uuid.UUID
    capture_mode: str
    note_format: str
    raw_content: str
    structured_content: dict[str, str]
    context_summary: str | None = None
    session_date: datetime
    created_at: datetime
    updated_at: datetime
    symptoms: list[NoteSymptomOut] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class ContextMemoryOut(BaseModel):
    patient_id: uuid.UUID
    last_session_date: datetime | None = None
    summary: str
    recent_symptoms: list[str] = Field(default_factory=list)
