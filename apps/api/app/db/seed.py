from sqlalchemy.orm import Session

from app.models.role import Role

DEFAULT_ROLES = [
    ("admin", "Administrador / Clínica con acceso total"),
    ("therapist", "Terapeuta / Usuario clínico"),
]


def ensure_default_roles(db: Session) -> dict[str, Role]:
    """Ensure baseline RBAC roles exist in the database."""
    roles_by_name: dict[str, Role] = {}
    for name, description in DEFAULT_ROLES:
        role = db.query(Role).filter(Role.name == name).first()
        if not role:
            role = Role(name=name, description=description)
            db.add(role)
            db.flush()
        roles_by_name[name] = role
    db.commit()
    return roles_by_name
