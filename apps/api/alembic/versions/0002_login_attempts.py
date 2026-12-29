"""Track failed logins to lock accounts temporarily

Revision ID: 0002_login_attempts
Revises: 0001_initial_schema
Create Date: 2026-12-28
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_login_attempts"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "login_attempts",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("failed_count", sa.Integer(), nullable=False),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_login_attempts_email", "login_attempts", ["email"], unique=True)


def downgrade() -> None:
    op.drop_table("login_attempts")
