// Contact form. Sends to the Cloudflare Worker in data-endpoint (it emails contact@vickypulsican.com).
// While no endpoint is set, it opens the visitor's mail app with the message filled in.
(function () {
  var f = document.getElementById('contact-form'); if (!f) return;
  var t0 = Date.now(), msg = f.querySelector('.cf-msg'), btn = f.querySelector('button[type=submit]');
  var endpoint = f.dataset.endpoint || '';
  var say = function (t, ok) { msg.textContent = t; msg.className = 'cf-msg ' + (ok ? 'ok' : 'bad'); };
  var mailto = function (d) {
    location.href = 'mailto:contact@vickypulsican.com?subject=' + encodeURIComponent('Message from vickypulsican.com') +
      '&body=' + encodeURIComponent(d.message + '\n\n— ' + d.email);
  };
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v).trim(); });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || (d.message || '').length < 10) { say('Please enter a valid email and a message (10+ characters).'); return; }
    if (d.website) { f.reset(); say('Thanks! Your message was sent.', true); return; }
    if (!endpoint) { mailto(d); say('Your mail app should open with the message ready to send.', true); return; }
    d.elapsed = Date.now() - t0;
    btn.disabled = true; say('Sending…', true);
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (r) {
        if (r.ok && r.j.ok) { f.reset(); t0 = Date.now(); say('Thanks! Your message was sent. I usually reply within a day.', true); }
        else say(r.j.error || 'Could not send right now. Please email contact@vickypulsican.com instead.');
      })
      .catch(function () { say('Could not send right now. Please email contact@vickypulsican.com instead.'); })
      .finally(function () { btn.disabled = false; });
  });
})();
