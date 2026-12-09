from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.db.seed import ensure_default_roles

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure schema metadata and baseline RBAC roles exist in development."""
    # HINT (Estudiantes): En desarrollo creamos las tablas automáticamente con `create_all`
    # para arrancar rápido (especialmente con SQLite). En producción o staging con PostgreSQL,
    # usen siempre migraciones versionadas (`alembic upgrade head`) y mantengan APP_ENV=production.
    if settings.APP_ENV == "development":
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            ensure_default_roles(db)
        except Exception:
            pass
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    lifespan=lifespan,
)

# HINT (Estudiantes): CORS permite que el navegador en localhost:3000 llame a localhost:8000.
# Si agregan un dominio real o puerto nuevo, actualicen CORS_ORIGINS en `.env`.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# HINT (Estudiantes): Si deciden unificar las respuestas de error/éxito con un envelope propio
# (ej. {"success": bool, "data": ..., "error": ...}), este es el lugar para registrar
# `@app.exception_handler(HTTPException)` y `@app.exception_handler(RequestValidationError)`.
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
