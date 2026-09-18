// Frame-loop helpers shared by the reveal hooks (useReveal / useTypewriter).
// Falls back to setTimeout where requestAnimationFrame is absent (SSR / jsdom
// without rAF) so the reveal still advances instead of stalling.

export const now = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

export const scheduleFrame = (cb: (t: number) => void): number =>
  typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(cb)
    : (setTimeout(() => cb(now()), 16) as unknown as number);

export const cancelFrame = (id: number): void => {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
  else clearTimeout(id);
};
