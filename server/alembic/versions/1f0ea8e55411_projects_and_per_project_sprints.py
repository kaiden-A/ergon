"""projects and per-project sprints

Revision ID: 1f0ea8e55411
Revises: 4ecd6764c6f9
Create Date: 2026-12-30 17:54:39.353223

Hand-reviewed:
- Existing teams each get one "General" project; their sprints are moved into it.
- sprints.project_id becomes NOT NULL after the backfill.
- Sprint codes are now unique per project instead of per team.
"""

import uuid
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "1f0ea8e55411"
down_revision: str | Sequence[str] | None = "4ecd6764c6f9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SCHEMA = "ergon"


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "projects",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("team_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["team_id"], ["ergon.teams.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("team_id", "name", name="uq_projects_team_name"),
        schema=SCHEMA,
    )
    op.create_index(op.f("ix_ergon_projects_team_id"), "projects", ["team_id"], unique=False, schema=SCHEMA)

    # Add nullable first, backfill one project per existing team, then tighten.
    op.add_column("sprints", sa.Column("project_id", sa.Uuid(), nullable=True), schema=SCHEMA)

    bind = op.get_bind()
    team_ids = bind.execute(sa.text(f'SELECT id FROM "{SCHEMA}".teams')).scalars().all()
    for team_id in team_ids:
        project_id = str(uuid.uuid4())
        bind.execute(
            sa.text(
                f'INSERT INTO "{SCHEMA}".projects '
                "(id, team_id, name, description, created_at, updated_at) "
                "VALUES (CAST(:id AS uuid), CAST(:team_id AS uuid), :name, '', now(), now())"
            ),
            {"id": project_id, "team_id": str(team_id), "name": "General"},
        )
        bind.execute(
            sa.text(
                f'UPDATE "{SCHEMA}".sprints SET project_id = CAST(:project_id AS uuid) '
                "WHERE team_id = CAST(:team_id AS uuid)"
            ),
            {"project_id": project_id, "team_id": str(team_id)},
        )

    op.alter_column("sprints", "project_id", existing_type=sa.Uuid(), nullable=False, schema=SCHEMA)
    op.drop_constraint("uq_sprints_team_code", "sprints", schema=SCHEMA, type_="unique")
    op.create_index(
        op.f("ix_ergon_sprints_project_id"), "sprints", ["project_id"], unique=False, schema=SCHEMA
    )
    op.create_unique_constraint("uq_sprints_project_code", "sprints", ["project_id", "code"], schema=SCHEMA)
    op.create_foreign_key(
        "fk_sprints_project_id_projects",
        "sprints",
        "projects",
        ["project_id"],
        ["id"],
        source_schema=SCHEMA,
        referent_schema=SCHEMA,
        ondelete="CASCADE",
    )


def downgrade() -> None:
    """Downgrade schema.

    Fails if two projects of the same team both have a sprint with the same code:
    the old (team_id, code) unique constraint cannot hold that data.
    """
    op.drop_constraint("fk_sprints_project_id_projects", "sprints", schema=SCHEMA, type_="foreignkey")
    op.drop_constraint("uq_sprints_project_code", "sprints", schema=SCHEMA, type_="unique")
    op.drop_index(op.f("ix_ergon_sprints_project_id"), table_name="sprints", schema=SCHEMA)
    op.create_unique_constraint("uq_sprints_team_code", "sprints", ["team_id", "code"], schema=SCHEMA)
    op.drop_column("sprints", "project_id", schema=SCHEMA)
    op.drop_index(op.f("ix_ergon_projects_team_id"), table_name="projects", schema=SCHEMA)
    op.drop_table("projects", schema=SCHEMA)
