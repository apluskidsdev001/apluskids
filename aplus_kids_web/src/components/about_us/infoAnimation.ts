/** Start page motion after the shared loading screen has actually disappeared. */
export function waitForInfoPageReady(onReady: () => void) {
  const isLoading = () => document.querySelector('[aria-label="Loading A Plus Kids"]');
  if (!isLoading()) {
    onReady();
    return () => {};
  }
  const observer = new MutationObserver(() => {
    if (!isLoading()) {
      observer.disconnect();
      onReady();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/** Replay on entry, including grids taller than a phone's viewport. */
export function animateInfoProgress(
  element: HTMLElement,
  apply: (progress: number) => void,
  enabled: boolean,
  durationMs: number,
) {
  if (!enabled) {
    apply(1);
    return () => {};
  }

  let frame = 0;
  let inView = false;
  const stop = () => {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  };
  apply(0);
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry || entry.isIntersecting === inView) return;
    inView = entry.isIntersecting;
    stop();
    if (!inView) {
      apply(0);
      return;
    }

    const startedAt = performance.now();
    let lastTime = startedAt;
    let progress = 0;
    const tick = (now: number) => {
      const dt = Math.max(0.004, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;
      const t = Math.min(1, Math.max(0, (now - startedAt) / durationMs));
      const target = 1 - Math.pow(1 - t, 4.2);
      progress += (target - progress) * (1 - Math.exp(-12 * dt));
      if (t >= 1 && 1 - progress < 0.0015) {
        apply(1);
        frame = 0;
        return;
      }
      apply(progress);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
  }, { threshold: 0 });
  observer.observe(element);
  return () => {
    observer.disconnect();
    stop();
  };
}
