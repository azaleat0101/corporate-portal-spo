import os
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

PASSWORD = "portal123"
EMAILS = {
    role: f"{role}@portal.test" for role in ("employee", "head", "senior", "admin")
}


@pytest.fixture(scope="session")
def db_url():
    test_url = os.environ.get("PORTAL_TEST_DATABASE_URL")
    if not test_url:
        pytest.fail("Set PORTAL_TEST_DATABASE_URL to a PostgreSQL test database")
    root_engine = create_engine(test_url)
    schema = f"portal_test_{uuid4().hex}"
    with root_engine.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    url = make_url(test_url).update_query_dict({"options": f"-csearch_path={schema}"})
    yield url.render_as_string(hide_password=False)
    with root_engine.begin() as connection:
        connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
    root_engine.dispose()


@pytest.fixture(scope="session")
def client(db_url):
    with pytest.MonkeyPatch.context() as env:
        env.setenv("DATABASE_URL", db_url)
        env.setenv("DEMO_MODE", "true")
        env.setenv("SECRET_KEY", "isolated-test-key-only-012345678901234567890123")
        from app.cli import seed_demo
        from app.db import engine
        from app.main import app

        config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
        command.upgrade(config, "0001")
        with engine.begin() as connection:
            connection.execute(text("INSERT INTO roles (name) VALUES ('employee')"))
            connection.execute(
                text("INSERT INTO departments (name) VALUES ('Migration fixture')")
            )
        command.upgrade(config, "head")
        command.upgrade(config, "head")
        with engine.begin() as connection:
            preserved = connection.execute(
                text(
                    "DELETE FROM departments WHERE name = 'Migration fixture' RETURNING name"
                )
            ).scalar_one()
            assert preserved == "Migration fixture"
            assert connection.scalar(text("SELECT count(*) FROM roles")) == 4
        command.check(config)
        seed_demo()
        with TestClient(app) as test_client:
            yield test_client
        engine.dispose()


@pytest.fixture(scope="session")
def tokens(client):
    result = {}
    for role, email in EMAILS.items():
        response = client.post(
            "/auth/login", json={"email": email.upper(), "password": PASSWORD}
        )
        assert response.status_code == 200, response.text
        result[role] = {"Authorization": f"Bearer {response.json()['access_token']}"}
    return result
