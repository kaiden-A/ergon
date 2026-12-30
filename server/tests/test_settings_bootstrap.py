from datetime import date

from app.domain import permissions
from app.domain.schedule import due_date_for_plan, sprint_weeks, week_for
from app.models.enums import Role, SprintStatus
from app.utils import local_path, safe_url
from tests.conftest import bootstrap
from tests.helpers import add_task, badge_ids, create_sprint, create_team, invite, xp_rules


def setup_workspace(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sup = make_user(name="Sup One", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client, name="Alpha Product Team")
    invite(client, team_id, name="Sup One", email=sup.email, role="supervisor")
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    sprint_id = create_sprint(
        client, team_id, assignments=[{"userId": str(dev.id), "title": "Board basics"}]
    ).json()["id"]
    return {"lead": lead, "dev": dev, "sup": sup, "team_id": team_id, "sprint_id": sprint_id}


def test_empty_workspace_bootstrap(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    sign_in(lead)
    snapshot = bootstrap(client)
    assert snapshot["currentUserId"] == str(lead.id)
    assert snapshot["teams"] == [] and snapshot["activeTeamId"] is None
    assert [user["id"] for user in snapshot["users"]] == [str(lead.id)]
    assert snapshot["users"][0]["role"] == "lead"
    for key in (
        "teamMembers",
        "projects",
        "sprints",
        "responsibilities",
        "sprintIntents",
        "plans",
        "commitments",
        "tasks",
        "taskUpdates",
        "blockers",
        "approvals",
        "reviews",
        "notifications",
        "userAchievements",
        "timelinePhases",
        "timelineEmails",
        "xpTransactions",
        "streaks",
        "retrospectives",
        "activity",
    ):
        assert snapshot[key] == [], key
    assert [a["id"] for a in snapshot["achievements"]] == [
        "ach_first_commit",
        "ach_consistent",
        "ach_sprint_finisher",
        "ach_problem_solver",
        "ach_self_starter",
        "ach_team_player",
    ]
    assert len(snapshot["teamAchievements"]) == 5
    assert [rule["id"] for rule in snapshot["settings"]["xpRules"]] == [
        "task_completed",
        "weekly_plan_on_time",
        "weekly_review",
        "blocker_resolved",
        "self_initiated",
        "objective_shipped",
        "sprint_finished",
    ]
    assert snapshot["settings"]["workspace"]["defaultSprintDays"] == 14
    assert snapshot["settings"]["workspace"]["planDueDay"] == "Monday"
    assert len(snapshot["settings"]["notificationRules"]) == 5
    assert snapshot["levels"][0] == {"name": "Newcomer", "min": 0}
    assert snapshot["levels"][-1]["min"] == 2150
    assert snapshot["now"].endswith("Z")
    # Unknown team ids fall back to the first accessible team (none here).
    assert client.get("/api/bootstrap?teamId=anything").json()["activeTeamId"] is None


def test_bootstrap_scopes_data_to_accessible_teams(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sign_in(lead)
    team_a = create_team(client, name="Team A")
    invite(client, team_a, name="Dev One", email=dev.email, role="developer")
    sprint_a = create_sprint(
        client, team_a, name="Alpha Sprint", assignments=[{"userId": str(dev.id), "title": "Board"}]
    ).json()["id"]
    task_a = add_task(client, sprint_a, title="Task A", assigneeId=str(dev.id))["id"]
    client.post(
        f"/api/teams/{team_a}/timeline-phases",
        json={"title": "Phase A", "startDate": "2027-01-04", "endDate": "2027-03-01"},
    )
    team_b = create_team(client, name="Team B")
    sprint_b = create_sprint(
        client, team_b, name="Beta Sprint", assignments=[{"userId": str(lead.id), "title": "Lead"}]
    ).json()["id"]
    add_task(client, sprint_b, title="Task B")
    client.post(
        f"/api/teams/{team_b}/timeline-phases",
        json={"title": "Phase B", "startDate": "2027-01-04", "endDate": "2027-03-01"},
    )

    lead_snapshot = bootstrap(client)
    assert [team["id"] for team in lead_snapshot["teams"]] == [team_a, team_b]
    assert lead_snapshot["activeTeamId"] == team_a
    assert {task["title"] for task in lead_snapshot["tasks"]} == {"Task A", "Task B"}
    assert {phase["title"] for phase in lead_snapshot["timelinePhases"]} == {"Phase A", "Phase B"}
    # The lead can pin bootstrap to another team they can see.
    pinned = client.get(f"/api/bootstrap?teamId={team_b}").json()
    assert pinned["activeTeamId"] == team_b
    assert {task["title"] for task in pinned["tasks"]} == {"Task A", "Task B"}

    sign_in(dev)
    snapshot = bootstrap(client)
    assert [team["id"] for team in snapshot["teams"]] == [team_a]
    assert snapshot["activeTeamId"] == team_a
    assert [sprint["name"] for sprint in snapshot["sprints"]] == ["Alpha Sprint"]
    assert [task["id"] for task in snapshot["tasks"]] == [task_a]
    assert [phase["title"] for phase in snapshot["timelinePhases"]] == ["Phase A"]
    assert {member["teamId"] for member in snapshot["teamMembers"]} == {team_a}
    assert {user["id"] for user in snapshot["users"]} == {str(lead.id), str(dev.id)}
    assert {item["teamId"] for item in snapshot["streaks"]} == {team_a}
    assert all(event["teamId"] == team_a for event in snapshot["activity"])
    # A team the developer does not belong to is silently ignored as ?teamId.
    foreign = client.get(f"/api/bootstrap?teamId={team_b}").json()
    assert foreign["activeTeamId"] == team_a
    assert [task["id"] for task in foreign["tasks"]] == [task_a]


def test_workspace_settings_update_and_validation(client, make_user, sign_in):
    ctx = setup_workspace(client, make_user, sign_in)
    response = client.patch(
        "/api/settings/workspace",
        json={
            "defaultSprintDays": 21,
            "planningOpensDay": "Friday",
            "planDueDay": "Wednesday",
            "timezone": "Asia/Singapore",
        },
    )
    assert response.json() == {"ok": True, "message": "Workspace defaults saved."}
    workspace = bootstrap(client)["settings"]["workspace"]
    assert workspace == {
        "defaultSprintDays": 21,
        "planningOpensDay": "Friday",
        "planDueDay": "Wednesday",
        "timezone": "Asia/Singapore",
    }

    for bad_days in (2, 31):
        invalid = client.patch("/api/settings/workspace", json={"defaultSprintDays": bad_days})
        assert invalid.status_code == 422
        assert invalid.json()["error"] == "Sprint length must be between 3 and 30 days."
    assert client.patch("/api/settings/workspace", json={"planDueDay": "Funday"}).status_code == 422
    assert client.patch("/api/settings/workspace", json={"planningOpensDay": "Funday"}).status_code == 422
    assert client.patch("/api/settings/workspace", json={"timezone": "Mars/Olympus"}).status_code == 422
    # Unspecified keys stay as they were.
    client.patch("/api/settings/workspace", json={"defaultSprintDays": 10})
    assert bootstrap(client)["settings"]["workspace"]["timezone"] == "Asia/Singapore"

    for actor in (ctx["dev"], ctx["sup"]):
        sign_in(actor)
        denied = client.patch("/api/settings/workspace", json={"defaultSprintDays": 7})
        assert denied.status_code == 403
        assert denied.json()["error"] == "Only a lead developer can change workspace defaults."


def test_notification_rule_and_xp_rule_updates(client, make_user, sign_in):
    ctx = setup_workspace(client, make_user, sign_in)
    response = client.patch(
        "/api/settings/notification-rules/plan_due",
        json={"day": "Tuesday", "time": "09:30", "enabled": False},
    )
    assert response.json() == {"ok": True, "message": "Reminder saved."}
    rules = {rule["id"]: rule for rule in bootstrap(client)["settings"]["notificationRules"]}
    assert rules["plan_due"]["day"] == "Tuesday" and rules["plan_due"]["time"] == "09:30"
    assert rules["plan_due"]["enabled"] is False
    assert rules["plan_due"]["label"] == "Weekly commitments due"
    missing = client.patch("/api/settings/notification-rules/nope", json={"enabled": False})
    assert missing.status_code == 404 and missing.json()["error"] == "That reminder no longer exists."

    updated = client.patch("/api/settings/xp-rules/task_completed", json={"xp": 50.6, "enabled": True})
    assert updated.json() == {"ok": True, "message": "XP rule saved. It applies to future awards only."}
    xp = {rule["id"]: rule for rule in bootstrap(client)["settings"]["xpRules"]}
    assert xp["task_completed"]["xp"] == 51
    for bad in (-1, 1001):
        invalid = client.patch("/api/settings/xp-rules/task_completed", json={"xp": bad})
        assert invalid.status_code == 422
        assert invalid.json()["error"] == "XP values must be between 0 and 1000."
    assert client.patch("/api/settings/xp-rules/nope", json={"xp": 5}).status_code == 404

    sign_in(ctx["dev"])
    denied = client.patch("/api/settings/xp-rules/task_completed", json={"xp": 5})
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only a lead developer can change XP rules."
    denied_note = client.patch("/api/settings/notification-rules/plan_due", json={"enabled": True})
    assert denied_note.status_code == 403
    assert denied_note.json()["error"] == "Only a lead developer can edit notification schedules."


def test_xp_rule_changes_apply_to_future_awards_only(client, make_user, sign_in):
    ctx = setup_workspace(client, make_user, sign_in)
    client.patch("/api/settings/xp-rules/task_completed", json={"xp": 50.6})
    first = add_task(client, ctx["sprint_id"], title="First", assigneeId=str(ctx["dev"].id))["id"]
    sign_in(ctx["dev"])
    paid = client.post(f"/api/tasks/{first}/move", json={"status": "done"}).json()
    assert paid["xp"] == 51

    # The lead disables the rule; a completed task still moves but no XP is paid.
    sign_in(ctx["lead"])
    client.patch("/api/settings/xp-rules/task_completed", json={"enabled": False})
    second = add_task(client, ctx["sprint_id"], title="Second", assigneeId=str(ctx["dev"].id))["id"]
    sign_in(ctx["dev"])
    unpaid = client.post(f"/api/tasks/{second}/move", json={"status": "done"})
    assert unpaid.status_code == 200
    assert "xp" not in unpaid.json()
    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(ctx["dev"].id)) == {"task_completed": 51}
    assert "ach_first_commit" in badge_ids(snapshot, str(ctx["dev"].id))
    # Earlier ledger entries never change.
    assert snapshot["xpTransactions"][0]["amount"] == 51

    sign_in(ctx["lead"])
    client.patch("/api/settings/xp-rules/task_completed", json={"xp": 15, "enabled": True})
    third = add_task(client, ctx["sprint_id"], title="Third", assigneeId=str(ctx["dev"].id))["id"]
    sign_in(ctx["dev"])
    paid_again = client.post(f"/api/tasks/{third}/move", json={"status": "done"}).json()
    assert paid_again["xp"] == 15
    snapshot = bootstrap(client)
    assert xp_rules(snapshot, str(ctx["dev"].id)) == {"task_completed": 66}
    assert [tx["amount"] for tx in snapshot["xpTransactions"]] == [51, 15]


def test_notifications_mark_read_and_read_all(client, make_user, sign_in):
    ctx = setup_workspace(client, make_user, sign_in)
    add_task(client, ctx["sprint_id"], title="One", assigneeId=str(ctx["dev"].id))
    add_task(client, ctx["sprint_id"], title="Two", assigneeId=str(ctx["dev"].id))
    sign_in(ctx["dev"])
    snapshot = bootstrap(client)
    notes = [note for note in snapshot["notifications"] if "added a task to your queue" in note["title"]]
    assert len(notes) == 2
    assert all("readAt" not in note for note in notes)

    first_id, second_id = notes[0]["id"], notes[1]["id"]
    assert client.post(f"/api/notifications/{first_id}/read").json() == {"ok": True}
    snapshot = bootstrap(client)
    by_id = {note["id"]: note for note in snapshot["notifications"]}
    assert by_id[first_id]["readAt"].endswith("Z")
    assert "readAt" not in by_id[second_id]
    read_at = by_id[first_id]["readAt"]
    assert client.post(f"/api/notifications/{first_id}/read").status_code == 200
    assert {note["id"]: note for note in bootstrap(client)["notifications"]}[first_id]["readAt"] == read_at

    # Notifications belong to one person; another user's id is a 404.
    sign_in(ctx["lead"])
    lead_notes = bootstrap(client)["notifications"]
    assert lead_notes == []
    # Give the lead a notification by having the developer report a blocker.
    sign_in(ctx["dev"])
    task_id = snapshot["tasks"][0]["id"]
    client.post(
        "/api/blockers",
        json={
            "taskId": task_id,
            "description": "Stuck",
            "reason": "Missing access",
            "requiredAssistance": "Grant staging access",
            "relevantTeam": "Platform",
        },
    )
    sign_in(ctx["lead"])
    lead_notes = bootstrap(client)["notifications"]
    assert len(lead_notes) == 1 and lead_notes[0]["kind"] == "blocker"
    sign_in(ctx["dev"])
    foreign = client.post(f"/api/notifications/{lead_notes[0]['id']}/read")
    assert foreign.status_code == 404
    assert foreign.json()["error"] == "That notification no longer exists."
    assert client.post("/api/notifications/not-a-uuid/read").status_code == 404

    assert client.post("/api/notifications/read-all").json() == {"ok": True}
    assert all("readAt" in note for note in bootstrap(client)["notifications"])
    sign_in(ctx["lead"])
    assert "readAt" not in bootstrap(client)["notifications"][0]  # read-all is per person


def test_domain_helpers():
    weeks = sprint_weeks(date(2027, 1, 4), date(2027, 1, 17))
    assert [(w.week_start.isoformat(), w.week_end.isoformat(), w.label) for w in weeks] == [
        ("2027-01-04", "2027-01-10", "Week 1"),
        ("2027-01-11", "2027-01-17", "Week 2"),
    ]
    short = sprint_weeks(date(2027, 1, 4), date(2027, 1, 8))
    assert len(short) == 1 and short[0].week_end == date(2027, 1, 8)
    second_week = week_for(date(2027, 1, 4), date(2027, 1, 17), date(2027, 1, 11))
    assert second_week is not None and second_week.label == "Week 2"
    assert week_for(date(2027, 1, 4), date(2027, 1, 17), date(2027, 1, 12)) is None
    assert due_date_for_plan(date(2027, 1, 4), "Monday") == date(2027, 1, 4)
    assert due_date_for_plan(date(2027, 1, 4), "Wednesday") == date(2027, 1, 6)

    assert local_path("/board?x=1") == "/board?x=1"
    assert local_path("//evil.example") == "/"
    assert local_path("https://evil.example") == "/"
    assert local_path(None) == "/"
    assert safe_url("example.com/x") == "https://example.com/x"
    assert safe_url("HTTP://example.com") == "HTTP://example.com"

    assert permissions.can(Role.lead, "manage_sprints") and permissions.can(Role.lead, "view_planning")
    assert permissions.can(Role.developer, "edit_tasks") and not permissions.can(
        Role.developer, "review_plans"
    )
    assert permissions.can(Role.supervisor, "review_plans") and not permissions.can(
        Role.supervisor, "edit_tasks"
    )
    assert permissions.can_move_task(None, "u1", Role.lead)
    assert not permissions.can_move_task(None, "u1", Role.developer)
    assert permissions.can_move_task("u1", "u1", Role.developer)
    assert not permissions.can_move_task("u1", "u2", Role.lead)
    assert not permissions.can_move_task("u1", "u2", Role.supervisor)
    assert SprintStatus("active") is SprintStatus.active
