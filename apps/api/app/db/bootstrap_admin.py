"""Create the first administrator from a trusted terminal after schema setup."""

from getpass import getpass

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.db.seed import ensure_default_roles
from app.models import Role, User
from app.schemas.auth import UserRegister


def bootstrap(db: Session, account: UserRegister) -> None:
    if db.query(User).join(Role).filter(Role.name == "admin").first():
        raise ValueError("Ya existe un administrador.")
    if db.query(User).filter(User.email == account.email.lower()).first():
        raise ValueError("El correo ya está registrado.")
    admin = ensure_default_roles(db)["admin"]
    db.add(User(
        email=account.email.lower(),
        full_name=account.full_name,
        role_id=admin.id,
        hashed_password=hash_password(account.password),
    ))
    db.commit()


def main() -> None:
    name = input("Nombre completo: ").strip()
    email = input("Correo electrónico: ").strip()
    password = getpass("Contraseña: ")
    if password != getpass("Confirma la contraseña: "):
        raise SystemExit("Las contraseñas no coinciden.")
    try:
        account = UserRegister(full_name=name, email=email, password=password)
    except ValidationError:
        raise SystemExit("Revisa el nombre, el correo y la contraseña (mínimo 8 caracteres, máximo 72 bytes).") from None
    with SessionLocal() as db:
        try:
            bootstrap(db, account)
        except ValueError as error:
            raise SystemExit(str(error)) from None
    print("Cuenta de administración creada.")


if __name__ == "__main__":
    main()
