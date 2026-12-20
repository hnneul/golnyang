/* Delegate to include dynamically rendered cards, pins and dialog buttons. */
(() => {
  const selector = 'button, [role="button"], a[href], label.drop';
  let pressed = null;
  let pointer = null;
  function clear() {
    pressed?.removeAttribute('data-pressing');
    pressed = null;
    pointer = null;
  }
  function start(target) {
    clear();
    const control = target instanceof Element ? target.closest(selector) : null;
    if (!control || control.matches(':disabled, [aria-disabled="true"]') ||
        control.closest('[inert], [aria-disabled="true"]')) return;
    pressed = control;
    pressed.setAttribute('data-pressing', '');
  }
  document.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    start(event.target);
    if (pressed) pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { passive: true });
  document.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId &&
        Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 10) clear();
  }, { passive: true });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(name, clear, { passive: true });
  }
  document.addEventListener('keydown', event => {
    if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) start(event.target);
  });
  document.addEventListener('keyup', event => {
    if (event.key === 'Enter' || event.key === ' ') clear();
  });
  document.addEventListener('focusout', clear);
  document.addEventListener('scroll', clear, { capture: true, passive: true });
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('blur', clear);
  window.addEventListener('pagehide', clear);
})();
