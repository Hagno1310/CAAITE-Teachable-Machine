// Runs before the first paint (classic script in <head>): picks Light/Dark so the app never flashes the wrong theme.
// Mirrors storedPreference/resolveTheme in src/ui/theme.ts, which takes over once the app has loaded.
(function () {
  var pref = null;
  try { pref = localStorage.getItem('ctm.theme'); } catch (e) { /* storage blocked: follow the OS */ }
  var light = pref === 'light' || (pref !== 'dark' && window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', light ? '#f5f5f6' : '#0b0c0e');
})();
