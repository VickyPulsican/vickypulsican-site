// Shared page behaviour without inline handlers (the CSP blocks inline scripts).
// Loaded in <head>, so the error listener also catches images that fail while the page is parsed.
(function () {
  document.addEventListener('error', function (e) {
    var t = e.target; if (!t || t.tagName !== 'IMG') return;
    if (t.hasAttribute('data-hide-onerror')) t.style.display = 'none';
    else if (t.dataset.fallbackSrc && t.src !== t.dataset.fallbackSrc) t.src = t.dataset.fallbackSrc;
    else if (t.hasAttribute('data-fallback-text') && t.parentNode) t.parentNode.textContent = t.dataset.fallbackText;
  }, true);
  document.addEventListener('click', function (e) {
    var tg = e.target.closest && e.target.closest('[data-nav-toggle]');
    if (tg) { var n = tg.closest('nav'), o = n.classList.toggle('open'); tg.setAttribute('aria-expanded', o); return; }
    var nc = e.target.closest && e.target.closest('[data-nav-close] a');
    if (nc) { var nav = nc.closest('nav'); if (nav) nav.classList.remove('open'); }
    var cp = e.target.closest && e.target.closest('[data-copy]');
    if (cp) { e.preventDefault(); if (navigator.clipboard) navigator.clipboard.writeText(cp.dataset.copy); if (cp.dataset.copied) cp.textContent = cp.dataset.copied; }
  });
})();
