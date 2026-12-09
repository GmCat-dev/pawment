/* Day/Night. Order: the choice made on any GmCat site (shared 'gmcat-theme' cookie), then this device's own pick, else Day.
   Loaded in <head> so there's no flash. Picking here also updates the shared choice. */
(function () {
  var KEY = 'pay-theme';
  var root = document.documentElement;
  function shared() { var m = document.cookie.match(/(?:^|; )gmcat-theme=(dark|light)/); return m ? m[1] : null; }
  function saved() {
    var s = shared(); if (s) return s;
    try { var t = localStorage.getItem(KEY); if (t === 'light' || t === 'dark') return t; } catch (e) { /* private mode */ }
    return null;
  }
  root.setAttribute('data-theme', saved() || 'light');   // nothing picked yet: Day, like every GmCat site
  function current() {
    var t = root.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function save(t) {
    try { localStorage.setItem(KEY, t); } catch (e) { /* ignore */ }
    var gm = /(^|\.)gmcat\.io$/.test(location.hostname);   // GmCat's own sites share it; elsewhere it stays on this site
    document.cookie = 'gmcat-theme=' + t + '; Path=/; Max-Age=31536000; SameSite=Lax' + (gm ? '; Domain=gmcat.io' : '') + (location.protocol === 'https:' ? '; Secure' : '');
  }
  function label(b) { var dark = current() === 'dark'; b.textContent = dark ? '☀ Day' : '☾ Night'; b.setAttribute('aria-label', dark ? 'Switch to day colours' : 'Switch to night colours'); }
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('themeToggle');
    if (!b) return;
    label(b);
    b.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      save(next);
      label(b);
    });
  });
})();
