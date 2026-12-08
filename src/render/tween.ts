import { gsap } from 'gsap';

/** Wartet, bis eine GSAP-Timeline/Tween fertig ist (respektiert globalTimeline.timeScale). */
export function play(tl: gsap.core.Animation): Promise<void> {
  return new Promise((resolve) => {
    if (tl.duration() === 0) {
      tl.eventCallback('onComplete', null);
      tl.progress(1);
      resolve();
      return;
    }
    tl.eventCallback('onComplete', () => resolve());
  });
}

/** Pause, die über GSAP läuft – Turbo/Quick-Spin beschleunigen sie automatisch mit. */
export function wait(seconds: number): Promise<void> {
  return new Promise((resolve) => {
    gsap.delayedCall(seconds, resolve);
  });
}
