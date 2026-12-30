from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.models import EmailLog, TeamMember, User
from app.models.enums import Role, TeamRole
from tests.conftest import bootstrap


def _create_team(client, name="Alpha Product Team", description="Builds the core product."):
    response = client.post("/api/teams", json={"name": name, "description": description})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_create_team_requires_lead(client, make_user, sign_in):
    developer = make_user(name="Dev", role=Role.developer)
    supervisor = make_user(name="Sup", role=Role.supervisor)

    sign_in(developer)
    response = client.post("/api/teams", json={"name": "Alpha", "description": ""})
    assert response.status_code == 403
    assert response.json()["error"] == "Only a lead developer can create a team."

    sign_in(supervisor)
    assert client.post("/api/teams", json={"name": "Alpha", "description": ""}).status_code == 403


def test_create_team_sets_lead_member_streak_and_activity(client, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    sign_in(lead)
    response = client.post(
        "/api/teams", json={"name": " Alpha Product Team ", "description": " Core delivery "}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert "Alpha Product Team" in body["message"]
    team_id = body["id"]

    snapshot = bootstrap(client)
    assert snapshot["currentUserId"] == str(lead.id)
    assert snapshot["activeTeamId"] == team_id
    assert snapshot["teams"] == [
        {"id": team_id, "name": "Alpha Product Team", "description": "Core delivery"}
    ]
    assert len(snapshot["teamMembers"]) == 1
    member = snapshot["teamMembers"][0]
    assert member["teamId"] == team_id and member["userId"] == str(lead.id)
    assert member["teamRole"] == "lead"
    assert snapshot["streaks"] == [
        {
            "teamId": team_id,
            "userId": str(lead.id),
            "planningCount": 0,
            "reviewCount": 0,
            "bestPlanning": 0,
            "bestReview": 0,
        }
    ]
    assert snapshot["activity"][0]["text"] == "created the team Alpha Product Team"
    assert snapshot["activity"][0]["teamId"] == team_id
    assert snapshot["activity"][0]["kind"] == "people"
    # A new workspace has no other demo content.
    assert snapshot["sprints"] == []
    assert snapshot["tasks"] == []
    assert snapshot["notifications"] == []
    assert len(snapshot["achievements"]) == 6
    assert len(snapshot["teamAchievements"]) == 5
    assert len(snapshot["settings"]["xpRules"]) == 7
    assert len(snapshot["settings"]["notificationRules"]) == 5


def test_team_name_validation_and_uniqueness(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    sign_in(lead)
    assert client.post("/api/teams", json={"name": "A", "description": ""}).status_code == 422
    assert client.post("/api/teams", json={"name": "  ", "description": ""}).status_code == 422

    _create_team(client, name="Alpha")
    duplicate = client.post("/api/teams", json={"name": "alpha", "description": ""})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"] == "A team with that name already exists."


def test_update_team(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    sign_in(lead)
    team_id = _create_team(client, name="Alpha")
    other_id = _create_team(client, name="Beta")

    response = client.patch(f"/api/teams/{team_id}", json={"name": "Alpha Two", "description": "New"})
    assert response.json() == {"ok": True, "message": "Team profile saved."}
    snapshot = bootstrap(client)
    names = {team["id"]: team for team in snapshot["teams"]}
    assert names[team_id]["name"] == "Alpha Two"
    assert names[other_id]["name"] == "Beta"

    clash = client.patch(f"/api/teams/{other_id}", json={"name": "alpha two", "description": ""})
    assert clash.status_code == 409
    assert client.patch("/api/teams/not-a-uuid", json={"name": "X", "description": ""}).status_code == 404
    assert client.patch(f"/api/teams/{team_id}", json={"name": " ", "description": ""}).status_code == 422


def test_invite_member_creates_placeholder_and_logs_email(client, db: DbSession, make_user, sign_in):
    lead = make_user(name="Lead Developer", role=Role.lead)
    sign_in(lead)
    team_id = _create_team(client)

    response = client.post(
        f"/api/teams/{team_id}/members",
        json={
            "name": "Sara Supervisor",
            "email": "SARA@example.com",
            "title": "Programme Director",
            "role": "supervisor",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["ok"] is True
    assert body["message"] == "Sara Supervisor added as Supervisor."

    snapshot = bootstrap(client)
    invited = next(user for user in snapshot["users"] if user["email"] == "sara@example.com")
    assert invited["id"] == body["id"]
    assert invited["role"] == "supervisor"
    assert invited["title"] == "Programme Director"
    assert invited["notificationPrefs"] == {"inApp": True, "emailDigest": False}
    joined = next(m for m in snapshot["teamMembers"] if m["userId"] == invited["id"])
    assert joined["teamRole"] == "member"

    # The invitee has a placeholder account (no IdP subject yet) and a welcome notification.
    placeholder = db.get(User, __import__("uuid").UUID(invited["id"]))
    assert placeholder is not None and placeholder.zitadel_sub is None
    sign_in(placeholder)
    invitee_snapshot = bootstrap(client)
    note = invitee_snapshot["notifications"][-1]
    assert note["userId"] == invited["id"]
    assert note["kind"] == "system"
    assert note["title"] == "Welcome to ERGON"
    assert note["body"].endswith("added you to Alpha Product Team as a Supervisor.")
    sign_in(lead)
    assert bootstrap(client)["notifications"] == []

    # With no Resend key, the email is rendered and logged, never sent.
    log = db.scalar(select(EmailLog).where(EmailLog.kind == "invite"))
    assert log is not None
    assert log.to_email == "sara@example.com"
    assert log.status == "logged"
    assert log.subject == "You're invited to Alpha Product Team on ERGON"


def test_invite_sends_email_when_configured(client, db: DbSession, make_user, sign_in, sent_emails):
    lead = make_user(name="Lead Developer", role=Role.lead)
    sign_in(lead)
    team_id = _create_team(client)
    response = client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "Dev One", "email": "dev1@example.com", "title": "Developer", "role": "developer"},
    )
    assert response.status_code == 200
    assert len(sent_emails) == 1
    sent = sent_emails[0]
    assert sent["to"] == "dev1@example.com"
    assert "invited to Alpha Product Team" in sent["subject"]
    assert "Continue with Elysiaa SSO" in sent["html"]
    log = db.scalar(select(EmailLog).where(EmailLog.kind == "invite"))
    assert log is not None and log.status == "sent" and log.provider_id == "fake-1"


def test_invite_validation_duplicates_and_permissions(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = _create_team(client)

    bad_email = client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "Sara", "email": "not-an-email", "role": "developer"},
    )
    assert bad_email.status_code == 422
    assert bad_email.json()["error"] == "Enter a valid email address."
    short_name = client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "S", "email": "s@example.com", "role": "developer"},
    )
    assert short_name.status_code == 422

    first = {"name": "Dev One", "email": "dev1@example.com", "role": "developer"}
    assert client.post(f"/api/teams/{team_id}/members", json=first).status_code == 200
    again = client.post(f"/api/teams/{team_id}/members", json=first)
    assert again.status_code == 409
    assert again.json()["error"] == "That person is already on this team."

    sign_in(dev)
    denied = client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "Sara", "email": "s@example.com", "role": "developer"},
    )
    assert denied.status_code == 403


def test_inviting_existing_member_keeps_their_role(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    existing = make_user(name="Existing Developer", email="dev@example.com", role=Role.developer)
    sign_in(lead)
    first = _create_team(client, name="Team One")
    second = _create_team(client, name="Team Two")
    assert (
        client.post(
            f"/api/teams/{first}/members",
            json={"name": "Whatever", "email": "dev@example.com", "role": "developer"},
        ).status_code
        == 200
    )
    response = client.post(
        f"/api/teams/{second}/members",
        json={"name": "Ignored Name", "email": "dev@example.com", "role": "supervisor"},
    )
    assert response.status_code == 200
    assert response.json()["id"] == str(existing.id)
    assert "existing Developer role" in response.json()["message"]
    snapshot = bootstrap(client)
    assert len([user for user in snapshot["users"] if user["email"] == "dev@example.com"]) == 1
    user = next(user for user in snapshot["users"] if user["id"] == str(existing.id))
    assert user["role"] == "developer"
    memberships = [m for m in snapshot["teamMembers"] if m["userId"] == str(existing.id)]
    assert {m["teamId"] for m in memberships} == {first, second}
    assert all(m["teamRole"] == "member" for m in memberships)


def test_change_member_role(client, db: DbSession, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = _create_team(client)
    client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "Dev", "email": dev.email, "role": "developer"},
    )

    response = client.patch(f"/api/users/{dev.id}/role", json={"role": "supervisor", "teamId": team_id})
    assert response.status_code == 200
    assert response.json()["message"] == f"{dev.display_name} is now a Supervisor."
    db.refresh(dev)
    assert dev.role == Role.supervisor
    # Changing to a non-lead role leaves the team membership as a plain member.
    membership = db.scalar(
        select(TeamMember).where(
            TeamMember.team_id == __import__("uuid").UUID(team_id), TeamMember.user_id == dev.id
        )
    )
    assert membership is not None and membership.team_role == TeamRole.member

    noop = client.patch(f"/api/users/{dev.id}/role", json={"role": "supervisor", "teamId": team_id})
    assert noop.status_code == 200 and noop.json() == {"ok": True}

    # Promoting to lead makes them team lead of the chosen team.
    promoted = client.patch(f"/api/users/{dev.id}/role", json={"role": "lead", "teamId": team_id})
    assert promoted.status_code == 200
    db.refresh(membership)
    assert dev.role == Role.lead and membership.team_role == TeamRole.lead

    # Nobody changes their own role.
    mine = client.patch(f"/api/users/{lead.id}/role", json={"role": "developer", "teamId": team_id})
    assert mine.status_code == 403
    assert mine.json()["error"] == "You cannot change your own role. Ask another lead developer to do it."
    assert client.patch("/api/users/not-a-uuid/role", json={"role": "developer"}).status_code == 404


def test_role_change_notifies_member(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = _create_team(client)
    client.post(
        f"/api/teams/{team_id}/members",
        json={"name": "Dev", "email": dev.email, "role": "developer"},
    )
    client.patch(f"/api/users/{dev.id}/role", json={"role": "supervisor", "teamId": team_id})
    sign_in(dev)
    snapshot = bootstrap(client)
    note = snapshot["notifications"][-1]
    assert note["userId"] == str(dev.id)
    assert note["title"] == "Your ERGON role is now Supervisor"
    assert snapshot["activity"][0]["text"].endswith("role to Supervisor")


def test_developer_sees_only_their_teams_and_foreign_teams_are_404(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev_a = make_user(name="Dev A", role=Role.developer)
    other = make_user(name="Other Dev", role=Role.developer)
    sign_in(lead)
    team_a = _create_team(client, name="Team A")
    team_b = _create_team(client, name="Team B")
    client.post(
        f"/api/teams/{team_a}/members", json={"name": "Dev A", "email": dev_a.email, "role": "developer"}
    )
    client.post(
        f"/api/teams/{team_b}/members", json={"name": "Other", "email": other.email, "role": "developer"}
    )
    client.patch(f"/api/users/{other.id}/role", json={"role": "lead", "teamId": team_b})
    client.patch(f"/api/users/{dev_a.id}/role", json={"role": "developer", "teamId": team_a})

    sign_in(dev_a)
    snapshot = bootstrap(client)
    assert [team["id"] for team in snapshot["teams"]] == [team_a]
    assert snapshot["activeTeamId"] == team_a
    assert {member["teamId"] for member in snapshot["teamMembers"]} == {team_a}
    # Users are limited to teammates of accessible teams (plus the actor).
    assert {user["id"] for user in snapshot["users"]} == {str(lead.id), str(dev_a.id)}

    # A team they do not belong to behaves as if it did not exist.
    denied = client.post(
        "/api/tasks", json={"title": "Sneaky", "teamId": team_b, "status": "todo", "priority": "low"}
    )
    assert denied.status_code == 404
    assert denied.json()["error"] == "That team is not available."
