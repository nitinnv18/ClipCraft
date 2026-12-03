import uuid
import os
import time
import asyncio
import httpx
from datetime import datetime
from typing import Optional, Dict, Any, List, Literal
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Query, Request, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.db.mongodb import get_database
from app.core.utils import format_iso_utc, utc_now
from app.core.logging import logger
from app.core.security import decode_access_token, create_access_token
from app.core.http_client import get_http_client
from app.core.config import settings
from app.api.auth import get_current_user
from app.middleware.rate_limit import limiter, AUTH_LIMIT
from app.models.user import UserResponse
from app.models.license import LicenseActivateRequest
from app.providers.ai.groq_provider import GroqProvider, get_groq_semaphore
from app.services.ranking_engine import ClipRankingEngine

router = APIRouter(prefix="/desktop", tags=["Desktop App Integration"])


async def verify_desktop_client(request: Request) -> Dict[str, Any]:
    """Authenticates Desktop API requests via JWT Bearer token OR active non-expired License+HWID headers."""
    db = get_database()
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        payload = decode_access_token(token)
        if payload and payload.get("sub"):
            user_id = payload.get("sub")
            if db is not None:
                user_doc = await db.users.find_one(
                    {"$or": [{"_id": user_id}, {"email": user_id}]},
                    {"status": 1, "email": 1}
                )
                if user_doc and user_doc.get("status") == "suspended":
                    raise HTTPException(status_code=403, detail="Account suspended.")
            return {"type": "jwt", "userId": user_id, "email": payload.get("email")}

    lic_key = request.headers.get("X-License-Key", "").strip().upper()
    hwid = request.headers.get("X-HWID", "").strip()
    if lic_key and db is not None:
        lic = await db.licenses.find_one({"licenseKey": lic_key, "status": "active"})
        if lic:
            expires_at = lic.get("expiresAt")
            if expires_at and isinstance(expires_at, datetime) and expires_at < utc_now():
                raise HTTPException(status_code=403, detail="This license key has expired.")
            
            bound_hwids = lic.get("boundHwids") or []
            if hwid and hwid not in bound_hwids:
                if len(bound_hwids) < lic.get("maxMachines", 1):
                    bound_hwids.append(hwid)
                    await db.licenses.update_one({"_id": lic["_id"]}, {"$set": {"boundHwids": bound_hwids}})
            return {"type": "license", "licenseKey": lic_key, "hwid": hwid, "email": lic.get("userEmail")}

    raise HTTPException(status_code=401, detail="Desktop authentication or active license required.")

class DesktopJobSyncRequest(BaseModel):
    id: Optional[str] = Field(None, pattern=r"^[a-zA-Z0-9_-]{4,64}$")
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
@limiter.limit(AUTH_LIMIT)
async def activate_desktop_license(req: LicenseActivateRequest, request: Request) -> Dict[str, Any]:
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

            # Enforce email ownership: if license is assigned to an email, reject any other email
            lic_email = (lic.get("userEmail") or "").strip().lower()
            caller_email = (req.userEmail or "").strip().lower()
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("Bearer "):
                jwt_payload = decode_access_token(auth_header.split(" ", 1)[1].strip())
                if jwt_payload and jwt_payload.get("email"):
                    caller_email = str(jwt_payload.get("email")).strip().lower()

            if lic_email and caller_email != lic_email:
                raise HTTPException(status_code=403, detail="This license key is not valid.")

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

            # Sync user tier, licenseKey, and origin="app" in db.users so Admin Panel reflects verified app users
            lic_email = (lic.get("userEmail") or "").strip().lower()
            if lic_email:
                await db.users.update_one(
                    {"email": lic_email},
                    {
                        "$set": {
                            "tier": lic.get("tier", "Studio Pro"),
                            "origin": "app",
                            "licenseKey": key,
                            "updatedAt": now,
                        }
                    }
                )

            # Issue a fresh 30-day JWT token so Desktop doesn't need re-login
            lic_user_id = str(lic.get("userEmail") or key)
            fresh_token = create_access_token(subject=lic_user_id, email=lic_email or None)

            return {
                "success": True,
                "token": fresh_token,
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

# 1b. Silent Online License Heartbeat / Revocation Check
@router.post("/license/verify")
@limiter.limit(AUTH_LIMIT)
async def verify_desktop_license(req: LicenseActivateRequest, request: Request) -> Dict[str, Any]:
    key = req.licenseKey.strip().upper()
    hwid = req.hwid.strip()
    now = utc_now()
    db = get_database()

    if db is None:
        raise HTTPException(status_code=503, detail="Database unavailable.")

    lic = await db.licenses.find_one({"licenseKey": key})
    if not lic:
        raise HTTPException(status_code=404, detail="License key not found or deleted.")

    if lic.get("status") == "revoked":
        raise HTTPException(status_code=403, detail="This license key has been revoked by administration.")

    expires_at = lic.get("expiresAt")
    if expires_at and isinstance(expires_at, datetime) and expires_at < now:
        raise HTTPException(status_code=403, detail="This license key has expired.")

    bound_hwids: List[str] = lic.get("boundHwids") or []
    if hwid not in bound_hwids:
        raise HTTPException(
            status_code=403,
            detail="Hardware binding was reset by admin. Please re-activate your license key."
        )

    await db.licenses.update_one(
        {"_id": lic["_id"]},
        {"$set": {"lastVerifiedAt": now}}
    )
    lic_email = (lic.get("userEmail") or "").strip().lower()
    if lic_email:
        await db.users.update_one(
            {"email": lic_email},
            {
                "$set": {
                    "tier": lic.get("tier", "Studio Pro"),
                    "origin": "app",
                    "licenseKey": key,
                    "updatedAt": now,
                }
            }
        )
    # Issue fresh 30-day JWT token on every heartbeat so Desktop stays authenticated
    lic_email_v = (lic.get("userEmail") or "").strip().lower()
    lic_user_id_v = lic_email_v or key
    fresh_token_v = create_access_token(subject=lic_user_id_v, email=lic_email_v or None)
    return {
        "success": True,
        "token": fresh_token_v,
        "status": "active",
        "tier": lic.get("tier", "Studio Pro"),
        "expiresAt": format_iso_utc(expires_at),
    }

@router.get("/license/user")
async def get_user_active_license(
    email: str = Query(..., description="User Email"),
    current_user: UserResponse = Depends(get_current_user)
) -> Dict[str, Any]:
    clean_email = email.strip().lower()
    if clean_email != current_user.email.strip().lower():
        raise HTTPException(status_code=403, detail="Forbidden: cannot query another user's license.")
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

async def _translate_segments_groq(
    segs: List[Dict[str, Any]],
    target_language: str
) -> List[Dict[str, Any]]:
    if not segs or not target_language or target_language == "auto" or not settings.GROQ_API_KEY:
        return segs

    if target_language == "hi":
        instruction = "Translate every segment into natural conversational Hindi in Devanagari script (हिंदी)."
    elif target_language == "hinglish":
        instruction = "Convert/translate every segment into natural creator-style Roman Hinglish (Hindi in English/Latin letters, e.g. 'Toh bhai aaj hum log yeh try karne wale hain'). NEVER use Devanagari script."
    elif target_language == "en":
        instruction = "Translate every segment into natural, punchy English. NEVER use Devanagari or non-Latin scripts."
    else:
        return segs

    import json
    texts = [str(s.get("text", "")).strip() for s in segs]
    client = await get_http_client()
    async with get_groq_semaphore():
        for model in ("openai/gpt-oss-120b", "openai/gpt-oss-20b", settings.GROQ_CHAT_MODEL):
            try:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.GROQ_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "temperature": 0.2,
                        "messages": [
                            {
                                "role": "system",
                                "content": f"You are a professional subtitle translator. {instruction} Return ONLY valid JSON {{\"texts\": [...]}} with exact length {len(texts)}."
                            },
                            {"role": "user", "content": json.dumps({"texts": texts})},
                        ],
                        "response_format": {"type": "json_object"},
                    },
                    timeout=30.0,
                )
                if resp.status_code == 200:
                    content = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(content)
                    out_texts = parsed.get("texts")
                    if isinstance(out_texts, list) and len(out_texts) == len(segs):
                        return [{**s, "text": str(out_texts[i]).strip()} for i, s in enumerate(segs)]
                elif resp.status_code == 429:
                    await asyncio.sleep(1.5)
            except Exception as e:
                logger.debug(f"Backend segment translation notice ({model}): {e}")
    return segs


# 2. Ultra-Fast Groq AI Moment Detection for Desktop App
@router.post("/detect-moments")
async def detect_desktop_viral_moments(
    file: Optional[UploadFile] = File(None),
    title: str = Form("Desktop Video"),
    duration: float = Form(60.0),
    clipCount: int = Form(5),
    minDuration: int = Form(15),
    maxDuration: int = Form(60),
    language: Optional[str] = Form("auto"),
    _client: Dict[str, Any] = Depends(verify_desktop_client),
) -> Dict[str, Any]:
    """Extracts viral dialogue hooks and timestamps using Groq Whisper + Llama 3.3 for Desktop GPU Slicing."""
    groq_provider = GroqProvider()
    segments = []

    if file and file.filename:
        MAX_AUDIO_BYTES = 25 * 1024 * 1024  # 25 MB Groq Whisper max audio limit
        chunks: List[bytes] = []
        total_read = 0
        try:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_read += len(chunk)
                if total_read > MAX_AUDIO_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Audio file exceeds the 25 MB limit for AI moment detection."
                    )
                chunks.append(chunk)
            audio_bytes = b"".join(chunks)
            if len(audio_bytes) > 0:
                logger.info(f"Desktop requesting Groq Whisper transcription for {len(audio_bytes)} bytes audio...")
                segments = await groq_provider.transcribe_audio_bytes(audio_bytes, file.filename, language=language)
        except HTTPException:
            raise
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

    slice_seg_lists = [[s for s in segments if s.get("end", 0) > c.start and s.get("start", 0) < c.end] for c in ranked]
    if language and language != "auto":
        slice_seg_lists = await asyncio.gather(*[
            _translate_segments_groq(segs, language) if segs else asyncio.sleep(0, result=[])
            for segs in slice_seg_lists
        ])

    slices = []
    for c, slice_segments in zip(ranked, slice_seg_lists):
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
        "transcript": segments,
        "clipCount": len(slices),
        "source": "groq_ai"
    }

# 3. Synchronize Desktop Completed Job to Database & Admin Panel
@router.post("/jobs/sync")
async def sync_desktop_job(
    req: DesktopJobSyncRequest,
    _client: Dict[str, Any] = Depends(verify_desktop_client),
) -> Dict[str, Any]:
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
        "renderMode": "client",
        "channel": "Local Device",
        "videoId": "client_render",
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

_RELEASE_CACHE_TTL_SECONDS = 300
_release_cache: Dict[str, Any] = {"repo": "", "fetched_at": 0.0, "data": None}


def _pick_release_asset(assets: List[Dict[str, Any]], platform: str) -> Optional[Dict[str, Any]]:
    if platform == "mac":
        for ext in (".dmg", ".zip"):
            for a in assets:
                if a.get("name", "").lower().endswith(ext):
                    return a
    elif platform == "win":
        for a in assets:
            if a.get("name", "").lower().endswith(".exe"):
                return a
    return None


async def _fetch_latest_release(repo: str, github_token: str, timeout: float = 10.0) -> Optional[Dict[str, Any]]:
    """Fetch and briefly cache the latest GitHub release metadata to avoid hitting API rate limits."""
    now = time.monotonic()
    if (
        _release_cache["data"] is not None
        and _release_cache["repo"] == repo
        and (now - _release_cache["fetched_at"]) < _RELEASE_CACHE_TTL_SECONDS
    ):
        return _release_cache["data"]

    headers = {"User-Agent": "ClipCraft-Backend"}
    if github_token:
        headers["Authorization"] = f"Bearer {github_token}"

    client = await get_http_client()
    resp = await client.get(f"https://api.github.com/repos/{repo}/releases/latest", headers=headers, timeout=timeout)
    if resp.status_code != 200:
        return None

    data = resp.json()
    _release_cache["repo"] = repo
    _release_cache["fetched_at"] = now
    _release_cache["data"] = data
    return data


# 4. In-App Auto-Update Proxy (Supports 100% PRIVATE GitHub Repositories)
@router.get("/updates/latest")
async def check_desktop_update(
    request: Request,
    platform: Literal["mac", "win"] = "mac",
    currentVersion: str = "1.0.0",
) -> Dict[str, Any]:
    """Secure Proxy for Desktop App In-App Updates.
    Allows repository to stay 100% PRIVATE while hiding GitHub username/URLs from users.
    """
    repo = os.getenv("GITHUB_RELEASE_REPO", "raikishan109/clipcraft-desktop")
    github_token = os.getenv("GITHUB_TOKEN", "")

    try:
        data = await _fetch_latest_release(repo, github_token, timeout=10.0)
        if data:
            latest_tag = (data.get("tag_name") or "").lstrip("v")

            assets = data.get("assets", [])
            target_asset = _pick_release_asset(assets, platform)
            has_update = bool(latest_tag and latest_tag != currentVersion)

            base_url = str(request.base_url).rstrip("/")
            if base_url.startswith("http://") and "onrender.com" in base_url:
                base_url = base_url.replace("http://", "https://", 1)
            proxy_download_url = f"{base_url}/api/desktop/updates/download?platform={platform}"

            return {
                "hasUpdate": has_update,
                "latestVersion": latest_tag,
                "currentVersion": currentVersion,
                "releaseName": data.get("name") or f"Version {latest_tag}",
                "releaseNotes": data.get("body") or "Performance improvements & bug fixes.",
                "downloadUrl": proxy_download_url if target_asset else "",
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


# 5. Private Release Binary Stream Proxy (Used by Website Download Buttons & In-App Updater)
@router.get("/updates/download")
async def download_desktop_release(
    platform: Literal["mac", "win"] = "win",
):
    """Streams the latest Mac (.dmg) or Windows (.exe) installer from the private GitHub release
    without exposing the GitHub repo, username, or token to end users.
    """
    repo = os.getenv("GITHUB_RELEASE_REPO", "raikishan109/clipcraft-desktop")
    github_token = os.getenv("GITHUB_TOKEN", "")

    try:
        rel_data = await _fetch_latest_release(repo, github_token, timeout=15.0)
    except httpx.HTTPError as exc:
        logger.warning(f"Failed to reach GitHub releases API: {exc}")
        raise HTTPException(status_code=503, detail="Unable to reach release server. Please try again shortly.")

    if not rel_data:
        raise HTTPException(status_code=404, detail="No published desktop release found.")

    target_asset = _pick_release_asset(rel_data.get("assets", []), platform)
    if not target_asset:
        raise HTTPException(status_code=404, detail=f"No {platform} installer found in latest release.")

    asset_url = target_asset.get("url")
    file_name = target_asset.get("name") or f"ClipCraft-Studio.{'dmg' if platform == 'mac' else 'exe'}"
    file_size = target_asset.get("size")

    stream_headers = {
        "User-Agent": "ClipCraft-Backend",
        "Accept": "application/octet-stream",
    }
    if github_token:
        stream_headers["Authorization"] = f"Bearer {github_token}"

    async def asset_stream():
        async with httpx.AsyncClient(follow_redirects=True, timeout=300.0) as dl_client:
            async with dl_client.stream("GET", asset_url, headers=stream_headers) as r:
                if r.status_code != 200:
                    raise HTTPException(status_code=502, detail="Failed to stream release asset.")
                async for chunk in r.aiter_bytes(chunk_size=1024 * 128):
                    yield chunk

    resp_headers = {
        "Content-Disposition": f'attachment; filename="{file_name}"',
    }
    if file_size:
        resp_headers["Content-Length"] = str(file_size)

    return StreamingResponse(asset_stream(), media_type="application/octet-stream", headers=resp_headers)
