from typing import Optional
from pydantic import BaseModel

class SystemSettingsUpdate(BaseModel):
    projectName: Optional[str] = None
    maintenanceMode: Optional[bool] = None
    maintenanceMessage: Optional[str] = None
    supportEmail: Optional[str] = None
    freeTierDailyLimit: Optional[int] = None
    maxClipsPerJob: Optional[int] = None
    maxVideoDurationSeconds: Optional[int] = None
    allowAnonymousPreviews: Optional[bool] = None
    maxConcurrentWorkers: Optional[int] = None
    jobTimeoutSeconds: Optional[int] = None
    maxRetryAttempts: Optional[int] = None
    overlapDeduplicationThreshold: Optional[int] = None
    sentenceSnapBoundarySeconds: Optional[float] = None
    retentionDays: Optional[int] = None
    autoCleanupOrphanedMedia: Optional[bool] = None
    maxUserStorageBytes: Optional[int] = None
    sessionTimeoutMinutes: Optional[int] = None
    requireAdmin2FA: Optional[bool] = None
    maxLoginAttempts: Optional[int] = None
