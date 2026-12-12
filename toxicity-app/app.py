import os

from flask import Flask, jsonify, render_template, request

from inference import ToxModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
WEIGHTS_PATH = os.path.join(BASE_DIR, "model_weights.npz")
VOCAB_PATH = os.path.join(BASE_DIR, "vocab.json")

for path in (WEIGHTS_PATH, VOCAB_PATH):
    if not os.path.exists(path):
        raise SystemExit(
            f"Missing file: {os.path.basename(path)}. "
            "Put it next to app.py (see README.md)."
        )

LABELS = ["toxic", "severe_toxic", "obscene", "threat", "insult", "identity_hate"]
MAX_CHARS = 1000

model = ToxModel(WEIGHTS_PATH, VOCAB_PATH)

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

    scores = model.predict(text)
    return jsonify({label: float(p) for label, p in zip(LABELS, scores)})


if __name__ == "__main__":
    app.run(debug=True)
