import sounddevice as sd
import numpy as np
from scipy.io.wavfile import write

SAMPLE_RATE = 16000
DURATION = 3.0

def record_audio():

    audio = sd.rec(
        int(DURATION * SAMPLE_RATE),
        samplerate=SAMPLE_RATE,
        channels=1,
        dtype="float32"
    )

    sd.wait()

    audio = audio.flatten()

    # Normalize
    max_val = np.max(np.abs(audio))
    if max_val > 0:
        audio = audio / max_val
    rms = np.sqrt(np.mean(audio**2))
    peak = np.max(np.abs(audio))
    print(f"RMS: {rms:.4f} | Peak: {peak:.4f}")
    # Save latest recording
    write(
        "latest.wav",
        SAMPLE_RATE,
        (audio * 32767).astype(np.int16)
    )
    print("Max amplitude:", np.max(np.abs(audio)))
    return audio