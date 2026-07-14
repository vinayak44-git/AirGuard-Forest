import sounddevice as sd
from scipy.io.wavfile import write

duration = 3  # seconds
fs = 16000

print("Recording...")

audio = sd.rec(int(duration * fs),samplerate=fs,channels=1,dtype="int16")
sd.wait()
write("test.wav", fs, audio)
print("Saved as test.wav")