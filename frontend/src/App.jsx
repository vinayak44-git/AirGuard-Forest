import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Volume2, 
  VolumeX, 
  RefreshCw, 
  AlertTriangle, 
  Battery, 
  Sun, 
  Thermometer, 
  Wifi, 
  CheckCircle, 
  MapPin, 
  Flame, 
  Music, 
  Radio, 
  Send, 
  Navigation,
  Activity,
  Layers,
  Clock,
  Compass,
  Zap
} from 'lucide-react';

// Coordinates scaling bounds based on Redwood National Park Node locations
const MAP_BOUNDS = {
  minLat: 41.1700,
  maxLat: 41.2450,
  minLng: -124.0900,
  maxLng: -124.0200
};

export default function App() {
  const [nodes, setNodes] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [droneDispatchedAlertId, setDroneDispatchedAlertId] = useState(null);
  
  // Telemetry Simulator states
  const [simNodeId, setSimNodeId] = useState('node_02');
  const [simBattery, setSimBattery] = useState(85);
  const [simSolar, setSimSolar] = useState(3.5);
  const [simTemp, setSimTemp] = useState(20);
  const [simRssi, setSimRssi] = useState(-70);
  
  const ws = useRef(null);

  // Play synthetic alarm sound using Web Audio API
  const playAlarm = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const audioCtx = new AudioCtx();
      
      const playBeep = (freq, duration, delay) => {
        setTimeout(() => {
          const osc = audioCtx.createOscillator();
          const gainNode = audioCtx.createGain();
          
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(freq / 2, audioCtx.currentTime + duration);
          
          gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
          
          osc.connect(gainNode);
          gainNode.connect(audioCtx.destination);
          
          osc.start();
          osc.stop(audioCtx.currentTime + duration);
        }, delay);
      };

      playBeep(880, 0.4, 0);
      playBeep(1200, 0.5, 180);
      playBeep(880, 0.4, 360);
    } catch (e) {
      console.warn("AudioContext failed to start:", e);
    }
  };

  // Connect WebSockets
  const connectWebSocket = () => {
    console.log("Connecting WebSocket...");
    ws.current = new WebSocket('ws://localhost:8000/ws/alerts');

    ws.current.onopen = () => {
      setConnected(true);
      console.log("WebSocket connected.");
    };

    ws.current.onmessage = (event) => {
      const message = JSON.parse(event.data);
      console.log("WS Message:", message);
      
      switch (message.type) {
        case 'INITIAL_STATE':
          setNodes(message.nodes);
          setAlerts(message.alerts);
          if (message.nodes.length > 0) {
            setSelectedNodeId(message.nodes[0].id);
          }
          break;
          
        case 'TELEMETRY_UPDATE':
          setNodes(prev => prev.map(n => n.id === message.node_id ? message.node : n));
          break;
          
        case 'NEW_ALERT':
          playAlarm();
          // Update the alert list and the specific node's state
          setAlerts(prev => [message.alert, ...prev]);
          setNodes(prev => prev.map(n => n.id === message.node.id ? message.node : n));
          break;
          
        case 'ALERT_ACKNOWLEDGED':
          setAlerts(prev => prev.map(a => a.id === message.alert.id ? message.alert : a));
          setNodes(prev => prev.map(n => n.id === message.node.id ? message.node : n));
          break;
          
        case 'SYSTEM_RESET':
          setAlerts([]);
          setNodes(message.nodes);
          break;
          
        default:
          break;
      }
    };

    ws.current.onclose = () => {
      setConnected(false);
      console.log("WebSocket disconnected. Reconnecting in 3s...");
      setTimeout(connectWebSocket, 3000);
    };

    ws.current.onerror = (err) => {
      console.error("WS error:", err);
      ws.current.close();
    };
  };

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (ws.current) ws.current.close();
    };
  }, []);

  // REST API calls
  const handleAcknowledge = async (alertId) => {
    try {
      const res = await fetch(`http://localhost:8000/api/alerts/acknowledge/${alertId}`, {
        method: 'POST'
      });
      if (res.ok) {
        console.log(`Alert ${alertId} acknowledged.`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleReset = async () => {
    try {
      await fetch('http://localhost:8000/api/clear', { method: 'POST' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleSimulateAlert = async (threatType) => {
    try {
      await fetch('http://localhost:8000/api/simulate/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node_id: simNodeId,
          threat_type: threatType,
          rssi: simRssi,
          battery: simBattery
        })
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleSimulateTelemetry = async (e) => {
    e.preventDefault();
    try {
      await fetch('http://localhost:8000/api/simulate/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node_id: simNodeId,
          battery: parseFloat(simBattery),
          solar_v: parseFloat(simSolar),
          temp: parseFloat(simTemp),
          rssi: parseInt(simRssi)
        })
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDispatchDrone = (alertId) => {
    setDroneDispatchedAlertId(alertId);
    setTimeout(() => setDroneDispatchedAlertId(null), 4000);
  };

  // Convert lat/lng to local SVG map coordinates
  const scaleCoords = (lat, lng, width = 760, height = 460) => {
    const { minLat, maxLat, minLng, maxLng } = MAP_BOUNDS;
    const padding = 50;
    
    // Linear interpolation
    const x = padding + ((lng - minLng) / (maxLng - minLng)) * (width - 2 * padding);
    // In SVG, y is 0 at top, so flip the y scale
    const y = padding + (1 - (lat - minLat) / (maxLat - minLat)) * (height - 2 * padding);
    
    return { x: Math.round(x), y: Math.round(y) };
  };

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  // Mesh connectivity logic (Nodes connect to Central Base station node_01, or via other hops)
  // Let's define the mesh links
  const meshLinks = [
    { from: "node_02", to: "node_01" }, // North -> Base
    { from: "node_03", to: "node_01" }, // Valley -> Base
    { from: "node_04", to: "node_01" }, // Tall Trees -> Base
    { from: "node_05", to: "node_02" }, // Lost Man -> North (mesh relay)
    { from: "node_06", to: "node_04" }  // Bald Hills -> Tall Trees (mesh relay)
  ];

  return (
    <div style={{ padding: '20px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', height: '100%', gap: '20px' }}>
      
      {/* HEADER SECTION */}
      <header className="glass-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ padding: '8px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid var(--accent-safe)', borderRadius: '8px' }}>
            <Shield style={{ color: 'var(--accent-safe)', width: '24px', height: '24px' }} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.02em', background: 'linear-gradient(90deg, #f0fdf4, #10b981)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>AIRGUARD FOREST</h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Acoustic Deforestation & Wildfire Sentinel</p>
          </div>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Status Indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', background: 'rgba(8, 13, 10, 0.4)', borderRadius: '20px', border: '1px solid var(--border-color)', fontSize: '0.8rem', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: connected ? 'var(--accent-safe)' : 'var(--accent-warning)', boxShadow: connected ? '0 0 8px var(--accent-safe)' : '0 0 8px var(--accent-warning)', display: 'inline-block' }}></span>
            <span style={{ fontFamily: 'var(--font-mono)', color: connected ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
              {connected ? 'WS_CONNECTED' : 'WS_CONNECTING...'}
            </span>
          </div>

          {/* Sound Toggle */}
          <button className="btn-glass" onClick={() => setSoundEnabled(!soundEnabled)} title={soundEnabled ? "Mute alert sounds" : "Enable alert sounds"}>
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span style={{ fontSize: '0.85rem' }}>{soundEnabled ? 'AUDIO_ON' : 'AUDIO_MUTED'}</span>
          </button>

          {/* Reset System */}
          <button className="btn-glass danger" onClick={handleReset} title="Clear alerts and return nodes to safe">
            <RefreshCw size={18} />
            <span style={{ fontSize: '0.85rem' }}>RESET_DEMO</span>
          </button>
        </div>
      </header>

      {/* DASHBOARD LAYOUT GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr 340px', gap: '20px', flexGrow: 1, minHeight: 0 }}>
        
        {/* LEFT COLUMN: Node List & Health */}
        <section className="glass-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            <Activity size={16} style={{ color: 'var(--accent-safe)' }} />
            <h2 style={{ fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Node Telemetry Network</h2>
          </div>
          
          <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', flexGrow: 1, paddingRight: '4px' }}>
            {nodes.map(node => {
              const hasAlert = alerts.some(a => a.node_id === node.id && !a.acknowledged);
              const isSelected = selectedNodeId === node.id;
              
              let statusColorClass = 'safe';
              if (node.status === 'danger') statusColorClass = 'danger';
              if (node.status === 'warning') statusColorClass = 'warning';
              if (node.status === 'offline') statusColorClass = 'offline';

              return (
                <div 
                  key={node.id} 
                  onClick={() => setSelectedNodeId(node.id)}
                  style={{
                    padding: '12px',
                    borderRadius: '8px',
                    background: isSelected ? 'rgba(30, 58, 47, 0.25)' : 'rgba(14, 23, 18, 0.4)',
                    border: isSelected ? '1px solid var(--accent-safe)' : '1px solid var(--border-color)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                  className={node.status === 'danger' ? 'animate-threat-pulse' : ''}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        {node.id.toUpperCase()}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {node.name}
                      </span>
                    </div>
                    <span className={`status-badge ${statusColorClass}`}>{node.status}</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Battery size={12} style={{ color: node.battery > 50 ? 'var(--accent-safe)' : 'var(--accent-danger)' }} />
                      <span className="telemetry-value">{node.battery}%</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Sun size={12} style={{ color: 'var(--accent-warning)' }} />
                      <span className="telemetry-value">{node.solar_v}V</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Thermometer size={12} style={{ color: 'var(--text-muted)' }} />
                      <span className="telemetry-value">{node.temp}°C</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Wifi size={12} style={{ color: 'var(--accent-link)' }} />
                      <span className="telemetry-value">{node.rssi} dBm</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* CENTER COLUMN: Interactive SVG Mesh Map & HUD */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '20px', minHeight: 0 }}>
          
          {/* MAP */}
          <div className="map-container map-grid-bg radar-scan-overlay" style={{ flexGrow: 1, border: '1px solid var(--border-color)', minHeight: '320px', position: 'relative' }}>
            <div style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 10, display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(8, 13, 10, 0.7)', padding: '6px 12px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
              <Compass size={14} className="animate-spin-slow" style={{ color: 'var(--accent-safe)' }} />
              <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>REDWOOD_SECTOR_GRID</span>
            </div>

            <svg viewBox="0 0 760 460" style={{ width: '100%', height: '100%' }}>
              {/* Background topological decoration */}
              <circle cx="380" cy="230" r="180" fill="none" stroke="rgba(30, 58, 47, 0.1)" strokeWidth="1" />
              <circle cx="380" cy="230" r="280" fill="none" stroke="rgba(30, 58, 47, 0.05)" strokeWidth="1" />
              
              {/* Draw Mesh Links */}
              {meshLinks.map((link, idx) => {
                const nodeFrom = nodes.find(n => n.id === link.from);
                const nodeTo = nodes.find(n => n.id === link.to);
                if (!nodeFrom || !nodeTo) return null;
                
                const cFrom = scaleCoords(nodeFrom.lat, nodeFrom.lng);
                const cTo = scaleCoords(nodeTo.lat, nodeTo.lng);
                
                // Color link based on source node status
                let linkColor = 'rgba(30, 58, 47, 0.4)';
                if (nodeFrom.status === 'danger') linkColor = 'rgba(239, 68, 68, 0.5)';
                else if (nodeFrom.status === 'warning') linkColor = 'rgba(245, 158, 11, 0.5)';
                
                return (
                  <g key={`link-${idx}`}>
                    {/* Background line */}
                    <line 
                      x1={cFrom.x} 
                      y1={cFrom.y} 
                      x2={cTo.x} 
                      y2={cTo.y} 
                      stroke={linkColor} 
                      strokeWidth={nodeFrom.status === 'danger' ? "2" : "1.5"} 
                    />
                    {/* Glowing transmission flow */}
                    <line 
                      x1={cFrom.x} 
                      y1={cFrom.y} 
                      x2={cTo.x} 
                      y2={cTo.y} 
                      stroke={nodeFrom.status === 'danger' ? 'var(--accent-danger)' : 'var(--accent-safe)'} 
                      strokeWidth="1.5"
                      className="animate-signal-flow"
                      style={{ opacity: nodeFrom.status === 'offline' ? 0 : 0.6 }}
                    />
                  </g>
                );
              })}

              {/* Draw Nodes */}
              {nodes.map(node => {
                const c = scaleCoords(node.lat, node.lng);
                const isSelected = selectedNodeId === node.id;
                
                let glowColor = 'var(--accent-safe-glow)';
                let dotColor = 'var(--accent-safe)';
                if (node.status === 'danger') {
                  glowColor = node.threat_type === 'gunshot' ? 'var(--accent-critical-glow)' : 'var(--accent-danger-glow)';
                  dotColor = node.threat_type === 'gunshot' ? 'var(--accent-critical)' : 'var(--accent-danger)';
                } else if (node.status === 'warning') {
                  glowColor = 'var(--accent-warning-glow)';
                  dotColor = 'var(--accent-warning)';
                } else if (node.status === 'offline') {
                  glowColor = 'var(--accent-offline-glow)';
                  dotColor = 'var(--accent-offline)';
                }

                return (
                  <g 
                    key={node.id} 
                    transform={`translate(${c.x}, ${c.y})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Pulsing Alert Radar */}
                    {node.status === 'danger' && (
                      <circle 
                        cx="0" 
                        cy="0" 
                        r="35" 
                        fill="none" 
                        stroke={dotColor} 
                        strokeWidth="1.5"
                        className="animate-radar"
                      />
                    )}
                    
                    {/* Selected Node Ring */}
                    {isSelected && (
                      <circle 
                        cx="0" 
                        cy="0" 
                        r="14" 
                        fill="none" 
                        stroke="var(--text-primary)" 
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                      />
                    )}
                    
                    {/* Node Glow Outer */}
                    <circle cx="0" cy="0" r="10" fill={glowColor} />
                    
                    {/* Node Center Dot */}
                    <circle cx="0" cy="0" r="5.5" fill={dotColor} />
                    
                    {/* Label */}
                    <text 
                      x="10" 
                      y="4" 
                      fill={isSelected ? '#ffffff' : 'var(--text-secondary)'} 
                      fontSize="9" 
                      fontWeight={isSelected ? 'bold' : 'normal'}
                      fontFamily="var(--font-mono)"
                    >
                      {node.id.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* TELEMETRY HUD CARD */}
          <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {selectedNode ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <MapPin size={16} style={{ color: 'var(--accent-safe)' }} />
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {selectedNode.id.toUpperCase()} - {selectedNode.name}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    LAST_SEEN: {new Date(selectedNode.last_seen).toLocaleTimeString()}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
                  
                  {/* Battery */}
                  <div style={{ background: 'rgba(8, 13, 10, 0.4)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      <Battery size={16} />
                    </div>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>BATTERY</p>
                    <p className="telemetry-value" style={{ fontSize: '1rem', color: selectedNode.battery > 30 ? 'var(--text-primary)' : 'var(--accent-danger)' }}>
                      {selectedNode.battery}%
                    </p>
                  </div>

                  {/* Solar Voltage */}
                  <div style={{ background: 'rgba(8, 13, 10, 0.4)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--accent-warning)', marginBottom: '4px' }}>
                      <Sun size={16} />
                    </div>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>SOLAR_CELL</p>
                    <p className="telemetry-value" style={{ fontSize: '1rem' }}>
                      {selectedNode.solar_v} V
                    </p>
                  </div>

                  {/* Temperature */}
                  <div style={{ background: 'rgba(8, 13, 10, 0.4)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      <Thermometer size={16} />
                    </div>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>TEMP</p>
                    <p className="telemetry-value" style={{ fontSize: '1rem' }}>
                      {selectedNode.temp} °C
                    </p>
                  </div>

                  {/* Signal RSSI */}
                  <div style={{ background: 'rgba(8, 13, 10, 0.4)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-color)', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--accent-link)', marginBottom: '4px' }}>
                      <Wifi size={16} />
                    </div>
                    <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>SIGNAL_RSSI</p>
                    <p className="telemetry-value" style={{ fontSize: '1rem', color: selectedNode.rssi > -80 ? 'var(--text-primary)' : 'var(--accent-warning)' }}>
                      {selectedNode.rssi} dBm
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  <span>GPS_COORDS: {selectedNode.lat.toFixed(4)}, {selectedNode.lng.toFixed(4)}</span>
                  <span>NODE_PATH: Direct connection via Base Station Mesh</span>
                </div>
              </>
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                Select a node to inspect its telemetry HUD parameters.
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Sentinel Warning Ticker */}
        <section className="glass-panel" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            <AlertTriangle size={16} style={{ color: alerts.some(a => !a.acknowledged) ? 'var(--accent-danger)' : 'var(--text-muted)' }} />
            <h2 style={{ fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Sentinel Alert Log</h2>
          </div>

          <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', flexGrow: 1, paddingRight: '4px' }}>
            {alerts.length > 0 ? (
              alerts.map(alert => {
                let threatIcon = <AlertTriangle size={16} />;
                let threatLabel = alert.threat_type.toUpperCase();
                let borderStyle = '1px solid var(--border-color)';
                let bgStyle = 'rgba(14, 23, 18, 0.4)';

                if (alert.threat_type === 'chainsaw') {
                  threatIcon = <Zap size={16} style={{ color: 'var(--accent-danger)' }} />;
                  threatLabel = "⛓️ Chainsaw Acoustic Event";
                } else if (alert.threat_type === 'gunshot') {
                  threatIcon = <Music size={16} style={{ color: 'var(--accent-critical)' }} />;
                  threatLabel = "💥 Gunshot Acoustic Event";
                } else if (alert.threat_type === 'smoke_fire') {
                  threatIcon = <Flame size={16} style={{ color: 'var(--accent-warning)' }} />;
                  threatLabel = "🔥 Wildfire Visual Threat";
                }

                if (!alert.acknowledged) {
                  borderStyle = alert.threat_type === 'gunshot' 
                    ? '1px solid var(--accent-critical)' 
                    : '1px solid var(--accent-danger)';
                  bgStyle = 'rgba(239, 68, 68, 0.05)';
                }

                return (
                  <div 
                    key={alert.id}
                    style={{
                      padding: '12px',
                      borderRadius: '8px',
                      background: bgStyle,
                      border: borderStyle,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {threatIcon}
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: alert.acknowledged ? 'var(--text-secondary)' : 'var(--text-primary)' }}>
                          {threatLabel}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {new Date(alert.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                      <span>Location: {alert.node_id.toUpperCase()}</span>
                      <span>Signal: {alert.rssi} dBm</span>
                    </div>

                    {!alert.acknowledged ? (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                        <button 
                          className="btn-glass" 
                          style={{ flexGrow: 1, padding: '4px 8px', fontSize: '0.75rem', justifyContent: 'center' }}
                          onClick={() => handleAcknowledge(alert.id)}
                        >
                          <CheckCircle size={12} style={{ color: 'var(--accent-safe)' }} />
                          <span>ACKNOWLEDGE</span>
                        </button>
                        <button 
                          className="btn-glass danger" 
                          style={{ flexGrow: 1, padding: '4px 8px', fontSize: '0.75rem', justifyContent: 'center' }}
                          onClick={() => handleDispatchDrone(alert.id)}
                          disabled={droneDispatchedAlertId === alert.id}
                        >
                          <Navigation size={12} style={{ transform: 'rotate(45deg)' }} />
                          <span>{droneDispatchedAlertId === alert.id ? 'DISPATCHED' : 'DISPATCH'}</span>
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--accent-safe)', fontSize: '0.7rem', fontWeight: 600, marginTop: '2px' }}>
                        <CheckCircle size={12} />
                        <span>RESOLVED & SECURED</span>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', gap: '12px', padding: '24px' }}>
                <CheckCircle size={32} style={{ color: 'rgba(16, 185, 129, 0.2)' }} />
                <p style={{ fontSize: '0.85rem', textAlign: 'center' }}>No active threats detected. Forest canopy reports safe status levels.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* SIMULATOR Drawer and Control Suite */}
      <footer className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
          <Zap size={16} style={{ color: 'var(--accent-warning)' }} />
          <h2 style={{ fontSize: '0.9rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Sentinel Simulation & Test Suite</h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 1fr', gap: '20px' }}>
          {/* Select Sim Node */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>TARGET_SIM_NODE</label>
            <select 
              value={simNodeId} 
              onChange={e => setSimNodeId(e.target.value)}
              style={{
                background: 'rgba(8, 13, 10, 0.6)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '8px',
                borderRadius: '6px',
                fontSize: '0.85rem',
                fontFamily: 'var(--font-mono)',
                outline: 'none'
              }}
            >
              {nodes.map(n => (
                <option key={n.id} value={n.id}>
                  {n.id.toUpperCase()} ({n.name.substring(0, 15)}...)
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>TRIGGER_AI_ALERT</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button 
                  className="btn-glass" 
                  style={{ flexGrow: 1, padding: '6px 8px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '0' }}
                  onClick={() => handleSimulateAlert('chainsaw')}
                >
                  <span>Chainsaw</span>
                </button>
                <button 
                  className="btn-glass" 
                  style={{ flexGrow: 1, padding: '6px 8px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '0' }}
                  onClick={() => handleSimulateAlert('gunshot')}
                >
                  <span>Gunshot</span>
                </button>
                <button 
                  className="btn-glass" 
                  style={{ flexGrow: 1, padding: '6px 8px', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '0' }}
                  onClick={() => handleSimulateAlert('smoke_fire')}
                >
                  <span>Smoke</span>
                </button>
              </div>
            </div>
          </div>

          {/* Telemetry Sliders */}
          <form onSubmit={handleSimulateTelemetry} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 20px', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>BATTERY</span>
                <span className="telemetry-value">{simBattery}%</span>
              </div>
              <input 
                type="range" min="0" max="100" 
                value={simBattery} onChange={e => setSimBattery(parseInt(e.target.value))}
                style={{ accentColor: 'var(--accent-safe)', height: '4px', cursor: 'pointer' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>SOLAR_VOLTAGE</span>
                <span className="telemetry-value">{simSolar}V</span>
              </div>
              <input 
                type="range" min="0.0" max="5.0" step="0.1" 
                value={simSolar} onChange={e => setSimSolar(parseFloat(e.target.value))}
                style={{ accentColor: 'var(--accent-warning)', height: '4px', cursor: 'pointer' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>TEMPERATURE</span>
                <span className="telemetry-value">{simTemp}°C</span>
              </div>
              <input 
                type="range" min="5" max="45" 
                value={simTemp} onChange={e => setSimTemp(parseInt(e.target.value))}
                style={{ accentColor: 'var(--text-secondary)', height: '4px', cursor: 'pointer' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>SIGNAL_RSSI</span>
                <span className="telemetry-value">{simRssi} dBm</span>
              </div>
              <input 
                type="range" min="-120" max="-30" 
                value={simRssi} onChange={e => setSimRssi(parseInt(e.target.value))}
                style={{ accentColor: 'var(--accent-link)', height: '4px', cursor: 'pointer' }}
              />
            </div>
          </form>

          {/* Trigger Telemetry */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '8px' }}>
            <button 
              className="btn-glass" 
              onClick={handleSimulateTelemetry}
              style={{ justifyContent: 'center', padding: '12px' }}
            >
              <Send size={14} />
              <span>SEND TELEMETRY REPORT</span>
            </button>
            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textAlign: 'center' }}>
              Simulates periodic node update packets sent by the local Pi/ESP32 sensor modules.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
