from datetime import date, timedelta
from types import SimpleNamespace

from app.domain.catalog import WEEKDAYS
from app.models.enums import Role
from app.utils import local_today
from tests.conftest import bootstrap
from tests.helpers import add_task, badge_ids, create_sprint, create_team, invite, xp_rules

TZ = "Asia/Kuala_Lumpur"


def _today() -> date:
    return local_today(TZ)


def setup_planning(
    client,
    make_user,
    sign_in,
    *,
    start: date | None = None,
    end: date | None = None,
    plan_due_day: str | None = None,
    with_supervisor: bool = True,
):
    today = _today()
    start = start or today
    end = end or start + timedelta(days=13)
    lead = make_user(name="Lead Developer", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sup = make_user(name="Sup One", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    if with_supervisor:
        invite(client, team_id, name="Sup One", email=sup.email, role="supervisor")
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    if plan_due_day is not None:
        response = client.patch("/api/settings/workspace", json={"planDueDay": plan_due_day})
        assert response.status_code == 200, response.text
    created = create_sprint(
        client,
        team_id,
        start=start.isoformat(),
        end=end.isoformat(),
        assignments=[
            {"userId": str(dev.id), "title": "Board basics", "summary": "", "expectations": ""},
            {"userId": str(lead.id), "title": "Delivery", "summary": "", "expectations": ""},
        ],
    )
    assert created.status_code == 200, created.text
    snapshot = bootstrap(client)
    sprint = next(item for item in snapshot["sprints"] if item["teamId"] == team_id)
    responsibility = next(r for r in snapshot["responsibilities"] if r["userId"] == str(dev.id))
    return SimpleNamespace(
        lead=lead,
        dev=dev,
        sup=sup,
        team_id=team_id,
        sprint_id=sprint["id"],
        objective_id=sprint["objectives"][0]["id"],
        responsibility_id=responsibility["id"],
        start=start,
        end=end,
    )


def _commitment(client, ctx, **overrides):
    payload = {
        "sprintId": ctx.sprint_id,
        "weekStart": ctx.start.isoformat(),
        "weekEnd": (ctx.start + timedelta(days=6)).isoformat(),
        "title": "Ship the board header",
        "description": "Columns, cards and quick filters.",
        "expectedOutcome": "The team can see their work by Monday.",
        "priority": "high",
        "effortHours": 4,
        "scheduledDate": ctx.start.isoformat(),
    }
    payload.update(overrides)
    return client.post("/api/planning/commitments", json=payload)


def test_weekly_focus_creates_plan_and_requires_developer_role(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    sign_in(ctx.dev)
    response = client.put(
        "/api/planning/focus",
        json={
            "sprintId": ctx.sprint_id,
            "weekStart": "2027-01-04",
            "weekEnd": "2027-01-10",
            "focus": "  Make the board feel effortless  ",
        },
    )
    assert response.json() == {"ok": True, "message": "Weekly focus saved."}
    snapshot = bootstrap(client)
    assert len(snapshot["plans"]) == 1
    plan = snapshot["plans"][0]
    assert plan["userId"] == str(ctx.dev.id)
    assert plan["status"] == "draft"
    assert plan["weeklyFocus"] == "Make the board feel effortless"
    assert plan["weekStart"] == "2027-01-04" and plan["weekEnd"] == "2027-01-10"
    assert "submittedAt" not in plan

    client.put(
        "/api/planning/focus",
        json={
            "sprintId": ctx.sprint_id,
            "weekStart": "2027-01-04",
            "weekEnd": "2027-01-10",
            "focus": "Updated",
        },
    )
    snapshot = bootstrap(client)
    assert len(snapshot["plans"]) == 1
    assert snapshot["plans"][0]["weeklyFocus"] == "Updated"

    sign_in(ctx.sup)
    denied = client.put(
        "/api/planning/focus",
        json={"sprintId": ctx.sprint_id, "weekStart": "2027-01-04", "weekEnd": "2027-01-10", "focus": "No"},
    )
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only developers have a weekly plan."

    sign_in(ctx.lead)
    assert (
        client.put(
            "/api/planning/focus",
            json={"sprintId": "missing", "weekStart": "2027-01-04", "weekEnd": "2027-01-10", "focus": "x"},
        ).status_code
        == 404
    )


def test_commitment_validation_ownership_and_clearing(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    other_dev = make_user(name="Dev Two", role=Role.developer)
    sign_in(ctx.lead)
    invite(client, ctx.team_id, name="Dev Two", email=other_dev.email, role="developer")

    sign_in(ctx.dev)
    empty_title = _commitment(client, ctx, title="  ")
    assert empty_title.status_code == 422
    assert empty_title.json()["error"] == "A commitment needs a title and an expected outcome."
    empty_outcome = _commitment(client, ctx, expectedOutcome="")
    assert empty_outcome.status_code == 422
    negative = _commitment(client, ctx, effortHours=-2)
    assert negative.status_code == 422
    bad_responsibility = _commitment(client, ctx, responsibilityId="not-a-uuid")
    assert bad_responsibility.status_code == 422

    created = _commitment(client, ctx, responsibilityId=ctx.responsibility_id)
    assert created.status_code == 200, created.text
    assert created.json()["message"] == "Commitment added."
    commitment_id = created.json()["id"]
    snapshot = bootstrap(client)
    commitment = snapshot["commitments"][0]
    assert commitment["title"] == "Ship the board header"
    assert commitment["priority"] == "high" and commitment["effortHours"] == 4
    assert commitment["scheduledDate"] == "2027-01-04"
    assert commitment["responsibilityId"] == ctx.responsibility_id
    assert commitment["completed"] is False
    plan_id = commitment["planId"]
    assert snapshot["plans"][0]["id"] == plan_id

    patched = client.patch(
        f"/api/planning/commitments/{commitment_id}",
        json={
            "title": "  Ship the board header and filters ",
            "description": "Now with filters.",
            "priority": "low",
            "effortHours": None,
            "scheduledDate": "2027-01-05",
            "responsibilityId": None,
        },
    )
    assert patched.json() == {"ok": True, "message": "Commitment updated."}
    snapshot = bootstrap(client)
    commitment = snapshot["commitments"][0]
    assert commitment["title"] == "Ship the board header and filters"
    assert commitment["description"] == "Now with filters."
    assert commitment["priority"] == "low" and commitment["scheduledDate"] == "2027-01-05"
    assert "effortHours" not in commitment and "responsibilityId" not in commitment

    blank = client.patch(f"/api/planning/commitments/{commitment_id}", json={"title": " "})
    assert blank.status_code == 422

    # Somebody else's commitment cannot be edited or removed.
    sign_in(other_dev)
    forbidden = client.patch(f"/api/planning/commitments/{commitment_id}", json={"title": "Hijack"})
    assert forbidden.status_code == 403
    assert forbidden.json()["error"] == "You can only edit your own commitments."
    forbidden_delete = client.delete(f"/api/planning/commitments/{commitment_id}")
    assert forbidden_delete.status_code == 403
    assert forbidden_delete.json()["error"] == "You can only remove your own commitments."
    assert client.patch("/api/planning/commitments/missing", json={"title": "x"}).status_code == 404

    # Deleting a commitment detaches tasks linked to it.
    sign_in(ctx.lead)
    task = add_task(
        client, ctx.sprint_id, title="Linked", assigneeId=str(ctx.dev.id), commitmentId=commitment_id
    )
    snapshot = bootstrap(client)
    linked = next(t for t in snapshot["tasks"] if t["id"] == task["id"])
    assert linked["commitmentId"] == commitment_id
    sign_in(ctx.dev)
    assert client.delete(f"/api/planning/commitments/{commitment_id}").json() == {
        "ok": True,
        "message": "Commitment removed.",
    }
    snapshot = bootstrap(client)
    assert snapshot["commitments"] == []
    assert "commitmentId" not in next(t for t in snapshot["tasks"] if t["id"] == task["id"])


def test_submit_plan_on_time_awards_xp_notifies_reviewers_and_locks_edits(client, make_user, sign_in):
    today = _today()
    ctx = setup_planning(
        client,
        make_user,
        sign_in,
        start=today,
        end=today + timedelta(days=13),
        plan_due_day=WEEKDAYS[today.weekday()],
    )
    week_start = today.isoformat()
    week_end = (today + timedelta(days=6)).isoformat()

    sign_in(ctx.dev)
    client.put(
        "/api/planning/focus",
        json={
            "sprintId": ctx.sprint_id,
            "weekStart": week_start,
            "weekEnd": week_end,
            "focus": "Land the basics",
        },
    )
    plan_id = bootstrap(client)["plans"][0]["id"]
    no_commitments = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert no_commitments.status_code == 422
    assert no_commitments.json()["error"] == "Add at least one commitment before submitting."

    commitment = _commitment(client, ctx).json()["id"]
    submitted = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["xp"] == 40
    assert body["message"] == "Week 1 plan submitted. +40 XP"
    snapshot = bootstrap(client)
    plan = snapshot["plans"][0]
    assert plan["status"] == "submitted" and plan["submittedAt"].endswith("Z")
    assert xp_rules(snapshot, str(ctx.dev.id)) == {"weekly_plan_on_time": 40}
    streak = next(s for s in snapshot["streaks"] if s["userId"] == str(ctx.dev.id))
    assert streak["planningCount"] == 1 and streak["bestPlanning"] == 1
    assert streak["lastPlanWeekStart"] == week_start
    assert snapshot["activity"][0]["text"] == "submitted Week 1 plan"
    assert snapshot["activity"][0]["href"] == f"/approvals?tab=plans&id={plan_id}"

    # The plan is locked while it waits for review.
    locked = _commitment(client, ctx, title="Sneaky addition")
    assert locked.status_code == 409
    locked_edit = client.patch(f"/api/planning/commitments/{commitment}", json={"title": "Changed"})
    assert locked_edit.status_code == 409
    assert client.delete(f"/api/planning/commitments/{commitment}").status_code == 409
    locked_focus = client.put(
        "/api/planning/focus",
        json={"sprintId": ctx.sprint_id, "weekStart": week_start, "weekEnd": week_end, "focus": "New"},
    )
    assert locked_focus.status_code == 409
    double_submit = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert double_submit.status_code == 409

    # Reviewers (supervisor and lead, never the submitter) are notified.
    for reviewer in (ctx.sup, ctx.lead):
        sign_in(reviewer)
        notes = bootstrap(client)["notifications"]
        note = next(n for n in notes if n["kind"] == "plan_review")
        assert note["title"] == f"{ctx.dev.display_name} submitted a Week 1 plan"
        assert note["body"] == "1 commitment \u00b7 ready for review."
        assert note["href"] == f"/approvals?tab=plans&id={plan_id}"
    sign_in(ctx.dev)
    assert [n for n in bootstrap(client)["notifications"] if n["kind"] == "plan_review"] == []

    # Requesting changes needs a note; then the plan unlocks for the developer.
    sign_in(ctx.sup)
    no_note = client.post(
        f"/api/planning/plans/{plan_id}/review", json={"decision": "changes_requested", "comment": " "}
    )
    assert no_note.status_code == 422
    assert no_note.json()["error"] == "Add a specific note so the developer knows what to adjust."
    requested = client.post(
        f"/api/planning/plans/{plan_id}/review",
        json={"decision": "changes_requested", "comment": "Split the filter work into its own commitment."},
    )
    assert requested.status_code == 200, requested.text
    assert "notified about the requested changes" in requested.json()["message"]
    snapshot = bootstrap(client)
    plan = snapshot["plans"][0]
    assert plan["status"] == "changes_requested"
    assert plan["reviewedAt"].endswith("Z") and plan["reviewerId"] == str(ctx.sup.id)
    assert plan["reviewComment"] == "Split the filter work into its own commitment."
    assert snapshot["activity"][0]["text"].startswith("requested changes on")

    sign_in(ctx.dev)
    dev_note = next(n for n in bootstrap(client)["notifications"] if n["kind"] == "plan_review")
    assert dev_note["title"] == "Changes requested on your Week 1 plan"
    assert "Split the filter work" in dev_note["body"]
    assert dev_note["href"] == f"/planning?week={week_start}"

    # After changes are requested the developer can add work and resubmit.
    edited = _commitment(client, ctx, title="Filter work")
    assert edited.status_code == 200
    again = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert again.status_code == 200, again.text
    second = again.json()
    assert "xp" not in second
    assert "unlocked" not in second
    assert second["message"] == "Week 1 plan submitted for review."
    snapshot = bootstrap(client)
    assert snapshot["plans"][0]["status"] == "submitted"
    assert snapshot["plans"][0]["submittedAt"] is not None
    assert xp_rules(snapshot, str(ctx.dev.id)) == {"weekly_plan_on_time": 40}
    assert next(s for s in snapshot["streaks"] if s["userId"] == str(ctx.dev.id))["planningCount"] == 1
    assert len(snapshot["plans"]) == 1  # resubmission attaches to the same plan, not a duplicate
    assert len(snapshot["commitments"]) == 2

    sign_in(ctx.lead)
    lead_note = next(
        n
        for n in bootstrap(client)["notifications"]
        if n["kind"] == "plan_review" and "resubmitted" in n["title"]
    )
    assert lead_note["body"] == "2 commitments \u00b7 updated after feedback."
    approved = client.post(
        f"/api/planning/plans/{plan_id}/review", json={"decision": "approved", "comment": "Solid plan."}
    )
    assert approved.status_code == 200
    assert "notified that the plan is approved" in approved.json()["message"]
    snapshot = bootstrap(client)
    plan = snapshot["plans"][0]
    assert plan["status"] == "approved" and plan["reviewComment"] == "Solid plan."
    assert plan["reviewerId"] == str(ctx.lead.id)
    assert snapshot["activity"][0]["text"] == f"approved {ctx.dev.display_name}'s Week 1 plan"
    sign_in(ctx.dev)
    dev_note = [n for n in bootstrap(client)["notifications"] if n["kind"] == "plan_review"][-1]
    assert dev_note["title"] == "Your Week 1 plan was approved"
    assert dev_note["body"] == f"{ctx.lead.display_name}: \u201cSolid plan.\u201d"
    # Approved plans stay locked.
    assert _commitment(client, ctx, title="After approval").status_code == 409


def test_late_plan_earns_no_on_time_xp(client, make_user, sign_in):
    today = _today()
    start = today - timedelta(days=14)
    ctx = setup_planning(
        client,
        make_user,
        sign_in,
        start=start,
        end=today + timedelta(days=1),
        plan_due_day=WEEKDAYS[start.weekday()],
    )
    sign_in(ctx.dev)
    _commitment(client, ctx)
    plan_id = bootstrap(client)["plans"][0]["id"]
    submitted = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert submitted.status_code == 200, submitted.text
    assert "xp" not in submitted.json()
    assert submitted.json()["message"] == "Week 1 plan submitted for review."
    snapshot = bootstrap(client)
    assert snapshot["xpTransactions"] == []
    streak = next(s for s in snapshot["streaks"] if s["userId"] == str(ctx.dev.id))
    assert streak["planningCount"] == 1


def test_three_week_streak_unlocks_consistent_developer(client, make_user, sign_in):
    today = _today()
    ctx = setup_planning(
        client,
        make_user,
        sign_in,
        start=today,
        end=today + timedelta(days=20),
        plan_due_day=WEEKDAYS[today.weekday()],
    )
    sign_in(ctx.dev)
    for index, offset in enumerate((0, 7, 14)):
        week_start = today + timedelta(days=offset)
        payload = {
            "sprintId": ctx.sprint_id,
            "weekStart": week_start.isoformat(),
            "weekEnd": (week_start + timedelta(days=6)).isoformat(),
            "title": f"Week {index + 1} commitment",
            "expectedOutcome": "Something useful ships.",
            "priority": "medium",
            "scheduledDate": week_start.isoformat(),
        }
        assert client.post("/api/planning/commitments", json=payload).status_code == 200
        snapshot = bootstrap(client)
        plan = next(p for p in snapshot["plans"] if p["weekStart"] == week_start.isoformat())
        result = client.post(f"/api/planning/plans/{plan['id']}/submit").json()
        if index < 2:
            assert result["xp"] == 40
            assert "unlocked" not in result
        else:
            assert result["xp"] == 40
            assert "Consistent Developer" in result["unlocked"]
            assert result["message"] == "Week 3 plan submitted. +40 XP \u00b7 Consistent Developer unlocked"
    snapshot = bootstrap(client)
    streak = next(s for s in snapshot["streaks"] if s["userId"] == str(ctx.dev.id))
    assert streak["planningCount"] == 3 and streak["bestPlanning"] == 3
    assert streak["lastPlanWeekStart"] == (today + timedelta(days=14)).isoformat()
    assert "ach_consistent" in badge_ids(snapshot, str(ctx.dev.id))
    assert xp_rules(snapshot, str(ctx.dev.id)) == {"weekly_plan_on_time": 120}


def test_review_permissions_and_self_review_guard(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    week = {
        "sprintId": ctx.sprint_id,
        "weekStart": "2027-01-04",
        "weekEnd": "2027-01-10",
        "focus": "Lead focus",
    }

    # The lead owns a plan too and nobody reviews their own work.
    sign_in(ctx.lead)
    client.put("/api/planning/focus", json=week)
    _commitment(client, ctx)
    lead_plan = next(p for p in bootstrap(client)["plans"] if p["userId"] == str(ctx.lead.id))
    assert client.post(f"/api/planning/plans/{lead_plan['id']}/submit").status_code == 200
    self_review = client.post(
        f"/api/planning/plans/{lead_plan['id']}/review", json={"decision": "approved", "comment": ""}
    )
    assert self_review.status_code == 403
    assert self_review.json()["error"] == "You cannot review your own weekly plan."

    sign_in(ctx.dev)
    request = {
        "sprintId": ctx.sprint_id,
        "weekStart": "2027-01-04",
        "weekEnd": "2027-01-10",
        "focus": "Dev focus",
    }
    client.put("/api/planning/focus", json=request)
    _commitment(client, ctx)
    dev_plan = next(p for p in bootstrap(client)["plans"] if p["userId"] == str(ctx.dev.id))
    denied = client.post(
        f"/api/planning/plans/{dev_plan['id']}/review", json={"decision": "approved", "comment": ""}
    )
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only a supervisor or lead developer can review weekly plans."

    sign_in(ctx.sup)
    not_ready = client.post(
        "/api/planning/plans/not-a-uuid/review", json={"decision": "approved", "comment": ""}
    )
    assert not_ready.status_code == 404
    draft_review = client.post(
        f"/api/planning/plans/{dev_plan['id']}/review", json={"decision": "approved", "comment": ""}
    )
    assert draft_review.status_code == 409
    assert draft_review.json()["error"] == "This plan is not waiting for review right now."

    sign_in(ctx.dev)
    assert client.post(f"/api/planning/plans/{dev_plan['id']}/submit").status_code == 200
    sign_in(ctx.sup)
    approved = client.post(
        f"/api/planning/plans/{dev_plan['id']}/review", json={"decision": "approved", "comment": ""}
    )
    assert approved.status_code == 200
    snapshot = bootstrap(client)
    plan = next(p for p in snapshot["plans"] if p["id"] == dev_plan["id"])
    assert plan["status"] == "approved" and plan["reviewerId"] == str(ctx.sup.id)
    assert "reviewComment" not in plan
    # The supervisor can review the lead's plan as well.
    assert client.post(
        f"/api/planning/plans/{lead_plan['id']}/review", json={"decision": "approved", "comment": "Go"}
    ).json()["ok"]


def test_other_users_plan_and_foreign_week_checks(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    sign_in(ctx.dev)
    _commitment(client, ctx)
    plan_id = bootstrap(client)["plans"][0]["id"]

    sign_in(ctx.lead)
    other_submit = client.post(f"/api/planning/plans/{plan_id}/submit")
    assert other_submit.status_code == 403
    assert other_submit.json()["error"] == "You can only submit your own plan."
    reflection = client.put(
        f"/api/planning/plans/{plan_id}/reflection",
        json={
            "accomplished": "a",
            "prevented": "b",
            "improve": "c",
            "commitmentReviews": [],
            "submit": False,
        },
    )
    assert reflection.status_code == 403
    assert reflection.json()["error"] == "You can only reflect on your own week."

    sign_in(ctx.dev)
    # A plan outside any sprint week cannot be reflected on.
    client.put(
        "/api/planning/focus",
        json={
            "sprintId": ctx.sprint_id,
            "weekStart": "2027-02-01",
            "weekEnd": "2027-02-07",
            "focus": "Outside",
        },
    )
    stray = next(p for p in bootstrap(client)["plans"] if p["weekStart"] == "2027-02-01")
    stray_review = client.put(
        f"/api/planning/plans/{stray['id']}/reflection",
        json={"accomplished": "", "prevented": "", "improve": "", "commitmentReviews": [], "submit": False},
    )
    assert stray_review.status_code == 422
    assert stray_review.json()["error"] == "That week is not part of a sprint."
    assert client.post("/api/planning/plans/missing/submit").status_code == 404  # unknown plan


def test_weekly_reflection_draft_submit_and_carry_forward(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4), end=date(2027, 1, 17))
    sign_in(ctx.dev)
    first = _commitment(client, ctx, title="Header", scheduledDate="2027-01-05").json()["id"]
    second = _commitment(client, ctx, title="Filters", scheduledDate="2027-01-09").json()["id"]
    third = _commitment(client, ctx, title="Docs", scheduledDate="2027-01-01").json()["id"]
    plan_id = bootstrap(client)["plans"][0]["id"]

    def reflection(reviews, submit=False, **overrides):
        payload = {
            "accomplished": "Shipped the header.",
            "prevented": "Waiting on copy review.",
            "improve": "Ask for copy earlier.",
            "commitmentReviews": reviews,
            "submit": submit,
        }
        payload.update(overrides)
        return client.put(f"/api/planning/plans/{plan_id}/reflection", json=payload)

    complete_reviews = [
        {"commitmentId": first, "outcome": "completed", "note": "", "carryForward": True},
        {"commitmentId": second, "outcome": "partial", "note": "Filters half done", "carryForward": True},
        {
            "commitmentId": third,
            "outcome": "not_completed",
            "note": "Copy still pending",
            "carryForward": True,
        },
    ]
    missing = reflection(complete_reviews[:2])
    assert missing.status_code == 422
    assert missing.json()["error"].startswith("Choose an outcome for every commitment")
    no_note = reflection([{**complete_reviews[0]}, {**complete_reviews[1], "note": " "}, complete_reviews[2]])
    assert no_note.status_code == 422

    draft = reflection(complete_reviews, submit=False)
    assert draft.json() == {"ok": True, "message": "Reflection saved as a draft."}
    snapshot = bootstrap(client)
    review = snapshot["reviews"][0]
    assert review["status"] == "draft" and review["planId"] == plan_id
    assert review["accomplished"] == "Shipped the header."
    assert review["commitmentReviews"][0]["carryForward"] is False  # completed work never carries forward
    assert "submittedAt" not in review
    # A draft does not change commitments, carry work or award XP.
    assert all(item["completed"] is False for item in snapshot["commitments"])
    assert "reviewOutcome" not in snapshot["commitments"][0]
    assert len(snapshot["commitments"]) == 3 and snapshot["xpTransactions"] == []

    incomplete_answers = reflection(complete_reviews, submit=True, improve=" ")
    assert incomplete_answers.status_code == 422
    assert incomplete_answers.json()["error"] == "Answer all three questions before submitting."

    submitted = reflection(complete_reviews, submit=True)
    assert submitted.status_code == 200, submitted.text
    body = submitted.json()
    assert body["xp"] == 25
    assert body["message"] == "Reflection submitted. +25 XP"
    snapshot = bootstrap(client)
    review = snapshot["reviews"][0]
    assert review["status"] == "submitted" and review["submittedAt"].endswith("Z")
    commitments = {item["id"]: item for item in snapshot["commitments"]}
    assert commitments[first]["completed"] is True and commitments[first]["reviewOutcome"] == "completed"
    assert "outcomeNote" not in commitments[first]
    assert commitments[second]["completed"] is False
    assert commitments[second]["reviewOutcome"] == "partial"
    assert commitments[second]["outcomeNote"] == "Filters half done"
    assert commitments[third]["reviewOutcome"] == "not_completed"

    carried = [item for item in snapshot["commitments"] if item.get("carriedFromId")]
    assert len(carried) == 2
    by_source = {item["carriedFromId"]: item for item in carried}
    # Next week runs Jan 11-17. Jan 9 + 7 = Jan 16 (inside); Jan 1 + 7 = Jan 8 (before) clamps to Jan 11.
    assert by_source[second]["scheduledDate"] == "2027-01-16"
    assert by_source[third]["scheduledDate"] == "2027-01-11"
    next_plan = next(p for p in snapshot["plans"] if p["weekStart"] == "2027-01-11")
    assert {item["planId"] for item in carried} == {next_plan["id"]}
    assert next_plan["status"] == "draft"
    assert by_source[second]["title"] == "Filters" and by_source[second]["completed"] is False

    streak = next(s for s in snapshot["streaks"] if s["userId"] == str(ctx.dev.id))
    assert streak["reviewCount"] == 1 and streak["bestReview"] == 1
    assert streak["lastReviewWeekStart"] == "2027-01-04"
    assert xp_rules(snapshot, str(ctx.dev.id)) == {"weekly_review": 25}
    assert snapshot["activity"][0]["text"] == "submitted the Week 1 reflection"
    assert snapshot["activity"][0]["href"] == "/insights"

    for reviewer in (ctx.sup, ctx.lead):
        sign_in(reviewer)
        note = next(n for n in bootstrap(client)["notifications"] if n["kind"] == "review")
        assert note["title"] == f"{ctx.dev.display_name} submitted a Week 1 reflection"
        assert note["body"] == "1 of 3 commitments completed. The context is in Team Insights."
        assert note["href"] == "/insights"

    sign_in(ctx.dev)
    already = reflection(complete_reviews, submit=True)
    assert already.status_code == 409
    assert already.json()["error"] == "This reflection is already submitted."


def test_sprint_intent_upsert(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    sign_in(ctx.dev)
    payload = {
        "summary": "Own the board experience.",
        "milestones": [
            {"title": "  ", "weekStart": "2027-01-04", "done": False},
            {"title": " Board renders ", "weekStart": "2027-01-04", "done": False},
        ],
    }
    saved = client.put(f"/api/sprints/{ctx.sprint_id}/intent", json=payload)
    assert saved.json() == {"ok": True, "message": "Sprint intention saved."}
    snapshot = bootstrap(client)
    intent = snapshot["sprintIntents"][0]
    assert intent["summary"] == "Own the board experience."
    assert len(intent["milestones"]) == 1
    milestone = intent["milestones"][0]
    assert milestone["title"] == "Board renders" and milestone["weekStart"] == "2027-01-04"
    assert milestone["done"] is False and milestone["id"].startswith("ms_")

    updated = client.put(
        f"/api/sprints/{ctx.sprint_id}/intent",
        json={
            "summary": "Own the board and planning experience.",
            "milestones": [
                {"id": milestone["id"], "title": "Board renders", "weekStart": "2027-01-04", "done": True},
                {"title": "Planning opens", "weekStart": "2027-01-11", "done": False},
            ],
        },
    )
    assert updated.status_code == 200
    snapshot = bootstrap(client)
    assert len(snapshot["sprintIntents"]) == 1
    intent = snapshot["sprintIntents"][0]
    assert intent["summary"] == "Own the board and planning experience."
    assert len(intent["milestones"]) == 2
    assert intent["milestones"][0]["id"] == milestone["id"] and intent["milestones"][0]["done"] is True
    assert intent["updatedAt"].endswith("Z")

    sign_in(ctx.sup)
    denied = client.put(f"/api/sprints/{ctx.sprint_id}/intent", json={"summary": "No", "milestones": []})
    assert denied.status_code == 403
    assert denied.json()["error"] == "Sprint intentions belong to developers in an active sprint."
    assert (
        client.put("/api/sprints/missing/intent", json={"summary": "", "milestones": []}).status_code == 404
    )


def test_retrospective_start(client, make_user, sign_in):
    ctx = setup_planning(client, make_user, sign_in, start=date(2027, 1, 4))
    payload = {
        "summary": "What did we learn?",
        "whatWorked": ["Short sprints", "  ", "Demo Friday"],
        "whatDidnt": ["Vague tasks"],
        "experiments": [
            {"title": "  ", "ownerId": str(ctx.dev.id)},
            {"title": "Pair on blockers", "ownerId": str(ctx.dev.id)},
        ],
    }
    sign_in(ctx.sup)
    assert client.post(f"/api/sprints/{ctx.sprint_id}/retrospectives", json=payload).status_code == 403

    sign_in(ctx.lead)
    response = client.post(f"/api/sprints/{ctx.sprint_id}/retrospectives", json=payload)
    assert response.status_code == 200, response.text
    assert response.json()["message"] == (
        "Retrospective opened. Capture the team's themes from your retro conversation."
    )
    snapshot = bootstrap(client)
    retro = snapshot["retrospectives"][0]
    assert retro["id"] == response.json()["id"]
    assert retro["sprintId"] == ctx.sprint_id
    assert retro["status"] == "collecting" and retro["participation"] == 0
    assert retro["summary"] == "What did we learn?"
    assert retro["whatWorked"] == ["Short sprints", "Demo Friday"]
    assert retro["whatDidnt"] == ["Vague tasks"]
    assert len(retro["experiments"]) == 1
    experiment = retro["experiments"][0]
    assert experiment["title"] == "Pair on blockers" and experiment["ownerId"] == str(ctx.dev.id)
    assert experiment["status"] == "trying" and experiment["id"].startswith("exp_")
    assert "publishedAt" not in retro
    assert snapshot["activity"][0]["kind"] == "retro"
    assert snapshot["activity"][0]["text"] == "started a retrospective for S01"
    assert snapshot["activity"][0]["href"] == "/insights"
    assert client.post("/api/sprints/missing/retrospectives", json=payload).status_code == 404
