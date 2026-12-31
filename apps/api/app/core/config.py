from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized application settings loaded from environment variables."""

    APP_NAME: str = "CogniSync API"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"

    POSTGRES_HOST: str = "localhost"
    # HINT (Estudiantes): Según la arquitectura VPS del proyecto, PostgreSQL nativo usa 5433
    # para no chocar con contenedores Docker en 5432. En local pueden sobrescribirlo en `.env`.
    POSTGRES_PORT: int = 5433
    POSTGRES_DB: str = "cognisync"
    POSTGRES_USER: str = "cognisync_user"
    POSTGRES_PASSWORD: str = "cognisync_dev_password"
    DATABASE_URL: str | None = None

    # HINT (Estudiantes): Nunca suban SECRET_KEY o OPENAI_API_KEY reales al repositorio Git.
    SECRET_KEY: str = "change-this-to-a-long-random-secret-key-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    LOGIN_MAX_FAILED_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15
    REGISTRATION_MAX_ATTEMPTS: int = 10
    REGISTRATION_WINDOW_MINUTES: int = 60

    CORS_ORIGINS: List[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"

    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def sqlalchemy_database_url(self) -> str:
        """Return explicit DATABASE_URL or build a PostgreSQL psycopg URL on port 5433."""
        if self.DATABASE_URL:
            return self.DATABASE_URL
        return (
            f"postgresql+psycopg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
