from datetime import datetime
from typing import Optional, Dict, Any
from pydantic import BaseModel, EmailStr, Field

class UserBase(BaseModel):
    email: EmailStr
    origin: str = "web"  # "web" | "app"
    tier: str = "free"    # "free" | "creator" | "studio_pro"

class UserCreate(UserBase):
    password: str = Field(..., min_length=6, max_length=72)
    licenseKey: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)

class UserResponse(UserBase):
    id: str
    status: str = "active"
    createdAt: datetime
    licenseKey: Optional[str] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
    license: Optional[Dict[str, Any]] = None
