"""
Smart Face Tracking & Auto-Framing Engine for ClipCraft
Powered by Google MediaPipe BlazeFace (LiteRT / XNNPACK).
Dynamically tracks speaker faces to reframe horizontal 16:9 videos into centered 9:16 vertical clips.
Supports multi-speaker / podcast detection (Auto Top-Bottom Split-Screen).
"""

import os

# Silence matplotlib cache warning in sandbox / container environments
if "MPLCONFIGDIR" not in os.environ:
    os.environ["MPLCONFIGDIR"] = "/tmp/matplotlib_cache"

from typing import Dict, Any, List, Optional, Tuple

try:
    import cv2
    import numpy as np
    import mediapipe as mp
    from mediapipe.tasks import python
    from mediapipe.tasks.python import vision
    HAS_VISION_LIBS = True
except Exception:
    cv2 = None
    np = None
    mp = None
    python = None
    vision = None
    HAS_VISION_LIBS = False

from app.core.logging import logger

class FaceTrackingResult:
    def __init__(
        self,
        crop_x: int,
        crop_y: int,
        crop_w: int,
        crop_h: int,
        is_multi_speaker: bool = False,
        speaker_positions: Optional[List[Dict[str, Any]]] = None,
        crop_filter: str = ""
    ):
        self.crop_x = crop_x
        self.crop_y = crop_y
        self.crop_w = crop_w
        self.crop_h = crop_h
        self.is_multi_speaker = is_multi_speaker
        self.speaker_positions = speaker_positions or []
        self.crop_filter = crop_filter

class SmartFaceTracker:
    """
    State-of-the-art Face Tracker powered by MediaPipe BlazeFace.
    - Samples frames at key intervals (e.g. 1 frame every 0.75-1.0s) for ultra-fast processing (<1s total).
    - Extracts precise bounding boxes for all visible faces in the scene.
    - Automatically calculates dynamic 9:16 crop window centered on the active speaker.
    - Detects multi-speaker podcast layouts (left host + right guest) and builds split-screen filters.
    """

    _detector: Optional[vision.FaceDetector] = None

    @classmethod
    def _get_detector(cls) -> Optional[vision.FaceDetector]:
        if cls._detector is None:
            base_dir = os.path.dirname(os.path.abspath(__file__))
            model_path = os.path.join(base_dir, "models", "blaze_face_short_range.tflite")
            if not os.path.exists(model_path):
                logger.warning(f"MediaPipe face model not found at {model_path}. Fallback to center crop.")
                return None
            try:
                base_options = python.BaseOptions(model_asset_path=model_path)
                options = vision.FaceDetectorOptions(base_options=base_options, min_detection_confidence=0.45)
                cls._detector = vision.FaceDetector.create_from_options(options)
            except Exception as e:
                logger.warning(f"Error initializing MediaPipe FaceDetector: {e}")
                return None
        return cls._detector

    @classmethod
    def analyze_clip_framing(
        cls,
        video_path: str,
        start_time: float,
        duration: float,
        target_aspect_ratio: str = "9:16",
        sample_interval_sec: float = 0.8,
        layout_mode: str = "smart_face"
    ) -> FaceTrackingResult:
        """
        Samples video clip to detect face locations and calculate optimal 9:16 crop window.
        Supports single-speaker auto-centering and multi-speaker dual podcast split-screen.
        Returns precise FFmpeg crop parameters.
        """
        if not HAS_VISION_LIBS or not os.path.exists(video_path) or cv2 is None or np is None:
            return cls._fallback_center_crop(1920, 1080, target_aspect_ratio, layout_mode)

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            return cls._fallback_center_crop(1920, 1080, target_aspect_ratio, layout_mode)

        try:
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            src_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1920)
            src_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 1080)

            # Calculate target crop box dimensions (for 9:16)
            if target_aspect_ratio == "9:16":
                crop_w = int(src_height * (9.0 / 16.0))
                if crop_w % 2 != 0:
                    crop_w -= 1
                crop_h = src_height
            elif target_aspect_ratio == "1:1":
                crop_side = min(src_width, src_height)
                if crop_side % 2 != 0:
                    crop_side -= 1
                crop_w = crop_side
                crop_h = crop_side
            else: # 16:9 / Landscape
                return FaceTrackingResult(
                    crop_x=0, crop_y=0, crop_w=src_width, crop_h=src_height,
                    crop_filter="scale=1920:1080"
                )

            detector = cls._get_detector()
            if detector is None:
                return cls._fallback_center_crop(src_width, src_height, target_aspect_ratio, layout_mode)

            # Sample frames within the clip time range
            # Use finer 0.5s sampling for split_podcast to catch camera angle switches accurately
            effective_interval = 0.5 if layout_mode == "split_podcast" else sample_interval_sec
            start_frame = max(0, int(start_time * fps))
            end_frame = min(total_frames, int((start_time + duration) * fps)) if total_frames > 0 else int((start_time + duration) * fps)
            step_frames = max(1, int(effective_interval * fps))

            detected_face_centers: List[float] = []
            left_speakers: List[Tuple[int, int]] = []
            right_speakers: List[Tuple[int, int]] = []
            frame_timeline: List[Dict[str, Any]] = []
            dual_frame_count = 0

            mid_x = src_width / 2.0
            current_frame_idx = start_frame

            while current_frame_idx < end_frame:
                cap.set(cv2.CAP_PROP_POS_FRAMES, current_frame_idx)
                ret, frame = cap.read()
                if not ret or frame is None:
                    break

                rel_t = max(0.0, (current_frame_idx - start_frame) / fps)
                # Downscale frame to max 480px width before BGR->RGB & MediaPipe for 4x-9x faster inference
                infer_scale = 1.0
                if src_width > 480:
                    infer_scale = 480.0 / float(src_width)
                    small_h = max(1, int(src_height * infer_scale))
                    infer_frame = cv2.resize(frame, (480, small_h), interpolation=cv2.INTER_AREA)
                else:
                    infer_frame = frame

                rgb_frame = cv2.cvtColor(infer_frame, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)

                sample_mode = "single"
                sample_primary_x = mid_x
                sample_left: Optional[Tuple[int, int]] = None
                sample_right: Optional[Tuple[int, int]] = None

                try:
                    detection_result = detector.detect(mp_image)
                    detections = detection_result.detections

                    if detections and len(detections) > 0:
                        sorted_dets = sorted(
                            detections,
                            key=lambda d: d.bounding_box.width * d.bounding_box.height,
                            reverse=True
                        )
                        primary_box = sorted_dets[0].bounding_box
                        center_x = float(primary_box.origin_x + (primary_box.width / 2.0)) / infer_scale
                        detected_face_centers.append(center_x)
                        sample_primary_x = center_x

                        left_cand: Optional[Tuple[int, int]] = None
                        right_cand: Optional[Tuple[int, int]] = None
                        for d in sorted_dets[:2]:
                            bbox = d.bounding_box
                            f_cx = float(bbox.origin_x + (bbox.width / 2.0)) / infer_scale
                            f_cy = float(bbox.origin_y + (bbox.height / 2.0)) / infer_scale
                            if f_cx < mid_x * 0.90 and left_cand is None:
                                left_cand = (int(f_cx), int(f_cy))
                            elif f_cx > mid_x * 1.10 and right_cand is None:
                                right_cand = (int(f_cx), int(f_cy))

                        if left_cand is not None:
                            left_speakers.append(left_cand)
                        if right_cand is not None:
                            right_speakers.append(right_cand)
                        if left_cand is not None and right_cand is not None and (right_cand[0] - left_cand[0] > src_width * 0.20):
                            sample_mode = "dual"
                            sample_left = left_cand
                            sample_right = right_cand
                            dual_frame_count += 1
                except Exception as det_err:
                    logger.debug(f"MediaPipe detection frame notice: {det_err}")

                frame_timeline.append({
                    "t": rel_t,
                    "mode": sample_mode,
                    "primary_x": sample_primary_x,
                    "left": sample_left,
                    "right": sample_right,
                })
                current_frame_idx += step_frames

            # True dual-speaker check: requires faces on BOTH left and right sides with real horizontal separation
            has_two_speakers = False
            if len(left_speakers) >= 1 and len(right_speakers) >= 1:
                l_med = float(np.median([p[0] for p in left_speakers]))
                r_med = float(np.median([p[0] for p in right_speakers]))
                if dual_frame_count >= 1 or (r_med - l_med > src_width * 0.20):
                    has_two_speakers = True

            is_podcast = (layout_mode == "split_podcast") or (has_two_speakers and layout_mode == "smart_face")

            if is_podcast and target_aspect_ratio == "9:16":
                # Wide comfortable framing (aspect ratio 9:8 = 1.125) that preserves full torso and shoulders without cutting sides
                box_aspect = 9.0 / 8.0
                split_crop_h = src_height
                split_crop_w = int(split_crop_h * box_aspect)
                if split_crop_w > int(src_width * 0.54):
                    split_crop_w = int(src_width * 0.54)
                if split_crop_w % 2 != 0:
                    split_crop_w -= 1
                split_crop_h = int(split_crop_w / box_aspect)
                if split_crop_h % 2 != 0:
                    split_crop_h -= 1

                left_avg_x = int(np.median([p[0] for p in left_speakers])) if left_speakers else int(src_width * 0.25)
                left_avg_y = int(np.median([p[1] for p in left_speakers])) if left_speakers else int(src_height * 0.35)
                right_avg_x = int(np.median([p[0] for p in right_speakers])) if right_speakers else int(src_width * 0.75)
                right_avg_y = int(np.median([p[1] for p in right_speakers])) if right_speakers else int(src_height * 0.35)

                # Ensure left speaker is strictly in the left half and right speaker is in right half
                # Speaker 1 (Host) on Top, Speaker 2 (Guest) on Bottom - NEVER the same person in both
                left_center = min(left_avg_x, int(src_width * 0.45))
                right_center = max(right_avg_x, int(src_width * 0.55))

                left_x = int(np.clip(left_center - split_crop_w // 2, 0, max(0, int(src_width * 0.50) - split_crop_w // 2)))
                left_y = int(np.clip(left_avg_y - int(split_crop_h * 0.35), 0, src_height - split_crop_h))

                right_x = int(np.clip(right_center - split_crop_w // 2, min(src_width - split_crop_w, int(src_width * 0.50) - split_crop_w // 2), src_width - split_crop_w))
                right_y = int(np.clip(right_avg_y - int(split_crop_h * 0.35), 0, src_height - split_crop_h))

                if left_x % 2 != 0: left_x -= 1
                if left_y % 2 != 0: left_y -= 1
                if right_x % 2 != 0: right_x -= 1
                if right_y % 2 != 0: right_y -= 1

                split_filter = (
                    f"[0:v]split=2[top_src][bot_src];"
                    f"[top_src]crop={split_crop_w}:{split_crop_h}:{left_x}:{left_y},scale=1080:960[top];"
                    f"[bot_src]crop={split_crop_w}:{split_crop_h}:{right_x}:{right_y},scale=1080:960[bot];"
                    f"[top][bot]vstack=inputs=2,format=yuv420p"
                )

                logger.info(f"🎙️ Multi-speaker podcast framing: Top Left({left_x},{left_y}), Bot Right({right_x},{right_y}) [w={split_crop_w},h={split_crop_h}]")
                return FaceTrackingResult(
                    crop_x=left_x,
                    crop_y=left_y,
                    crop_w=split_crop_w,
                    crop_h=split_crop_h,
                    is_multi_speaker=True,
                    crop_filter=split_filter
                )

            # Single speaker framing: center crop on speaker's smoothed horizontal position
            if detected_face_centers:
                # Use median to eliminate outliers/false positives
                target_center_x = float(np.median(detected_face_centers))
                optimal_crop_x = int(target_center_x - (crop_w / 2.0))
                # Clamp within frame boundaries
                optimal_crop_x = int(np.clip(optimal_crop_x, 0, src_width - crop_w))
                if optimal_crop_x % 2 != 0:
                    optimal_crop_x -= 1

                logger.info(f"🎯 Face Tracking: Centering speaker at X={target_center_x:.1f} (Crop X: {optimal_crop_x})")
                crop_filter = f"crop={crop_w}:{crop_h}:{optimal_crop_x}:0,scale=1080:1920"
                return FaceTrackingResult(
                    crop_x=optimal_crop_x,
                    crop_y=0,
                    crop_w=crop_w,
                    crop_h=crop_h,
                    is_multi_speaker=False,
                    crop_filter=crop_filter
                )

            # Fallback to center if no faces found
            return cls._fallback_center_crop(src_width, src_height, target_aspect_ratio, layout_mode)

        finally:
            cap.release()

    @classmethod
    def _fallback_center_crop(
        cls,
        src_width: int,
        src_height: int,
        target_aspect_ratio: str,
        layout_mode: str = "smart_face"
    ) -> FaceTrackingResult:
        """Returns standard center crop or dual-speaker fallback crop."""
        if layout_mode == "split_podcast" and target_aspect_ratio == "9:16":
            box_aspect = 9.0 / 8.0
            split_crop_h = int(src_height * 0.78)
            if split_crop_h % 2 != 0: split_crop_h -= 1
            split_crop_w = int(split_crop_h * box_aspect)
            if split_crop_w % 2 != 0: split_crop_w -= 1

            left_x = int(np.clip(src_width * 0.28 - split_crop_w // 2, 0, src_width - split_crop_w))
            right_x = int(np.clip(src_width * 0.72 - split_crop_w // 2, 0, src_width - split_crop_w))
            crop_y = int(np.clip(src_height * 0.10, 0, src_height - split_crop_h))
            if left_x % 2 != 0: left_x -= 1
            if right_x % 2 != 0: right_x -= 1
            if crop_y % 2 != 0: crop_y -= 1

            split_filter = (
                f"[0:v]split=2[top_src][bot_src];"
                f"[top_src]crop={split_crop_w}:{split_crop_h}:{left_x}:{crop_y},scale=1080:960[top];"
                f"[bot_src]crop={split_crop_w}:{split_crop_h}:{right_x}:{crop_y},scale=1080:960[bot];"
                f"[top][bot]vstack=inputs=2,format=yuv420p"
            )
            return FaceTrackingResult(
                crop_x=left_x, crop_y=crop_y, crop_w=split_crop_w, crop_h=split_crop_h,
                is_multi_speaker=True,
                crop_filter=split_filter
            )

        if target_aspect_ratio == "9:16":
            crop_w = int(src_height * (9.0 / 16.0))
            if crop_w % 2 != 0:
                crop_w -= 1
            crop_h = src_height
            crop_x = int((src_width - crop_w) / 2.0)
            if crop_x % 2 != 0:
                crop_x -= 1
            return FaceTrackingResult(
                crop_x=crop_x, crop_y=0, crop_w=crop_w, crop_h=crop_h,
                is_multi_speaker=False,
                crop_filter=f"crop={crop_w}:{crop_h}:{crop_x}:0,scale=1080:1920"
            )
        elif target_aspect_ratio == "1:1":
            side = min(src_width, src_height)
            crop_x = int((src_width - side) / 2.0)
            return FaceTrackingResult(
                crop_x=crop_x, crop_y=0, crop_w=side, crop_h=side,
                is_multi_speaker=False,
                crop_filter=f"crop={side}:{side}:{crop_x}:0,scale=1080:1080"
            )
        else:
            return FaceTrackingResult(
                crop_x=0, crop_y=0, crop_w=src_width, crop_h=src_height,
                is_multi_speaker=False,
                crop_filter="scale=1920:1080"
            )
