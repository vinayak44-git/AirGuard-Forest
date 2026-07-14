import tensorflow as tf
import tensorflow_hub as hub

print("Loading YAMNet...")
model = hub.load("https://tfhub.dev/google/yamnet/1")
print("Ready!")

def predict(audio, top_k=5):

    scores, embeddings, spectrogram = model(audio)

    frame_scores = tf.reduce_max(scores, axis=0)

    top_values, top_indices = tf.math.top_k(frame_scores, k=top_k)

    results = []

    for score, idx in zip(top_values.numpy(), top_indices.numpy()):
        results.append({
            "class_id": int(idx),
            "confidence": float(score)
        })

    return results