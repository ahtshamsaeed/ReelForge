from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.sample_content import SAMPLE_SCRIPT, SAMPLE_TOPIC


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db() -> Generator[Session, None, None]:
        with test_session() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


def test_default_template_is_persisted_and_can_be_updated(client: TestClient) -> None:
    first = client.get("/api/v1/templates")
    assert first.status_code == 200
    initial = first.json()
    assert len(initial["items"]) == 1
    assert initial["items"][0]["config"]["dailyTarget"] == 2
    assert initial["items"][0]["config"]["duration"] == 65

    config = initial["items"][0]["config"]
    config["resolution"] = "720p"
    response = client.put(
        "/api/v1/templates/default",
        json={"name": "Updated default", "config": config},
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Updated default"

    persisted = client.get("/api/v1/templates/default")
    assert persisted.json()["config"]["resolution"] == "720p"


def test_template_validation_rejects_wrong_daily_output(client: TestClient) -> None:
    config = client.get("/api/v1/templates/default").json()["config"]
    config["dailyTarget"] = 3
    response = client.put(
        "/api/v1/templates/default",
        json={"name": "Invalid output", "config": config},
    )
    assert response.status_code == 422
    assert client.get("/api/v1/templates/default").json()["config"]["dailyTarget"] == 2


def test_duplicate_template_can_be_activated_and_deleted(client: TestClient) -> None:
    config = client.get("/api/v1/templates/default").json()["config"]
    created = client.post(
        "/api/v1/templates",
        json={"name": "Alternate", "config": config},
    )
    assert created.status_code == 201
    template_id = created.json()["id"]

    activated = client.post(f"/api/v1/templates/{template_id}/activate")
    assert activated.status_code == 200
    assert activated.json()["is_default"] is True
    assert client.delete(f"/api/v1/templates/{template_id}").status_code == 409


def test_job_request_is_persisted_in_queue_until_worker_claims_it(client: TestClient) -> None:
    sample = client.get("/api/v1/samples/reel").json()
    response = client.post(
        "/api/v1/jobs",
        json={
            "job_type": "manual",
            "topic": sample["topic"],
            "script": sample["script"],
        },
    )
    assert response.status_code == 202
    assert response.json()["status"] == "queued"
    assert response.json()["progress"] == 0
    assert response.json()["stage"] == "queued"
    assert response.json()["blockers"] == []
    jobs = client.get("/api/v1/jobs").json()
    assert len(jobs["items"]) == 1
    assert jobs["worker_status"] == "stopped"


def test_sample_reel_has_a_script_and_explicit_provider_disclosure(client: TestClient) -> None:
    sample = client.get("/api/v1/samples/reel")
    assert sample.status_code == 200
    assert sample.json()["topic"] == SAMPLE_TOPIC
    assert sample.json()["script"] == SAMPLE_SCRIPT
    assert sample.json()["word_count"] == 160
    assert "not connected" in sample.json()["script_source"].lower()


def test_invalid_job_style_is_rejected_without_queueing(client: TestClient) -> None:
    sample = client.get("/api/v1/samples/reel").json()
    response = client.post(
        "/api/v1/jobs",
        json={
            "topic": sample["topic"],
            "script": sample["script"],
            "style": {"duration": 30},
        },
    )
    assert response.status_code == 422
    assert client.get("/api/v1/jobs").json()["items"] == []
