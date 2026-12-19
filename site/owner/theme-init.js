// PrintSmart Arena Owner - set the saved theme before first paint.
// External file (not inline) because index.html ships a strict CSP.
// Light is the default; only a saved "dark" switches it.
'use strict';
(function () {
  var theme = 'light';
  try {
    if (localStorage.getItem('psa_theme') === 'dark') theme = 'dark';
  } catch (e) { /* storage blocked - keep light */ }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#101010' : '#FFF8EE');
})();
