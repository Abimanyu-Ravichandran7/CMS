// Website admin: applies the saved theme before the first paint, so a dark-theme
// user never sees a light flash while the admin loads. The same setting as the
// application ("ims-theme"); mirrors src/site/admin/context/AdminThemeContext.jsx.
// A file rather than an inline script: the admin's Content-Security-Policy
// allows scripts from this site only.
(function () {
  var root = document.documentElement;
  var resolved = 'dark';
  try {
    var stored = localStorage.getItem('ims-theme');
    if (stored !== 'dark' && stored !== 'light' && stored !== 'system') {
      var legacy = localStorage.getItem('qaroo_admin_theme');
      stored = legacy === 'dark' || legacy === 'light' ? legacy : 'system';
    }
    var light = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    resolved = stored === 'system' ? (light ? 'light' : 'dark') : stored;
  } catch (e) {
    resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  root.setAttribute('data-theme', resolved);
  root.style.setProperty('background', resolved === 'dark' ? '#060c18' : '#f8fafd', 'important');
})();
