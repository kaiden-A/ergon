import uuid

from sqlalchemy import exists, select
from sqlalchemy.orm import Session as DbSession

from ..domain.catalog import GOAL_CYCLE
from ..domain.permissions import can, is_developer_role
from ..models import (
    Commitment,
    Objective,
    Project,
    Responsibility,
    Retrospective,
    Sprint,
    SprintIntent,
    Task,
    Team,
    User,
    utcnow,
)
from ..models.enums import (
    ActivityKind,
    NotificationKind,
    ResponsibilityOrigin,
    RetrospectiveStatus,
    Role,
    SprintStatus,
)
from ..schemas.sprints import RetrospectiveCreate, SprintCreate, SprintIntentIn
from ..serializers import action_ok
from ..utils import iso_date
from .access import (
    require_permission,
    require_project_access,
    require_sprint_access,
    require_team_access,
    team_member_ids,
)
from .activity_services import add_activity, add_notification
from .errors import ForbiddenError, InvalidError, NotFoundError
from .gamification_services import (
    award_xp,
    evaluate_achievements,
    team_developers,
)
from .settings_services import get_or_create_settings


def _first_project(db: DbSession, team_id: uuid.UUID) -> Project | None:
    return db.scalar(
        select(Project)
        .where(Project.team_id == team_id)
        .order_by(Project.created_at.asc(), Project.name.asc())
        .limit(1)
    )


def create_sprint(db: DbSession, actor: User, team_id: str, payload: SprintCreate) -> dict:
    """Team route: the project comes from payload.projectId, else the team's first project."""
    team: Team = require_team_access(db, actor, team_id)
    require_permission(actor, "manage_sprints", "Only a lead developer can create a sprint.")
    if payload.projectId:
        project = require_project_access(db, actor, payload.projectId)
        if project.team_id != team.id:
            raise InvalidError("That project is not part of this team.")
    else:
        project = _first_project(db, team.id)
        if project is None:
            raise InvalidError("Create a project before creating a sprint.")
    return _create_sprint(db, actor, team, project, payload)


def create_sprint_in_project(db: DbSession, actor: User, project_id: str, payload: SprintCreate) -> dict:
    project = require_project_access(db, actor, project_id)
    team = db.get(Team, project.team_id)
    if team is None:
        raise NotFoundError("That project no longer exists.")
    require_permission(actor, "manage_sprints", "Only a lead developer can create a sprint.")
    return _create_sprint(db, actor, team, project, payload)


def _create_sprint(db: DbSession, actor: User, team: Team, project: Project, payload: SprintCreate) -> dict:
    member_ids = team_member_ids(db, team.id)

    name = payload.name.strip()
    objectives = [
        {"title": item.title.strip(), "description": item.description.strip()}
        for item in payload.objectives
        if item.title.strip()
    ]
    assignments = [
        {
            "userId": item.userId,
            "title": item.title.strip(),
            "summary": item.summary.strip(),
            "expectations": item.expectations.strip(),
        }
        for item in payload.assignments
        if item.userId and item.title.strip() and _uuid_of(item.userId) in member_ids
    ]

    if len(name) < 3:
        raise InvalidError("Give the sprint a descriptive name.")
    if payload.endDate < payload.startDate:
        raise InvalidError("Choose a valid start and end date.")
    if not objectives:
        raise InvalidError("Add at least one outcome-shaped objective.")
    if not assignments:
        raise InvalidError("Assign at least one responsibility to a developer.")

    now = utcnow()
    settings_row = get_or_create_settings(db)
    # Sprints belong to a project: numbering and the active sprint are per project.
    project_sprints = list(
        db.scalars(
            select(Sprint)
            .where(Sprint.project_id == project.id)
            .order_by(Sprint.created_at.asc(), Sprint.code.asc())
        )
    )
    old_active = next((sprint for sprint in project_sprints if sprint.status == SprintStatus.active), None)
    if old_active is not None:
        old_active.status = SprintStatus.completed
        for developer in team_developers(db, team.id):
            has_task = db.scalar(
                select(exists().where(Task.sprint_id == old_active.id, Task.assignee_id == developer.id))
            )
            has_commitment = db.scalar(
                select(
                    exists().where(Commitment.sprint_id == old_active.id, Commitment.user_id == developer.id)
                )
            )
            if not has_task and not has_commitment:
                continue
            award_xp(
                db,
                team_id=team.id,
                user_id=developer.id,
                rule_id="sprint_finished",
                reason=f"Completed {old_active.code} \u2014 {old_active.name}",
                idempotency_key=f"sprint-finished:{old_active.id}:{developer.id}",
                source_id=str(old_active.id),
                at=now,
                settings_row=settings_row,
            )
            evaluate_achievements(db, team_id=team.id, user_id=developer.id, at=now)

    sprint_number = len(project_sprints) + 1
    code = f"S{sprint_number:02d}"
    sprint = Sprint(
        team_id=team.id,
        project_id=project.id,
        code=code,
        name=name,
        description=payload.description.strip(),
        start_date=payload.startDate,
        end_date=payload.endDate,
        status=SprintStatus.active,
        created_at=now,
        updated_at=now,
    )
    db.add(sprint)
    db.flush()

    for position, objective in enumerate(objectives):
        db.add(
            Objective(
                sprint_id=sprint.id,
                title=objective["title"],
                description=objective["description"],
                position=position,
            )
        )

    for index, assignment in enumerate(assignments):
        user_id = _uuid_of(assignment["userId"])
        db.add(
            Responsibility(
                sprint_id=sprint.id,
                user_id=user_id,
                title=assignment["title"],
                summary=assignment["summary"],
                expectations=assignment["expectations"],
                color=GOAL_CYCLE[index % len(GOAL_CYCLE)],
                position=index,
                origin=ResponsibilityOrigin.assigned,
                created_at=now,
            )
        )
        user = db.get(User, user_id)
        if user is None:
            continue
        add_notification(
            db,
            user_id=user.id,
            kind=NotificationKind.sprint,
            title=f"You're assigned to {name}",
            body=(
                f"{code} \u00b7 Your responsibility: {assignment['title']}. "
                "Shape your plan when the planning window opens."
            ),
            href="/planning" if is_developer_role(user.role) else "/board",
            at=now,
        )

    add_activity(
        db,
        team_id=team.id,
        actor_id=actor.id,
        kind=ActivityKind.sprint,
        text=f"created {name}",
        href="/board",
        at=now,
    )
    db.commit()
    objective_word = "objective" if len(objectives) == 1 else "objectives"
    assignment_word = "assignment" if len(assignments) == 1 else "assignments"
    return action_ok(
        entity_id=str(sprint.id),
        message=(
            f"{name} created for {team.name} with {len(objectives)} {objective_word} "
            f"and {len(assignments)} {assignment_word}."
        ),
    )


def save_sprint_intent(db: DbSession, actor: User, sprint_id: str, payload: SprintIntentIn) -> dict:
    sprint = require_sprint_access(db, actor, sprint_id)
    if not can(actor.role, "view_planning"):
        raise ForbiddenError("Sprint intentions belong to developers in an active sprint.")
    milestones: list[dict] = []
    for item in payload.milestones:
        title = item.title.strip()
        if not title:
            continue
        milestones.append(
            {
                "id": item.id or f"ms_{uuid.uuid4().hex[:10]}",
                "title": title,
                "weekStart": iso_date(item.weekStart),
                "done": item.done,
            }
        )
    now = utcnow()
    intent = db.scalar(
        select(SprintIntent).where(SprintIntent.sprint_id == sprint.id, SprintIntent.user_id == actor.id)
    )
    if intent is None:
        intent = SprintIntent(
            sprint_id=sprint.id,
            user_id=actor.id,
            summary=payload.summary.strip(),
            milestones=milestones,
            created_at=now,
            updated_at=now,
        )
        db.add(intent)
    else:
        intent.summary = payload.summary.strip()
        intent.milestones = milestones
        intent.updated_at = now
    db.commit()
    return action_ok(message="Sprint intention saved.")


def start_retrospective(db: DbSession, actor: User, sprint_id: str, payload: RetrospectiveCreate) -> dict:
    require_permission(actor, "start_retrospective", "Only a lead developer can open a retrospective.")
    sprint = require_sprint_access(db, actor, sprint_id)
    now = utcnow()
    experiments = [
        {
            "id": f"exp_{uuid.uuid4().hex[:10]}",
            "title": item.title.strip(),
            "ownerId": item.ownerId,
            "status": "trying",
        }
        for item in payload.experiments
        if item.title.strip()
    ]
    retro = Retrospective(
        sprint_id=sprint.id,
        status=RetrospectiveStatus.collecting,
        summary=payload.summary.strip(),
        what_worked=[item.strip() for item in payload.whatWorked if item.strip()],
        what_didnt=[item.strip() for item in payload.whatDidnt if item.strip()],
        experiments=experiments,
        participation=0,
        created_at=now,
    )
    db.add(retro)
    add_activity(
        db,
        team_id=sprint.team_id,
        actor_id=actor.id,
        kind=ActivityKind.retro,
        text=f"started a retrospective for {sprint.code}",
        href="/insights",
        at=now,
    )
    db.commit()
    return action_ok(
        entity_id=str(retro.id),
        message="Retrospective opened. Capture the team's themes from your retro conversation.",
    )


def _uuid_of(value: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        return None


__all__ = ["Role", "create_sprint", "save_sprint_intent", "start_retrospective"]
