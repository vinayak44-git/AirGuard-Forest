from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class Node(BaseModel):
    id: str
    name: str
    status: str = "safe" # safe, warning, danger, offline
    lat: float
    lng: float
    battery: float = 100.0
    solar_v: float = 0.0 # Solar panel voltage (charging status)
    temp: float = 25.0
    rssi: int = -50
    last_seen: str
    threat_type: Optional[str] = None # chainsaw, gunshot, smoke_fire, or None
    image_url: Optional[str] = None # Camera frame URL
    camera_status: str = "active" # active, standby, fault
    mic_status: str = "active" # active, monitoring, fault
    ambient_noise: float = 42.0 # ambient decibel levels

class Alert(BaseModel):
    id: str
    node_id: str
    threat_type: str # chainsaw, gunshot, smoke_fire, human
    timestamp: str
    lat: float
    lng: float
    rssi: int
    battery: float
    acknowledged: bool = False
    severity: str = "high" # warning, high, critical
    image_url: Optional[str] = None # Vision AI image URL
    confidence: Optional[float] = None # AI model confidence (e.g. 0.92)
    vision_meta: Optional[dict] = None # Detection labels or bounding boxes
    audio_url: Optional[str] = None # Audio clip URL
    audio_confidence: Optional[float] = None # Audio AI confidence
    audio_meta: Optional[dict] = None # Audio details like decibels, frequency


class TelemetryIngest(BaseModel):
    node_id: str
    battery: float
    solar_v: float
    temp: float
    rssi: int
    camera_status: Optional[str] = None
    mic_status: Optional[str] = None
    ambient_noise: Optional[float] = None

class AlertIngest(BaseModel):
    node_id: str
    threat_type: str
    rssi: int
    battery: float
    image_url: Optional[str] = None
    confidence: Optional[float] = None
    vision_meta: Optional[dict] = None
    audio_url: Optional[str] = None
    audio_confidence: Optional[float] = None
    audio_meta: Optional[dict] = None

