import tensorflow_hub as hub
import pandas as pd

model = hub.load("https://tfhub.dev/google/yamnet/1")
class_map_path = model.class_map_path().numpy().decode("utf-8")
class_names = pd.read_csv(class_map_path)

def get_class_name(index):
    return class_names.iloc[index]["display_name"]