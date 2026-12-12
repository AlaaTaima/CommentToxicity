/* 3D view: a sphere that roughens and turns red with the highest score,
   plus six orbiting balls (one per category) that grow with their own score.
   Exposes window.ToxOrb.setScores(array of 6 numbers 0..1) and .setLoading(bool). */
(function () {
  var container = document.getElementById('orb');
  if (!container || !window.THREE) { document.body.classList.add('no-webgl'); return; }

  var COLORS = ['#3F7CE0', '#7A5AF0', '#E9A23B', '#F0476B', '#1FA89A', '#17243B'];
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    document.body.classList.add('no-webgl');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0, 0.6, 7.4);
  camera.lookAt(0, 0, 0);

  var root = new THREE.Group();
  scene.add(root);

  /* ---- the sphere ---- */
  var uniforms = {
    uTime: { value: 0 },
    uHeat: { value: 0 },
    uCalm: { value: new THREE.Color('#3F7CE0') },
    uHot: { value: new THREE.Color('#F0476B') }
  };

  var sphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 28),
    new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: [
        'uniform float uTime;',
        'uniform float uHeat;',
        'varying vec3 vNormal;',
        'varying vec3 vView;',
        'varying float vDisp;',
        'void main() {',
        '  vec3 p = position;',
        '  float t = uTime;',
        '  float slow = sin(p.x * 2.4 + t * 0.9) * sin(p.y * 2.1 - t * 0.7) * sin(p.z * 2.7 + t * 0.5);',
        '  float fine = sin(p.x * 8.0 + t * 2.0) * sin(p.y * 8.5 - t * 1.7) * sin(p.z * 7.5 + t * 1.3);',
        '  float d = slow * 0.07 + uHeat * (slow * 0.16 + max(fine, 0.0) * 0.30);',
        '  vDisp = d;',
        '  vec4 mv = modelViewMatrix * vec4(p + normal * d, 1.0);',
        '  vNormal = normalize(normalMatrix * normal);',
        '  vView = -mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uCalm;',
        'uniform vec3 uHot;',
        'uniform float uHeat;',
        'varying vec3 vNormal;',
        'varying vec3 vView;',
        'varying float vDisp;',
        'void main() {',
        '  vec3 N = normalize(vNormal);',
        '  vec3 V = normalize(vView);',
        '  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);',
        '  float lit = 0.58 + 0.42 * dot(N, normalize(vec3(0.4, 0.8, 0.6)));',
        '  vec3 base = mix(uCalm, uHot, uHeat);',
        '  vec3 glow = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.76, 0.82), uHeat);',
        '  vec3 col = base * lit + glow * rim * 0.85 + vDisp * 0.9 * uHeat;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    })
  );
  root.add(sphere);

  /* ---- six orbiting balls with faint orbit lines ---- */
  var beads = [];
  for (var i = 0; i < 6; i++) {
    var radius = 1.95 + i * 0.13;
    var group = new THREE.Group();
    group.rotation.x = 0.35 + i * 0.52;
    group.rotation.z = -0.4 + i * 0.37;

    var pts = [];
    for (var k = 0; k <= 96; k++) {
      var a = (k / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    var ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x17243b, transparent: true, opacity: 0.14 })
    );
    group.add(ring);

    var pivot = new THREE.Group();
    var ball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 28, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS[i]) })
    );
    ball.position.set(radius, 0, 0);
    ball.scale.setScalar(0.06);
    pivot.add(ball);
    group.add(pivot);
    root.add(group);

    beads.push({
      pivot: pivot,
      ball: ball,
      speed: 0.32 - i * 0.035,
      phase: i * 1.05,
      size: 0.06,
      target: 0.06
    });
  }

  /* ---- state ---- */
  var scores = [0, 0, 0, 0, 0, 0];
  var heat = 0, heatTarget = 0;
  var loading = false;
  var pointer = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
  var clock = new THREE.Clock();
  var spin = 0;
  var lastMoodHeat = -1;
  var calmRGB = [63, 124, 224], hotRGB = [240, 71, 107];

  function setSize() {
    var w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  setSize();
  if (window.ResizeObserver) { new ResizeObserver(setSize).observe(container); }
  else { window.addEventListener('resize', setSize); }

  if (!reduceMotion) {
    window.addEventListener('pointermove', function (e) {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
  }

  function setMood(h) {
    if (Math.abs(h - lastMoodHeat) < 0.004) return;
    lastMoodHeat = h;
    var c = [0, 1, 2].map(function (n) { return Math.round(calmRGB[n] + (hotRGB[n] - calmRGB[n]) * h); });
    document.documentElement.style.setProperty('--mood', 'rgb(' + c.join(',') + ')');
  }

  function frame() {
    var dt = Math.min(clock.getDelta(), 0.05);
    var speed = reduceMotion ? 0.15 : (loading ? 3 : 1);
    uniforms.uTime.value += dt * speed;
    spin += dt * speed;

    heat += (heatTarget - heat) * 0.06;
    uniforms.uHeat.value = heat;
    setMood(heat);

    tilt.x += (pointer.y * 0.35 - tilt.x) * 0.05;
    tilt.y += (pointer.x * 0.55 - tilt.y) * 0.05;
    root.rotation.x = tilt.x;
    root.rotation.y = tilt.y + spin * 0.12;

    for (var i = 0; i < beads.length; i++) {
      var b = beads[i];
      b.size += (b.target - b.size) * 0.08;
      b.ball.scale.setScalar(b.size);
      b.pivot.rotation.y = b.phase + uniforms.uTime.value * b.speed * 2;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();

  window.ToxOrb = {
    setScores: function (arr) {
      scores = arr.slice(0, 6);
      heatTarget = Math.max.apply(null, scores.concat([0]));
      for (var i = 0; i < beads.length; i++) {
        beads[i].target = 0.06 + (scores[i] || 0) * 0.22;
      }
    },
    setLoading: function (v) { loading = !!v; },
    colors: COLORS
  };
})();
