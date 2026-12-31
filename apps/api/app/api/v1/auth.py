from uuid import UUID

from sqlalchemy import update
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db, require_roles
from app.core.security import create_access_token
from app.models.role import Role
from app.models.user import User
from app.schemas.auth import (
    TherapistStatus,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserOut,
    UserRegister,
    UserUpdate,
)
from app.services.account_service import (
    AccountNotFoundError,
    EmailAlreadyRegisteredError,
    LastActiveAdminError,
    create_account,
    update_account,
)
from app.services.auth_service import (
    AccountLockedError,
    InactiveAccountError,
    InvalidCredentialsError,
    authenticate,
)
from app.services.registration_service import TooManyRegistrationsError, register_therapist

router = APIRouter()


def _to_user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.name if user.role else "therapist",
        is_active=user.is_active,
        created_at=user.created_at,
    )


def _open_session(user: User) -> TokenResponse:
    role_name = user.role.name if user.role else "therapist"
    token = create_access_token(
        subject=str(user.id), role=role_name, session_version=user.session_version
    )
    return TokenResponse(access_token=token, user=_to_user_out(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)) -> TokenResponse:
    """Authenticate credentials and return a signed JWT access token."""
    try:
        user = authenticate(db, payload.email, payload.password)
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales inválidas",
        ) from exc
    except InactiveAccountError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cuenta inactiva",
        ) from exc
    except AccountLockedError as exc:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail={
                "message": "Cuenta bloqueada temporalmente",
                "locked_until": exc.locked_until.isoformat(),
            },
        ) from exc
    return _open_session(user)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserRegister, request: Request, db: Session = Depends(get_db)
) -> TokenResponse:
    """Create a therapist account without an administrator and open its session."""
    try:
        return _open_session(register_therapist(db, payload, request.client.host))
    except EmailAlreadyRegisteredError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este correo ya está registrado",
        ) from exc
    except TooManyRegistrationsError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Demasiados intentos de registro. Inténtalo más tarde",
            headers={"Retry-After": str(int(exc.retry_after.total_seconds()))},
        ) from exc


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    """Return the authenticated user's profile and role."""
    return _to_user_out(current_user)


@router.get("/users", response_model=list[UserOut])
def list_clinic_users(
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[UserOut]:
    """List clinic users (restricted to admin role via RBAC)."""
    users = db.query(User).options(joinedload(User.role)).order_by(User.created_at.desc()).all()
    return [_to_user_out(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_clinic_user(
    payload: UserCreate,
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserOut:
    """Create a staff account with its role (restricted to admin role via RBAC)."""
    try:
        return _to_user_out(create_account(db, payload))
    except EmailAlreadyRegisteredError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este correo ya está registrado",
        ) from exc


@router.patch("/users/{user_id}/status", response_model=UserOut)
def set_therapist_status(
    user_id: UUID,
    payload: TherapistStatus,
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserOut:
    """Change only a therapist's access, leaving clinical ownership intact."""
    statement = (
        update(User)
        .where(
            User.id == user_id,
            User.role.has(Role.name == "therapist"),
            User.is_active.is_(not payload.is_active),
        )
        .values(is_active=payload.is_active)
        .execution_options(synchronize_session=False)
    )
    if not payload.is_active:
        statement = statement.values(session_version=User.session_version + 1)
    if db.execute(statement).rowcount != 1:
        db.rollback()
        account = db.get(User, user_id)
        if not account:
            raise HTTPException(status_code=404, detail="La cuenta no existe.")
        if account.role.name != "therapist":
            raise HTTPException(status_code=403, detail="Solo se permiten cuentas de terapeutas.")
        raise HTTPException(status_code=409, detail="El estado de la cuenta ya cambió.")
    db.commit()
    return _to_user_out(db.get(User, user_id))


@router.patch("/users/{user_id}", response_model=UserOut)
def update_clinic_user(
    user_id: UUID,
    payload: UserUpdate,
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserOut:
    """Update the name, email or role of an account (restricted to admin role via RBAC)."""
    try:
        return _to_user_out(update_account(db, user_id, payload))
    except AccountNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La cuenta no existe",
        ) from exc
    except EmailAlreadyRegisteredError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este correo ya está registrado",
        ) from exc
    except LastActiveAdminError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La clínica necesita al menos un administrador activo",
        ) from exc
