import json
import os

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

from flask import Flask, jsonify, render_template, request
import tensorflow as tf
from tensorflow.keras.layers import TextVectorization

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "my_toxicity.keras")
VOCAB_PATH = os.path.join(BASE_DIR, "vocab.json")

for path in (MODEL_PATH, VOCAB_PATH):
    if not os.path.exists(path):
        raise SystemExit(
            f"Missing file: {os.path.basename(path)}. "
            "Put it next to app.py (see README.md)."
        )

LABELS = ["toxic", "severe_toxic", "obscene", "threat", "insult", "identity_hate"]
MAX_CHARS = 1000

with open(VOCAB_PATH, encoding="utf-8") as f:
    vocab = json.load(f)

# Same settings as the notebook: sequence length 1800, default standardization.
vectorizer = TextVectorization(
    output_sequence_length=1800,
    output_mode="int",
    vocabulary=vocab,
)
model = tf.keras.models.load_model(MODEL_PATH, compile=False)

app = Flask(__name__)


@app.get("/")
def home():
    return render_template("index.html", max_chars=MAX_CHARS)


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.post("/predict")
def predict():
    payload = request.get_json(silent=True) or {}
    text = str(payload.get("text", "")).strip()[:MAX_CHARS]
    if not text:
        return jsonify(error="Type a comment first."), 400

    scores = model.predict(vectorizer([text]), verbose=0)[0]
    return jsonify({label: float(p) for label, p in zip(LABELS, scores)})


if __name__ == "__main__":
    app.run(debug=True)
