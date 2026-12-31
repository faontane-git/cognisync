from datetime import datetime
from typing import Annotated, Literal
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints


class RoleOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None = None

    model_config = ConfigDict(from_attributes=True)


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
    role_name: Literal["admin", "therapist"] = "therapist"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TherapistStatus(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    is_active: bool


class UserUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    role_name: Literal["admin", "therapist"] | None = None


class UserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
