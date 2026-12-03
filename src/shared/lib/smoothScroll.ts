import gsap from 'gsap';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

export function getSmoother(): ScrollSmoother | null {
  return ScrollSmoother.get() ?? null;
}

export function scrollToTop(smooth = false): void {
  const smoother = getSmoother();
  if (smoother) {
    smoother.scrollTo(0, smooth);
    return;
  }
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
}
