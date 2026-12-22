let announcer = null;

function ensureAnnouncer() {
  if (announcer) return announcer;
  announcer = document.createElement('div');
  announcer.className = 'sr-only';
  announcer.setAttribute('role', 'status');
  announcer.setAttribute('aria-live', 'polite');
  announcer.setAttribute('aria-atomic', 'true');
  document.body.appendChild(announcer);
  return announcer;
}

export function announce(message) {
  const el = ensureAnnouncer();
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = message; });
}

export function focusFirstIn(container) {
  const focusable = container.querySelector(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  if (focusable) focusable.focus();
}