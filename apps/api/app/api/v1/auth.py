import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_current_user, get_db, require_roles
from app.core.security import create_access_token, hash_password
from app.db.seed import ensure_default_roles
from app.models.user import User
from app.schemas.auth import TokenResponse, UserLogin, UserOut, UserRegister, UserUpdate
from app.services.account_service import (
    AccountNotFoundError,
    EmailAlreadyRegisteredError,
    LastActiveAdminError,
    update_account,
)
from app.services.auth_service import (
    AccountLockedError,
    InactiveAccountError,
    InvalidCredentialsError,
    authenticate,
)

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


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)) -> TokenResponse:
    """Register a new clinic user (therapist or admin) and issue a JWT."""
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    roles = ensure_default_roles(db)
    role = roles[payload.role_name]

    user = User(
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role_id=role.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user.role = role

    token = create_access_token(subject=str(user.id), role=role.name)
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

    role_name = user.role.name if user.role else "therapist"
    token = create_access_token(subject=str(user.id), role=role_name)
    return TokenResponse(access_token=token, user=_to_user_out(user))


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


@router.patch("/users/{user_id}", response_model=UserOut)
def update_clinic_user(
    user_id: uuid.UUID,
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
