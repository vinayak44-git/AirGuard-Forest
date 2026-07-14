import librosa
import tensorflow as tf
import tensorflow_hub as hub
import pandas as pd

print("Loading YAMNet...")
model = hub.load("https://tfhub.dev/google/yamnet/1")
print("Model Loaded!")

# Load class labels
class_map_path = model.class_map_path().numpy().decode("utf-8")
class_names = pd.read_csv(class_map_path)

# Load audio file
audio, sr = librosa.load(
    "samples/chainsaw.wav",
    sr=16000,
    mono=True
)

print(f"Loaded audio: {len(audio)/16000:.2f} seconds")

# Run prediction
scores, embeddings, spectrogram = model(audio)

# Average scores across all frames
mean_scores = tf.reduce_mean(scores, axis=0)

# Top 5 predictions
top5 = tf.math.top_k(mean_scores, k=5)

print("\nTop 5 Predictions:\n")

for score, idx in zip(top5.values.numpy(), top5.indices.numpy()):
    label = class_names.iloc[idx]["display_name"]
    print(f"{label:30} {score*100:.2f}%")