import uuid

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.login_attempt import LoginAttempt
from app.models.role import Role
from app.models.user import User
from app.schemas.auth import UserUpdate


class AccountNotFoundError(Exception):
    """Raised when no account has the given id."""


class EmailAlreadyRegisteredError(Exception):
    """Raised when another account already uses the email."""


class LastActiveAdminError(Exception):
    """Raised when a change would leave the clinic without active administrators."""


def ensure_another_active_admin(db: Session, account: User) -> None:
    """Lock the admin role so simultaneous changes cannot remove every administrator."""
    admin_role = db.scalars(select(Role).where(Role.name == "admin").with_for_update()).one()
    another_admin = db.scalar(
        select(User.id)
        .where(
            User.role_id == admin_role.id,
            User.is_active.is_(True),
            User.id != account.id,
        )
        .limit(1)
    )
    if another_admin is None:
        raise LastActiveAdminError


def update_account(db: Session, user_id: uuid.UUID, changes: UserUpdate) -> User:
    """Save every given change of an account, or none if one of them is rejected."""
    account = db.get(User, user_id)
    if account is None:
        raise AccountNotFoundError

    if changes.role_name and changes.role_name != account.role.name:
        if account.role.name == "admin":
            ensure_another_active_admin(db, account)
        account.role = db.scalars(select(Role).where(Role.name == changes.role_name)).one()

    if changes.full_name:
        account.full_name = changes.full_name

    if changes.email and changes.email.lower() != account.email:
        db.execute(delete(LoginAttempt).where(LoginAttempt.email == account.email))
        account.email = changes.email.lower()

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise EmailAlreadyRegisteredError from exc
    return account
