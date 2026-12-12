"""Pure numpy inference for the CommentToxicity model (no TensorFlow needed).

Architecture (from the notebook):
Embedding(200001, 32) -> Bidirectional(LSTM(32)) -> Dense(128, relu)
-> Dense(256, relu) -> Dense(128, relu) -> Dense(6, sigmoid)
"""
import json
import re

import numpy as np

SEQ_LEN = 1800
# Same characters Keras removes in its default "lower_and_strip_punctuation".
_PUNCT = re.compile(r"[!\"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]")


def _sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def _lstm_last(x, kernel, recurrent, bias):
    """Run one LSTM over x (T, input_dim) and return the last hidden state.
    Gate order in Keras: input, forget, cell, output."""
    units = recurrent.shape[0]
    xw = x @ kernel + bias            # (T, 4*units), one big matmul
    h = np.zeros(units, dtype=np.float32)
    c = np.zeros(units, dtype=np.float32)
    for t in range(xw.shape[0]):
        z = xw[t] + h @ recurrent
        i = _sigmoid(z[:units])
        f = _sigmoid(z[units:2 * units])
        g = np.tanh(z[2 * units:3 * units])
        o = _sigmoid(z[3 * units:])
        c = f * c + i * g
        h = o * np.tanh(c)
    return h


class ToxModel:
    def __init__(self, weights_path, vocab_path):
        data = np.load(weights_path)
        w = [data[f"w{i}"].astype(np.float32) for i in range(len(data.files))]
        if len(w) != 15:
            raise ValueError(f"Expected 15 weight arrays, found {len(w)}.")
        self.emb = w[0]
        self.fw = w[1:4]
        self.bw = w[4:7]
        self.dense = [(w[7 + 2 * k], w[8 + 2 * k]) for k in range(4)]

        with open(vocab_path, encoding="utf-8") as f:
            vocab = json.load(f)
        # index 0 = padding "", index 1 = [UNK]; unknown words map to 1.
        self.index = {tok: i for i, tok in enumerate(vocab)}

    def encode(self, text):
        text = _PUNCT.sub("", text.lower())
        ids = [self.index.get(tok, 1) for tok in text.split()][:SEQ_LEN]
        ids += [0] * (SEQ_LEN - len(ids))
        return np.array(ids, dtype=np.int64)

    def predict(self, text):
        x = self.emb[self.encode(text)]                 # (1800, 32)
        h_fw = _lstm_last(x, *self.fw)
        h_bw = _lstm_last(x[::-1], *self.bw)            # backward direction
        a = np.concatenate([h_fw, h_bw])
        for k, (kernel, bias) in enumerate(self.dense):
            a = a @ kernel + bias
            a = np.maximum(a, 0) if k < 3 else _sigmoid(a)
        return a
