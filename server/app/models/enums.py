from enum import StrEnum


class Role(StrEnum):
    lead = "lead"
    supervisor = "supervisor"
    developer = "developer"


class TeamRole(StrEnum):
    lead = "lead"
    member = "member"


class SprintStatus(StrEnum):
    active = "active"
    completed = "completed"
    upcoming = "upcoming"


class ResponsibilityOrigin(StrEnum):
    assigned = "assigned"
    self_initiated = "self_initiated"


class TaskStatus(StrEnum):
    backlog = "backlog"
    todo = "todo"
    in_progress = "in_progress"
    in_review = "in_review"
    done = "done"


class Priority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"
    urgent = "urgent"


class TaskUpdateKind(StrEnum):
    created = "created"
    moved = "moved"
    comment = "comment"
    blocker = "blocker"
    link = "link"
    subtask = "subtask"
    scope = "scope"
    update = "update"


class BlockerStatus(StrEnum):
    open = "open"
    resolved = "resolved"


class PlanStatus(StrEnum):
    draft = "draft"
    submitted = "submitted"
    changes_requested = "changes_requested"
    approved = "approved"


class WeeklyReviewStatus(StrEnum):
    draft = "draft"
    submitted = "submitted"


class ReviewOutcome(StrEnum):
    completed = "completed"
    partial = "partial"
    not_completed = "not_completed"


class ApprovalKind(StrEnum):
    scope_change = "scope_change"
    new_feature = "new_feature"
    architecture = "architecture"
    cost = "cost"
    production = "production"


class ApprovalStatus(StrEnum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    changes_requested = "changes_requested"


class ApprovalAction(StrEnum):
    submitted = "submitted"
    approved = "approved"
    rejected = "rejected"
    changes_requested = "changes_requested"
    commented = "commented"


class RetrospectiveStatus(StrEnum):
    draft = "draft"
    collecting = "collecting"
    published = "published"


class NotificationKind(StrEnum):
    sprint = "sprint"
    planning = "planning"
    plan_review = "plan_review"
    approval = "approval"
    blocker = "blocker"
    review = "review"
    achievement = "achievement"
    system = "system"


class ActivityKind(StrEnum):
    task = "task"
    plan = "plan"
    approval = "approval"
    blocker = "blocker"
    review = "review"
    sprint = "sprint"
    retro = "retro"
    people = "people"
    achievement = "achievement"


class GoalTone(StrEnum):
    mint = "mint"
    sky = "sky"
    violet = "violet"
    amber = "amber"
    coral = "coral"


class AvatarTone(StrEnum):
    mint = "mint"
    sky = "sky"
    violet = "violet"
    amber = "amber"
    coral = "coral"
    rose = "rose"
    slate = "slate"


def enum_values(enum_class: type[StrEnum]) -> list[str]:
    """SQLAlchemy values_callable: store the lowercase value, not the name."""
    return [member.value for member in enum_class]
