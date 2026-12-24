// Sets <html data-theme="light|dark"> before the first paint, so there is no dark flash in light
// mode. The choice ("dark", "light" or "system") is kept in localStorage; dark is the default.
// The app reuses these through window.streakTheme (see src/lib/theme.js).
(function () {
  var KEY = 'streaksync:theme';
  var light = window.matchMedia('(prefers-color-scheme: light)');

  function choice() {
    try {
      var v = localStorage.getItem(KEY);
      return v === 'light' || v === 'system' ? v : 'dark';
    } catch (e) {
      return 'dark';
    }
  }

  function apply(pref) {
    var theme = pref === 'system' ? (light.matches ? 'light' : 'dark') : pref;
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#ffffff' : '#000000';
    return theme;
  }

  var listeners = [];
  var current = choice();
  apply(current);

  function set(pref) {
    current = pref;
    try { localStorage.setItem(KEY, pref); } catch (e) { /* private mode: this visit only */ }
    apply(pref);
    listeners.forEach(function (fn) { fn(); });
  }

  light.addEventListener('change', function () {
    if (current === 'system') { apply(current); listeners.forEach(function (fn) { fn(); }); }
  });
  // Another tab changed it: follow along.
  window.addEventListener('storage', function (e) {
    if (e.key === KEY) { current = choice(); apply(current); listeners.forEach(function (fn) { fn(); }); }
  });

  window.streakTheme = {
    get: function () { return current; },
    resolved: function () { return document.documentElement.dataset.theme; },
    set: set,
    subscribe: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
    },
  };
})();
