# Comment Toxicity Checker

# By :
Alaa Taima · [github.com/AlaaTaima/CommentToxicity](https://github.com/AlaaTaima/CommentToxicity)
Maryam Ahmed [https://github.com/zienab-98]

A web app that reads an English comment and scores it on six kinds of toxicity. A neural network trained on about 160,000 Wikipedia comments produces the scores, and a 3D sphere in the browser reacts to the result.

## Overview

The project is a **multi-label text classifier**. A single comment can belong to several categories at once (for example toxic, obscene and insult), so the model outputs six independent probabilities instead of choosing one class.

The pipeline has three parts:

1. **Training (Google Colab):** a Keras model trained on the Jigsaw Toxic Comment Classification dataset.
2. **Backend (Flask):** serves the page and a `/predict` endpoint. Inference runs in pure NumPy, so TensorFlow is not needed in production and the app fits in a 512 MB free instance.
3. **Frontend (HTML, CSS, JavaScript, three.js):** a text box, six score bars and a 3D sphere. The sphere gets rougher and turns red as the highest score rises, and six small orbiting balls grow with their own scores.

## The six categories

| Label | Meaning |
| --- | --- |
| `toxic` | General toxicity: rude or disrespectful language that pushes people out of a discussion |
| `severe_toxic` | Extreme toxicity: very aggressive or hateful language |
| `obscene` | Obscene or vulgar language |
| `threat` | Expressed intent to harm someone |
| `insult` | Insulting or demeaning a person |
| `identity_hate` | Attacks on a person because of race, religion, gender, sexual orientation or disability |

Each score is a probability between 0 and 1. The interface flags a category when its score is 50% or higher.

## How text becomes numbers

A neural network cannot read words, so every comment goes through three steps.

**1. Standardize and split.** The text is lowercased, punctuation is removed, and it is split on spaces.

```
"You are an IDIOT!"  ->  ["you", "are", "an", "idiot"]
```

**2. Look up each word in a vocabulary.** During training the `TextVectorization` layer scans all comments and gives each word an integer ID based on how often it appears. ID 0 is reserved for padding and ID 1 for unknown words.

```
["you", "are", "an", "idiot"]  ->  [9, 24, 51, 3120]     (illustrative IDs)
```

**3. Pad or truncate to a fixed length.** Every comment becomes exactly 1800 integers.

```
[9, 24, 51, 3120, 0, 0, 0, ... 0]      (length 1800)
```

The vocabulary is saved in `vocab.json`. It must be the same one used in training, otherwise the same word would map to a different ID and the predictions would be wrong.

### From IDs to vectors

An ID such as 3120 has no meaning by itself. The first layer of the network, **Embedding**, is a learned lookup table with one row of 32 numbers per word. Each ID is replaced by its row:

```
 9    -> [ 0.12, -0.40,  0.05, ... ]   (32 numbers)
 24   -> [-0.33,  0.18,  0.27, ... ]
 51   -> [ 0.02,  0.09, -0.11, ... ]
 3120 -> [ 0.81, -0.62,  0.44, ... ]   (the vector for "idiot")
```

The numbers above are only an illustration. The real values are learned during training, and words with similar meaning end up with similar vectors.

## Model architecture

The model has six layers. Text vectorization happens before the model, so it is not counted.

| # | Layer | Output shape | Parameters | Role |
| --- | --- | --- | --- | --- |
| 0 | Input | (1800) integers | 0 | The padded word IDs |
| 1 | Embedding (200,001 x 32) | (1800, 32) | 6,400,032 | Turns each ID into a 32-number vector |
| 2 | Bidirectional LSTM (32 units per direction) | (64) | 16,640 | Reads the sentence forward and backward and keeps its context |
| 3 | Dense, 128 units, ReLU | (128) | 8,320 | Combines the extracted features |
| 4 | Dense, 256 units, ReLU | (256) | 33,024 | Learns richer patterns |
| 5 | Dense, 128 units, ReLU | (128) | 32,896 | Compresses the features |
| 6 | Dense, 6 units, Sigmoid | (6) | 774 | One probability per category |

Total: **6,491,686 trainable parameters**.

**Why sigmoid and not softmax?** Softmax forces the six outputs to sum to 1, so only one class could win. Sigmoid scores each category independently, which is what a multi-label problem needs.

**Training setup:** binary cross-entropy loss, the Adam optimizer, batches of 16, and a 70/20/10 split into training, validation and test sets.

## Results

After one epoch (6,981 steps, about 14 minutes on a Colab T4 GPU):

| Metric | Value |
| --- | --- |
| Training loss | 0.0629 |
| Validation loss | 0.0448 |

Example prediction for `You freaking suck! I am going to hit you.`:

| toxic | severe\_toxic | obscene | threat | insult | identity\_hate |
| --- | --- | --- | --- | --- | --- |
| 0.99 | 0.29 | 0.94 | 0.08 | 0.82 | 0.15 |

The model correctly flags toxic, obscene and insult. It under-scores the threat in this sentence, a known weakness: threats are only about 0.3% of the training data.

## Limitations

- English only.
- It does not understand sarcasm, quotation or wider context.
- Rare categories (`threat`, `identity_hate`) are weak because the training data contains few examples.
- It can inherit biases from the data, for example scoring neutral text as toxic because of certain words.
- Only one epoch of training. More epochs, class weights, or a Transformer such as BERT would improve it.

Use it as an assistant that flags comments for human review, not as a final judge.

## Project structure

```
toxicity-app/
├── app.py              Flask server (/, /predict, /health)
├── inference.py        Pure NumPy implementation of the model
├── model_weights.npz   Trained weights (float16)
├── vocab.json          Word-to-ID vocabulary
├── requirements.txt    flask, gunicorn, numpy
├── render.yaml         Render deployment settings
├── colab_export.py     Exports weights and vocabulary from Colab
├── templates/index.html
└── static/
    ├── css/style.css
    └── js/ (app.js, orb.js)
```

## Run locally

```bash
pip install -r requirements.txt
python app.py
```

Then open http://127.0.0.1:5000.

## API

`POST /predict` with JSON `{"text": "your comment"}` returns the six scores:

```json
{"toxic": 0.99, "severe_toxic": 0.29, "obscene": 0.94,
 "threat": 0.08, "insult": 0.82, "identity_hate": 0.15}
```

`GET /health` returns `{"status": "ok"}`.

## Export the model from Colab

In the Colab session that has the trained `model` and `vectorizer`, run `colab_export.py`. It saves `model_weights.npz` and `vocab.json`, which go next to `app.py`.

## Deploy on Render

- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app --workers 1 --timeout 120`
- Environment variable: `PYTHON_VERSION` = `3.12.3`

The first version used TensorFlow and ran out of memory on the 512 MB free plan. Re-implementing inference in NumPy (embedding lookup, a manual bidirectional LSTM, and the dense layers) removed that dependency. Its output was checked against Keras on a model with the same architecture and matched to within floating-point error.

## Credits

- Original tutorial and notebook: [CommentToxicity](https://github.com/nicknochnack/CommentToxicity) by Nicholas Renotte.
- Dataset: Jigsaw Toxic Comment Classification Challenge (Kaggle).
- Added in this project: the Flask web app, the three.js interface, the NumPy inference code and the Render deployment.
