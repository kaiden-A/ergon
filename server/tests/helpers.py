from tests.conftest import bootstrap

DEFAULT_OBJECTIVES = [
    {"title": "Ship a reliable onboarding flow", "description": "New teammates land in a team within a day."}
]


def create_team(client, name="Alpha Product Team", description="") -> str:
    response = client.post("/api/teams", json={"name": name, "description": description})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def invite(client, team_id: str, *, name: str, email: str, role: str = "developer", title: str = "") -> str:
    response = client.post(
        f"/api/teams/{team_id}/members",
        json={"name": name, "email": email, "role": role, "title": title},
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]


def create_sprint(
    client,
    team_id: str,
    *,
    name: str = "Foundation Sprint",
    description: str = "Set the foundation together.",
    start: str = "2027-01-04",
    end: str = "2027-01-17",
    objectives=None,
    assignments=None,
):
    payload = {
        "name": name,
        "description": description,
        "startDate": start,
        "endDate": end,
        "objectives": DEFAULT_OBJECTIVES if objectives is None else objectives,
        "assignments": assignments or [],
    }
    return client.post(f"/api/teams/{team_id}/sprints", json=payload)


def make_team_with_sprint(
    client,
    *,
    lead_id: str,
    dev_id: str,
    start: str = "2027-01-04",
    end: str = "2027-01-17",
    extra_assignments=None,
) -> dict:
    """Creates a team, invites the given dev, and opens S01 assigned to them."""
    team_id = create_team(client)
    response = create_sprint(
        client,
        team_id,
        start=start,
        end=end,
        assignments=[
            {"userId": dev_id, "title": "Board basics", "summary": "Tasks", "expectations": "Weekly"},
            *(extra_assignments or []),
        ],
    )
    assert response.status_code == 200, response.text
    snapshot = bootstrap(client)
    sprint = next(item for item in snapshot["sprints"] if item["teamId"] == team_id)
    return {"team_id": team_id, "sprint_id": sprint["id"], "sprint": sprint}


def add_task(client, sprint_id: str, **overrides) -> dict:
    payload = {
        "sprintId": sprint_id,
        "title": "First task",
        "description": "",
        "status": "todo",
        "priority": "medium",
        **overrides,
    }
    response = client.post("/api/tasks", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def xp_rules(snapshot: dict, user_id: str) -> dict[str, int]:
    totals: dict[str, int] = {}
    for tx in snapshot["xpTransactions"]:
        if tx["userId"] == user_id:
            totals[tx["ruleId"]] = totals.get(tx["ruleId"], 0) + tx["amount"]
    return totals


def badge_ids(snapshot: dict, user_id: str) -> set[str]:
    return {row["achievementId"] for row in snapshot["userAchievements"] if row["userId"] == user_id}
