export function createScroller(reader, { blocked, onStop }) {
  let frame = 0,
    previous = 0,
    fraction = 0,
    speed = 16,
    holdUntil = 0,
    touching = false;
  const release = () => {
    touching = false;
    holdUntil = performance.now() + 900;
  };
  reader.addEventListener('wheel', release, { passive: true });
  reader.addEventListener(
    'touchstart',
    () => {
      touching = true;
    },
    { passive: true },
  );
  for (const type of ['touchend', 'touchcancel'])
    reader.addEventListener(type, release, { passive: true });
  function held(now) {
    return touching || now < holdUntil || document.hidden || blocked();
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    fraction = 0;
    // Cancel a smooth movement started while following a cue.
    reader.scrollTo({ top: reader.scrollTop, behavior: 'instant' });
  }
  function step(now) {
    const elapsed = previous ? Math.min(100, now - previous) : 0;
    previous = now;
    if (!held(now)) {
      // Preserve the fraction: integer scroll positions would discard most frames on a phone.
      fraction += (speed * elapsed) / 1000;
      if (fraction >= 1) {
        const y = reader.scrollTop;
        reader.scrollTop = y + Math.floor(fraction);
        fraction -= reader.scrollTop - y;
        if (reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1) {
          stop();
          onStop();
          return;
        }
      }
    }
    frame = requestAnimationFrame(step);
  }
  return {
    get running() {
      return !!frame;
    },
    get speed() {
      return speed;
    },
    set speed(n) {
      speed = Math.min(60, Math.max(4, Math.round(Number(n) || 16)));
    },
    stop,
    start() {
      stop();
      if (reader.scrollHeight <= reader.clientHeight + 1) return false;
      if (reader.scrollTop + reader.clientHeight >= reader.scrollHeight - 1) reader.scrollTop = 0;
      holdUntil = 0;
      frame = requestAnimationFrame(step);
      return true;
    },
    follow(target) {
      if (frame || !target || held(performance.now())) return false;
      const y = target.getBoundingClientRect().top - reader.getBoundingClientRect().top;
      if (y > reader.clientHeight * 0.56 || y < 8)
        reader.scrollTo({
          top: reader.scrollTop + y - reader.clientHeight * 0.28,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      return true;
    },
  };
}
