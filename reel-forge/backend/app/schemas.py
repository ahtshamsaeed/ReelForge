from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AutomationConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    niche: str = Field(min_length=2, max_length=120)
    subtopics: str = Field(default="", max_length=240)
    language: Literal["English"] = "English"
    audience: str = Field(min_length=3, max_length=120)
    tone: str = Field(min_length=2, max_length=60)
    dailyTarget: Literal[2] = 2
    duration: Literal[65] = 65
    format: Literal["9:16"] = "9:16"
    duplicateWindowDays: int = Field(default=30, ge=7, le=90)
    visualStyle: str = Field(min_length=2, max_length=40)
    brandMode: Literal["none", "text", "logo"] = "none"
    brandText: str = Field(default="", max_length=40)
    brandPosition: Literal["Top left", "Top right", "Bottom left", "Bottom right"] = "Bottom right"
    watermark: bool = False
    introEnabled: bool = True
    outroEnabled: bool = True
    transitionStyle: Literal["Cut", "Crossfade", "Dissolve"] = "Crossfade"
    voice: str = Field(min_length=2, max_length=40)
    speechSpeed: float = Field(default=1, ge=0.75, le=1.25)
    voiceVolume: int = Field(default=82, ge=0, le=100)
    musicMood: str = Field(min_length=2, max_length=40)
    musicVolume: int = Field(default=18, ge=0, le=100)
    fadeIn: bool = False
    fadeOut: bool = False
    captionsEnabled: bool = True
    captionStyle: Literal["cinematic", "simple", "bold-pop", "highlight", "editorial"] = "cinematic"
    captionFont: str = Field(min_length=2, max_length=40)
    captionSize: int = Field(default=28, ge=14, le=42)
    captionColor: str = "#ffffff"
    highlightColor: str = "#ffe554"
    captionBackground: str = "#11141acc"
    captionBold: bool = True
    captionOutline: bool = True
    captionPosition: Literal["Upper third", "Center", "Lower third"] = "Lower third"
    captionLines: int = Field(default=2, ge=1, le=3)
    resolution: Literal["720p", "1080p", "4K"] = "1080p"
    automationEnabled: bool = False
    automationMode: Literal["generate", "schedule"] = "generate"
    startTime: str = "08:00"
    completionDeadline: str = "16:00"
    timezone: str = Field(default="UTC", min_length=1, max_length=80)
    retries: int = Field(default=2, ge=0, le=3)
    autoExport: bool = True
    inAppNotifications: bool = True
    emailNotifications: bool = False
    publishingApproval: bool = True
    autoSelectVisuals: bool = True
    autoGenerateVoice: bool = True
    autoGenerateCaptions: bool = True
    autoMatchMusic: bool = True

    @field_validator("startTime", "completionDeadline")
    @classmethod
    def validate_time(cls, value: str) -> str:
        try:
            hour, minute = value.split(":")
            if len(hour) != 2 or len(minute) != 2 or not (0 <= int(hour) <= 23 and 0 <= int(minute) <= 59):
                raise ValueError
        except ValueError as exc:
            raise ValueError("Time must use 24-hour HH:MM format.") from exc
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("Use a valid IANA timezone such as UTC or America/New_York.") from exc
        return value

    @field_validator("captionColor", "highlightColor")
    @classmethod
    def validate_color(cls, value: str) -> str:
        import re

        if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            raise ValueError("Color must use #RRGGBB format.")
        return value.lower()

    @field_validator("captionBackground")
    @classmethod
    def validate_caption_background(cls, value: str) -> str:
        import re

        if value == "transparent":
            return value
        if not re.fullmatch(r"#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?", value):
            raise ValueError("Caption background must use #RRGGBB, #RRGGBBAA, or transparent.")
        return value.lower()


class TemplateWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=60)
    config: AutomationConfig


class TemplateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    config: AutomationConfig
    is_default: bool
    created_at: datetime
    updated_at: datetime


class TemplateLibraryRead(BaseModel):
    active_id: str
    items: list[TemplateRead]


class JobCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_type: Literal["manual", "daily"] = "manual"
    template_id: str | None = None
    topic: str = Field(min_length=3, max_length=160)
    script: str = Field(min_length=80, max_length=8000)
    style: dict[str, object] = Field(default_factory=dict, max_length=40)


class JobRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    template_id: str | None
    job_type: Literal["manual", "daily"]
    status: Literal["blocked", "queued", "running", "succeeded", "failed"]
    blockers: list[str]
    stage: str
    progress: int = Field(ge=0, le=100)
    attempts: int
    artifact_name: str | None
    quality_checks: dict[str, bool]
    detail: str
    created_at: datetime
    updated_at: datetime


class JobLibraryRead(BaseModel):
    items: list[JobRead]
    worker_status: Literal["running", "stopped"]
