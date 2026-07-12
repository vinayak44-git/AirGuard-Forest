import uuid
from datetime import datetime
from typing import Dict, List, Optional
import threading
from .models import Node, Alert

# Forest coordinates center (e.g., Redwood National Park boundary / Sequoia Reserve)
DEFAULT_NODES = {
    "node_01": Node(
        id="node_01",
        name="Ranger Station Alpha (Base)",
        status="safe",
        lat=41.2086,
        lng=-124.0655,
        battery=98.2,
        solar_v=4.8,
        temp=19.5,
        rssi=-35,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    ),
    "node_02": Node(
        id="node_02",
        name="North Ridge Outlook",
        status="safe",
        lat=41.2252,
        lng=-124.0531,
        battery=85.4,
        solar_v=3.2,
        temp=18.1,
        rssi=-72,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    ),
    "node_03": Node(
        id="node_03",
        name="Redwood Creek Valley",
        status="safe",
        lat=41.1924,
        lng=-124.0822,
        battery=74.1,
        solar_v=2.1,
        temp=21.4,
        rssi=-81,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    ),
    "node_04": Node(
        id="node_04",
        name="Tall Trees Canopy Node",
        status="safe",
        lat=41.2011,
        lng=-124.0398,
        battery=91.0,
        solar_v=4.1,
        temp=20.2,
        rssi=-68,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    ),
    "node_05": Node(
        id="node_05",
        name="Lost Man Creek Trail",
        status="safe",
        lat=41.2381,
        lng=-124.0768,
        battery=52.8,
        solar_v=0.8,
        temp=17.8,
        rssi=-89,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    ),
    "node_06": Node(
        id="node_06",
        name="Bald Hills Crossing",
        status="safe",
        lat=41.1765,
        lng=-124.0289,
        battery=89.5,
        solar_v=3.9,
        temp=22.6,
        rssi=-60,
        last_seen=datetime.now().isoformat(),
        threat_type=None
    )
}

class SystemState:
    def __init__(self):
        self.nodes: Dict[str, Node] = DEFAULT_NODES.copy()
        self.alerts: List[Alert] = []
        self.lock = threading.Lock()

    def get_nodes(self) -> List[Node]:
        with self.lock:
            # Auto-offline check if not seen in 60s (not enabled for mock demo stability, but good logic)
            return list(self.nodes.values())

    def update_telemetry(self, node_id: str, battery: float, solar_v: float, temp: float, rssi: int,
                         camera_status: Optional[str] = None, mic_status: Optional[str] = None,
                         ambient_noise: Optional[float] = None) -> Optional[Node]:
        with self.lock:
            if node_id in self.nodes:
                node = self.nodes[node_id]
                node.battery = round(battery, 1)
                node.solar_v = round(solar_v, 2)
                node.temp = round(temp, 1)
                node.rssi = rssi
                node.last_seen = datetime.now().isoformat()
                if camera_status:
                    node.camera_status = camera_status
                if mic_status:
                    node.mic_status = mic_status
                if ambient_noise is not None:
                    node.ambient_noise = round(ambient_noise, 1)
                # If node was offline, recover to safe if no active threat
                if node.status == "offline":
                    node.status = "safe"
                return node
            return None

    def trigger_alert(self, node_id: str, threat_type: str, rssi: int, battery: float, 
                      image_url: Optional[str] = None, confidence: Optional[float] = None, 
                      vision_meta: Optional[dict] = None,
                      audio_url: Optional[str] = None, audio_confidence: Optional[float] = None,
                      audio_meta: Optional[dict] = None) -> Optional[Alert]:
        with self.lock:
            if node_id in self.nodes:
                node = self.nodes[node_id]
                node.status = "danger"
                node.threat_type = threat_type
                node.last_seen = datetime.now().isoformat()
                node.rssi = rssi
                node.battery = round(battery, 1)
                
                # Attach mock images and audio for simulation dashboard testing if no inputs provided
                if not image_url and not audio_url:
                    if threat_type == "smoke_fire":
                        image_url = "http://localhost:8000/static/mock_wildfire.jpg"
                        confidence = 0.94
                        vision_meta = {"classes": ["smoke", "fire"], "model": "YOLOv8-Forest", "bbox": [100, 120, 250, 180]}
                    elif threat_type == "chainsaw":
                        image_url = "http://localhost:8000/static/mock_chainsaw.jpg"
                        confidence = 0.88
                        vision_meta = {"classes": ["chainsaw", "human"], "model": "YOLOv8-Forest", "bbox": [150, 160, 200, 180]}
                        audio_url = "http://localhost:8000/static/mock_chainsaw.wav"
                        audio_confidence = 0.92
                        audio_meta = {"frequency": "1200 Hz", "db": 95.4, "model": "EdgeNet-Audio-V2", "duration": 4.5}
                    elif threat_type == "gunshot":
                        image_url = "http://localhost:8000/static/mock_gunshot.jpg"
                        confidence = 0.76
                        vision_meta = {"classes": ["human"], "model": "YOLOv8-Forest", "bbox": [320, 200, 80, 140]}
                        audio_url = "http://localhost:8000/static/mock_gunshot.wav"
                        audio_confidence = 0.98
                        audio_meta = {"frequency": "2400 Hz", "db": 118.2, "model": "EdgeNet-Audio-V2", "duration": 2.1}
                
                node.image_url = image_url
                alert_id = str(uuid.uuid4())
                severity = "critical" if threat_type in ["chainsaw", "gunshot"] else "high"
                
                alert = Alert(
                    id=alert_id,
                    node_id=node_id,
                    threat_type=threat_type,
                    timestamp=datetime.now().isoformat(),
                    lat=node.lat,
                    lng=node.lng,
                    rssi=rssi,
                    battery=node.battery,
                    acknowledged=False,
                    severity=severity,
                    image_url=image_url,
                    confidence=confidence,
                    vision_meta=vision_meta,
                    audio_url=audio_url,
                    audio_confidence=audio_confidence,
                    audio_meta=audio_meta
                )
                self.alerts.insert(0, alert) # Prepend to show newest first
                return alert
            return None

    def acknowledge_alert(self, alert_id: str) -> Optional[Alert]:
        with self.lock:
            for alert in self.alerts:
                if alert.id == alert_id:
                    alert.acknowledged = True
                    # Check if node has any other unacknowledged alerts. If none, reset node status to safe
                    node_id = alert.node_id
                    active_threats = [a for a in self.alerts if a.node_id == node_id and not a.acknowledged]
                    if not active_threats and node_id in self.nodes:
                        self.nodes[node_id].status = "safe"
                        self.nodes[node_id].threat_type = None
                        self.nodes[node_id].image_url = None
                    return alert
            return None

    def clear_all(self):
        with self.lock:
            self.alerts.clear()
            for node_id, node in self.nodes.items():
                node.status = "safe"
                node.threat_type = None
                node.battery = DEFAULT_NODES[node_id].battery
                node.solar_v = DEFAULT_NODES[node_id].solar_v
                node.temp = DEFAULT_NODES[node_id].temp
                node.rssi = DEFAULT_NODES[node_id].rssi
                node.camera_status = "active"
                node.mic_status = "active"
                node.ambient_noise = 42.0
                node.last_seen = datetime.now().isoformat()

state_store = SystemState()
