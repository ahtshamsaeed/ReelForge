import json
import math
import os
import re
import shutil
import struct
import subprocess
import wave
from pathlib import Path
from typing import Callable, TypedDict

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFilter, ImageFont

class WordMark(TypedDict):
    characterPosition: int
    characterCount: int
    audioPosition: float


class ReelResult(TypedDict):
    output_path: str
    quality_checks: dict[str, bool]
    duration_seconds: float
    width: int
    height: int


class PipelineError(RuntimeError):
    def __init__(self, message: str, retryable: bool = False) -> None:
        super().__init__(message)
        self.retryable = retryable


SCENES = [
    ("PAUSE BEFORE", "YOU LABEL", "A SINGLE MOMENT IS NOT A MOTIVE", "pulse"),
    ("NOTICE THE", "CONTEXT", "UNCERTAINTY CAN FEEL LIKE DANGER", "rings"),
    ("LOOK FOR", "REPEATED PATTERNS", "COMPARE THE MOMENT WITH THE WHOLE STORY", "grid"),
    ("SLOW THE", "CONVERSATION", "A CLEAR QUESTION CAN MAKE ROOM", "dialogue"),
    ("CHOOSE", "YOUR BOUNDARY", "PAUSE • CHECK • DECIDE", "orbit"),
]

RESOLUTIONS = {"720p": (720, 1280), "1080p": (1080, 1920), "4K": (2160, 3840)}
WINDOWS_FONTS = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"

SPEECH_SCRIPT = r"""
param([Parameter(Mandatory=$true)][string]$InputPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$request = Get-Content -LiteralPath $InputPath -Raw -Encoding UTF8 | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$script:marks = New-Object System.Collections.Generic.List[object]
$synth.SelectVoice([string]$request.voice)
$synth.Rate = [int]$request.rate
$synth.add_SpeakProgress({
    param($sender, $eventArgs)
    $script:marks.Add([pscustomobject]@{
        characterPosition = [int]$eventArgs.CharacterPosition
        characterCount = [int]$eventArgs.CharacterCount
        audioPosition = [double]$eventArgs.AudioPosition.TotalSeconds
    })
})
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(
    16000,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
)
$synth.SetOutputToWaveFile([string]$request.audioPath, $format)
try {
    $synth.Speak([string]$request.text)
} finally {
    $synth.Dispose()
}
ConvertTo-Json -InputObject @($script:marks.ToArray()) -Compress -Depth 3 |
    Set-Content -LiteralPath ([string]$request.marksPath) -Encoding UTF8
"""


def _run(command: list[str], cwd: Path, timeout: int = 300) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            command,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise PipelineError(f"Could not run media tool: {exc}", retryable=True) from exc


def _voice_name(preference: str) -> str:
    mapped = {
        "Marcus": "Microsoft David Desktop",
        "Amara": "Microsoft Zira Desktop",
    }
    return mapped.get(preference, preference)


def _synthesize_voice(
    text: str,
    output_dir: Path,
    voice_preference: str,
    speech_speed: float,
) -> tuple[Path, list[WordMark], float, float]:
    if os.name != "nt":
        raise PipelineError("Voice synthesis currently requires Windows System.Speech.")
    powershell = shutil.which("powershell.exe")
    if powershell is None:
        raise PipelineError("Windows PowerShell was not found; voice synthesis cannot start.")

    audio_path = output_dir / "voice.wav"
    marks_path = output_dir / "word-timings.json"
    request_path = output_dir / "speech-request.json"
    script_path = output_dir / "speech-synthesis.ps1"
    voice_name = _voice_name(voice_preference)
    rate = max(-10, min(10, round((1.0 - speech_speed) * 12)))
    request_path.write_text(
        json.dumps(
            {
                "text": text,
                "voice": voice_name,
                "rate": rate,
                "audioPath": str(audio_path),
                "marksPath": str(marks_path),
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    script_path.write_text(SPEECH_SCRIPT, encoding="utf-8-sig")
    result = _run(
        [
            powershell,
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(script_path),
            "-InputPath",
            str(request_path),
        ],
        output_dir,
        timeout=180,
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip() or f"exit code {result.returncode}"
        raise PipelineError(f"Windows voice synthesis failed: {detail[-1200:]}")
    if not audio_path.is_file() or not marks_path.is_file():
        raise PipelineError("Windows voice synthesis did not produce both audio and timing marks.")

    try:
        marks_data = json.loads(marks_path.read_text(encoding="utf-8-sig"))
        with wave.open(str(audio_path), "rb") as audio_file:
            frame_count = audio_file.getnframes()
            duration = frame_count / audio_file.getframerate()
            frames = audio_file.readframes(frame_count)
            samples = (sample[0] for sample in struct.iter_unpack("<h", frames))
            peak = 0
            square_sum = 0
            sample_count = 0
            for sample in samples:
                absolute = abs(sample)
                peak = max(peak, absolute)
                square_sum += sample * sample
                sample_count += 1
            rms = math.sqrt(square_sum / sample_count) / 32768 if sample_count else 0
    except (OSError, ValueError, TypeError, json.JSONDecodeError, ZeroDivisionError) as exc:
        raise PipelineError(f"Could not inspect synthesized speech: {exc}") from exc

    words = list(re.finditer(r"\S+", text))
    marks: list[WordMark] = []
    if not isinstance(marks_data, list) or len(marks_data) != len(words):
        raise PipelineError(
            f"Speech timing returned {len(marks_data) if isinstance(marks_data, list) else 0} "
            f"word marks for {len(words)} script words; captions cannot be synchronized safely."
        )
    for word, mark in zip(words, marks_data):
        token = word.group()
        leading_offset = next((index for index, character in enumerate(token) if character.isalnum()), len(token))
        token_tail = token[leading_offset:]
        spoken_character_count = sum(character.isalnum() for character in token_tail)
        if (
            not isinstance(mark, dict)
            or mark.get("characterPosition") != word.start() + leading_offset
            or not spoken_character_count <= mark.get("characterCount", 0) <= len(token_tail)
        ):
            raise PipelineError("Speech timing did not match the script text; captions were not generated.")
        marks.append(
            {
                "characterPosition": int(mark["characterPosition"]),
                "characterCount": int(mark["characterCount"]),
                "audioPosition": float(mark["audioPosition"]),
            }
        )
    if (
        not duration
        or not rms
        or max(mark["audioPosition"] for mark in marks) >= duration
        or any(
            marks[index]["audioPosition"] >= marks[index + 1]["audioPosition"]
            for index in range(len(marks) - 1)
        )
    ):
        raise PipelineError("Synthesized speech failed its duration or non-silence check.")
    if duration > 65:
        raise PipelineError(
            f"The synthesized narration is {duration:.1f} seconds; shorten the script or increase its voice speed."
        )
    return audio_path, marks, duration, peak / 32768


def _generate_ambient_music(output_path: Path, duration: float, volume: int) -> None:
    sample_rate = 44100
    frames_per_chunk = 4410
    chord_progression = (
        (110.00, 164.81, 220.00),
        (87.31, 130.81, 174.61),
        (130.81, 164.81, 196.00),
        (98.00, 146.83, 196.00),
    )
    target_frames = math.ceil(duration * sample_rate)
    gain = min(1.0, max(0.0, volume / 100)) * 0.12
    with wave.open(str(output_path), "wb") as ambient:
        ambient.setnchannels(2)
        ambient.setsampwidth(2)
        ambient.setframerate(sample_rate)
        for start in range(0, target_frames, frames_per_chunk):
            samples = bytearray()
            end = min(start + frames_per_chunk, target_frames)
            for frame in range(start, end):
                time = frame / sample_rate
                chord = chord_progression[int(time // 16) % len(chord_progression)]
                swell = 0.72 + 0.28 * math.sin(2 * math.pi * 0.045 * time)
                fade = min(1.0, time / 1.5, max(0.0, (duration - time) / 2.0))
                value = sum(
                    math.sin(2 * math.pi * frequency * time + index * 0.35)
                    for index, frequency in enumerate(chord)
                ) / len(chord)
                sample = int(max(-1.0, min(1.0, value * gain * swell * fade)) * 32767)
                samples.extend(struct.pack("<hh", sample, sample))
            ambient.writeframesraw(samples)


def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    file_name = "arialbd.ttf" if bold else "arial.ttf"
    font_path = WINDOWS_FONTS / file_name
    try:
        return ImageFont.truetype(str(font_path), size=size)
    except OSError:
        return ImageFont.load_default(size=size)


def _draw_motif(
    draw: ImageDraw.ImageDraw,
    motif: str,
    center_x: int,
    center_y: int,
    scale: int,
    accent: tuple[int, int, int],
) -> None:
    gold = (*accent, 235)
    pale = (183, 197, 211, 170)
    if motif == "pulse":
        points = [
            (center_x - 340, center_y),
            (center_x - 210, center_y),
            (center_x - 160, center_y - 85),
            (center_x - 95, center_y + 110),
            (center_x - 30, center_y - 175),
            (center_x + 45, center_y + 35),
            (center_x + 105, center_y),
            (center_x + 340, center_y),
        ]
        draw.line(points, fill=gold, width=max(4, scale // 140), joint="curve")
    elif motif == "rings":
        for radius in (115, 210, 305):
            draw.ellipse(
                (center_x - radius, center_y - radius, center_x + radius, center_y + radius),
                outline=gold if radius == 210 else pale,
                width=max(3, scale // 220),
            )
        draw.ellipse((center_x - 22, center_y - 22, center_x + 22, center_y + 22), fill=gold)
    elif motif == "grid":
        for row in range(3):
            for column in range(3):
                x = center_x - 210 + column * 210
                y = center_y - 210 + row * 210
                color = gold if (row, column) in ((0, 1), (1, 1), (2, 1)) else pale
                draw.rounded_rectangle(
                    (x - 55, y - 55, x + 55, y + 55),
                    radius=20,
                    outline=color,
                    width=max(3, scale // 260),
                )
                if (row, column) in ((0, 1), (1, 1), (2, 1)):
                    draw.ellipse((x - 7, y - 7, x + 7, y + 7), fill=gold)
    elif motif == "dialogue":
        box = max(7, scale // 120)
        draw.rounded_rectangle(
            (center_x - 290, center_y - 140, center_x + 135, center_y + 110),
            radius=48,
            outline=gold,
            width=box,
        )
        draw.polygon(
            ((center_x - 190, center_y + 110), (center_x - 245, center_y + 175), (center_x - 90, center_y + 110)),
            fill=gold,
        )
        draw.rounded_rectangle(
            (center_x - 50, center_y - 45, center_x + 285, center_y + 160),
            radius=42,
            outline=pale,
            width=box,
        )
        for offset in (-110, 0, 110):
            draw.ellipse((center_x + offset - 12, center_y + 40 - 12, center_x + offset + 12, center_y + 40 + 12), fill=pale)
    else:
        for angle in range(0, 360, 45):
            radians = math.radians(angle)
            x = center_x + int(math.cos(radians) * 290)
            y = center_y + int(math.sin(radians) * 290)
            draw.line((center_x, center_y, x, y), fill=pale, width=max(2, scale // 320))
            draw.ellipse((x - 18, y - 18, x + 18, y + 18), fill=gold)
        draw.ellipse((center_x - 95, center_y - 95, center_x + 95, center_y + 95), outline=gold, width=max(4, scale // 140))
        draw.ellipse((center_x - 20, center_y - 20, center_x + 20, center_y + 20), fill=gold)


def _create_scene_cards(
    topic: str,
    width: int,
    height: int,
    output_dir: Path,
    config: dict[str, object],
) -> list[Path]:
    cards: list[Path] = []
    title_font = _font(max(54, width // 11), bold=True)
    topic_font = _font(max(20, width // 44))
    detail_font = _font(max(21, width // 48))
    small_font = _font(max(17, width // 62))
    palettes = {
        "Cinematic": ((10, 14, 21), (17, 22, 32), (227, 181, 100)),
        "Minimal": ((13, 16, 20), (22, 25, 30), (195, 205, 215)),
        "Documentary": ((11, 18, 17), (20, 29, 27), (157, 197, 163)),
        "Editorial": ((18, 14, 20), (29, 23, 32), (222, 174, 207)),
        "Warm": ((20, 13, 10), (34, 20, 15), (235, 155, 108)),
        "Vibrant": ((9, 14, 24), (13, 20, 38), (104, 196, 247)),
    }
    background_start, background_end, accent = palettes.get(
        str(config.get("visualStyle", "Cinematic")),
        palettes["Cinematic"],
    )

    for index, (first_line, second_line, detail, motif) in enumerate(SCENES):
        image = Image.new("RGB", (width, height), (9, 12, 18))
        draw = ImageDraw.Draw(image)
        for y in range(height):
            blend = y / max(1, height - 1)
            color = tuple(
                int(background_start[channel] + blend * (background_end[channel] - background_start[channel]))
                for channel in range(3)
            )
            draw.line((0, y, width, y), fill=color)

        glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        glow_draw = ImageDraw.Draw(glow)
        glow_draw.ellipse(
            (width * 0.05, height * 0.25, width * 0.95, height * 0.74),
            fill=(*accent, 46),
        )
        glow = glow.filter(ImageFilter.GaussianBlur(radius=max(35, width // 12)))
        image = Image.alpha_composite(image.convert("RGBA"), glow)
        draw = ImageDraw.Draw(image)

        grid_color = (255, 255, 255, 13)
        for x in range(width // 8, width, width // 8):
            draw.line((x, height * 0.1, x, height * 0.9), fill=grid_color, width=1)
        for y in range(height // 8, height, height // 8):
            draw.line((width * 0.06, y, width * 0.94, y), fill=grid_color, width=1)

        tag = "DARK PSYCHOLOGY  /  HUMAN PHYSIOLOGY"
        draw.text((width * 0.09, height * 0.105), tag, font=small_font, fill=(202, 210, 221, 255))
        draw.text((width * 0.09, height * 0.155), topic.upper()[:42], font=topic_font, fill=(*accent, 255))
        draw.text((width * 0.09, height * 0.27), first_line, font=title_font, fill=(246, 244, 238, 255))
        draw.text((width * 0.09, height * 0.34), second_line, font=title_font, fill=(246, 244, 238, 255))

        motif_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        _draw_motif(ImageDraw.Draw(motif_layer), motif, width // 2, int(height * 0.59), width, accent)
        image = Image.alpha_composite(image, motif_layer)
        draw = ImageDraw.Draw(image)
        draw.text((width * 0.09, height * 0.81), detail, font=detail_font, fill=(217, 220, 226, 255))
        draw.text((width * 0.09, height * 0.90), f"REELFORGE  •  {index + 1:02d} / {len(SCENES):02d}", font=small_font, fill=(155, 162, 174, 255))

        brand_text = str(config.get("brandText", "")).strip()
        if config.get("brandMode") == "text" and brand_text:
            brand_position = str(config.get("brandPosition", "Bottom right"))
            brand_width = draw.textlength(brand_text, font=small_font)
            x = width * 0.09 if "left" in brand_position.lower() else width * 0.91 - brand_width
            y = height * (0.12 if "top" in brand_position.lower() else 0.865)
            draw.text((x, y), brand_text[:40], font=small_font, fill=(246, 244, 238, 230))
        if config.get("watermark") is True:
            watermark = "REELFORGE"
            watermark_width = draw.textlength(watermark, font=small_font)
            draw.text(
                (width * 0.91 - watermark_width, height * 0.92),
                watermark,
                font=small_font,
                fill=(196, 199, 205, 180),
            )

        progress_y = int(height * 0.95)
        draw.rounded_rectangle(
            (width * 0.09, progress_y, width * 0.91, progress_y + max(5, width // 200)),
            radius=max(3, width // 400),
            fill=(51, 56, 65, 255),
        )
        draw.rounded_rectangle(
            (width * 0.09, progress_y, width * (0.09 + 0.82 * (index + 1) / len(SCENES)), progress_y + max(5, width // 200)),
            radius=max(3, width // 400),
            fill=(*accent, 255),
        )

        card_path = output_dir / f"scene-{index + 1:02d}.png"
        image.convert("RGB").save(card_path, format="PNG", optimize=True)
        cards.append(card_path)
    return cards


def _ass_time(seconds: float) -> str:
    centiseconds = max(0, round(seconds * 100))
    hours, remainder = divmod(centiseconds, 360000)
    minutes, remainder = divmod(remainder, 6000)
    whole_seconds, fractional = divmod(remainder, 100)
    return f"{hours}:{minutes:02d}:{whole_seconds:02d}.{fractional:02d}"


def _ass_color(value: str) -> str:
    color = value.lstrip("#")
    if len(color) != 6:
        return "&H00FFFFFF"
    red, green, blue = color[0:2], color[2:4], color[4:6]
    return f"&H00{blue}{green}{red}".upper()


def _write_captions(
    script: str,
    marks: list[WordMark],
    duration: float,
    output_path: Path,
    width: int,
    height: int,
    config: dict[str, object],
) -> int:
    tokens = list(re.finditer(r"\S+", script))
    if len(tokens) != len(marks):
        raise PipelineError("Caption timing does not cover the complete script.")

    words_per_caption = {1: 3, 2: 5, 3: 7}.get(
        int(config.get("captionLines", 2)),
        5,
    )
    groups: list[list[int]] = []
    current: list[int] = []
    for index, token in enumerate(tokens):
        current.append(index)
        if len(current) >= words_per_caption or re.search(r"[.!?][”’\"']?$", token.group()):
            groups.append(current)
            current = []
    if current:
        groups.append(current)

    font_size = round(height * max(14, min(42, int(config.get("captionSize", 28)))) / 960)
    bold = -1 if config.get("captionBold", config.get("captionStyle") in ("bold-pop", "cinematic")) else 0
    caption_font = {
        "inter": "Arial",
        "arial": "Arial",
        "segoe": "Segoe UI",
        "roboto": "Arial",
        "montserrat": "Arial",
        "poppins": "Arial",
        "verdana": "Verdana",
        "trebuchet": "Trebuchet MS",
        "georgia": "Georgia",
        "times": "Times New Roman",
        "palatino": "Palatino Linotype",
        "garamond": "Garamond",
        "courier": "Courier New",
        "impact": "Impact",
        "handwritten": "Comic Sans MS",
        "signature": "Segoe Script",
    }.get(str(config.get("captionFont", "inter")).lower(), "Arial")
    primary = _ass_color(str(config.get("captionColor", "#ffffff")))
    highlight = _ass_color(str(config.get("highlightColor", "#ffe554")))
    position = {
        "Upper third": 8,
        "Center": 5,
        "Lower third": 2,
    }.get(str(config.get("captionPosition", "Lower third")), 2)
    margin = max(40, round(height * (0.14 if position == 8 else 0.13)))
    outline = (4 if position == 2 else 3) if config.get("captionOutline", True) else 0
    caption_background = str(config.get("captionBackground", "#11141acc")).lower()
    if caption_background == "transparent":
        background_color = "&HFF000000"
        border_style = 1
    else:
        background_rgb = caption_background.lstrip("#")
        if len(background_rgb) == 8:
            red, green, blue, opacity = (
                background_rgb[0:2],
                background_rgb[2:4],
                background_rgb[4:6],
                int(background_rgb[6:8], 16),
            )
            transparency = 255 - opacity
        else:
            red, green, blue = background_rgb[0:2], background_rgb[2:4], background_rgb[4:6]
            transparency = 0
        background_color = f"&H{transparency:02X}{blue}{green}{red}".upper()
        border_style = 3

    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: ReelForge,{caption_font},{font_size},{primary},{highlight},&HBB000000,{background_color},{bold},0,0,0,100,100,0,0,{border_style},{outline},1,{position},70,70,{margin},1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    for group_index, group in enumerate(groups):
        start = marks[group[0]]["audioPosition"]
        end = marks[groups[group_index + 1][0]]["audioPosition"] if group_index + 1 < len(groups) else duration
        if end <= start:
            raise PipelineError("Caption word timings are not increasing.")
        phrase = " ".join(tokens[index].group() for index in group)
        safe_phrase = phrase.replace("\\", r"\\").replace("{", r"\{").replace("}", r"\}")
        lines.append(
            f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},ReelForge,,0,0,0,,{safe_phrase}"
        )

    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8-sig")
    return len(groups)


def _probe_video(
    ffmpeg: str,
    video_path: Path,
    working_dir: Path,
) -> tuple[dict[str, bool], float, str]:
    result = _run(
        [ffmpeg, "-hide_banner", "-i", str(video_path), "-f", "null", "-"],
        working_dir,
        timeout=300,
    )
    output = result.stderr
    if result.returncode != 0:
        raise PipelineError(f"FFmpeg could not decode the rendered reel: {output[-1800:]}")

    duration_match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", output)
    size_match = re.search(r"Video:.*?\b(\d{3,5})x(\d{3,5})\b", output)
    duration = (
        int(duration_match.group(1)) * 3600
        + int(duration_match.group(2)) * 60
        + float(duration_match.group(3))
        if duration_match
        else 0.0
    )
    actual_width, actual_height = (
        (int(size_match.group(1)), int(size_match.group(2)))
        if size_match
        else (0, 0)
    )
    checks = {
        "duration_about_65_seconds": duration_match is not None and abs(duration - 65) <= 0.25,
        "vertical_9_16": actual_width > 0
        and actual_height > 0
        and abs(actual_width / actual_height - 9 / 16) < 0.002,
        "h264_video": re.search(r"Video:\s*h264\b", output, re.IGNORECASE) is not None,
        "aac_audio": re.search(r"Audio:\s*aac\b", output, re.IGNORECASE) is not None,
    }
    return checks, duration, output


def render_reel(
    topic: str,
    script: str,
    config: dict[str, object],
    job_dir: Path,
    progress: Callable[[str, int], None],
) -> ReelResult:
    if config.get("format", "9:16") != "9:16":
        raise PipelineError("The reel pipeline currently renders vertical 9:16 only.")
    if config.get("captionsEnabled", True) is not True:
        raise PipelineError("Captions must be enabled to pass the reel quality gate.")
    if config.get("autoGenerateVoice", True) is not True:
        raise PipelineError("Automatic local voice synthesis must be enabled for this render.")
    if config.get("autoGenerateCaptions", True) is not True:
        raise PipelineError("Synchronized captions must be enabled for this quality-checked render.")
    if config.get("autoSelectVisuals", True) is not True:
        raise PipelineError("This pipeline requires its original topic-labeled motion graphics.")
    if config.get("brandMode") == "logo":
        raise PipelineError("Logo branding cannot be rendered yet; choose no brand or text branding.")
    word_count = len(re.findall(r"\S+", script))
    if not 100 <= word_count <= 240:
        raise PipelineError(f"Use a 100–240 word script for a 65-second reel; this script has {word_count} words.")
    resolution = str(config.get("resolution", "1080p"))
    if resolution not in RESOLUTIONS:
        raise PipelineError(f"Unsupported output resolution: {resolution}.")
    width, height = RESOLUTIONS[resolution]
    try:
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    except RuntimeError as exc:
        raise PipelineError(f"The bundled FFmpeg executable is unavailable: {exc}") from exc

    job_dir.mkdir(parents=True, exist_ok=True)
    (job_dir / "script.txt").write_text(script, encoding="utf-8")
    asset_dir = job_dir / "assets"
    asset_dir.mkdir(exist_ok=True)
    progress("voice synthesis", 10)
    audio_path, marks, voice_duration, voice_peak = _synthesize_voice(
        script,
        job_dir,
        str(config.get("voice", "Microsoft Zira Desktop")),
        float(config.get("speechSpeed", 1.0)),
    )
    music_path = job_dir / "original-ambient-bed.wav"
    _generate_ambient_music(music_path, 65, int(config.get("musicVolume", 18)))
    progress("original motion graphics", 32)
    scene_cards = _create_scene_cards(topic, width, height, asset_dir, config)
    visual_assets_complete = len(scene_cards) == len(SCENES) and all(path.stat().st_size > 1000 for path in scene_cards)
    if not visual_assets_complete:
        raise PipelineError("One or more original visual scene cards are missing or incomplete.")

    progress("caption timing", 52)
    captions_path = job_dir / "captions.ass"
    caption_count = _write_captions(
        script,
        marks,
        voice_duration,
        captions_path,
        width,
        height,
        config,
    )
    expected_voice = str(config.get("voice", "Microsoft Zira Desktop"))
    actual_voice = _voice_name(expected_voice)
    video_path = job_dir / "reel.mp4"

    progress("FFmpeg render", 67)
    command = [ffmpeg, "-hide_banner", "-y"]
    for card in scene_cards:
        command.extend(["-loop", "1", "-framerate", "24", "-t", "13", "-i", str(card)])
    voice_input = len(scene_cards)
    music_input = voice_input + 1
    command.extend(["-i", str(audio_path), "-i", str(music_path)])

    filter_parts: list[str] = []
    video_labels: list[str] = []
    for index in range(len(scene_cards)):
        label = f"scene{index}"
        video_labels.append(f"[{label}]")
        filter_parts.append(
            f"[{index}:v]zoompan=z='min(zoom+0.00028,1.04)':d=1:s={width}x{height}:fps=24,"
            f"trim=duration=13,setpts=PTS-STARTPTS[{label}]"
        )
    filter_parts.append(
        f"{''.join(video_labels)}concat=n={len(scene_cards)}:v=1:a=0,setsar=1,subtitles=captions.ass[vout]"
    )
    voice_volume = max(0, min(100, int(config.get("voiceVolume", 82)))) / 100
    music_volume = max(0, min(100, int(config.get("musicVolume", 18)))) / 100
    speech_filters = f"volume={voice_volume:.2f},apad=pad_dur=65,atrim=duration=65"
    ambient_volume = music_volume if config.get("autoMatchMusic", True) is True else 0
    ambient_filters = f"volume={ambient_volume / 100:.2f},atrim=duration=65"
    if config.get("fadeIn") is True:
        speech_filters += ",afade=t=in:st=0:d=0.6"
        ambient_filters += ",afade=t=in:st=0:d=1.2"
    if config.get("fadeOut") is True:
        speech_filters += ",afade=t=out:st=64:d=1"
        ambient_filters += ",afade=t=out:st=63:d=2"
    filter_parts.append(f"[{voice_input}:a]{speech_filters}[speech]")
    filter_parts.append(f"[{music_input}:a]{ambient_filters}[ambient]")
    filter_parts.append(
        "[speech][ambient]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[aout]"
    )
    command.extend(
        [
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            "[vout]",
            "-map",
            "[aout]",
            "-t",
            "65",
            "-r",
            "24",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-movflags",
            "+faststart",
            str(video_path),
        ]
    )
    rendered = _run(command, job_dir, timeout=1800)
    if rendered.returncode != 0 or not video_path.is_file() or video_path.stat().st_size < 100_000:
        detail = rendered.stderr.strip() or rendered.stdout.strip() or "FFmpeg produced no usable output file."
        raise PipelineError(f"FFmpeg render failed: {detail[-2200:]}")

    progress("quality checks", 92)
    checks, actual_duration, probe_output = _probe_video(ffmpeg, video_path, job_dir)
    checks["caption_timing_covers_script"] = len(marks) == word_count and caption_count > 0
    checks["speech_audio_not_silent"] = voice_peak > 0.01 and voice_peak < 0.999
    checks["all_visual_assets_present"] = visual_assets_complete
    checks["render_file_present"] = video_path.is_file() and video_path.stat().st_size >= 100_000
    if not all(checks.values()):
        raise PipelineError(f"Reel quality checks failed: {json.dumps(checks, sort_keys=True)}")

    metadata = {
        "topic": topic,
        "script": script,
        "word_count": word_count,
        "duration_seconds": actual_duration,
        "resolution": f"{width}x{height}",
        "video": "H.264 / MP4",
        "audio": (
            "Windows System.Speech voice + original generated ambient bed"
            if ambient_volume > 0
            else "Windows System.Speech voice; ambient bed disabled by template"
        ),
        "voice": actual_voice,
        "visual_provider": "original Pillow-generated animated scene cards; no stock footage used",
        "captions": "word-timed with System.Speech progress events and burned into video",
        "caption_groups": caption_count,
        "quality_checks": checks,
        "ffmpeg_probe": probe_output[-4000:],
    }
    (job_dir / "reel-metadata.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    progress("complete", 100)
    return {
        "output_path": str(video_path.resolve()),
        "quality_checks": checks,
        "duration_seconds": actual_duration,
        "width": width,
        "height": height,
    }
