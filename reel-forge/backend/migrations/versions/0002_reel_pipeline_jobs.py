"""Persist job input, progress, artifacts, and worker heartbeats."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_reel_pipeline_jobs"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("production_jobs", sa.Column("input_data", sa.JSON(), nullable=False, server_default="{}"))
    op.add_column("production_jobs", sa.Column("stage", sa.String(length=40), nullable=False, server_default="queued"))
    op.add_column("production_jobs", sa.Column("progress", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("production_jobs", sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("production_jobs", sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("production_jobs", sa.Column("output_path", sa.Text(), nullable=True))
    op.add_column("production_jobs", sa.Column("quality_checks", sa.JSON(), nullable=False, server_default="{}"))
    op.create_table(
        "worker_heartbeats",
        sa.Column("id", sa.String(length=20), nullable=False),
        sa.Column("process_id", sa.Integer(), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
def downgrade() -> None:
    op.drop_table("worker_heartbeats")
    op.drop_column("production_jobs", "quality_checks")
    op.drop_column("production_jobs", "output_path")
    op.drop_column("production_jobs", "max_attempts")
    op.drop_column("production_jobs", "attempts")
    op.drop_column("production_jobs", "progress")
    op.drop_column("production_jobs", "stage")
    op.drop_column("production_jobs", "input_data")
