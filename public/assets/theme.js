// Set the theme before the page paints, so there's no flash of the wrong one.
(function () {
  var t = 'system';
  try { t = localStorage.getItem('yt-theme') || 'system'; } catch (e) { /* storage blocked */ }
  if (t === 'system') t = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  var p = 'libre';
  try { p = localStorage.getItem('yt-palette') || 'libre'; } catch (e) { /* storage blocked */ }
  if (!/^(libre|violet|ocean|forest|ember)$/.test(p)) p = 'libre';
  document.documentElement.setAttribute('data-palette', p);
})();
