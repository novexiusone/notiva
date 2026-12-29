// Sets the colour scheme on <html> before the first paint, so a dark theme
// does not flash light while the app loads. A classic script from the app's own
// origin, because the CSP blocks inline scripts. `src/lib/preferences.ts` takes
// over once the app runs; keep the storage key and values in step with it.
(function () {
  var theme = null;
  try {
    theme = window.localStorage.getItem('notiva.theme');
  } catch (error) {
    // No storage: follow the system.
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  }
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
})();
