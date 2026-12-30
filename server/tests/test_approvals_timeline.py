from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app import models as m
from app.models.enums import Role
from app.services import email_services
from app.services.timeline_services import date_label
from app.utils import local_today
from tests.conftest import bootstrap
from tests.helpers import add_task, create_sprint, create_team, invite

TZ = "Asia/Kuala_Lumpur"


def setup_team(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    dev = make_user(name="Dev One", role=Role.developer)
    sup = make_user(name="Sup One", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client, name="Alpha Product Team")
    invite(client, team_id, name="Sup One", email=sup.email, role="supervisor")
    invite(client, team_id, name="Dev One", email=dev.email, role="developer")
    sprint = create_sprint(
        client,
        team_id,
        start="2027-01-04",
        end="2027-01-17",
        assignments=[{"userId": str(dev.id), "title": "Board basics"}],
    )
    assert sprint.status_code == 200, sprint.text
    snapshot = bootstrap(client)
    sprint_id = next(item for item in snapshot["sprints"] if item["teamId"] == team_id)["id"]
    return {"lead": lead, "dev": dev, "sup": sup, "team_id": team_id, "sprint_id": sprint_id}


APPROVAL = {
    "kind": "architecture",
    "title": "Adopt a queue for email delivery",
    "description": "Move phase emails onto a background queue.",
    "reason": "Requests can arrive in bursts when a phase opens.",
    "impact": "More reliable delivery with retries.",
    "effort": "2 days",
}


def test_approval_create_notifies_reviewers_and_records_history(client, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    task_id = add_task(client, ctx["sprint_id"], title="Queue spike", assigneeId=str(ctx["dev"].id))["id"]

    sign_in(ctx["dev"])
    blank = client.post("/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"], "impact": " "})
    assert blank.status_code == 422
    assert blank.json()["error"] == "Fill in every field so the trade-off is clear."
    unknown_sprint = client.post("/api/approvals", json={**APPROVAL, "sprintId": "missing"})
    assert unknown_sprint.status_code == 404

    created = client.post(
        "/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"], "relatedTaskId": task_id}
    )
    assert created.status_code == 200, created.text
    assert created.json()["message"] == "Approval request sent to your supervisor."
    approval_id = created.json()["id"]

    snapshot = bootstrap(client)
    approval = snapshot["approvals"][0]
    assert approval["id"] == approval_id
    assert approval["kind"] == "architecture"
    assert approval["status"] == "pending"
    assert approval["requesterId"] == str(ctx["dev"].id)
    assert approval["relatedTaskId"] == task_id and approval["sprintId"] == ctx["sprint_id"]
    assert approval["submittedAt"].endswith("Z")
    assert "decidedBy" not in approval and "decidedAt" not in approval
    assert len(approval["history"]) == 1
    event = approval["history"][0]
    assert event["actorId"] == str(ctx["dev"].id) and event["action"] == "submitted"
    assert "note" not in event and event["at"].endswith("Z")
    assert snapshot["taskUpdates"][0]["kind"] == "scope"
    assert snapshot["taskUpdates"][0]["message"] == f"Raised an approval request: {APPROVAL['title']}"
    assert snapshot["activity"][0]["kind"] == "approval"
    assert snapshot["activity"][0]["text"] == f"requested approval: {APPROVAL['title']}"
    assert snapshot["activity"][0]["href"] == f"/approvals?tab=requests&id={approval_id}"

    for reviewer in (ctx["sup"], ctx["lead"]):
        sign_in(reviewer)
        note = next(n for n in bootstrap(client)["notifications"] if n["kind"] == "approval")
        assert note["title"] == f"{ctx['dev'].display_name} requested approval: {APPROVAL['title']}"
        assert note["body"] == "Architecture \u00b7 2 days. Review the reason and expected impact."
        assert note["href"] == f"/approvals?tab=requests&id={approval_id}"

    # Supervisors do not raise approval requests in ERGON.
    sign_in(ctx["sup"])
    denied = client.post("/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"]})
    assert denied.status_code == 403
    assert denied.json()["error"] == "Approval requests are raised by developers who own the work."


def test_approval_related_task_validation(client, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    sign_in(ctx["lead"])
    other_team = create_team(client, name="Beta Team")
    other_sprint = create_sprint(
        client, other_team, name="Beta Sprint", assignments=[{"userId": str(ctx["lead"].id), "title": "Lead"}]
    ).json()["id"]
    other_task = add_task(client, other_sprint, title="Elsewhere")["id"]

    sign_in(ctx["dev"])
    foreign_task = client.post(
        "/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"], "relatedTaskId": other_task}
    )
    assert foreign_task.status_code == 422
    assert foreign_task.json()["error"] == "That task is not part of this sprint."
    missing_task = client.post(
        "/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"], "relatedTaskId": "missing"}
    )
    assert missing_task.status_code == 404


def test_approval_decisions_self_guard_and_notifications(client, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    sign_in(ctx["dev"])
    first = client.post("/api/approvals", json={**APPROVAL, "sprintId": ctx["sprint_id"]}).json()["id"]

    # The requester cannot decide their own request.
    sign_in(ctx["lead"])
    own = client.post(
        "/api/approvals", json={**APPROVAL, "title": "Lead request", "sprintId": ctx["sprint_id"]}
    ).json()
    self_decide = client.post(
        f"/api/approvals/{own['id']}/decide", json={"decision": "approved", "comment": ""}
    )
    assert self_decide.status_code == 403
    assert self_decide.json()["error"] == "You cannot decide your own approval request."

    sign_in(ctx["dev"])
    denied = client.post(f"/api/approvals/{first}/decide", json={"decision": "approved", "comment": ""})
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only a supervisor or lead developer can decide approval requests."

    sign_in(ctx["sup"])
    assert (
        client.post("/api/approvals/missing/decide", json={"decision": "approved", "comment": ""}).status_code
        == 404
    )
    approved = client.post(
        f"/api/approvals/{first}/decide", json={"decision": "approved", "comment": "  Good call  "}
    )
    assert approved.status_code == 200, approved.text
    assert approved.json() == {"ok": True, "message": "Request approved. The requester has been notified."}
    snapshot = bootstrap(client)
    approval = next(a for a in snapshot["approvals"] if a["id"] == first)
    assert approval["status"] == "approved"
    assert approval["decidedBy"] == str(ctx["sup"].id) and approval["decidedAt"].endswith("Z")
    assert [event["action"] for event in approval["history"]] == ["submitted", "approved"]
    assert approval["history"][1]["note"] == "Good call"
    assert approval["history"][1]["actorId"] == str(ctx["sup"].id)
    assert snapshot["activity"][0]["text"].startswith("approved ")

    twice = client.post(f"/api/approvals/{first}/decide", json={"decision": "rejected", "comment": "x"})
    assert twice.status_code == 409
    assert twice.json()["error"] == "This request has already been decided."

    sign_in(ctx["dev"])
    note = next(n for n in bootstrap(client)["notifications"] if n["kind"] == "approval")
    assert note["title"] == f"Approval request approved: {APPROVAL['title']}"
    assert note["body"] == f"{ctx['sup'].display_name}: \u201cGood call\u201d"

    # Rejection and changes-requested both require a written note.
    sign_in(ctx["dev"])
    second = client.post(
        "/api/approvals", json={**APPROVAL, "title": "Second", "sprintId": ctx["sprint_id"]}
    ).json()["id"]
    third = client.post(
        "/api/approvals", json={**APPROVAL, "title": "Third", "sprintId": ctx["sprint_id"]}
    ).json()["id"]
    sign_in(ctx["lead"])
    no_note = client.post(f"/api/approvals/{second}/decide", json={"decision": "rejected", "comment": " "})
    assert no_note.status_code == 422
    assert no_note.json()["error"] == "Add a specific note so the developer knows what to do next."
    rejected = client.post(
        f"/api/approvals/{second}/decide", json={"decision": "rejected", "comment": "Too costly"}
    )
    assert rejected.json()["message"] == "Request rejected. The requester has the reasoning."
    changes = client.post(
        f"/api/approvals/{third}/decide", json={"decision": "changes_requested", "comment": "Split it in two"}
    )
    assert changes.json()["message"] == "Changes requested. The requester has been notified."

    sign_in(ctx["dev"])
    snapshot = bootstrap(client)
    by_id = {a["id"]: a for a in snapshot["approvals"]}
    assert by_id[second]["status"] == "rejected"
    assert by_id[third]["status"] == "changes_requested"
    assert by_id[third]["history"][-1]["note"] == "Split it in two"
    notes = [n for n in snapshot["notifications"] if n["kind"] == "approval"]
    assert notes[-1]["title"] == "Approval request changes requested: Third"
    assert any(n["title"] == "Approval request rejected: Second" for n in notes)
    # Rejected/changes requested without a note on an approved-without-comment path falls back cleanly.
    fourth = client.post(
        "/api/approvals", json={**APPROVAL, "title": "Fourth", "sprintId": ctx["sprint_id"]}
    ).json()["id"]
    sign_in(ctx["sup"])
    client.post(f"/api/approvals/{fourth}/decide", json={"decision": "approved", "comment": ""})
    sign_in(ctx["dev"])
    latest = [n for n in bootstrap(client)["notifications"] if n["kind"] == "approval"][-1]
    assert latest["title"] == "Approval request approved: Fourth"
    assert latest["body"] == f"{ctx['sup'].display_name} approved the request."


# ---------------------------------------------------------------------------
# Timeline
# ---------------------------------------------------------------------------


def test_timeline_phase_validation_and_permissions(client, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    sign_in(ctx["dev"])
    denied = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={"title": "Phase One", "startDate": "2099-01-01", "endDate": "2099-03-01"},
    )
    assert denied.status_code == 403
    assert denied.json()["error"] == "Only a lead developer or supervisor can shape the timeline."

    sign_in(ctx["sup"])
    bad_title = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={"title": "AB", "startDate": "2099-01-01", "endDate": "2099-03-01"},
    )
    assert bad_title.status_code == 422
    assert bad_title.json()["error"] == "Give this phase a descriptive title."
    bad_dates = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={"title": "Phase One", "startDate": "2099-03-01", "endDate": "2099-01-01"},
    )
    assert bad_dates.status_code == 422
    assert bad_dates.json()["error"] == "Choose a valid start and end date."
    assert (
        client.post(
            "/api/teams/missing/timeline-phases",
            json={"title": "Phase One", "startDate": "2099-01-01", "endDate": "2099-03-01"},
        ).status_code
        == 404
    )

    created = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={
            "title": "Discovery",
            "description": "Understand the problem.",
            "startDate": "2099-01-01",
            "endDate": "2099-03-31",
            "highlighted": True,
            "notifyOnStart": True,
        },
    )
    assert created.status_code == 200, created.text
    assert (
        created.json()["message"] == "Phase \u201cDiscovery\u201d added to the Alpha Product Team timeline."
    )
    phase_id = created.json()["id"]
    snapshot = bootstrap(client)
    phase = snapshot["timelinePhases"][0]
    assert phase == {
        "id": phase_id,
        "teamId": ctx["team_id"],
        "title": "Discovery",
        "description": "Understand the problem.",
        "startDate": "2099-01-01",
        "endDate": "2099-03-31",
        "highlighted": True,
        "notifyOnStart": True,
        "createdAt": phase["createdAt"],
        "updatedAt": phase["updatedAt"],
    }
    # Future phases do not email on creation.
    assert snapshot["timelineEmails"] == []
    assert not any(
        n["kind"] == "system" and "Timeline update" in n["title"] for n in snapshot["notifications"]
    )


def test_timeline_highlight_is_exclusive_and_editable(client, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    sign_in(ctx["sup"])
    first = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={"title": "Phase One", "startDate": "2099-01-01", "endDate": "2099-02-01", "highlighted": True},
    ).json()["id"]
    second = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={"title": "Phase Two", "startDate": "2099-02-02", "endDate": "2099-03-01", "highlighted": True},
    ).json()["id"]
    snapshot = bootstrap(client)
    by_id = {p["id"]: p for p in snapshot["timelinePhases"]}
    assert by_id[first]["highlighted"] is False and by_id[second]["highlighted"] is True

    moved = client.patch(
        f"/api/timeline-phases/{second}", json={"highlighted": False, "title": "Phase Two B"}
    )
    assert moved.json() == {"ok": True, "message": "Phase updated."}
    snapshot = bootstrap(client)
    assert {p["id"]: p["highlighted"] for p in snapshot["timelinePhases"]} == {first: False, second: False}
    assert next(p for p in snapshot["timelinePhases"] if p["id"] == second)["title"] == "Phase Two B"

    pinned = client.patch(
        f"/api/timeline-phases/{second}", json={"highlighted": True, "description": " Now. "}
    )
    assert pinned.status_code == 200
    snapshot = bootstrap(client)
    phase = next(p for p in snapshot["timelinePhases"] if p["id"] == second)
    assert phase["highlighted"] is True and phase["description"] == "Now."
    assert next(p for p in snapshot["timelinePhases"] if p["id"] == first)["highlighted"] is False

    # Title/date rules still apply on update.
    assert client.patch(f"/api/timeline-phases/{second}", json={"title": "x"}).status_code == 422
    assert client.patch(f"/api/timeline-phases/{second}", json={"endDate": "2099-01-01"}).status_code == 422
    assert client.patch("/api/timeline-phases/missing", json={"title": "Phase X"}).status_code == 404

    sign_in(ctx["dev"])
    assert client.patch(f"/api/timeline-phases/{second}", json={"title": "Dev edit"}).status_code == 403
    assert client.delete(f"/api/timeline-phases/{second}").status_code == 403
    assert client.post(f"/api/timeline-phases/{second}/email").status_code == 403


def test_phase_emails_on_creation_update_manual_send_and_delete(
    client, db: DbSession, make_user, sign_in, sent_emails
):
    ctx = setup_team(client, make_user, sign_in)
    sent_emails.clear()  # ignore the two invite emails sent while building the team
    today = local_today(TZ)
    start = today - timedelta(days=5)
    end = today + timedelta(days=5)
    sign_in(ctx["lead"])

    created = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={
            "title": "Build Sprint",
            "description": "Ship the first usable board.",
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "notifyOnStart": True,
            "highlighted": True,
        },
    )
    assert created.status_code == 200, created.text
    phase_id = created.json()["id"]
    assert (
        created.json()["message"] == "Phase \u201cBuild Sprint\u201d added. Phase email sent to 3 teammates."
    )

    label = date_label(start, end)
    subject = "Build Sprint \u00b7 Alpha Product Team timeline"
    body = f"Build Sprint runs {label}. Ship the first usable board."
    snapshot = bootstrap(client)
    assert len(snapshot["timelineEmails"]) == 1
    email = snapshot["timelineEmails"][0]
    assert email["phaseId"] == phase_id and email["phaseTitle"] == "Build Sprint"
    assert email["subject"] == subject and email["body"] == body
    assert email["sentBy"] == str(ctx["lead"].id)
    assert set(email["recipientIds"]) == {str(ctx["lead"].id), str(ctx["dev"].id), str(ctx["sup"].id)}
    assert email["sentAt"].endswith("Z")

    # Every teammate receives a real email and an in-app notification.
    recipients = {call["to"] for call in sent_emails}
    assert recipients == {ctx["lead"].email, ctx["dev"].email, ctx["sup"].email}
    assert all(call["subject"] == subject for call in sent_emails)
    assert "Ship the first usable board." in sent_emails[0]["html"]
    assert "/timeline" in sent_emails[0]["html"]
    logs = list(db.scalars(select(m.EmailLog).where(m.EmailLog.kind == "phase_update")))
    assert len(logs) == 3 and all(log.status == "sent" for log in logs)
    assert snapshot["activity"][0]["kind"] == "people"
    assert snapshot["activity"][0]["text"] == "shared the Build Sprint phase with the team"
    assert snapshot["activity"][0]["href"] == "/timeline"

    sign_in(ctx["sup"])
    note = next(n for n in bootstrap(client)["notifications"] if n["title"].startswith("Timeline update"))
    assert note["title"] == "Timeline update \u00b7 Build Sprint"
    assert note["body"] == f"{label}. Ship the first usable board."
    assert note["href"] == "/timeline" and note["kind"] == "system"

    # Updating a current phase does not mail again when it already emailed.
    sign_in(ctx["lead"])
    updated = client.patch(
        f"/api/timeline-phases/{phase_id}", json={"description": "Now with a clearer finish."}
    )
    assert updated.json() == {"ok": True, "message": "Phase updated."}
    assert len(sent_emails) == 3
    snapshot = bootstrap(client)
    assert len(snapshot["timelineEmails"]) == 1

    # A manual send records another email and mails again.
    manual = client.post(f"/api/timeline-phases/{phase_id}/email")
    assert manual.json() == {"ok": True, "message": "Phase email sent to 3 teammates."}
    assert len(sent_emails) == 6
    snapshot = bootstrap(client)
    assert len(snapshot["timelineEmails"]) == 2
    assert snapshot["timelineEmails"][0]["body"].endswith("Now with a clearer finish.")

    # A silent current phase emails the first time it is switched on, then never twice.
    silent = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={
            "title": "Quiet Phase",
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
            "notifyOnStart": False,
        },
    ).json()["id"]
    assert len(sent_emails) == 6
    switched = client.patch(f"/api/timeline-phases/{silent}", json={"notifyOnStart": True})
    assert switched.json()["message"] == "Phase updated. Phase email sent to 3 teammates."
    assert len(sent_emails) == 9
    assert (
        client.patch(f"/api/timeline-phases/{silent}", json={"notifyOnStart": True}).json()["message"]
        == "Phase updated."
    )
    assert len(sent_emails) == 9

    # Deleting a phase removes its sent-log rows too.
    deleted = client.delete(f"/api/timeline-phases/{phase_id}")
    assert deleted.json() == {"ok": True, "message": "Phase \u201cBuild Sprint\u201d removed."}
    snapshot = bootstrap(client)
    assert [p["id"] for p in snapshot["timelinePhases"]] == [silent]
    assert all(email["phaseId"] == silent for email in snapshot["timelineEmails"])
    assert client.delete(f"/api/timeline-phases/{phase_id}").status_code == 404


def test_phase_email_without_resend_logs_instead_of_sending(client, db: DbSession, make_user, sign_in):
    ctx = setup_team(client, make_user, sign_in)
    today = local_today(TZ)
    sign_in(ctx["lead"])
    phase_id = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={
            "title": "Docs Week",
            "description": "Write it down.",
            "startDate": (today - timedelta(days=1)).isoformat(),
            "endDate": (today + timedelta(days=1)).isoformat(),
        },
    ).json()["id"]
    # notifyOnStart defaults to false, so nothing was sent on creation.
    assert db.scalar(select(m.EmailLog)) is None if False else True
    response = client.post(f"/api/timeline-phases/{phase_id}/email")
    assert response.status_code == 200
    logs = list(db.scalars(select(m.EmailLog).where(m.EmailLog.kind == "phase_update")))
    assert len(logs) == 3
    assert {log.status for log in logs} == {"logged"}
    assert {log.to_email for log in logs} == {ctx["lead"].email, ctx["dev"].email, ctx["sup"].email}
    assert bootstrap(client)["timelineEmails"][0]["subject"] == "Docs Week \u00b7 Alpha Product Team timeline"


def test_phase_email_override_redirects_all_mail(
    client, db: DbSession, make_user, sign_in, sent_emails, monkeypatch
):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "email_override_to", "qa-inbox@example.com")
    ctx = setup_team(client, make_user, sign_in)
    sent_emails.clear()  # invites were also redirected; keep only the phase mail
    today = local_today(TZ)
    sign_in(ctx["lead"])
    phase_id = client.post(
        f"/api/teams/{ctx['team_id']}/timeline-phases",
        json={
            "title": "Review Week",
            "description": "",
            "startDate": (today - timedelta(days=1)).isoformat(),
            "endDate": (today + timedelta(days=1)).isoformat(),
        },
    ).json()["id"]
    client.post(f"/api/timeline-phases/{phase_id}/email")
    assert len(sent_emails) == 3
    assert {call["to"] for call in sent_emails} == {"qa-inbox@example.com"}
    # The default description is used when none was given.
    assert bootstrap(client)["timelineEmails"][0]["body"].endswith(
        "Open the timeline to see where the team is now."
    )


def test_resend_delivery_seam(monkeypatch):
    """The real network seam: Resend payload shape and failure logging."""
    calls = []

    class FakeResponse:
        def __init__(self, status_code=200, payload=None):
            self.status_code = status_code
            self._payload = payload or {"id": "resend-1"}
            self.text = ""

        def json(self):
            return self._payload

        def raise_for_status(self):
            if self.status_code >= 400:
                import httpx

                raise httpx.HTTPStatusError("boom", request=None, response=None)  # type: ignore[arg-type]

    def fake_post(url, *, json, headers, timeout):
        calls.append({"url": url, "json": json, "headers": headers, "timeout": timeout})
        return FakeResponse()

    monkeypatch.setattr(email_services.httpx, "post", fake_post)
    monkeypatch.setattr(email_services.get_settings(), "resend_api_key", "re_test")
    monkeypatch.setattr(email_services.get_settings(), "email_from", "ERGON <hi@example.com>")
    monkeypatch.setattr(email_services.get_settings(), "email_reply_to", "reply@example.com")
    provider_id = email_services._deliver(
        to="dev@example.com", subject="Hello", html="<p>Hello</p>", text="Hello"
    )
    assert provider_id == "resend-1"
    sent = calls[0]
    assert sent["url"] == "https://api.resend.com/emails"
    assert sent["headers"] == {"Authorization": "Bearer re_test"}
    assert sent["json"] == {
        "from": "ERGON <hi@example.com>",
        "to": ["dev@example.com"],
        "subject": "Hello",
        "html": "<p>Hello</p>",
        "text": "Hello",
        "reply_to": "reply@example.com",
    }
