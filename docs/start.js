// Runs before the first paint so a dark app never flashes white, or the other way round.
try {
  var theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage can be blocked. The phone's own setting is used then.
}
