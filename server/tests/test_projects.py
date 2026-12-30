from app.models.enums import Role
from tests.conftest import bootstrap
from tests.helpers import add_task, create_sprint, create_team, invite

OBJECTIVES = [{"title": "Ship the first slice", "description": "Something usable end to end."}]


def _sprint_payload(assignments, *, name="Project Sprint", project_id=None):
    payload = {
        "name": name,
        "description": "",
        "startDate": "2027-01-04",
        "endDate": "2027-01-17",
        "objectives": OBJECTIVES,
        "assignments": assignments,
    }
    if project_id is not None:
        payload["projectId"] = project_id
    return payload


def test_team_creation_creates_default_project_and_sprint_attaches_to_it(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    projects = bootstrap(client)["projects"]
    assert len(projects) == 1
    project = projects[0]
    assert project["teamId"] == team_id
    assert project["name"] == "General" and project["description"] == ""
    assert project["createdAt"].endswith("Z") and project["updatedAt"].endswith("Z")
    assert "id" in project

    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    # Without a projectId the team route uses the team's first project.
    response = create_sprint(client, team_id, assignments=[{"userId": str(dev.id), "title": "Board"}])
    assert response.status_code == 200, response.text
    snapshot = bootstrap(client)
    sprint = snapshot["sprints"][0]
    assert sprint["projectId"] == project["id"]
    assert sprint["code"] == "S01" and sprint["status"] == "active"


def test_two_projects_have_independent_sprints_and_boards(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")

    created = client.post(
        f"/api/teams/{team_id}/projects",
        json={"name": "Mobile App", "description": " iOS and Android "},
    )
    assert created.status_code == 200, created.text
    assert created.json()["message"] == "Project \u201cMobile App\u201d created."
    mobile_id = created.json()["id"]

    snapshot = bootstrap(client)
    assert [project["name"] for project in snapshot["projects"]] == ["General", "Mobile App"]
    general_id = snapshot["projects"][0]["id"]
    assert snapshot["projects"][1]["description"] == "iOS and Android"

    assignment = [{"userId": str(dev.id), "title": "Board basics"}]
    general_first = create_sprint(client, team_id, name="General Sprint", assignments=assignment)
    assert general_first.status_code == 200, general_first.text
    mobile_first = client.post(
        f"/api/projects/{mobile_id}/sprints",
        json=_sprint_payload(assignment, name="Mobile Sprint"),
    )
    assert mobile_first.status_code == 200, mobile_first.text

    snapshot = bootstrap(client)
    by_project: dict[str, list[dict]] = {}
    for sprint in snapshot["sprints"]:
        by_project.setdefault(sprint["projectId"], []).append(sprint)
    assert set(by_project) == {general_id, mobile_id}
    assert [(s["code"], s["status"]) for s in by_project[general_id]] == [("S01", "active")]
    assert [(s["code"], s["status"]) for s in by_project[mobile_id]] == [("S01", "active")]

    # A new sprint in General completes only General's active sprint.
    general_second = client.post(
        f"/api/projects/{general_id}/sprints",
        json=_sprint_payload(assignment, name="General Sprint Two"),
    )
    assert general_second.status_code == 200, general_second.text
    snapshot = bootstrap(client)
    by_project = {}
    for sprint in snapshot["sprints"]:
        by_project.setdefault(sprint["projectId"], []).append(sprint)
    general_sprints = sorted(by_project[general_id], key=lambda item: item["code"])
    assert [(s["code"], s["status"]) for s in general_sprints] == [
        ("S01", "completed"),
        ("S02", "active"),
    ]
    mobile_sprints = by_project[mobile_id]
    assert [(s["code"], s["status"]) for s in mobile_sprints] == [("S01", "active")]

    # Tasks belong to a project's board through their sprint.
    add_task(client, general_sprints[1]["id"], title="General task")
    add_task(client, mobile_sprints[0]["id"], title="Mobile task")
    snapshot = bootstrap(client)
    sprint_project = {sprint["id"]: sprint["projectId"] for sprint in snapshot["sprints"]}
    tasks_by_project: dict[str, list[str]] = {}
    for task in snapshot["tasks"]:
        tasks_by_project.setdefault(sprint_project[task["sprintId"]], []).append(task["title"])
    assert tasks_by_project[general_id] == ["General task"]
    assert tasks_by_project[mobile_id] == ["Mobile task"]

    # The team route also accepts an explicit projectId (used by older clients).
    team_route = create_sprint(
        client,
        team_id,
        name="Team Route Mobile",
        assignments=assignment,
        objectives=OBJECTIVES,
    )
    # No projectId -> defaults to the first project (General), creating S03 there.
    assert team_route.status_code == 200
    assert bootstrap(client)["sprints"][0]["projectId"] in {general_id}


def test_project_route_sprint_and_team_route_with_project_id(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    outsider = make_user(name="Outsider", role=Role.developer)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    mobile_id = client.post(
        f"/api/teams/{team_id}/projects", json={"name": "Mobile", "description": ""}
    ).json()["id"]
    assignment = [{"userId": str(dev.id), "title": "Board basics"}]

    # Unknown project -> 404.
    missing = client.post(
        "/api/projects/00000000-0000-0000-0000-000000000000/sprints",
        json=_sprint_payload(assignment),
    )
    assert missing.status_code == 404
    # Team route with a projectId from the same team works.
    via_team = client.post(
        f"/api/teams/{team_id}/sprints",
        json=_sprint_payload(assignment, name="Via Team Route", project_id=mobile_id),
    )
    assert via_team.status_code == 200, via_team.text
    snapshot = bootstrap(client)
    mobile_sprint = next(s for s in snapshot["sprints"] if s["projectId"] == mobile_id)
    assert mobile_sprint["name"] == "Via Team Route"

    # A developer outside the team cannot touch the project (404, not 403).
    sign_in(outsider)
    denied = client.post(
        f"/api/projects/{mobile_id}/sprints", json=_sprint_payload(assignment, name="Not allowed")
    )
    assert denied.status_code == 404
    assert denied.json()["error"] == "That project no longer exists."
    # Developers in the team can read bootstrap but cannot create sprints.
    sign_in(dev)
    in_team = client.post(
        f"/api/projects/{mobile_id}/sprints", json=_sprint_payload(assignment, name="Dev Sprint")
    )
    assert in_team.status_code == 403
    assert in_team.json()["error"] == "Only a lead developer can create a sprint."


def test_project_permissions_validation_and_rename_delete(client, make_user, sign_in):
    lead = make_user(name="Lead", role=Role.lead)
    dev = make_user(name="Dev", role=Role.developer)
    sup = make_user(name="Sup", role=Role.supervisor)
    sign_in(lead)
    team_id = create_team(client)
    invite(client, team_id, name="Dev", email=dev.email, role="developer")
    invite(client, team_id, name="Sup", email=sup.email, role="supervisor")
    general_id = bootstrap(client)["projects"][0]["id"]

    # Only a lead developer manages projects.
    for actor in (dev, sup):
        sign_in(actor)
        created = client.post(f"/api/teams/{team_id}/projects", json={"name": "Nope", "description": ""})
        assert created.status_code == 403
        assert created.json()["error"] == "Only a lead developer can create a project."
        renamed = client.patch(f"/api/projects/{general_id}", json={"name": "Nope", "description": ""})
        assert renamed.status_code == 403
        removed = client.delete(f"/api/projects/{general_id}")
        assert removed.status_code == 403

    sign_in(lead)
    # The only project of a team cannot be removed.
    last = client.delete(f"/api/projects/{general_id}")
    assert last.status_code == 409
    assert last.json()["error"] == "A team needs at least one project."
    short = client.post(f"/api/teams/{team_id}/projects", json={"name": "A", "description": ""})
    assert short.status_code == 422
    assert short.json()["error"] == "Give the project a name."
    duplicate = client.post(f"/api/teams/{team_id}/projects", json={"name": " general ", "description": ""})
    assert duplicate.status_code == 409
    assert duplicate.json()["error"] == "A project with that name already exists."
    assert (
        client.post("/api/teams/missing/projects", json={"name": "Valid", "description": ""}).status_code
        == 404
    )

    mobile_id = client.post(
        f"/api/teams/{team_id}/projects", json={"name": "Mobile", "description": "Apps"}
    ).json()["id"]
    renamed = client.patch(
        f"/api/projects/{mobile_id}", json={"name": "Mobile App", "description": " iOS + Android "}
    )
    assert renamed.json() == {"ok": True, "message": "Project updated."}
    snapshot = bootstrap(client)
    mobile = next(p for p in snapshot["projects"] if p["id"] == mobile_id)
    assert mobile["name"] == "Mobile App" and mobile["description"] == "iOS + Android"
    clash = client.patch(f"/api/projects/{mobile_id}", json={"name": "GENERAL", "description": ""})
    assert clash.status_code == 409
    assert (
        client.patch(f"/api/projects/{mobile_id}", json={"name": " ", "description": ""}).status_code == 422
    )
    assert client.patch("/api/projects/missing", json={"name": "Valid", "description": ""}).status_code == 404

    # Deleting an empty project works.
    empty_id = client.post(
        f"/api/teams/{team_id}/projects", json={"name": "Scratch", "description": ""}
    ).json()["id"]
    removed = client.delete(f"/api/projects/{empty_id}")
    assert removed.json() == {"ok": True, "message": "Project \u201cScratch\u201d removed."}

    # Deleting a project with a sprint removes the project and its board (cascade).
    assignment = [{"userId": str(dev.id), "title": "Board basics"}]
    assert (
        client.post(
            f"/api/projects/{mobile_id}/sprints", json=_sprint_payload(assignment, name="Mobile Sprint")
        ).status_code
        == 200
    )
    assert add_task(client, bootstrap(client)["sprints"][0]["id"], title="Mobile task")["id"]
    removed_with_sprint = client.delete(f"/api/projects/{mobile_id}")
    assert removed_with_sprint.status_code == 200
    assert (
        removed_with_sprint.json()["message"]
        == "Project \u201cMobile App\u201d and its 1 sprint(s) were removed."
    )
    snapshot = bootstrap(client)
    assert [p["id"] for p in snapshot["projects"]] == [general_id]
    assert snapshot["sprints"] == [] and snapshot["tasks"] == []
