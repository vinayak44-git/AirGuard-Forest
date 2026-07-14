import librosa
import sys
from utils.predictor import predict
from utils.labels import get_class_name
from utils.sender import send_alert
from config import THREATS, THRESHOLD

if len(sys.argv) < 2:
    print("Usage:")
    print("python detect.py <audio_file>")
    exit()

audio_file = sys.argv[1]

try:
    audio, sr = librosa.load(
        audio_file,
        sr=16000,
        mono=True
    )
except FileNotFoundError:
    print(f"Error: '{audio_file}' not found.")
    exit()
results = predict(audio)
print("\n========== AUDIO ANALYSIS ==========\n")
threats=[]
for item in results:
    label = get_class_name(item["class_id"])
    confidence=item["confidence"]
    print(f"{label:35} {confidence*100:.2f}%")
    if label in THREATS and confidence>=THRESHOLD:
        threats.append((label,confidence))
print("\n===================================")
if threats:
    best = max(threats, key=lambda x: x[1])
    print("\n🚨 THREAT DETECTED")
    print(best[0], round(best[1]*100,2))
    send_alert(best[0], best[1])
else:
    print("Safe")