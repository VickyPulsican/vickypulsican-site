// Contact form: posts to /api/contact (small service on our server that forwards to Telegram).
(function () {
  var f = document.getElementById('contact-form'); if (!f) return;
  var t0 = Date.now(), msg = f.querySelector('.cf-msg'), btn = f.querySelector('button[type=submit]');
  var say = function (t, ok) { msg.textContent = t; msg.className = 'cf-msg ' + (ok ? 'ok' : 'bad'); };
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v).trim(); });
    if (!d.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || (d.message || '').length < 10) { say('Please fill in your name, a valid email and a message (10+ characters).'); return; }
    d.elapsed = Date.now() - t0;
    btn.disabled = true; say('Sending…', true);
    fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (r) {
        if (r.ok && r.j.ok) { f.reset(); say('Thanks! Your message was sent. I usually reply within a day.', true); }
        else say(r.j.error || 'Could not send right now. Please email contact@vickypulsican.com instead.');
      })
      .catch(function () { say('Could not send right now. Please email contact@vickypulsican.com instead.'); })
      .finally(function () { btn.disabled = false; });
  });
})();
