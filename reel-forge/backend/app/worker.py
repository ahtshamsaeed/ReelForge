import argparse
import contextlib
import logging
import os
import time
from collections.abc import Iterator
from threading import Event, Thread
from typing import Any

from sqlalchemy import select, update

from app.config import settings
from app.database import SessionLocal, engine
from app.models import ProductionJob, WorkerHeartbeat, utc_now
from app.rendering import PipelineError, render_reel


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("reelforge.worker")


@contextlib.contextmanager
def _worker_lock() -> Iterator[None]:
    lock_path = settings.output_dir.parent / "worker.lock"
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a+b") as lock_file:
        lock_file.seek(0, os.SEEK_END)
        if lock_file.tell() == 0:
            lock_file.write(b"\0")
            lock_file.flush()
        lock_file.seek(0)
        try:
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(lock_file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError("Another ReelForge worker already holds the local worker lock.") from exc
        try:
            yield
        finally:
            lock_file.seek(0)
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(lock_file.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def _update_heartbeat() -> None:
    with SessionLocal() as db:
        heartbeat = db.get(WorkerHeartbeat, "local")
        if heartbeat is None:
            heartbeat = WorkerHeartbeat(id="local", process_id=os.getpid(), last_seen_at=utc_now())
            db.add(heartbeat)
        else:
            heartbeat.process_id = os.getpid()
            heartbeat.last_seen_at = utc_now()
        db.commit()


def _heartbeat_loop(stop_event: Event) -> None:
    while not stop_event.wait(settings.worker_poll_seconds):
        try:
            _update_heartbeat()
        except Exception:
            logger.exception("Could not update worker heartbeat.")


def _recover_interrupted_jobs() -> int:
    with SessionLocal() as db:
        result = db.execute(
            update(ProductionJob)
            .where(ProductionJob.status == "running")
            .values(
                status="queued",
                stage="queued",
                progress=0,
                detail="Recovered after a worker restart; the reel will be regenerated from the beginning.",
                updated_at=utc_now(),
            )
        )
        db.commit()
        return result.rowcount or 0


def _claim_next_job() -> str | None:
    with engine.connect() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        job_id = connection.scalar(
            select(ProductionJob.id)
            .where(ProductionJob.status == "queued")
            .order_by(ProductionJob.created_at.asc())
            .limit(1)
        )
        if job_id is None:
            connection.commit()
            return None

        result = connection.execute(
            update(ProductionJob)
            .where(ProductionJob.id == job_id, ProductionJob.status == "queued")
            .values(
                status="running",
                stage="starting",
                progress=1,
                attempts=ProductionJob.attempts + 1,
                detail="Production worker claimed the job.",
                updated_at=utc_now(),
            )
        )
        connection.commit()
        return job_id if result.rowcount == 1 else None


def _set_progress(job_id: str, stage: str, progress: int) -> None:
    with SessionLocal() as db:
        job = db.get(ProductionJob, job_id)
        if job is None or job.status != "running":
            raise RuntimeError(f"Production job {job_id} is no longer marked running.")
        job.stage = stage
        job.progress = progress
        job.detail = f"Working: {stage}."
        job.updated_at = utc_now()
        db.commit()


def _load_job(job_id: str) -> tuple[dict[str, Any], int, int]:
    with SessionLocal() as db:
        job = db.get(ProductionJob, job_id)
        if job is None:
            raise RuntimeError(f"Production job {job_id} was not found.")
        if "config" not in job.input_data:
            raise RuntimeError("The queued job has no saved render configuration.")
        return job.input_data, job.attempts, job.max_attempts


def _finish_job(job_id: str, output_path: str, checks: dict[str, bool]) -> None:
    with SessionLocal() as db:
        job = db.get(ProductionJob, job_id)
        if job is None:
            raise RuntimeError(f"Production job {job_id} disappeared during rendering.")
        job.status = "succeeded"
        job.stage = "complete"
        job.progress = 100
        job.output_path = output_path
        job.quality_checks = checks
        job.blockers = []
        job.detail = "Rendered a reel and passed every configured quality check."
        job.updated_at = utc_now()
        db.commit()


def _fail_or_retry(
    job_id: str,
    message: str,
    attempts: int,
    max_attempts: int,
    retryable: bool,
) -> None:
    with SessionLocal() as db:
        job = db.get(ProductionJob, job_id)
        if job is None:
            logger.error("Job %s vanished after a pipeline failure: %s", job_id, message)
            return
        job.blockers = [message]
        job.updated_at = utc_now()
        if retryable and attempts < max_attempts:
            job.status = "queued"
            job.stage = "queued"
            job.progress = 0
            job.detail = f"Attempt {attempts} failed; queued for retry: {message}"
            logger.warning("Job %s will retry (%s/%s): %s", job_id, attempts, max_attempts, message)
        else:
            job.status = "failed"
            job.stage = "failed"
            job.detail = f"Production failed after {attempts} attempt(s): {message}"
            logger.error("Job %s failed permanently: %s", job_id, message)
        db.commit()


def process_job(job_id: str) -> None:
    input_data, attempts, max_attempts = _load_job(job_id)
    job_dir = settings.output_dir / job_id
    try:
        result = render_reel(
            topic=str(input_data["topic"]),
            script=str(input_data["script"]),
            config=input_data["config"],
            job_dir=job_dir,
            progress=lambda stage, value: _set_progress(job_id, stage, value),
        )
        _finish_job(job_id, result["output_path"], result["quality_checks"])
        logger.info("Job %s completed; reel saved to %s", job_id, result["output_path"])
    except (PipelineError, OSError, ValueError, KeyError) as exc:
        _fail_or_retry(
            job_id,
            str(exc),
            attempts,
            max_attempts,
            isinstance(exc, PipelineError) and exc.retryable,
        )
    except Exception as exc:
        logger.exception("Unexpected exception while processing job %s", job_id)
        _fail_or_retry(job_id, f"Unexpected pipeline error: {exc}", attempts, max_attempts, False)


def _mark_stopped() -> None:
    with SessionLocal() as db:
        heartbeat = db.get(WorkerHeartbeat, "local")
        if heartbeat is not None and heartbeat.process_id == os.getpid():
            db.delete(heartbeat)
            db.commit()


def run_worker(run_once: bool = False) -> None:
    with _worker_lock():
        recovered = _recover_interrupted_jobs()
        if recovered:
            logger.warning("Recovered %s interrupted production job(s).", recovered)
        logger.info("ReelForge local worker started (pid %s).", os.getpid())
        stop_heartbeat = Event()
        heartbeat_thread = Thread(
            target=_heartbeat_loop,
            args=(stop_heartbeat,),
            name="reelforge-heartbeat",
            daemon=True,
        )
        heartbeat_thread.start()
        try:
            while True:
                _update_heartbeat()
                job_id = _claim_next_job()
                if job_id is not None:
                    logger.info("Processing job %s.", job_id)
                    process_job(job_id)
                    if run_once:
                        return
                elif run_once:
                    return
                time.sleep(settings.worker_poll_seconds)
        except KeyboardInterrupt:
            logger.info("Worker interrupted; shutting down.")
        finally:
            stop_heartbeat.set()
            heartbeat_thread.join(timeout=settings.worker_poll_seconds + 1)
            _mark_stopped()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the local ReelForge production worker.")
    parser.add_argument(
        "--once",
        action="store_true",
        help="Process at most one queued job, then exit.",
    )
    arguments = parser.parse_args()
    run_worker(run_once=arguments.once)


if __name__ == "__main__":
    main()
