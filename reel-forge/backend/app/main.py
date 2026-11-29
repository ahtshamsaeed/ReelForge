from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal, get_db
from app.defaults import DEFAULT_TEMPLATE_CONFIG, DEFAULT_TEMPLATE_NAME
from app.models import AutomationTemplate, ProductionJob, WorkerHeartbeat
from app.sample_content import SAMPLE_SCRIPT, SAMPLE_TOPIC
from app.schemas import (
    AutomationConfig,
    JobCreate,
    JobLibraryRead,
    JobRead,
    TemplateLibraryRead,
    TemplateRead,
    TemplateWrite,
)


def ensure_default_template(db: Session) -> AutomationTemplate:
    default_template = db.scalar(
        select(AutomationTemplate).where(AutomationTemplate.is_default.is_(True))
    )
    if default_template is None:
        default_template = AutomationTemplate(
            id=str(uuid4()),
            name=DEFAULT_TEMPLATE_NAME,
            config=DEFAULT_TEMPLATE_CONFIG.model_dump(),
            is_default=True,
        )
        db.add(default_template)
        db.commit()
        db.refresh(default_template)
    return default_template


def worker_is_running(db: Session) -> bool:
    heartbeat = db.get(WorkerHeartbeat, "local")
    if heartbeat is None:
        return False
    last_seen = heartbeat.last_seen_at
    if last_seen.tzinfo is None:
        last_seen = last_seen.replace(tzinfo=timezone.utc)
    age = (datetime.now(timezone.utc) - last_seen).total_seconds()
    return 0 <= age <= settings.worker_heartbeat_ttl_seconds


@asynccontextmanager
async def lifespan(_: FastAPI):
    with SessionLocal() as db:
        ensure_default_template(db)
    yield


app = FastAPI(
    title="ReelForge API",
    version="2.0.0",
    description="Local ReelForge API with a durable SQLite job queue and Windows media worker.",
    docs_url="/docs" if settings.environment == "development" else None,
    redoc_url=None,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/api/v1/health")
def health(db: Session = Depends(get_db)) -> dict[str, str]:
    db.execute(select(1))
    return {
        "status": "ok",
        "database": "connected",
        "worker": "running" if worker_is_running(db) else "stopped",
    }


@app.get("/api/v1/templates", response_model=TemplateLibraryRead)
def list_templates(db: Session = Depends(get_db)) -> TemplateLibraryRead:
    default_template = ensure_default_template(db)
    templates = list(
        db.scalars(
            select(AutomationTemplate).order_by(
                AutomationTemplate.is_default.desc(),
                AutomationTemplate.created_at.asc(),
            )
        )
    )
    return TemplateLibraryRead(active_id=default_template.id, items=templates)


@app.get("/api/v1/templates/default", response_model=TemplateRead)
def get_default_template(db: Session = Depends(get_db)) -> AutomationTemplate:
    return ensure_default_template(db)


@app.put("/api/v1/templates/default", response_model=TemplateRead)
def update_default_template(
    body: TemplateWrite,
    db: Session = Depends(get_db),
) -> AutomationTemplate:
    template = ensure_default_template(db)
    template.name = body.name
    template.config = body.config.model_dump()
    db.commit()
    db.refresh(template)
    return template


@app.post(
    "/api/v1/templates",
    response_model=TemplateRead,
    status_code=status.HTTP_201_CREATED,
)
def create_template(body: TemplateWrite, db: Session = Depends(get_db)) -> AutomationTemplate:
    template = AutomationTemplate(
        id=str(uuid4()),
        name=body.name,
        config=body.config.model_dump(),
        is_default=False,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


@app.get("/api/v1/templates/{template_id}", response_model=TemplateRead)
def get_template(template_id: str, db: Session = Depends(get_db)) -> AutomationTemplate:
    template = db.get(AutomationTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found.")
    return template


@app.put("/api/v1/templates/{template_id}", response_model=TemplateRead)
def update_template(
    template_id: str,
    body: TemplateWrite,
    db: Session = Depends(get_db),
) -> AutomationTemplate:
    template = db.get(AutomationTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found.")
    template.name = body.name
    template.config = body.config.model_dump()
    db.commit()
    db.refresh(template)
    return template


@app.post("/api/v1/templates/{template_id}/activate", response_model=TemplateRead)
def activate_template(template_id: str, db: Session = Depends(get_db)) -> AutomationTemplate:
    selected = db.get(AutomationTemplate, template_id)
    if selected is None:
        raise HTTPException(status_code=404, detail="Template not found.")
    for template in db.scalars(select(AutomationTemplate)):
        template.is_default = template.id == template_id
    db.commit()
    db.refresh(selected)
    return selected


@app.post("/api/v1/templates/restore-defaults", response_model=TemplateRead)
def restore_defaults(db: Session = Depends(get_db)) -> AutomationTemplate:
    template = ensure_default_template(db)
    template.name = DEFAULT_TEMPLATE_NAME
    template.config = DEFAULT_TEMPLATE_CONFIG.model_dump()
    db.commit()
    db.refresh(template)
    return template


@app.delete("/api/v1/templates/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: str, db: Session = Depends(get_db)) -> Response:
    template = db.get(AutomationTemplate, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail="Template not found.")
    if template.is_default:
        raise HTTPException(status_code=409, detail="Activate another template before deleting the default.")
    db.delete(template)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/v1/jobs", response_model=JobLibraryRead)
def list_jobs(db: Session = Depends(get_db)) -> JobLibraryRead:
    jobs = list(
        db.scalars(
            select(ProductionJob).order_by(ProductionJob.created_at.desc()).limit(100)
        )
    )
    return JobLibraryRead(
        items=jobs,
        worker_status="running" if worker_is_running(db) else "stopped",
    )


@app.get("/api/v1/samples/reel")
def get_sample_reel() -> dict[str, str | int]:
    return {
        "topic": SAMPLE_TOPIC,
        "script": SAMPLE_SCRIPT,
        "word_count": len(SAMPLE_SCRIPT.split()),
        "script_source": "Editorially authored sample; AI research and script generation are not connected.",
    }


@app.post("/api/v1/jobs", response_model=JobRead, status_code=status.HTTP_202_ACCEPTED)
def request_job(body: JobCreate, db: Session = Depends(get_db)) -> ProductionJob:
    template_id = body.template_id
    if template_id is None:
        selected_template = ensure_default_template(db)
    else:
        selected_template = db.get(AutomationTemplate, template_id)
        if selected_template is None:
            raise HTTPException(status_code=404, detail="Template not found.")
    template_id = selected_template.id
    try:
        effective_config = AutomationConfig.model_validate(
            {**selected_template.config, **body.style}
        )
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    job = ProductionJob(
        id=str(uuid4()),
        template_id=template_id,
        job_type=body.job_type,
        status="queued",
        blockers=[],
        input_data={
            "topic": body.topic.strip(),
            "script": body.script.strip(),
            "config": effective_config.model_dump(),
        },
        stage="queued",
        progress=0,
        attempts=0,
        max_attempts=effective_config.retries + 1,
        quality_checks={},
        detail=(
            "Waiting for the local worker."
            if not worker_is_running(db)
            else "Queued for local reel production."
        ),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


@app.get("/api/v1/jobs/{job_id}/download")
def download_job_reel(job_id: str, db: Session = Depends(get_db)) -> FileResponse:
    job = db.get(ProductionJob, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    if job.status != "succeeded" or not job.output_path:
        raise HTTPException(status_code=409, detail="This reel is not ready to download.")

    output_dir = settings.output_dir.resolve()
    output_path = Path(job.output_path).resolve()
    try:
        output_path.relative_to(output_dir)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail="The saved reel path is outside the configured output folder.") from exc
    if not output_path.is_file():
        raise HTTPException(status_code=404, detail="The rendered reel file is missing.")
    return FileResponse(
        output_path,
        media_type="video/mp4",
        filename=f"reelforge-{job.id}.mp4",
    )


@app.get("/api/v1/jobs/{job_id}", response_model=JobRead)
def get_job(job_id: str, db: Session = Depends(get_db)) -> ProductionJob:
    job = db.get(ProductionJob, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job
