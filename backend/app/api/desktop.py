import uuid
import os
import httpx
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Request, status
from pydantic import BaseModel

from app.db.mongodb import get_database
from app.core.utils import format_iso_utc, utc_now
from app.core.logging import logger
from app.models.license import LicenseActivateRequest
from app.providers.ai.groq_provider import GroqProvider
from app.services.ranking_engine import ClipRankingEngine

router = APIRouter(prefix="/desktop", tags=["Desktop App Integration"])

class DesktopJobSyncRequest(BaseModel):
    id: Optional[str] = None
    title: str
    fileName: Optional[str] = None
    duration: float
    slicesCount: int
    format: Optional[str] = "9:16"
    renderTimeSeconds: Optional[float] = 0
    hardware: Optional[str] = "Hardware GPU"
    hwid: Optional[str] = None
    userEmail: Optional[str] = None
    status: Optional[str] = "completed"

# 1. License Activation Gate for Desktop PC
@router.post("/license/activate")
async def activate_desktop_license(req: LicenseActivateRequest) -> Dict[str, Any]:
    key = req.licenseKey.strip().upper()
    hwid = req.hwid.strip()
    now = utc_now()
    db = get_database()

    if db is not None:
        try:
            lic = await db.licenses.find_one({"licenseKey": key})
            if not lic:
                raise HTTPException(status_code=404, detail="License key not found in system.")

            if lic.get("status") == "revoked":
                raise HTTPException(status_code=403, detail="This license key has been revoked by administration.")

            expires_at = lic.get("expiresAt")
            if expires_at and isinstance(expires_at, datetime) and expires_at < now:
                raise HTTPException(status_code=403, detail="This license key has expired.")

            bound_hwids: List[str] = lic.get("boundHwids") or []
            max_machines = lic.get("maxMachines", 1)

            if hwid not in bound_hwids:
                if len(bound_hwids) >= max_machines:
                    raise HTTPException(
                        status_code=403,
                        detail=f"Machine limit reached ({len(bound_hwids)}/{max_machines} PCs). Please contact admin to reset hardware bindings."
                    )
                bound_hwids.append(hwid)
                await db.licenses.update_one(
                    {"_id": lic["_id"]},
                    {
                        "$set": {
                            "boundHwids": bound_hwids,
                            "lastVerifiedAt": now,
                            "lastDeviceName": req.deviceName,
                            "lastOsInfo": req.osInfo,
                        }
                    }
                )
            else:
                await db.licenses.update_one(
                    {"_id": lic["_id"]},
                    {"$set": {"lastVerifiedAt": now}}
                )

            return {
                "success": True,
                "license": {
                    "licenseKey": key,
                    "tier": lic.get("tier", "Studio Pro"),
                    "status": "active",
                    "expiresAt": format_iso_utc(expires_at),
                    "hwid": hwid,
                    "userEmail": lic.get("userEmail"),
                }
            }
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"License verification error: {e}")
            raise HTTPException(status_code=500, detail="Database connection error during verification.")

    raise HTTPException(status_code=503, detail="Database connection unavailable. Please check backend connection.")

@router.get("/license/user")
async def get_user_active_license(email: str = Query(..., description="User Email")) -> Dict[str, Any]:
    clean_email = email.strip().lower()
    db = get_database()
    if db is not None:
        try:
            lic = await db.licenses.find_one(
                {"userEmail": clean_email, "status": "active"},
                sort=[("createdAt", -1)]
            )
            if lic:
                return {
                    "success": True,
                    "license": {
                        "licenseKey": lic.get("licenseKey"),
                        "tier": lic.get("tier", "Studio Pro"),
                        "status": "active",
                        "expiresAt": lic.get("expiresAt").isoformat() if hasattr(lic.get("expiresAt"), "isoformat") else str(lic.get("expiresAt")),
                        "userEmail": clean_email
                    }
                }
        except Exception as e:
            logger.error(f"Error querying active license for user: {e}")
    return {"success": False, "message": "No active license found for this user."}

# 2. Ultra-Fast Groq AI Moment Detection for Desktop App
@router.post("/detect-moments")
async def detect_desktop_viral_moments(
    file: Optional[UploadFile] = File(None),
    title: str = Form("Desktop Video"),
    duration: float = Form(60.0),
    clipCount: int = Form(5),
    minDuration: int = Form(15),
    maxDuration: int = Form(60),
    language: Optional[str] = Form("auto")
) -> Dict[str, Any]:
    """Extracts viral dialogue hooks and timestamps using Groq Whisper + Llama 3.3 for Desktop GPU Slicing."""
    groq_provider = GroqProvider()
    segments = []

    if file and file.filename:
        try:
            audio_bytes = await file.read()
            if len(audio_bytes) > 0:
                logger.info(f"Desktop requesting Groq Whisper transcription for {len(audio_bytes)} bytes audio...")
                segments = await groq_provider.transcribe_audio_bytes(audio_bytes, file.filename, language=language)
        except Exception as e:
            logger.warning(f"Notice during audio read/transcribe: {e}")
        finally:
            await file.close()

    candidates = await groq_provider.detect_clips(
        transcript_segments=segments,
        video_duration=duration,
        title=title,
        target_clip_count=clipCount,
        min_duration=minDuration,
        max_duration=maxDuration,
        language=language
    )

    ranked = ClipRankingEngine.filter_and_rank_clips(
        candidates=candidates,
        target_count=clipCount,
        min_duration=minDuration,
        max_duration=maxDuration
    )

    slices = []
    for c in ranked:
        slice_segments = [s for s in segments if s.get("end", 0) > c.start and s.get("start", 0) < c.end]
        slices.append({
            "startTime": round(c.start, 2),
            "duration": round(max(10.0, c.end - c.start), 2),
            "title": c.title,
            "hook": c.hook,
            "score": c.score,
            "segments": slice_segments,
        })

    return {
        "success": True,
        "slices": slices,
        "clipCount": len(slices),
        "source": "groq_ai"
    }

# 3. Synchronize Desktop Completed Job to Database & Admin Panel
@router.post("/jobs/sync")
async def sync_desktop_job(req: DesktopJobSyncRequest) -> Dict[str, Any]:
    job_id = req.id or f"desktop_job_{uuid.uuid4().hex[:10]}"
    now = utc_now()
    db = get_database()

    job_doc = {
        "_id": job_id,
        "title": req.title or "Desktop Video Slices",
        "fileName": req.fileName or "desktop_video.mp4",
        "duration": req.duration,
        "clipCount": req.slicesCount,
        "format": req.format or "9:16",
        "renderTimeSeconds": req.renderTimeSeconds or 0,
        "hardware": req.hardware or "Apple VideoToolbox / NVENC",
        "hwid": req.hwid or "LOCAL_PC",
        "userEmail": req.userEmail or "desktop_user@clipcraft.app",
        "userId": req.hwid or "desktop_client",
        "origin": "app",  # EXPLICITLY TAGGED AS APP
        "status": req.status or "completed",
        "stage": "completed",
        "progress": 100,
        "createdAt": now,
        "completedAt": now,
        "updatedAt": now,
    }

    if db is not None:
        try:
            await db.jobs.update_one(
                {"_id": job_id},
                {"$set": job_doc},
                upsert=True
            )
            logger.info(f"✅ Desktop Job {job_id} synchronized to MongoDB with origin=app ({req.slicesCount} clips)")
        except Exception as e:
            logger.error(f"Error syncing desktop job to MongoDB: {e}")

    return {
        "success": True,
        "jobId": job_id,
        "origin": "app"
    }

# 4. In-App Auto-Update Proxy (Supports 100% PRIVATE GitHub Repositories)
@router.get("/updates/latest")
async def check_desktop_update(
    platform: str = "mac",
    currentVersion: str = "1.0.0"
) -> Dict[str, Any]:
    """Secure Proxy for Desktop App In-App Updates.
    Allows repository to stay 100% PRIVATE while delivering updates seamlessly.
    """
    repo = os.getenv("GITHUB_RELEASE_REPO", "raikishan109/clipcraft-desktop")
    github_token = os.getenv("GITHUB_TOKEN", "")

    headers = {"User-Agent": "ClipCraft-Backend"}
    if github_token:
        headers["Authorization"] = f"Bearer {github_token}"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"https://api.github.com/repos/{repo}/releases/latest", headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                latest_tag = (data.get("tag_name") or "").lstrip("v")
                
                # Match appropriate binary for target OS
                assets = data.get("assets", [])
                target_asset = None
                for a in assets:
                    name = a.get("name", "").lower()
                    if platform == "mac" and (name.endswith(".dmg") or name.endswith(".zip")):
                        target_asset = a
                        break
                    elif platform == "win" and name.endswith(".exe"):
                        target_asset = a
                        break

                has_update = bool(latest_tag and latest_tag != currentVersion)

                return {
                    "hasUpdate": has_update,
                    "latestVersion": latest_tag,
                    "currentVersion": currentVersion,
                    "releaseName": data.get("name") or f"Version {latest_tag}",
                    "releaseNotes": data.get("body") or "Performance improvements & bug fixes.",
                    "downloadUrl": target_asset.get("browser_download_url") if target_asset else (data.get("html_url") or ""),
                    "fileName": target_asset.get("name") if target_asset else f"ClipCraft-{latest_tag}.{'dmg' if platform == 'mac' else 'exe'}",
                    "fileSize": target_asset.get("size") if target_asset else 0,
                }
    except Exception as e:
        logger.warning(f"Notice during update proxy check: {e}")

    return {
        "hasUpdate": False,
        "currentVersion": currentVersion,
        "latestVersion": currentVersion,
    }
