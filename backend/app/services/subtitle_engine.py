"""
High-Retention Subtitle Engine for ClipCraft
Generates Alex Hormozi / MrBeast style dynamic word-by-word highlighted captions (.ass and .srt)
optimized for 9:16 vertical Shorts, Reels, and TikTok.
"""

import os
from typing import List, Dict, Any

class SubtitleEngine:
    """
    Renders stylish, high-contrast karaoke-style captions:
    - Active word pops in bright Neon Yellow (&H0000FFFF&) or Vivid Green (&H0000FF00&).
    - Inactive words remain crisp white (&H00FFFFFF&) with thick black outline.
    - Limits to 3-5 words per line to prevent mobile UI clutter.
    - Vertical positioning (MarginV) placed safe from TikTok / Shorts UI overlays.
    """

    # Vibrant ASS color codes (format is &HAABBGGRR in hex)
    COLOR_WHITE = "&H00FFFFFF"
    COLOR_YELLOW = "&H0000FFFF"       # Hormozi Yellow
    COLOR_NEON_GREEN = "&H002BF000"   # Viral Neon Green
    COLOR_CYAN = "&H00FFFF00"         # Electric Cyan
    COLOR_BLACK_OUTLINE = "&H00000000"

    @classmethod
    def _format_ass_time(cls, seconds: float) -> str:
        """Converts seconds into ASS timestamp format: H:MM:SS.CC (centiseconds)."""
        sec = max(0.0, float(seconds))
        hours = int(sec // 3600)
        minutes = int((sec % 3600) // 60)
        secs = int(sec % 60)
        centis = int(round((sec - int(sec)) * 100))
        if centis >= 100:
            centis = 99
        return f"{hours}:{minutes:02d}:{secs:02d}.{centis:02d}"

    @classmethod
    def _format_srt_time(cls, seconds: float) -> str:
        """Converts seconds into SRT timestamp format: HH:MM:SS,mmm."""
        sec = max(0.0, float(seconds))
        hours = int(sec // 3600)
        minutes = int((sec % 3600) // 60)
        secs = int(sec % 60)
        millis = int((sec - int(sec)) * 1000)
        return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"

    @classmethod
    def _split_into_word_chunks(
        cls,
        words: List[Dict[str, Any]],
        max_words: int = 4
    ) -> List[List[Dict[str, Any]]]:
        """Groups words into smooth, high-retention 3-4 word phrases with minimum duration stability."""
        chunks = []
        current_chunk = []

        for w in words:
            current_chunk.append(w)
            word_text = w.get("word", "").strip()
            ends_sentence = any(word_text.endswith(p) for p in ('.', '!', '?', '।'))
            span = float(w.get("end", 0.0)) - float(current_chunk[0].get("start", 0.0))
            
            # Require at least 3 words, and break if (span >= 1.0s or ends_sentence or len >= max_words)
            if len(current_chunk) >= 3 and (span >= 1.0 or ends_sentence or len(current_chunk) >= max_words):
                chunks.append(current_chunk)
                current_chunk = []
            elif len(current_chunk) >= max_words + 1:
                chunks.append(current_chunk)
                current_chunk = []

        if current_chunk:
            chunks.append(current_chunk)

        return chunks

    @classmethod
    def _extract_words_from_segments(
        cls,
        segments: List[Dict[str, Any]],
        clip_start: float,
        clip_end: float
    ) -> List[Dict[str, Any]]:
        """
        Extracts words within the clip window. If segments don't have explicit word-level
        timestamps, generates evenly-spaced word timings from segment duration.
        """
        all_words = []

        for seg in segments:
            seg_start = float(seg.get("start", 0.0))
            seg_end = float(seg.get("end", seg_start + 1.0))

            # Skip segments outside clip range
            if seg_end <= clip_start or seg_start >= clip_end:
                continue

            # Check if segment already has word timestamps
            seg_words = seg.get("words")
            if seg_words and isinstance(seg_words, list) and len(seg_words) > 0:
                for w in seg_words:
                    w_start = float(w.get("start", seg_start))
                    w_end = float(w.get("end", seg_end))
                    if w_end > clip_start and w_start < clip_end:
                        all_words.append({
                            "word": str(w.get("word", "")).strip().upper(),
                            "start": max(0.0, w_start - clip_start),
                            "end": max(0.0, w_end - clip_start)
                        })
            else:
                # Interpolate words from segment text
                raw_text = str(seg.get("text", "")).strip()
                tokens = [t for t in raw_text.split() if t]
                if not tokens:
                    continue

                rel_seg_start = max(0.0, seg_start - clip_start)
                rel_seg_end = max(rel_seg_start + 0.2, min(clip_end - clip_start, seg_end - clip_start))
                seg_dur = rel_seg_end - rel_seg_start
                word_dur = seg_dur / len(tokens)

                for idx, token in enumerate(tokens):
                    w_start = rel_seg_start + idx * word_dur
                    w_end = w_start + word_dur
                    all_words.append({
                        "word": token.upper(),
                        "start": round(w_start, 2),
                        "end": round(w_end, 2)
                    })

        # Ensure monotonically increasing and non-overlapping timestamps
        cleaned_words = []
        for w in all_words:
            if not w["word"]:
                continue
            if w["end"] <= w["start"]:
                w["end"] = w["start"] + 0.3
            cleaned_words.append(w)

        return cleaned_words

    @classmethod
    def generate_hormozi_ass(
        cls,
        segments: List[Dict[str, Any]],
        clip_start: float,
        clip_end: float,
        output_ass_path: str,
        highlight_color: str = COLOR_YELLOW,
        font_size: int = 56,
        is_4k: bool = False
    ) -> str:
        """
        Builds an Advanced SubStation Alpha (.ass) subtitle file where:
        - Words are grouped into short 3-4 word lines.
        - As each word is spoken, it lights up in vibrant highlight color (Yellow / Green).
        """
        os.makedirs(os.path.dirname(os.path.abspath(output_ass_path)), exist_ok=True)
        words = cls._extract_words_from_segments(segments, clip_start, clip_end)

        if not words:
            return ""

        # Scale typography according to resolution
        scaled_font_size = font_size * 2 if is_4k else font_size
        scaled_outline = 7 if is_4k else 4
        scaled_shadow = 4 if is_4k else 2
        scaled_margin_v = 220 if is_4k else 130 # Placed safely above TikTok/Reels description & music tags

        play_res_x = 2160 if is_4k else 1080
        play_res_y = 3840 if is_4k else 1920

        # ASS Header with viral font styles
        ass_content = [
            "[Script Info]",
            "Title: ClipCraft Viral Captions",
            "ScriptType: v4.00+",
            f"PlayResX: {play_res_x}",
            f"PlayResY: {play_res_y}",
            "WrapStyle: 0",
            "ScaledBorderAndShadow: yes",
            "",
            "[V4+ Styles]",
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
            f"Style: Hormozi,Impact,{scaled_font_size},{cls.COLOR_WHITE},&H000000FF,{cls.COLOR_BLACK_OUTLINE},&H80000000,-1,0,0,0,100,100,1,0,1,{scaled_outline},{scaled_shadow},2,30,30,{scaled_margin_v},1",
            "",
            "[Events]",
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
        ]

        chunks = cls._split_into_word_chunks(words, max_words=4)
        clip_dur = max(1.0, float(clip_end - clip_start))

        raw_events = []
        for c_idx, chunk in enumerate(chunks):
            if not chunk:
                continue

            chunk_start = float(chunk[0].get("start", 0.0))
            natural_end = float(chunk[-1].get("end", chunk_start + 0.5))
            next_start = float(chunks[c_idx + 1][0].get("start", clip_dur)) if c_idx + 1 < len(chunks) else clip_dur
            display_end = min(next_start, max(natural_end + 0.4, chunk_start + 1.2))

            # For each word in the chunk, create a timed dialogue event highlighting that word
            for active_idx, active_word in enumerate(chunk):
                w_start_sec = float(active_word["start"])
                if active_idx + 1 < len(chunk):
                    w_end_sec = max(w_start_sec + 0.15, float(chunk[active_idx + 1]["start"]))
                else:
                    w_end_sec = max(w_start_sec + 0.35, display_end)

                # Build styled line: all words white except active word in highlight color
                line_parts = []
                for i, w in enumerate(chunk):
                    w_text = w["word"]
                    if i == active_idx:
                        # Highlight active word with color tag
                        line_parts.append(f"{{\\c{highlight_color}&}}{w_text}{{\\c{cls.COLOR_WHITE}&}}")
                    else:
                        line_parts.append(w_text)

                # Use fixed bottom positioning with \an2\pos(540,1580) so captions NEVER jump vertically
                line_str = f"{{\\an2\\pos(540,1580)}}{' '.join(line_parts)}"
                raw_events.append({
                    "start": w_start_sec,
                    "end": w_end_sec,
                    "text": line_str
                })

        # Strictly enforce non-overlapping timeline between consecutive events
        for i in range(len(raw_events) - 1):
            curr = raw_events[i]
            nxt = raw_events[i + 1]
            if nxt["start"] < curr["start"]:
                nxt["start"] = curr["start"]
            if curr["end"] > nxt["start"]:
                curr["end"] = nxt["start"]
            if curr["end"] <= curr["start"]:
                curr["end"] = round(curr["start"] + 0.15, 2)
                if nxt["start"] < curr["end"]:
                    nxt["start"] = curr["end"]

        for ev in raw_events:
            if ev["end"] <= ev["start"]:
                continue
            w_start = cls._format_ass_time(ev["start"])
            w_end = cls._format_ass_time(ev["end"])
            ass_content.append(f"Dialogue: 0,{w_start},{w_end},Hormozi,,0,0,0,,{ev['text']}")

        with open(output_ass_path, "w", encoding="utf-8") as f:
            f.write("\n".join(ass_content) + "\n")

        return output_ass_path

    @classmethod
    def generate_enhanced_srt(
        cls,
        segments: List[Dict[str, Any]],
        clip_start: float,
        clip_end: float,
        output_srt_path: str,
        highlight_color_hex: str = "#FFE600"
    ) -> str:
        """
        Fallback generator: builds clean SRT with HTML <font color="..."> tags for players
        or FFmpeg builds without libass.
        """
        os.makedirs(os.path.dirname(os.path.abspath(output_srt_path)), exist_ok=True)
        words = cls._extract_words_from_segments(segments, clip_start, clip_end)

        if not words:
            return ""

        chunks = cls._split_into_word_chunks(words, max_words=4)
        srt_lines = []
        counter = 1

        for chunk in chunks:
            for active_idx, active_word in enumerate(chunk):
                s_time = cls._format_srt_time(active_word["start"])
                e_time = cls._format_srt_time(active_word["end"])

                line_parts = []
                for i, w in enumerate(chunk):
                    if i == active_idx:
                        line_parts.append(f'<font color="{highlight_color_hex}"><b>{w["word"]}</b></font>')
                    else:
                        line_parts.append(w["word"])

                srt_lines.append(f"{counter}\n{s_time} --> {e_time}\n{' '.join(line_parts)}\n")
                counter += 1

        with open(output_srt_path, "w", encoding="utf-8") as f:
            f.write("\n".join(srt_lines))

        return output_srt_path
