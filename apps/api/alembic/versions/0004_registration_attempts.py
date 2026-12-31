"""Track public registration attempts to limit them by origin

Revision ID: 0004_registration_attempts
Revises: 0003_session_version
Create Date: 2026-12-30
"""

from alembic import op
import sqlalchemy as sa

revision = "0004_registration_attempts"
down_revision = "0003_session_version"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "registration_attempts",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("origin", sa.String(length=45), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_registration_attempts_origin", "registration_attempts", ["origin"])


def downgrade() -> None:
    op.drop_table("registration_attempts")
