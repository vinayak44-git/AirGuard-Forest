import asyncio
import json
import os
from typing import List
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from datetime import datetime

from .models import Node, Alert, TelemetryIngest, AlertIngest
from .state import state_store

app = FastAPI(title="AirGuard Forest Sentinel API")

# Mount static files folder to serve mock telemetry images/audio clips
static_dir = os.path.join(os.path.dirname(os.path.realpath(__file__)), "static")
os.makedirs(static_dir, exist_ok=True)
app.mount("/static", StaticFiles(directory=static_dir), name="static")

# Enable CORS for React frontend running locally
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this. For hackathon/MVP, allow all.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Keep track of active WebSocket connections
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                # Connection might be closed, disconnect handles it during iteration safely
                pass

manager = ConnectionManager()

@app.get("/")
def read_root():
    return {"status": "online", "message": "AirGuard Forest Sentinel API is running"}

@app.get("/api/nodes", response_model=List[Node])
def get_nodes():
    return state_store.get_nodes()

@app.get("/api/alerts", response_model=List[Alert])
def get_alerts():
    return state_store.alerts

# --- DEVICE INGESTION ENDPOINTS ---

@app.post("/api/ingest/telemetry")
async def ingest_telemetry(data: TelemetryIngest):
    """
    Called by ESP32/Raspberry Pi to report battery, solar, temp, rssi, camera/mic status
    """
    node = state_store.update_telemetry(
        node_id=data.node_id,
        battery=data.battery,
        solar_v=data.solar_v,
        temp=data.temp,
        rssi=data.rssi,
        camera_status=data.camera_status,
        mic_status=data.mic_status,
        ambient_noise=data.ambient_noise
    )
    if not node:
        raise HTTPException(status_code=404, detail=f"Node {data.node_id} not found")
    
    # Broadcast telemetry update to dashboard
    await manager.broadcast({
        "type": "TELEMETRY_UPDATE",
        "node_id": node.id,
        "node": node.model_dump()
    })
    
    return {"status": "success", "message": f"Telemetry updated for {data.node_id}"}

@app.post("/api/ingest/alert")
async def ingest_alert(data: AlertIngest):
    """
    Called by ESP32/Raspberry Pi when local AI model detects chainsaw, gunshot, or wildfire
    """
    alert = state_store.trigger_alert(
        node_id=data.node_id,
        threat_type=data.threat_type,
        rssi=data.rssi,
        battery=data.battery,
        image_url=data.image_url,
        confidence=data.confidence,
        vision_meta=data.vision_meta,
        audio_url=data.audio_url,
        audio_confidence=data.audio_confidence,
        audio_meta=data.audio_meta
    )
    if not alert:
        raise HTTPException(status_code=404, detail=f"Node {data.node_id} not found")
    
    # Get updated node details to send
    node = state_store.nodes[data.node_id]
    
    # Broadcast alert and node status to dashboard
    await manager.broadcast({
        "type": "NEW_ALERT",
        "alert": alert.model_dump(),
        "node": node.model_dump()
    })
    
    return {"status": "success", "alert_id": alert.id}

# --- CONTROL / ACKNOWLEDGE ENDPOINTS ---

@app.post("/api/alerts/acknowledge/{alert_id}")
async def acknowledge_alert(alert_id: str):
    alert = state_store.acknowledge_alert(alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    
    # Broadcast acknowledgment
    node = state_store.nodes[alert.node_id]
    await manager.broadcast({
        "type": "ALERT_ACKNOWLEDGED",
        "alert": alert.model_dump(),
        "node": node.model_dump()
    })
    
    return {"status": "success", "alert": alert}

@app.post("/api/clear")
async def clear_system():
    """
    Resets the dashboard alerts and returns all nodes to 'safe'
    """
    state_store.clear_all()
    await manager.broadcast({
        "type": "SYSTEM_RESET",
        "nodes": state_store.get_nodes()
    })
    return {"status": "success", "message": "System state reset"}

# --- SIMULATION ENDPOINTS (Triggers via dashboard control panel) ---

@app.post("/api/simulate/alert")
async def simulate_alert(data: AlertIngest):
    # Simulate is identical to ingest but provides helpful logging/handling for dashboard test actions
    return await ingest_alert(data)

@app.post("/api/simulate/telemetry")
async def simulate_telemetry(data: TelemetryIngest):
    return await ingest_telemetry(data)

# --- WEBSOCKET ENDPOINT ---

@app.websocket("/ws/alerts")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        # Keep connection open, send initial state on connect
        await websocket.send_json({
            "type": "INITIAL_STATE",
            "nodes": state_store.get_nodes(),
            "alerts": state_store.alerts
        })
        while True:
            # We don't expect messages back from client, but need to read to check for disconnection
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
