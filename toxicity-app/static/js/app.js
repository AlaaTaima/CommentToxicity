(function () {
  var LABELS = [
    ['toxic', 'Toxic'],
    ['severe_toxic', 'Severely toxic'],
    ['obscene', 'Obscene'],
    ['threat', 'Threat'],
    ['insult', 'Insult'],
    ['identity_hate', 'Identity hate']
  ];
  var COLORS = (window.ToxOrb && window.ToxOrb.colors) ||
    ['#3F7CE0', '#7A5AF0', '#E9A23B', '#F0476B', '#1FA89A', '#17243B'];

  var form = document.getElementById('form');
  var textEl = document.getElementById('text');
  var countEl = document.getElementById('count');
  var goBtn = document.getElementById('go');
  var verdict = document.getElementById('verdict');
  var rowsEl = document.getElementById('rows');
  var rowRefs = [];

  /* build the six rows once */
  LABELS.forEach(function (pair, i) {
    var li = document.createElement('li');
    li.className = 'row';

    var name = document.createElement('div');
    name.className = 'row-name';
    var dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = COLORS[i];
    var nameText = document.createElement('span');
    nameText.textContent = pair[1];
    name.appendChild(dot);
    name.appendChild(nameText);

    var track = document.createElement('div');
    track.className = 'track';
    track.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('div');
    fill.className = 'fill';
    track.appendChild(fill);

    var pct = document.createElement('div');
    pct.className = 'pct';
    pct.textContent = '–';

    li.appendChild(name);
    li.appendChild(track);
    li.appendChild(pct);
    rowsEl.appendChild(li);
    rowRefs.push({ li: li, fill: fill, pct: pct });
  });

  function updateCount() { countEl.textContent = textEl.value.length; }
  textEl.addEventListener('input', updateCount);

  document.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      textEl.value = chip.getAttribute('data-text');
      updateCount();
      analyze();
    });
  });

  textEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      analyze();
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    analyze();
  });

  function setVerdict(text, cls) {
    verdict.textContent = text;
    verdict.className = 'verdict' + (cls ? ' ' + cls : '');
  }

  function render(data) {
    var values = LABELS.map(function (pair) { return Number(data[pair[0]]) || 0; });
    var flagged = [];

    values.forEach(function (v, i) {
      var r = rowRefs[i];
      var isFlagged = v >= 0.5;
      r.fill.style.width = (v * 100).toFixed(1) + '%';
      r.fill.classList.toggle('is-flagged', isFlagged);
      r.li.classList.toggle('is-flagged', isFlagged);
      r.pct.textContent = Math.round(v * 100) + '%';
      if (isFlagged) flagged.push(LABELS[i][1].toLowerCase());
    });

    var top = Math.max.apply(null, values);
    if (flagged.length) {
      setVerdict('Flagged as ' + flagged.join(', ') + '.', 'is-flagged');
    } else if (top >= 0.3) {
      setVerdict('Borderline. Nothing crosses 50%, but one score is close.', '');
    } else {
      setVerdict('No toxicity detected.', '');
    }
    if (window.ToxOrb) window.ToxOrb.setScores(values);
  }

  function analyze() {
    var text = textEl.value.trim();
    if (!text) {
      setVerdict('Type a comment first, or pick an example.', 'is-error');
      textEl.focus();
      return;
    }

    goBtn.disabled = true;
    goBtn.textContent = 'Analyzing…';
    if (window.ToxOrb) window.ToxOrb.setLoading(true);

    fetch('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text })
    })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) throw new Error(body.error || 'Request failed');
          return body;
        });
      })
      .then(render)
      .catch(function (err) {
        var msg = err && err.message && err.message !== 'Failed to fetch'
          ? err.message
          : "Couldn't reach the model. Check that the server is running, then try again.";
        setVerdict(msg, 'is-error');
      })
      .then(function () {
        goBtn.disabled = false;
        goBtn.textContent = 'Analyze comment';
        if (window.ToxOrb) window.ToxOrb.setLoading(false);
      });
  }
})();
