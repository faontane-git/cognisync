from datetime import date, datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class PatientCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=50)
    birth_date: date | None = None
    gender: str | None = Field(default=None, max_length=40)
    clinical_background: str | None = None


class PatientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=50)
    birth_date: date | None = None
    gender: str | None = Field(default=None, max_length=40)
    clinical_background: str | None = None
    is_archived: bool | None = None


class PatientOut(BaseModel):
    id: uuid.UUID
    therapist_id: uuid.UUID
    full_name: str
    email: EmailStr | None = None
    phone: str | None = None
    birth_date: date | None = None
    gender: str | None = None
    clinical_background: str | None = None
    is_archived: bool
    dropout_risk_score: float
    dropout_risk_level: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AppointmentCreate(BaseModel):
    patient_id: uuid.UUID
    scheduled_at: datetime
    status: Literal["scheduled", "completed", "cancelled", "no_show"] = "scheduled"
    notes: str | None = None


class AppointmentUpdate(BaseModel):
    status: Literal["scheduled", "completed", "cancelled", "no_show"]
    notes: str | None = None


class AppointmentOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    therapist_id: uuid.UUID
    scheduled_at: datetime
    status: str
    notes: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
