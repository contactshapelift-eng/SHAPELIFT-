export function triggerHaptic(kind: 'soft' | 'success' | 'breath' = 'soft'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;
  if (typeof navigator.vibrate !== 'function') return;

  try {
    if (kind === 'success') {
      navigator.vibrate([12, 35, 18]);
    } else if (kind === 'breath') {
      navigator.vibrate(15);
    } else {
      navigator.vibrate(8);
    }
  } catch {
    // Ignore unsupported platforms
  }
}
