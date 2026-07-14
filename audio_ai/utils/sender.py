import requests

def send_alert(label, confidence):

    payload = {
        "type": label,
        "confidence": round(confidence*100,2),
        "location":"Forest Node",
        "node":"NODE-01"
    }

    try:
        requests.post(
            "http://localhost:8000/alert",
            json=payload,
            timeout=2
        )
        print("✅ Alert Sent")
    except:
        print("Backend Offline")