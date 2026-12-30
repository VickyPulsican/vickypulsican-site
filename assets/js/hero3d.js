// Hero 3D: a slowly turning globe of network points with our networks' logos riding on it.
// Plain canvas 2D with a perspective projection (no library). Static under reduced motion,
// paused when off screen, lighter on small screens.
(() => {
  const cv = document.getElementById('hero3d');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 900px)').matches;
  const N = small ? 260 : 520, R0 = 1;
  let W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0, rotY = 0.6, rotX = -0.32, vy = still ? 0 : 0.0016, drag = null, mx = 0, my = 0, run = true;
  // points spread evenly on the sphere (Fibonacci lattice)
  const pts = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), t = i * 2.399963;
    pts.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  const logos = [];   // {img, p:[x,y,z], color, name}
  const arcs = [];    // pairs of logo indexes with a moving pulse
  fetch('data.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
    const nets = (d.networks || []).filter((n) => n.logo);
    nets.forEach((n, i) => {
      const k = Math.floor((i + 0.5) / nets.length * N * 0.9 + N * 0.05);
      const img = new Image(), l = { img, spr: null, p: pts[k], color: n.color || '#ff4d6d', main: n.type === 'mainnet' };
      img.onload = () => { l.spr = sprite(img, l.color); if (still) draw(); };
      img.src = n.logo; logos.push(l);
    });
    for (let i = 0; i < logos.length; i++) for (let j = i + 1; j < logos.length; j++) if ((i * 7 + j * 3) % 5 === 0 || j === i + 1) arcs.push({ a: i, b: j, t: Math.random(), s: 0.0025 + Math.random() * 0.003 });
    if (still) draw();
  }).catch(() => {});

  const rot = (p) => {
    let [x, y, z] = p;
    const cy1 = Math.cos(rotY), sy1 = Math.sin(rotY), cx1 = Math.cos(rotX), sx1 = Math.sin(rotX);
    [x, z] = [x * cy1 + z * sy1, -x * sy1 + z * cy1];
    [y, z] = [y * cx1 - z * sx1, y * sx1 + z * cx1];
    return [x, y, z];
  };
  const proj = ([x, y, z]) => { const f = 2.6 / (2.6 - z); return [cx + x * R * f, cy + y * R * f, f, z]; };
  // great-circle point between two unit vectors
  const slerp = (a, b, t, lift) => {
    const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(d) || 1e-6, s = Math.sin(w);
    const k1 = Math.sin((1 - t) * w) / s, k2 = Math.sin(t * w) / s, h = 1 + lift * Math.sin(Math.PI * t);
    return [(a[0] * k1 + b[0] * k2) * h, (a[1] * k1 + b[1] * k2) * h, (a[2] * k1 + b[2] * k2) * h];
  };

  // Each logo is drawn once into a crisp badge (stepped downscale, rounded corners, thin ring),
  // so the globe only copies a ready picture of about the size it shows: sharp at every frame.
  const BADGE = 64;
  function sprite(img, color) {
    const S = Math.round(BADGE * Math.max(2, dpr)), pad = Math.round(S * 0.07), r = S * 0.26;
    let src = img, w = img.naturalWidth;
    while (w / 2 >= S - pad * 2) { const c = document.createElement('canvas'); w = Math.round(w / 2); c.width = c.height = w;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, w); src = c; }
    const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
    const rr = (o, rad) => { x.beginPath(); x.roundRect ? x.roundRect(o, o, S - o * 2, S - o * 2, rad) : x.rect(o, o, S - o * 2, S - o * 2); };
    rr(0, r); x.fillStyle = '#0e1016'; x.fill();
    x.save(); rr(pad, r * 0.8); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(src, pad, pad, S - pad * 2, S - pad * 2); x.restore();
    rr(S * 0.015, r); x.lineWidth = S * 0.03; x.strokeStyle = color; x.globalAlpha = 0.85; x.stroke();
    return c;
  }

  function size() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * 0.36; cx = W * 0.5; cy = H * 0.47;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // soft halo
    const g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.5);
    g.addColorStop(0, 'rgba(255,77,109,0.10)'); g.addColorStop(1, 'rgba(255,77,109,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // dots: back ones dim, front ones bright
    for (const p of pts) {
      const q = proj(rot(p)), front = q[3] > 0;
      ctx.fillStyle = front ? `rgba(255,255,255,${0.18 + q[3] * 0.4})` : 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.arc(q[0], q[1], (front ? 1.25 : 0.8) * q[2], 0, 6.283); ctx.fill();
    }
    // arcs between networks, with a travelling glow
    for (const a of arcs) {
      const A = logos[a.a], B = logos[a.b];
      ctx.beginPath();
      let vis = 0;
      for (let i = 0; i <= 24; i++) {
        const q = proj(rot(slerp(A.p, B.p, i / 24, 0.18)));
        if (q[3] > -0.15) vis++;
        i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
      }
      if (vis < 12) continue;
      ctx.strokeStyle = 'rgba(255,120,140,0.16)'; ctx.lineWidth = 1; ctx.stroke();
      const q = proj(rot(slerp(A.p, B.p, a.t, 0.18)));
      if (q[3] > 0) {
        const pg = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], 7 * q[2]);
        pg.addColorStop(0, 'rgba(255,190,200,0.95)'); pg.addColorStop(1, 'rgba(255,77,109,0)');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(q[0], q[1], 7 * q[2], 0, 6.283); ctx.fill();
      }
      if (!still) { a.t += a.s; if (a.t > 1) a.t = 0; }
    }
    // logos, sorted back to front
    logos.map((l) => ({ l, q: proj(rot(l.p)) })).sort((x, y) => x.q[3] - y.q[3]).forEach(({ l, q }) => {
      const s = Math.round((small ? 30 : 42) * q[2] * (l.main ? 1.08 : 0.94)), a = q[3] > 0 ? 1 : 0.15 + (q[3] + 1) * 0.3;
      if (!l.spr) return;
      ctx.globalAlpha = a;
      if (q[3] > 0) { ctx.shadowColor = l.color; ctx.shadowBlur = 16; }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(l.spr, Math.round(q[0] - s / 2), Math.round(q[1] - s / 2), s, s);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    });
  }

  function tick() {
    if (!run) return;
    if (!drag) { rotY += vy; rotX += (-0.32 + my * 0.25 - rotX) * 0.04; rotY += mx * 0.002; }
    draw(); requestAnimationFrame(tick);
  }

  size(); addEventListener('resize', () => { size(); if (still) draw(); });
  const host = cv.closest('.xh-card') || cv;
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5;
    if (drag) { rotY += (e.clientX - drag.x) * 0.006; rotX += (e.clientY - drag.y) * 0.004; drag = { x: e.clientX, y: e.clientY }; }
  });
  host.addEventListener('pointerleave', () => { mx = 0; my = 0; drag = null; });
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { drag = null; });
  if (still) { draw(); return; }
  // pause when the hero is off screen
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting; if (run && !was) tick(); }).observe(cv);
  tick();
})();
