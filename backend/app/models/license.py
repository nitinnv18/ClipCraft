from datetime import datetime
from typing import Optional, List
from enum import Enum
from pydantic import BaseModel, Field

class LicenseStatus(str, Enum):
    ACTIVE = "active"
    REVOKED = "revoked"
    EXPIRED = "expired"

class LicenseCreateRequest(BaseModel):
    userEmail: Optional[str] = None
    tier: str = Field(default="Studio Pro")
    maxMachines: int = Field(default=1, ge=1, le=10)
    durationDays: int = Field(default=365, ge=1, le=3650)
    notes: Optional[str] = None

class LicenseResponse(BaseModel):
    id: str
    licenseKey: str
    userEmail: Optional[str] = None
    tier: str = "Studio Pro"
    maxMachines: int = 1
    boundHwids: List[str] = []
    status: LicenseStatus = LicenseStatus.ACTIVE
    notes: Optional[str] = None
    expiresAt: datetime
    createdAt: datetime
    lastVerifiedAt: Optional[datetime] = None

class LicenseActivateRequest(BaseModel):
    licenseKey: str
    hwid: str
    deviceName: Optional[str] = None
    osInfo: Optional[str] = None
