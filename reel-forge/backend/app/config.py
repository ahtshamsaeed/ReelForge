from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    database_url: str = f"sqlite:///{(BACKEND_ROOT / 'data' / 'reelforge.sqlite3').as_posix()}"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    environment: str = "development"
    output_dir: Path = BACKEND_ROOT / "data" / "reels"
    worker_poll_seconds: float = 1.0
    worker_heartbeat_ttl_seconds: int = 10

    model_config = SettingsConfigDict(
        env_prefix="REELFORGE_",
        env_file=BACKEND_ROOT / ".env",
        extra="ignore",
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
