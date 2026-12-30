from collections.abc import Generator
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
import jwt
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import decode_access_token
from app.models.user import User

settings = get_settings()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/login")


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure closure."""
    # HINT (Estudiantes): Patrón de Inyección de Dependencias de FastAPI (`Depends(get_db)`).
    # Garantiza que la sesión SQLAlchemy siempre se cierre al terminar el request, incluso si hay error.
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate the current user from the Bearer JWT token."""
    # HINT (Estudiantes): No confiamos solo en decodificar el JWT; consultamos la BD
    # para verificar que el usuario sigue activo (`is_active=True`) y cargar su rol actual.
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        subject = payload.get("sub")
        if not subject:
            raise credentials_exception
        user_id = uuid.UUID(subject)
    except (jwt.PyJWTError, ValueError) as exc:
        raise credentials_exception from exc

    user = (
        db.query(User)
        .options(joinedload(User.role))
        .filter(User.id == user_id, User.is_active.is_(True))
        .first()
    )
    # Tokens issued before migration are valid only until the first deactivation.
    if not user or payload.get("session_version", 0) != user.session_version:
        raise credentials_exception
    return user


def require_roles(*allowed_roles: str):
    """Return a dependency enforcing RBAC membership in allowed_roles."""
    # HINT (Estudiantes): Fábrica de dependencias para RBAC. Pueden proteger cualquier
    # endpoint nuevo usando `Depends(require_roles("admin"))` o múltiples roles.

    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        role_name = current_user.role.name if current_user.role else ""
        if role_name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return current_user

    return role_checker
