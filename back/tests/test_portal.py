from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

LEAVE = {"leave_type": "vacation", "start_date": "2027-02-01", "end_date": "2027-02-05"}


def profile(client, tokens, actor="employee"):
    response = client.get("/auth/me", headers=tokens[actor])
    assert response.status_code == 200, response.text
    return response.json()


def create(client, tokens, path, body, actor):
    response = client.post(path, headers=tokens[actor], json=body)
    assert response.status_code == 201, response.text
    return response.json()


def make_request(client, tokens, actor="employee", **changes):
    return create(client, tokens, "/requests/leave", {**LEAVE, **changes}, actor)


def decide(client, tokens, item, actor, action="approve", comment=""):
    return client.post(
        f"/requests/{item['id']}/{action}",
        headers=tokens[actor],
        json={"comment": comment},
    )


def test_openapi_and_health(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/ready").json() == {"status": "ready"}
    assert (
        "HTTPBearer"
        in client.get("/openapi.json").json()["components"]["securitySchemes"]
    )


@pytest.mark.parametrize("value", [None, "Bearer invalid", "Basic ignored"])
def test_missing_or_invalid_token(client, value):
    headers = {"Authorization": value} if value else {}
    assert client.get("/auth/me", headers=headers).status_code == 401


def test_expiration_and_logout(client, tokens):
    from app.core.config import settings

    now = datetime.now(UTC)
    expired = jwt.encode(
        {
            "sub": str(profile(client, tokens)["id"]),
            "jti": "a" * 32,
            "iat": now - timedelta(minutes=2),
            "exp": now - timedelta(minutes=1),
        },
        settings.secret_key.get_secret_value(),
        algorithm="HS256",
    )
    assert (
        client.get(
            "/auth/me", headers={"Authorization": f"Bearer {expired}"}
        ).status_code
        == 401
    )
    login = client.post(
        "/auth/login", json={"email": "employee@portal.test", "password": "portal123"}
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.post("/auth/logout", headers=headers).status_code == 204
    assert client.get("/auth/me", headers=headers).status_code == 401
    assert profile(client, tokens)["role"] == "employee"


@pytest.mark.parametrize("email", ["nobody@portal.test", "employee@portal.test"])
def test_login_rejects_wrong_credentials(client, email):
    response = client.post(
        "/auth/login", json={"email": email, "password": "incorrect"}
    )
    assert response.status_code == 401
    assert "incorrect" not in response.text


def test_permissions_and_private_data(client, tokens):
    for role in ("employee", "head", "senior"):
        headers = tokens[role]
        assert client.get("/requests", headers=headers).status_code == 403
        assert (
            client.post(
                "/departments", headers=headers, json={"name": "Закрытый"}
            ).status_code
            == 403
        )
        response = client.patch(
            f"/users/{profile(client, tokens, role)['id']}",
            headers=headers,
            json={"role": "admin"},
        )
        assert response.status_code == 403
    assert client.post("/auth/register", json={}).status_code == 404
    assert (
        client.patch(
            "/auth/me", headers=tokens["employee"], json={"phone": "1"}
        ).status_code
        == 405
    )
    assert client.get("/requests/inbox", headers=tokens["employee"]).status_code == 403
    directory = client.get("/users", headers=tokens["employee"])
    assert "password" not in directory.text
    assert "password" not in str(profile(client, tokens))


def test_directory_and_filters(client, tokens):
    person = profile(client, tokens)
    response = client.get(
        "/users",
        headers=tokens["employee"],
        params={
            "search": "кОзЛоВ",
            "department_id": person["department_id"],
            "position": person["position"],
            "page_size": 1,
        },
    )
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert (
        response.json()["items"][0]["manager_name"]
        == profile(client, tokens, "head")["full_name"]
    )
    assert client.get("/positions", headers=tokens["employee"]).status_code == 200
    assert (
        client.get(
            "/users", params={"include_inactive": True}, headers=tokens["employee"]
        ).status_code
        == 403
    )


def test_news_and_comments(client, tokens):
    title = {
        "title": "Интеграционный тест",
        "content": "Проверка новостей и комментариев",
    }
    assert (
        client.post("/news", headers=tokens["employee"], json=title).status_code == 403
    )
    assert (
        client.post(
            "/news", headers=tokens["head"], json={**title, "content": " "}
        ).status_code
        == 422
    )
    article = create(client, tokens, "/news", title, "head")
    path = f"/news/{article['id']}"
    response = client.get("/news", headers=tokens["employee"], params={"page_size": 1})
    assert response.json()["items"][0]["id"] == article["id"]
    assert response.json()["total"] > 1
    second = client.get(
        "/news", headers=tokens["employee"], params={"page": 2, "page_size": 1}
    )
    assert second.json()["items"][0]["id"] != article["id"]
    response = client.patch(
        path, headers=tokens["senior"], json={**title, "title": "Заголовок обновлён"}
    )
    assert response.status_code == 200
    assert response.json()["title"] == "Заголовок обновлён"
    comment = create(
        client,
        tokens,
        f"{path}/comments",
        {"content": "Комментарий сотрудника"},
        "employee",
    )
    assert client.get(path, headers=tokens["head"]).json()["comments"][0] == comment
    assert client.get(f"{path}/comments", headers=tokens["employee"]).json() == [
        comment
    ]
    comment_path = f"/comments/{comment['id']}"
    assert client.delete(comment_path, headers=tokens["head"]).status_code == 403
    assert client.delete(comment_path, headers=tokens["employee"]).status_code == 204
    comment = create(
        client,
        tokens,
        f"{path}/comments",
        {"content": "Проверка модерации"},
        "employee",
    )
    assert (
        client.delete(f"/comments/{comment['id']}", headers=tokens["admin"]).status_code
        == 204
    )
    create(
        client,
        tokens,
        f"{path}/comments",
        {"content": "Проверка каскадного удаления"},
        "employee",
    )
    assert client.delete(path, headers=tokens["head"]).status_code == 204
    assert client.get(path, headers=tokens["employee"]).status_code == 404


def test_request_routing_and_history(client, tokens):
    item = make_request(client, tokens)
    assert item["status"] == "pending" and item["decided_at"] is None
    assert item["approver_id"] == profile(client, tokens, "head")["id"]
    assert item["id"] in {
        row["id"]
        for row in client.get("/requests/mine", headers=tokens["employee"]).json()
    }
    assert item["id"] in {
        row["id"]
        for row in client.get("/requests/inbox", headers=tokens["head"]).json()
    }
    assert item["id"] not in {
        row["id"]
        for row in client.get("/requests/mine", headers=tokens["senior"]).json()
    }
    assert decide(client, tokens, item, "senior").status_code == 403
    approved = decide(client, tokens, item, "head")
    assert approved.status_code == 200
    assert approved.json()["decided_by_id"] == item["approver_id"]
    assert approved.json()["decided_at"]
    assert decide(client, tokens, item, "head", "reject").status_code == 409
    assert (
        client.post(
            "/requests/leave",
            headers=tokens["employee"],
            json={
                **LEAVE,
                "end_date": "2027-01-30",
            },
        ).status_code
        == 422
    )
    sick = make_request(client, tokens, leave_type="sick_leave")
    rejected = decide(client, tokens, sick, "admin", "reject", "Не хватает сведений")
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["decided_by_id"] == profile(client, tokens, "admin")["id"]
    assert rejected.json()["approver_id"] == item["approver_id"]
    assert rejected.json()["comment"] == "Не хватает сведений"
    head_item = make_request(client, tokens, "head")
    assert head_item["approver_id"] == profile(client, tokens, "senior")["id"]
    assert decide(client, tokens, head_item, "senior").status_code == 200
    own = make_request(client, tokens, "admin")
    assert own["approver_id"] is None
    assert decide(client, tokens, own, "admin").status_code == 403
    response = client.get(
        "/requests",
        params={"status": "approved", "page_size": 100},
        headers=tokens["admin"],
    )
    assert item["id"] in {entry["id"] for entry in response.json()["items"]}


def test_profile_approval_and_competing_changes(client, tokens):
    before = profile(client, tokens)
    body = {"field_name": "phone", "new_value": "+7 000 100-23-45"}
    first = create(client, tokens, "/requests/profile-change", body, "employee")
    second = create(
        client,
        tokens,
        "/requests/profile-change",
        {**body, "new_value": "+7 000 432-10-12"},
        "employee",
    )
    assert first["profile_change"]["old_value"] == before["phone"]
    assert decide(client, tokens, first, "head").status_code == 200
    assert decide(client, tokens, second, "head").status_code == 409
    assert profile(client, tokens)["phone"] == body["new_value"]
    assert decide(client, tokens, second, "head", "reject").status_code == 200
    assert profile(client, tokens)["phone"] == body["new_value"]
    for bad_body in (
        {"field_name": "role", "new_value": "admin"},
        {"field_name": "position", "new_value": "Директор"},
        {**body, "old_value": "подмена запрещена"},
        {"field_name": "email", "new_value": "bad-address"},
    ):
        assert (
            client.post(
                "/requests/profile-change", headers=tokens["employee"], json=bad_body
            ).status_code
            == 422
        )
    response = client.post(
        "/requests/profile-change",
        headers=tokens["employee"],
        json={
            "field_name": "email",
            "new_value": "head@portal.test",
        },
    )
    assert response.status_code == 409


def test_conflicting_email_does_not_change_request(client, tokens):
    address = "conflict@portal.test"
    item = create(
        client,
        tokens,
        "/requests/profile-change",
        {
            "field_name": "email",
            "new_value": address,
        },
        "employee",
    )
    head = profile(client, tokens, "head")
    patch = client.patch(
        f"/users/{head['id']}", headers=tokens["admin"], json={"email": address}
    )
    assert patch.status_code == 200, patch.text
    try:
        assert decide(client, tokens, item, "head").status_code == 409
        rows = client.get("/requests/mine", headers=tokens["employee"]).json()
        current = next(row for row in rows if row["id"] == item["id"])
        assert current["status"] == "pending" and current["decided_at"] is None
        assert profile(client, tokens)["email"] == "employee@portal.test"
    finally:
        client.patch(
            f"/users/{head['id']}",
            headers=tokens["admin"],
            json={"email": head["email"]},
        )


def test_concurrent_profile_decision(client, tokens):
    body = {"field_name": "phone", "new_value": "+7 000 555-12-34"}
    item = create(client, tokens, "/requests/profile-change", body, "employee")
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(decide, client, tokens, item, role)
            for role in ("head", "admin")
        ]
    assert sorted(result.result().status_code for result in futures) == [200, 409]
    assert profile(client, tokens)["phone"] == body["new_value"]


def test_admin_maintains_department_and_account(client, tokens):
    department = create(
        client, tokens, "/departments", {"name": "Тестовый отдел"}, "admin"
    )
    body = {
        "full_name": "Павел Тестовый",
        "email": "new-hire@portal.test",
        "password": "localPass123",
        "role": "department_head",
        "department_id": department["id"],
        "manager_id": profile(client, tokens, "senior")["id"],
    }
    person = create(client, tokens, "/users", body, "admin")
    auth = client.post(
        "/auth/login", json={"email": body["email"], "password": body["password"]}
    )
    assert auth.status_code == 200
    assert "password" not in auth.text
    path = f"/departments/{department['id']}"
    assert (
        client.patch(
            path,
            headers=tokens["admin"],
            json={
                "name": "Новый отдел",
                "head_id": person["id"],
            },
        ).json()["head_id"]
        == person["id"]
    )
    assert (
        client.patch(
            path,
            headers=tokens["admin"],
            json={
                "name": "Новый отдел",
                "head_id": profile(client, tokens, "head")["id"],
            },
        ).status_code
        == 409
    )
    assert client.delete(path, headers=tokens["admin"]).status_code == 409
    person_path = f"/users/{person['id']}"
    assert (
        client.patch(
            person_path, headers=tokens["admin"], json={"manager_id": person["id"]}
        ).status_code
        == 409
    )
    senior_id = profile(client, tokens, "senior")["id"]
    assert (
        client.patch(
            f"/users/{senior_id}",
            headers=tokens["admin"],
            json={
                "manager_id": person["id"],
            },
        ).status_code
        == 409
    )
    assert (
        client.patch(
            path, headers=tokens["admin"], json={"name": "Новый отдел", "head_id": None}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            person_path,
            headers=tokens["admin"],
            json={
                "is_active": False,
                "department_id": None,
                "role": "employee",
            },
        ).status_code
        == 200
    )
    assert client.delete(path, headers=tokens["admin"]).status_code == 204
    headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}
    assert client.get("/auth/me", headers=headers).status_code == 401
    assert (
        client.post(
            "/auth/login", json={"email": body["email"], "password": body["password"]}
        ).status_code
        == 403
    )
    assert client.get(person_path, headers=tokens["employee"]).status_code == 404


def test_database_constraints_and_seed_repeat(client, tokens):
    from app.cli import seed_demo
    from app.db import SessionLocal
    from app.models.portal import News, User

    with SessionLocal() as db:
        users = list(db.scalars(select(User.email).order_by(User.id)))
        titles = list(db.scalars(select(News.title).order_by(News.id)))
        employee = db.scalar(select(User).where(User.email == "employee@portal.test"))
        employee_id = employee.id
        assert employee.password_hash.startswith("$2b$")
    seed_demo()
    with SessionLocal() as db:
        assert users == list(db.scalars(select(User.email).order_by(User.id)))
        assert titles == list(db.scalars(select(News.title).order_by(News.id)))
    with pytest.raises(IntegrityError), SessionLocal.begin() as db:
        db.execute(
            text("INSERT INTO requests(employee_id, type) VALUES (:id, 'leave')"),
            {"id": employee_id},
        )
    make_request(client, tokens)
