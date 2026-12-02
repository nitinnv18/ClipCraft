from datetime import datetime
from typing import Optional
from enum import Enum
from pydantic import BaseModel, Field

class LicenseStatus(str, Enum):
    ACTIVE = "active"
    REVOKED = "revoked"
    EXPIRED = "expired"

class LicenseCreateRequest(BaseModel):
    userEmail: str = Field(..., min_length=3, max_length=254)
    tier: str = Field(default="Studio Pro")
    maxMachines: int = Field(default=1, ge=1, le=10)
    durationDays: int = Field(default=365, ge=1, le=3650)
    notes: Optional[str] = None

class LicenseActivateRequest(BaseModel):
    licenseKey: str = Field(..., min_length=4, max_length=64)
    hwid: str = Field(..., min_length=8, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")
    userEmail: Optional[str] = None
    deviceName: Optional[str] = None
    osInfo: Optional[str] = None
