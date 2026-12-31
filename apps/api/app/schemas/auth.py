from datetime import datetime
from typing import Annotated, Literal
import uuid

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.core.security import BCRYPT_MAX_PASSWORD_BYTES

MIN_PASSWORD_LENGTH = 8


def _check_password(password: str) -> str:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres")
    if len(password.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
        raise ValueError(f"La contraseña no puede superar {BCRYPT_MAX_PASSWORD_BYTES} bytes")
    return password


Password = Annotated[str, AfterValidator(_check_password)]


class RoleOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None = None

    model_config = ConfigDict(from_attributes=True)


class UserRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: Password
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]


class UserCreate(UserRegister):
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
