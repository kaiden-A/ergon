from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from ..database import get_db
from ..dependencies import require_user
from ..models import User
from ..schemas.tasks import (
    CommentCreate,
    LinkCreate,
    SubtaskCreate,
    SubtaskPatch,
    TaskCreate,
    TaskMove,
    TaskPatch,
)
from ..services import task_services

router = APIRouter(prefix="/api", tags=["tasks"])


@router.post("/tasks")
def add_task(
    payload: TaskCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.add_task(db, user, payload)


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: str,
    payload: TaskPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.update_task(db, user, task_id, payload)


@router.post("/tasks/{task_id}/move")
def move_task(
    task_id: str,
    payload: TaskMove,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.move_task(db, user, task_id, payload.status)


@router.post("/tasks/{task_id}/comments")
def add_task_comment(
    task_id: str,
    payload: CommentCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.add_task_comment(db, user, task_id, payload)


@router.post("/tasks/{task_id}/subtasks")
def add_subtask(
    task_id: str,
    payload: SubtaskCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.add_subtask(db, user, task_id, payload)


@router.patch("/tasks/{task_id}/subtasks/{subtask_id}")
def update_subtask(
    task_id: str,
    subtask_id: str,
    payload: SubtaskPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.set_subtask_done(db, user, task_id, subtask_id, payload)


@router.post("/tasks/{task_id}/links")
def add_link(
    task_id: str,
    payload: LinkCreate,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.add_link(db, user, task_id, payload)


@router.delete("/tasks/{task_id}/links/{link_id}")
def remove_link(
    task_id: str,
    link_id: str,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return task_services.remove_link(db, user, task_id, link_id)
