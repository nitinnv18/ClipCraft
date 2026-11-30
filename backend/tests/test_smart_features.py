import os
import pytest
from app.services.face_tracker import SmartFaceTracker
from app.services.subtitle_engine import SubtitleEngine

def test_smart_face_tracker_fallback():
    result_9_16 = SmartFaceTracker._fallback_center_crop(1920, 1080, "9:16")
    assert result_9_16.crop_w == 606
    assert result_9_16.crop_h == 1080
    assert result_9_16.crop_x == 656
    assert "scale=1080:1920" in result_9_16.crop_filter

    result_1_1 = SmartFaceTracker._fallback_center_crop(1920, 1080, "1:1")
    assert result_1_1.crop_w == 1080
    assert result_1_1.crop_h == 1080
    assert result_1_1.crop_x == 420

def test_smart_face_tracker_detector_loaded():
    detector = SmartFaceTracker._get_detector()
    assert detector is not None

def test_hormozi_ass_subtitles_generation(tmp_path):
    segments = [
        {"start": 1.0, "end": 4.0, "text": "This is a viral short hook."}
    ]
    out_ass = str(tmp_path / "test.ass")
    res = SubtitleEngine.generate_hormozi_ass(segments, 1.0, 4.0, out_ass)
    assert os.path.exists(res)

    with open(res, "r", encoding="utf-8") as f:
        content = f.read()

    assert "[Script Info]" in content
    assert "Style: Hormozi,Impact" in content
    # Check that karaoke highlight tags are generated
    assert r"{\c&H0000FFFF&}" in content
    assert r"{\c&H00FFFFFF&}" in content

def test_enhanced_srt_subtitles_generation(tmp_path):
    segments = [
        {"start": 0.0, "end": 3.0, "text": "Watch this till the end."}
    ]
    out_srt = str(tmp_path / "test.srt")
    res = SubtitleEngine.generate_enhanced_srt(segments, 0.0, 3.0, out_srt)
    assert os.path.exists(res)

    with open(res, "r", encoding="utf-8") as f:
        content = f.read()

    assert "<font color=\"#FFE600\">" in content
