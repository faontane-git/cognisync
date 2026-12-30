"""Track revocation of all sessions for an account."""

from alembic import op
import sqlalchemy as sa

revision = "0003_session_version"
down_revision = "0002_login_attempts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("users", "session_version")
