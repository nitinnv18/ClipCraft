import secrets
import string
import uuid
import re
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, HTTPException, Depends, Query, status

from app.db.mongodb import get_database
from app.db.memory_store import memory_store
from app.models.admin import AdminResponse
from app.api.admin.auth import get_current_admin
from app.models.license import LicenseCreateRequest, LicenseResponse, LicenseStatus
from app.core.utils import format_iso_utc, utc_now
from app.core.logging import logger

router = APIRouter(prefix="/licenses", tags=["Admin Licenses"])

def generate_key_string(tier: str = "Studio Pro") -> str:
    prefix = "CLIP-PRO" if "pro" in tier.lower() else "CLIP-STD"
    chars = string.ascii_uppercase + string.digits
    part1 = "".join(secrets.choice(chars) for _ in range(4))
    part2 = "".join(secrets.choice(chars) for _ in range(4))
    part3 = "".join(secrets.choice(chars) for _ in range(4))
    return f"{prefix}-{part1}-{part2}-{part3}"

@router.get("")
async def list_licenses(
    search: Optional[str] = Query(None, description="Search by License Key or User Email"),
    status_filter: Optional[str] = Query(None, alias="status", description="Filter by status (active/revoked/expired)"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    skip = (page - 1) * limit
    now = utc_now()

    if db is not None:
        try:
            query: Dict[str, Any] = {}
            if search:
                s = re.escape(search.strip())
                query["$or"] = [
                    {"licenseKey": {"$regex": s, "$options": "i"}},
                    {"userEmail": {"$regex": s, "$options": "i"}},
                ]
            if status_filter:
                query["status"] = status_filter.lower().strip()

            total = await db.licenses.count_documents(query)
            cursor = db.licenses.find(query).sort("createdAt", -1).skip(skip).limit(limit)
            raw_docs = await cursor.to_list(length=limit)

            licenses = []
            for doc in raw_docs:
                doc_id = str(doc.get("_id", ""))
                expires_at = doc.get("expiresAt")
                lic_status = doc.get("status", "active")
                if expires_at and isinstance(expires_at, datetime) and expires_at < now and lic_status == "active":
                    lic_status = "expired"

                licenses.append({
                    "id": doc_id,
                    "licenseKey": doc.get("licenseKey", ""),
                    "userEmail": doc.get("userEmail") or "Unassigned",
                    "tier": doc.get("tier", "Studio Pro"),
                    "maxMachines": doc.get("maxMachines", 1),
                    "boundHwids": doc.get("boundHwids", []),
                    "status": lic_status,
                    "notes": doc.get("notes") or "",
                    "createdAt": format_iso_utc(doc.get("createdAt")),
                    "expiresAt": format_iso_utc(doc.get("expiresAt")),
                    "lastVerifiedAt": format_iso_utc(doc.get("lastVerifiedAt")),
                })

            return {
                "licenses": licenses,
                "total": total,
                "page": page,
                "limit": limit,
                "pages": (total + limit - 1) // limit if total > 0 else 1
            }
        except Exception as e:
            logger.error(f"Error fetching licenses from MongoDB: {e}")

    # Memory fallback
    return {
        "licenses": [
            {
                "id": "lic_demo_01",
                "licenseKey": "CLIP-PRO-STUDIO-DEMO",
                "userEmail": "admin@clipcraft.app",
                "tier": "Studio Pro (Certified)",
                "maxMachines": 5,
                "boundHwids": [],
                "status": "active",
                "notes": "Default Studio Pro Master License",
                "createdAt": format_iso_utc(now),
                "expiresAt": format_iso_utc(now + timedelta(days=365)),
                "lastVerifiedAt": format_iso_utc(now),
            }
        ],
        "total": 1,
        "page": 1,
        "limit": limit,
        "pages": 1
    }

@router.post("", status_code=status.HTTP_201_CREATED)
async def create_license(
    req: LicenseCreateRequest,
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    now = utc_now()
    expires_at = now + timedelta(days=req.durationDays)
    key_str = generate_key_string(req.tier)
    doc_id = f"lic_{uuid.uuid4().hex[:12]}"

    license_doc = {
        "_id": doc_id,
        "licenseKey": key_str,
        "userEmail": req.userEmail.strip().lower() if req.userEmail else None,
        "tier": req.tier,
        "maxMachines": req.maxMachines,
        "boundHwids": [],
        "status": "active",
        "notes": req.notes,
        "createdAt": now,
        "expiresAt": expires_at,
        "lastVerifiedAt": None,
        "createdByAdmin": current_admin.email,
    }

    if db is not None:
        try:
            await db.licenses.insert_one(license_doc)
            logger.info(f"Admin {current_admin.email} generated new License Key {key_str} ({req.tier})")
        except Exception as e:
            logger.error(f"Error inserting license: {e}")
            raise HTTPException(status_code=500, detail="Failed to save license key.")

    return {
        "success": True,
        "license": {
            "id": doc_id,
            "licenseKey": key_str,
            "userEmail": req.userEmail or "Unassigned",
            "tier": req.tier,
            "maxMachines": req.maxMachines,
            "boundHwids": [],
            "status": "active",
            "notes": req.notes,
            "createdAt": format_iso_utc(now),
            "expiresAt": format_iso_utc(expires_at),
        }
    }

@router.post("/{lic_id}/revoke")
async def revoke_license(
    lic_id: str,
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    if db is not None:
        res = await db.licenses.update_one(
            {"$or": [{"_id": lic_id}, {"licenseKey": lic_id}]},
            {"$set": {"status": "revoked", "updatedAt": utc_now()}}
        )
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="License not found.")
    return {"success": True, "message": "License revoked successfully."}

@router.post("/{lic_id}/activate")
async def reactivate_license(
    lic_id: str,
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    if db is not None:
        res = await db.licenses.update_one(
            {"$or": [{"_id": lic_id}, {"licenseKey": lic_id}]},
            {"$set": {"status": "active", "updatedAt": utc_now()}}
        )
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="License not found.")
    return {"success": True, "message": "License reactivated successfully."}

@router.post("/{lic_id}/unbind")
async def unbind_license_machines(
    lic_id: str,
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    if db is not None:
        res = await db.licenses.update_one(
            {"$or": [{"_id": lic_id}, {"licenseKey": lic_id}]},
            {"$set": {"boundHwids": [], "updatedAt": utc_now()}}
        )
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="License not found.")
    return {"success": True, "message": "Hardware bindings cleared. User can now bind a new PC."}

@router.delete("/{lic_id}")
async def delete_license(
    lic_id: str,
    current_admin: AdminResponse = Depends(get_current_admin)
) -> Dict[str, Any]:
    db = get_database()
    if db is not None:
        res = await db.licenses.delete_one({"$or": [{"_id": lic_id}, {"licenseKey": lic_id}]})
        if res.deleted_count == 0:
            raise HTTPException(status_code=404, detail="License not found.")
    return {"success": True, "message": "License deleted."}
