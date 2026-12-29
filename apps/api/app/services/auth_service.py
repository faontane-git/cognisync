from datetime import datetime, timedelta, timezone
import secrets

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models.login_attempt import LoginAttempt
from app.models.user import User

UNKNOWN_ACCOUNT_HASH = hash_password(secrets.token_urlsafe())


class InvalidCredentialsError(Exception):
    """Raised when the email or the password is wrong, without telling which one."""


class InactiveAccountError(Exception):
    """Raised when the credentials are right but the account is deactivated."""


class AccountLockedError(Exception):
    """Raised while an account is locked after too many consecutive failures."""

    def __init__(self, locked_until: datetime) -> None:
        super().__init__(locked_until)
        self.locked_until = locked_until


def _find_attempt_for_update(db: Session, email: str) -> LoginAttempt | None:
    return db.scalar(select(LoginAttempt).where(LoginAttempt.email == email).with_for_update())


def _get_or_create_attempt_for_update(db: Session, email: str) -> LoginAttempt:
    attempt = _find_attempt_for_update(db, email)
    if attempt:
        return attempt
    attempt = LoginAttempt(email=email, failed_count=0)
    try:
        with db.begin_nested():
            db.add(attempt)
    except IntegrityError:
        return db.scalars(
            select(LoginAttempt).where(LoginAttempt.email == email).with_for_update()
        ).one()
    return attempt


def _lock_expiration(attempt: LoginAttempt | None) -> datetime | None:
    if attempt is None or attempt.locked_until is None:
        return None
    if attempt.locked_until.tzinfo is None:
        return attempt.locked_until.replace(tzinfo=timezone.utc)
    return attempt.locked_until


def _register_failure(attempt: LoginAttempt, now: datetime) -> None:
    settings = get_settings()
    if attempt.locked_until is not None:
        attempt.failed_count = 0
        attempt.locked_until = None
    attempt.failed_count += 1
    if attempt.failed_count >= settings.LOGIN_MAX_FAILED_ATTEMPTS:
        attempt.locked_until = now + timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)


def authenticate(db: Session, email: str, password: str) -> User:
    """Return the active user for valid credentials, locking the account after repeated failures."""
    normalized_email = email.lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    password_matches = verify_password(
        password, user.hashed_password if user else UNKNOWN_ACCOUNT_HASH
    )
    if user is None:
        raise InvalidCredentialsError

    if password_matches:
        attempt = _find_attempt_for_update(db, normalized_email)
    else:
        attempt = _get_or_create_attempt_for_update(db, normalized_email)

    now = datetime.now(timezone.utc)
    locked_until = _lock_expiration(attempt)
    if locked_until and locked_until > now:
        raise AccountLockedError(locked_until)

    if not password_matches:
        _register_failure(attempt, now)
        locked_until = _lock_expiration(attempt)
        db.commit()
        if locked_until:
            raise AccountLockedError(locked_until)
        raise InvalidCredentialsError

    if attempt:
        db.delete(attempt)
        db.commit()
    if not user.is_active:
        raise InactiveAccountError
    return user
