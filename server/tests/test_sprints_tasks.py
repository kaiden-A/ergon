from app.models.enums import Role
from tests.conftest import bootstrap
from tests.helpers import (
    add_task,
    badge_ids,
    create_sprint,
    create_team,
    invite,
    xp_rules,
)


def test_create_sprint_requires_lead_and_validates(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")

    sign_in(dev)
    denied = create_sprint(client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}])
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only a lead developer can create a sprint."

    sign_in(lead)
    assignment = {
        "userId": str(dev.id),
        "title": "Board basics",
        "summary": "Tasks",
        "expectations": "Weekly",
    }
    assert create_sprint(client, team_id, name="AB").status_code == 422
    assert (
        create_sprint(
            client, team_id, start="2027-01-17", end="2027-01-04", assignments=[assignment]
        ).status_code
        == 422
    )
    assert create_sprint(client, team_id, objectives=[], assignments=[assignment]).status_code == 422
    assert (
        create_sprint(client, team_id, objectives=[{"title": "  "}], assignments=[assignment]).status_code
        == 422
    )
    assert create_sprint(client, team_id, assignments=[]).status_code == 422
    # Assignments to people who are not on the team are ignored, leaving none.
    stranger = make_user(name="Stranger", role=Role.developer)
    assert (
        create_sprint(client, team_id, assignments=[{"userId": str(stranger.id), "title": "X"}]).status_code
        == 422
    )
    assert bootstrap(client)["sprints"] == []

    response = create_sprint(client, team_id, assignments=[assignment])
    assert response.status_code == 200, response.text
    assert "created for" in response.json()["message"]
    snapshot = bootstrap(client)
    sprint = snapshot["sprints"][0]
    assert sprint["code"] == "S01"
    assert sprint["status"] == "active"
    assert sprint["startDate"] == "2027-01-04" and sprint["endDate"] == "2027-01-17"
    assert [objective["title"] for objective in sprint["objectives"]] == ["Ship a reliable onboarding flow"]
    responsibility = snapshot["responsibilities"][0]
    assert responsibility["sprintId"] == sprint["id"]
    assert responsibility["userId"] == str(dev.id)
    assert responsibility["color"] == "mint"
    assert responsibility["origin"] == "assigned"
    assert snapshot["activity"][0]["text"] == "created Foundation Sprint"
    assert snapshot["activity"][0]["kind"] == "sprint"

    sign_in(dev)
    notes = bootstrap(client)["notifications"]
    sprint_note = next(note for note in notes if note["kind"] == "sprint")
    assert sprint_note["title"] == "You're assigned to Foundation Sprint"
    assert sprint_note["body"].startswith("S01 \u00b7 Your responsibility: Board basics.")
    assert sprint_note["href"] == "/planning"


def test_sprint_creation_cycles_colors_and_filters_blank_items(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev_one = make_user(name="Dev One", role=Role.developer)
    dev_two = make_user(name="Dev Two", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev_one.email, role="developer")
    invite(client, team_id, name="Dev Two", email=dev_two.email, role="developer")
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    response = create_sprint(
        client,
        team_id,
        objectives=[
            {"title": "Objective A", "description": "First"},
            {"title": "  ", "description": "dropped"},
            {"title": "Objective B", "description": "Second"},
        ],
        assignments=[
            {"userId": str(dev_one.id), "title": "Area One", "expectations": "E1"},
            {"userId": str(supervisor.id), "title": "Area Two"},
            {"userId": "not-a-uuid", "title": "dropped"},
        ],
    )
    assert response.status_code == 200, response.text
    assert "2 objectives and 2 assignments" in response.json()["message"]
    snapshot = bootstrap(client)
    sprint = snapshot["sprints"][0]
    assert [objective["title"] for objective in sprint["objectives"]] == ["Objective A", "Objective B"]
    colors = [item["color"] for item in snapshot["responsibilities"]]
    assert colors == ["mint", "sky"]
    # Supervisors are valid assignees but are sent to the board, not planning.
    sign_in(supervisor)
    notes = [n for n in bootstrap(client)["notifications"] if n["kind"] == "sprint"]
    assert notes and notes[0]["href"] == "/board"


def test_second_sprint_completes_the_first_and_awards_contributors(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    idle = make_user(name="Idle Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    invite(client, team_id, name="Idle Dev", email=idle.email, role="developer")
    assignment = {"userId": str(dev.id), "title": "Board basics"}
    first = create_sprint(client, team_id, assignments=[assignment])
    assert first.status_code == 200
    snapshot = bootstrap(client)
    sprint_one = snapshot["sprints"][0]
    task_id = add_task(client, sprint_one["id"], assigneeId=str(dev.id), title="Ship it")["id"]

    # The assignee completes a task: 30 XP and the First Commit badge.
    sign_in(dev)
    moved = client.post(f"/api/tasks/{task_id}/move", json={"status": "done"})
    assert moved.json()["xp"] == 30
    assert "First Commit" in moved.json()["unlocked"]

    sign_in(lead)
    second = create_sprint(client, team_id, name="Delivery Sprint", assignments=[assignment])
    assert second.status_code == 200, second.text
    snapshot = bootstrap(client)
    sprints = {s["code"]: s for s in snapshot["sprints"]}
    assert set(sprints) == {"S01", "S02"}
    assert sprints["S01"]["status"] == "completed"
    assert sprints["S02"]["status"] == "active"
    assert snapshot["xpTransactions"] and any(
        tx["ruleId"] == "sprint_finished" and tx["userId"] == str(dev.id) and tx["amount"] == 80
        for tx in snapshot["xpTransactions"]
    )
    assert not any(
        tx["ruleId"] == "sprint_finished" and tx["userId"] == str(idle.id)
        for tx in snapshot["xpTransactions"]
    )
    assert "ach_sprint_finisher" in badge_ids(snapshot, str(dev.id))

    # Completed sprints are read-only for tasks.
    blocked = client.post(
        "/api/tasks",
        json={"sprintId": sprint_one["id"], "title": "Too late", "status": "todo", "priority": "low"},
    )
    assert blocked.status_code == 422
    denied = client.patch(f"/api/tasks/{task_id}", json={"title": "Renamed"})
    assert denied.status_code == 409
    assert denied.json()["error"] == "Completed sprints are read-only."


def test_task_keys_status_defaults_and_notifications(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    snapshot = bootstrap(client)
    objective_id = snapshot["sprints"][0]["objectives"][0]["id"]
    responsibility_id = snapshot["responsibilities"][0]["id"]

    created = client.post(
        "/api/tasks",
        json={
            "sprintId": sprint_id,
            "title": "  Build the board  ",
            "description": " Columns and cards. ",
            "status": "todo",
            "priority": "high",
            "assigneeId": str(dev.id),
            "responsibilityId": responsibility_id,
            "objectiveId": objective_id,
            "labels": [" ui ", "", "core"],
            "selfInitiated": True,
        },
    )
    assert created.status_code == 200, created.text
    assert created.json() == {
        "ok": True,
        "id": created.json()["id"],
        "key": "ERG-101",
        "message": "ERG-101 added to S01.",
    }

    second = add_task(client, sprint_id, title="Already done", status="done")
    assert second["key"] == "ERG-102"

    # Only the active sprint accepts tasks, and the role needs edit_tasks.
    assert (
        client.post(
            "/api/tasks", json={"sprintId": "not-a-uuid", "title": "X", "status": "todo", "priority": "low"}
        ).status_code
        == 404
    )
    stranger = make_user(name="Stranger", role=Role.developer)
    assert (
        client.post(
            "/api/tasks",
            json={
                "sprintId": sprint_id,
                "title": "X",
                "status": "todo",
                "priority": "low",
                "assigneeId": str(stranger.id),
            },
        ).status_code
        == 422
    )

    sign_in(supervisor)
    denied = client.post(
        "/api/tasks", json={"sprintId": sprint_id, "title": "X", "status": "todo", "priority": "low"}
    )
    assert denied.status_code == 403
    assert denied.json()["error"] == "Your role has read-only access to the board."

    sign_in(lead)
    snapshot = bootstrap(client)
    task = next(item for item in snapshot["tasks"] if item["key"] == "ERG-101")
    assert task["title"] == "Build the board"
    assert task["description"] == "Columns and cards."
    assert task["status"] == "todo"
    assert task["priority"] == "high"
    assert task["assigneeId"] == str(dev.id)
    assert task["reporterId"] == str(lead.id)
    assert task["sprintId"] == sprint_id
    assert task["responsibilityId"] == responsibility_id
    assert task["objectiveId"] == objective_id
    assert task["labels"] == ["ui", "core"]
    assert task["selfInitiated"] is True
    assert task["links"] == [] and task["subtasks"] == []
    assert "commitmentId" not in task and "dueDate" not in task and "assigneeId" in task
    assert task["createdAt"].endswith("Z")
    done_task = next(item for item in snapshot["tasks"] if item["key"] == "ERG-102")
    assert done_task["status"] == "in_review"  # new tasks enter review, never straight to done
    assert "assigneeId" not in done_task

    updates = [u for u in snapshot["taskUpdates"] if u["taskId"] == task["id"]]
    assert updates[0]["kind"] == "created"
    assert updates[0]["message"] == "Created ERG-101 in S01."
    assert snapshot["activity"][0]["text"] == "created ERG-102 Already done"

    sign_in(dev)
    notes = bootstrap(client)["notifications"]
    assert any(
        n["title"] == f"{lead.display_name} added a task to your queue"
        and n["body"] == "ERG-101 \u00b7 Build the board"
        for n in notes
    )


def test_add_task_validation_for_links_and_context(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    blank = client.post(
        "/api/tasks", json={"sprintId": sprint_id, "title": " ", "status": "todo", "priority": "low"}
    )
    assert blank.status_code == 422 and blank.json()["error"] == "Give the task a clear title."
    stranger = make_user(name="Stranger", role=Role.developer)
    bad_assignee = client.post(
        "/api/tasks",
        json={
            "sprintId": sprint_id,
            "title": "X",
            "status": "todo",
            "priority": "low",
            "assigneeId": str(stranger.id),
        },
    )
    assert bad_assignee.status_code == 422 and bad_assignee.json()["error"] == "Choose a member of this team."
    bad_objective = client.post(
        "/api/tasks",
        json={
            "sprintId": sprint_id,
            "title": "X",
            "status": "todo",
            "priority": "low",
            "objectiveId": "not-a-uuid",
        },
    )
    assert bad_objective.status_code == 422

    # Context-free creation works only when exactly one active sprint is reachable.
    only = client.post("/api/tasks", json={"title": "From context", "status": "todo", "priority": "low"})
    assert only.status_code == 200, only.text
    other_team = create_team(client, name="Beta Team")
    second = create_sprint(
        client, other_team, name="Beta Sprint", assignments=[{"userId": str(lead.id), "title": "Lead"}]
    )
    assert second.status_code == 200, second.text
    ambiguous = client.post("/api/tasks", json={"title": "Which?", "status": "todo", "priority": "low"})
    assert ambiguous.status_code == 422 and ambiguous.json()["error"] == "Choose the sprint for this task."


def test_update_task_fields_clearing_and_permissions(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    snapshot = bootstrap(client)
    objective_id = snapshot["sprints"][0]["objectives"][0]["id"]
    task_id = add_task(
        client, sprint_id, title="Original", assigneeId=str(dev.id), objectiveId=objective_id, labels=["a"]
    )["id"]

    response = client.patch(
        f"/api/tasks/{task_id}",
        json={
            "title": "  Updated title ",
            "description": " More detail ",
            "priority": "urgent",
            "labels": [" b ", ""],
            "dueDate": "2027-01-10",
            "assigneeId": None,
            "objectiveId": "",
        },
    )
    assert response.json() == {"ok": True, "message": "Task updated."}
    snapshot = bootstrap(client)
    task = next(t for t in snapshot["tasks"] if t["id"] == task_id)
    assert task["title"] == "Updated title" and task["description"] == "More detail"
    assert task["priority"] == "urgent" and task["labels"] == ["b"]
    assert task["dueDate"] == "2027-01-10"
    assert "assigneeId" not in task and "objectiveId" not in task
    assert task["status"] == "todo"
    assert snapshot["taskUpdates"][0]["kind"] == "update"
    assert snapshot["taskUpdates"][0]["message"] == "Updated the task details."

    blank = client.patch(f"/api/tasks/{task_id}", json={"title": "   "})
    assert blank.status_code == 422 and blank.json()["error"] == "A task needs a title."
    cleared_due = client.patch(f"/api/tasks/{task_id}", json={"dueDate": None})
    assert cleared_due.status_code == 200
    snapshot = bootstrap(client)
    assert "dueDate" not in next(t for t in snapshot["tasks"] if t["id"] == task_id)

    sign_in(supervisor)
    denied = client.patch(f"/api/tasks/{task_id}", json={"title": "Supervisor edit"})
    assert denied.status_code == 403
    assert client.patch("/api/tasks/not-a-uuid", json={"title": "X"}).status_code == 404


def test_move_task_only_assignee_and_lead_for_unassigned(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    other = make_user(name="Dev Two", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    invite(client, team_id, name="Dev Two", email=other.email, role="developer")
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    assigned = add_task(client, sprint_id, title="Mine", assigneeId=str(dev.id))["id"]
    unassigned = add_task(client, sprint_id, title="Nobody", status="backlog")["id"]

    # The lead can place unassigned work but never move someone else's task.
    assert client.post(f"/api/tasks/{unassigned}/move", json={"status": "todo"}).json()["ok"] is True
    blocked = client.post(f"/api/tasks/{assigned}/move", json={"status": "in_progress"})
    assert blocked.status_code == 403
    assert blocked.json()["error"] == "Only the assignee can move this task to another column."

    sign_in(other)
    blocked = client.post(f"/api/tasks/{assigned}/move", json={"status": "in_progress"})
    assert blocked.status_code == 403

    sign_in(supervisor)
    blocked = client.post(f"/api/tasks/{assigned}/move", json={"status": "in_progress"})
    assert blocked.status_code == 403
    assert blocked.json()["error"] == "Your role has read-only access to the board."

    sign_in(dev)
    blocked = client.post(f"/api/tasks/{unassigned}/move", json={"status": "in_progress"})
    assert blocked.status_code == 403
    assert blocked.json()["error"] == "Only a lead developer can move an unassigned task."

    step = client.post(f"/api/tasks/{assigned}/move", json={"status": "in_progress"})
    assert step.status_code == 200 and step.json() == {"ok": True}
    snapshot = bootstrap(client)
    task = next(t for t in snapshot["tasks"] if t["id"] == assigned)
    assert task["status"] == "in_progress"
    moved_update = snapshot["taskUpdates"][0]
    assert moved_update["kind"] == "moved"
    assert moved_update["message"] == "Moved from Todo to In Progress."
    # A move to the same column is a quiet no-op.
    assert client.post(f"/api/tasks/{assigned}/move", json={"status": "in_progress"}).json() == {"ok": True}


def test_completing_task_awards_xp_badges_and_is_idempotent(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_id = add_task(client, sprint_id, title="Meaningful", assigneeId=str(dev.id))["id"]

    sign_in(dev)
    client.post(f"/api/tasks/{task_id}/move", json={"status": "in_progress"})
    client.post(f"/api/tasks/{task_id}/move", json={"status": "in_review"})
    done = client.post(f"/api/tasks/{task_id}/move", json={"status": "done"})
    assert done.status_code == 200
    body = done.json()
    assert body["xp"] == 30
    assert body["unlocked"] == ["First Commit"]
    assert body["message"].startswith("ERG-101 moved to Done. +30 XP")

    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(dev.id)) == {"task_completed": 30}
    assert badge_ids(snapshot, str(dev.id)) == {"ach_first_commit"}
    assert snapshot["xpTransactions"][0]["teamId"] == team_id

    # Reopening and completing again never pays twice.
    client.post(f"/api/tasks/{task_id}/move", json={"status": "in_review"})
    again = client.post(f"/api/tasks/{task_id}/move", json={"status": "done"})
    assert again.status_code == 200
    assert "xp" not in again.json()
    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(dev.id)) == {"task_completed": 30}
    assert len(snapshot["xpTransactions"]) == 1
    assert len([u for u in snapshot["taskUpdates"] if u["kind"] == "moved"]) == 5


def test_self_initiated_task_awards_bonus_and_badge(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_id = add_task(client, sprint_id, title="Self started", assigneeId=str(dev.id), selfInitiated=True)[
        "id"
    ]

    sign_in(dev)
    body = client.post(f"/api/tasks/{task_id}/move", json={"status": "done"}).json()
    assert body["xp"] == 75
    assert set(body["unlocked"]) == {"First Commit", "Self Starter"}
    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(dev.id)) == {"task_completed": 30, "self_initiated": 45}
    assert badge_ids(snapshot, str(dev.id)) == {"ach_first_commit", "ach_self_starter"}


def test_shipping_objective_awards_contributors(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev_a = make_user(name="Dev A", role=Role.developer)
    dev_b = make_user(name="Dev B", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev A", email=dev_a.email, role="developer")
    invite(client, team_id, name="Dev B", email=dev_b.email, role="developer")
    sprint_id = create_sprint(
        client,
        team_id,
        assignments=[
            {"userId": str(dev_a.id), "title": "Board"},
            {"userId": str(dev_b.id), "title": "Planning"},
        ],
    ).json()["id"]
    objective_id = bootstrap(client)["sprints"][0]["objectives"][0]["id"]
    task_a = add_task(client, sprint_id, title="A", assigneeId=str(dev_a.id), objectiveId=objective_id)["id"]
    task_b = add_task(client, sprint_id, title="B", assigneeId=str(dev_b.id), objectiveId=objective_id)["id"]

    sign_in(dev_a)
    body_a = client.post(f"/api/tasks/{task_a}/move", json={"status": "done"}).json()
    assert body_a["xp"] == 30  # objective is only half done
    sign_in(dev_b)
    body_b = client.post(f"/api/tasks/{task_b}/move", json={"status": "done"}).json()
    assert body_b["xp"] == 130  # own task 30 + objective 100
    assert "Team Player" in body_b["unlocked"]

    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(dev_a.id)) == {"task_completed": 30, "objective_shipped": 100}
    assert xp_rules(snapshot, str(dev_b.id)) == {"task_completed": 30, "objective_shipped": 100}
    assert "ach_team_player" in badge_ids(snapshot, str(dev_a.id))
    assert "ach_team_player" in badge_ids(snapshot, str(dev_b.id))
    shipped = [tx for tx in snapshot["xpTransactions"] if tx["ruleId"] == "objective_shipped"]
    assert len(shipped) == 2
    assert {tx["idempotencyKey"] for tx in shipped} == {
        f"objective-shipped:{objective_id}:{dev_a.id}",
        f"objective-shipped:{objective_id}:{dev_b.id}",
    }


def test_task_thread_comments_subtasks_and_links(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_id = add_task(client, sprint_id, title="Threaded", assigneeId=str(dev.id))["id"]

    assert client.post(f"/api/tasks/{task_id}/comments", json={"message": "  "}).status_code == 422
    assert client.post(f"/api/tasks/{task_id}/comments", json={"message": "Started on the header"}).json()[
        "ok"
    ]
    subtask = client.post(f"/api/tasks/{task_id}/subtasks", json={"title": "Header"}).json()
    assert subtask["ok"] is True
    blank_sub = client.post(f"/api/tasks/{task_id}/subtasks", json={"title": " "})
    assert blank_sub.status_code == 422 and blank_sub.json()["error"] == "Add a short subtask title."
    link = client.post(f"/api/tasks/{task_id}/links", json={"label": "", "url": "docs.google.com/spec"})
    assert link.json() == {"ok": True, "message": "Link attached."}
    empty_link = client.post(f"/api/tasks/{task_id}/links", json={"label": "x", "url": " "})
    assert empty_link.status_code == 422 and empty_link.json()["error"] == "Paste a link to attach it."

    snapshot = bootstrap(client)
    task = next(t for t in snapshot["tasks"] if t["id"] == task_id)
    assert task["links"][0]["label"] == "Reference link"
    assert task["links"][0]["url"] == "https://docs.google.com/spec"
    subtask_id = task["subtasks"][0]["id"]
    assert task["subtasks"][0] == {"id": subtask_id, "title": "Header", "done": False}

    # Omitted `done` toggles; an explicit value sets it.
    toggled = client.patch(f"/api/tasks/{task_id}/subtasks/{subtask_id}", json={})
    assert toggled.status_code == 200
    snapshot = bootstrap(client)
    assert next(t for t in snapshot["tasks"] if t["id"] == task_id)["subtasks"][0]["done"] is True
    messages = [u["message"] for u in snapshot["taskUpdates"] if u["taskId"] == task_id]
    assert messages[0] == "Completed subtask: Header"
    client.patch(f"/api/tasks/{task_id}/subtasks/{subtask_id}", json={"done": True})
    snapshot = bootstrap(client)
    assert len([u for u in snapshot["taskUpdates"] if u["kind"] == "subtask"]) == 2
    client.patch(f"/api/tasks/{task_id}/subtasks/{subtask_id}", json={"done": False})
    snapshot = bootstrap(client)
    assert snapshot["taskUpdates"][0]["message"] == "Reopened subtask: Header"

    kinds = {u["kind"] for u in snapshot["taskUpdates"] if u["taskId"] == task_id}
    assert {"created", "comment", "subtask", "link"} <= kinds

    link_id = next(t for t in snapshot["tasks"] if t["id"] == task_id)["links"][0]["id"]
    assert client.delete(f"/api/tasks/{task_id}/links/{link_id}").json()["ok"] is True
    snapshot = bootstrap(client)
    assert next(t for t in snapshot["tasks"] if t["id"] == task_id)["links"] == []
    assert snapshot["taskUpdates"][0]["message"] == "Removed link: Reference link"
    assert client.delete(f"/api/tasks/{task_id}/links/{link_id}").status_code == 404
    assert client.patch(f"/api/tasks/{task_id}/subtasks/{not_a_uuid()}", json={}).status_code == 404

    # Supervisors have read-only board access.
    sign_in(supervisor)
    assert client.post(f"/api/tasks/{task_id}/subtasks", json={"title": "Nope"}).status_code == 403
    assert (
        client.post(f"/api/tasks/{task_id}/links", json={"label": "x", "url": "https://x.test"}).status_code
        == 403
    )


def not_a_uuid() -> str:
    return "11111111-1111-1111-1111-111111111111"


def test_blocker_report_resolve_and_xp(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_id = add_task(client, sprint_id, title="Blocked work", assigneeId=str(dev.id))["id"]

    sign_in(dev)
    payload = {
        "taskId": task_id,
        "description": "Cannot reach the staging database",
        "reason": "Credentials missing",
        "requiredAssistance": "Add me to the staging project",
        "relevantTeam": "Platform",
    }
    blank = client.post("/api/blockers", json={**payload, "reason": " "})
    assert blank.status_code == 422
    assert blank.json()["error"] == "Describe what is stuck and what would unblock it."
    response = client.post("/api/blockers", json=payload)
    assert response.status_code == 200, response.text
    assert response.json()["message"] == "Blocker shared. Your lead developer has been notified."
    blocker_id = response.json()["id"]
    duplicate = client.post("/api/blockers", json=payload)
    assert duplicate.status_code == 409
    assert duplicate.json()["error"] == "This task already has an open blocker."

    snapshot = bootstrap(client)
    blocker = snapshot["blockers"][0]
    assert blocker["id"] == blocker_id
    assert blocker["status"] == "open" and blocker["reportedBy"] == str(dev.id)
    assert blocker["sprintId"] == sprint_id and blocker["relevantTeam"] == "Platform"
    assert "relevantPersonId" not in blocker
    assert snapshot["taskUpdates"][0]["kind"] == "blocker"
    assert snapshot["taskUpdates"][0]["message"] == "Reported a blocker: Credentials missing"

    sign_in(lead)
    lead_notes = bootstrap(client)["notifications"]
    note = next(n for n in lead_notes if n["kind"] == "blocker")
    assert note["title"] == f"{dev.display_name} reported a blocker on ERG-101"
    assert note["body"] == "Add me to the staging project"
    assert note["href"] == f"/board?task={task_id}"

    resolved = client.post(f"/api/blockers/{blocker_id}/resolve", json={"note": "  Added to the project  "})
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["xp"] == 35
    assert resolved.json()["unlocked"] == ["Problem Solver"]
    assert resolved.json()["message"] == "Blocker resolved. +35 XP \u00b7 Problem Solver unlocked"
    snapshot = bootstrap(client)
    blocker = snapshot["blockers"][0]
    assert blocker["status"] == "resolved"
    assert blocker["resolvedBy"] == str(lead.id)
    assert blocker["resolutionNote"] == "Added to the project"
    assert blocker["resolvedAt"].endswith("Z")
    assert xp_rules(snapshot, str(lead.id)) == {"blocker_resolved": 35}
    assert "ach_problem_solver" in badge_ids(snapshot, str(lead.id))
    assert client.post(f"/api/blockers/{blocker_id}/resolve", json={"note": "again"}).status_code == 409

    # The reporter is told when somebody else resolves their blocker.
    sign_in(dev)
    reporter_notes = bootstrap(client)["notifications"]
    resolved_note = next(n for n in reporter_notes if n["kind"] == "blocker")
    assert resolved_note["title"] == "Your blocker on ERG-101 was resolved"
    assert resolved_note["body"] == f"{lead.display_name}: \u201cAdded to the project\u201d"

    # Resolving again with a default note.
    task_two = add_task(client, sprint_id, title="Second", assigneeId=str(dev.id))["id"]
    second = client.post("/api/blockers", json={**payload, "taskId": task_two}).json()["id"]
    sign_in(lead)
    default_note = client.post(f"/api/blockers/{second}/resolve", json={"note": ""}).json()
    assert default_note["ok"] is True
    # XP is paid per blocker; the badge is already earned.
    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(lead.id)) == {"blocker_resolved": 70}


def test_blocker_relevant_person_and_supervisor_fallback(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    supervisor = make_user(name="Sup", role=Role.supervisor)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Sup", email=supervisor.email, role="supervisor")
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_id = add_task(client, sprint_id, title="Task", assigneeId=str(dev.id))["id"]
    payload = {
        "taskId": task_id,
        "description": "D",
        "reason": "R",
        "requiredAssistance": "A",
        "relevantTeam": "Team",
    }

    # Naming a person notifies exactly that person.
    sign_in(dev)
    first = client.post("/api/blockers", json={**payload, "relevantPersonId": str(supervisor.id)})
    assert first.json()["message"] == "Blocker shared. They have been notified."
    sign_in(supervisor)
    notes = [n for n in bootstrap(client)["notifications"] if n["kind"] == "blocker"]
    assert len(notes) == 1 and notes[0]["title"].endswith("reported a blocker on ERG-101")
    sign_in(lead)
    assert [n for n in bootstrap(client)["notifications"] if n["kind"] == "blocker"] == []

    # When the only lead is the reporter, the supervisor is the fallback.
    own_task = add_task(client, sprint_id, title="Lead task", assigneeId=str(lead.id))["id"]
    fallback = client.post("/api/blockers", json={**payload, "taskId": own_task})
    assert fallback.status_code == 200, fallback.text
    assert fallback.json()["message"] == "Blocker shared. Your supervisor has been notified."
    sign_in(supervisor)
    notes = [n for n in bootstrap(client)["notifications"] if n["kind"] == "blocker"]
    assert len(notes) == 2

    # Supervisors have read-only board access: they cannot report blockers.
    denied = client.post("/api/blockers", json={**payload, "taskId": own_task})
    assert denied.status_code == 403
    assert denied.json()["error"] == "Your role has read-only access to the board."

    # A named person who does not exist is rejected before anything is stored.
    sign_in(lead)
    third_task = add_task(client, sprint_id, title="Third", assigneeId=str(dev.id))["id"]
    bad_person = client.post(
        "/api/blockers", json={**payload, "taskId": third_task, "relevantPersonId": "nope"}
    )
    assert bad_person.status_code == 422
    assert bad_person.json()["error"] == "That teammate no longer exists."
