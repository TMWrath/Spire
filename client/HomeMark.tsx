import type { MouseEvent } from 'react';
import { frames } from './homeFrames';

export function HomeMark() {
  return <svg className="spire-nav-mark" viewBox="0 0 216 216" width="216" height="216"
    aria-hidden="true" style={{ aspectRatio: '1/1', pointerEvents: 'none' }}>
    <path fill="white" fillRule="evenodd" d={frames[0]} />
  </svg>;
}

// Check the outgoing view before the normal click navigates. Never delay navigation.
export function animateHome(event: MouseEvent<HTMLButtonElement>) {
  const button = event.currentTarget;
  if (button.closest('.app')?.querySelector('section.home-dashboard')) return;
  const path = button.querySelector<SVGPathElement>('.spire-nav-mark path');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!path || motion.matches || path.dataset.playing) return;

  path.dataset.playing = '1';
  const start = performance.now();
  const duration = 1170;
  let last = 0;
  const tick = (now: number) => {
    const elapsed = Math.max(0, now - start);
    if (elapsed >= duration || motion.matches || !path.isConnected) {
      path.setAttribute('d', frames[0]);
      delete path.dataset.playing;
      return;
    }
    // Mirror the outward frames, pausing briefly at the orb and Beast.
    const t = Math.min(elapsed, duration - elapsed);
    const index = Math.round(Math.min(t / 10, 25) + Math.max(0, Math.min(25, (t - 265) / 10)));
    if (index !== last) {
      path.setAttribute('d', frames[index]);
      last = index;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
