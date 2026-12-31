from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.registration_attempt import RegistrationAttempt
from app.models.user import User
from app.schemas.auth import UserCreate, UserRegister
from app.services.account_service import create_account


class TooManyRegistrationsError(Exception):
    """Raised when an origin exceeds the registration attempts allowed per window."""

    def __init__(self, retry_after: timedelta) -> None:
        super().__init__(retry_after)
        self.retry_after = retry_after


def _limit_attempts(db: Session, origin: str) -> None:
    """Save the attempt before counting so simultaneous requests cannot exceed the limit."""
    settings = get_settings()
    window = timedelta(minutes=settings.REGISTRATION_WINDOW_MINUTES)
    attempt = RegistrationAttempt(origin=origin)
    db.execute(
        delete(RegistrationAttempt).where(
            RegistrationAttempt.created_at <= datetime.now(timezone.utc) - window
        )
    )
    db.add(attempt)
    db.commit()

    attempts = db.scalar(
        select(func.count())
        .select_from(RegistrationAttempt)
        .where(RegistrationAttempt.origin == origin)
    )
    if attempts > settings.REGISTRATION_MAX_ATTEMPTS:
        db.delete(attempt)
        db.commit()
        raise TooManyRegistrationsError(window)


def register_therapist(db: Session, data: UserRegister, origin: str) -> User:
    """Create an active therapist account for a person who registers without an administrator."""
    _limit_attempts(db, origin)
    return create_account(db, UserCreate(**data.model_dump(), role_name="therapist"))
