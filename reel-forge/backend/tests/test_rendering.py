import re

import pytest

from app.rendering import PipelineError, _write_captions


def test_caption_file_uses_word_marks_for_script_text(tmp_path) -> None:
    script = "Pause, check the pattern."
    words = list(re.finditer(r"\S+", script))
    marks = [
        {
            "characterPosition": word.start(),
            "characterCount": len(word.group()),
            "audioPosition": index * 0.75,
        }
        for index, word in enumerate(words)
    ]
    captions_path = tmp_path / "captions.ass"

    count = _write_captions(
        script,
        marks,
        duration=3,
        output_path=captions_path,
        width=1080,
        height=1920,
        config={"captionSize": 28, "captionColor": "#ffffff"},
    )

    content = captions_path.read_text(encoding="utf-8-sig")
    assert count == 1
    assert "Dialogue: 0,0:00:00.00,0:00:03.00" in content
    assert "Pause, check the pattern." in content


def test_caption_generation_rejects_misaligned_word_marks(tmp_path) -> None:
    with pytest.raises(PipelineError, match="does not cover the complete script"):
        _write_captions(
            "missing timing",
            [{"characterPosition": 0, "characterCount": 7, "audioPosition": 0}],
            duration=2,
            output_path=tmp_path / "captions.ass",
            width=1080,
            height=1920,
            config={},
        )


def test_caption_options_control_grouping_and_ass_style(tmp_path) -> None:
    script = "one two three four five."
    words = list(re.finditer(r"\S+", script))
    marks = [
        {
            "characterPosition": word.start(),
            "characterCount": len(word.group()),
            "audioPosition": index * 0.75,
        }
        for index, word in enumerate(words)
    ]
    captions_path = tmp_path / "captions.ass"

    count = _write_captions(
        script,
        marks,
        duration=4,
        output_path=captions_path,
        width=1080,
        height=1920,
        config={
            "captionLines": 1,
            "captionBackground": "transparent",
            "captionBold": False,
            "captionOutline": False,
            "captionPosition": "Upper third",
        },
    )

    content = captions_path.read_text(encoding="utf-8-sig")
    style = next(line for line in content.splitlines() if line.startswith("Style: ReelForge"))
    fields = style.split(",")
    assert count == 2
    assert "&HFF000000" in style
    assert fields[7] == "0"
    assert fields[15] == "1"
    assert fields[16] == "0"
    assert fields[18] == "8"
