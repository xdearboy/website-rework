import gsap from 'gsap';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

export function getSmoother(): ScrollSmoother | null {
  return ScrollSmoother.get() ?? null;
}

export function getScrollTop(): number {
  if (typeof window === 'undefined') return 0;
  const smoother = getSmoother();
  if (smoother) return smoother.scrollTop();
  return window.scrollY || document.documentElement.scrollTop || 0;
}

export function getDocumentHeight(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 1;
  const smoothContent = document.getElementById('smooth-content');
  const contentHeight = smoothContent
    ? smoothContent.scrollHeight
    : document.documentElement.scrollHeight;
  return Math.max(window.innerHeight, contentHeight, 1);
}

export function scrollToTop(smooth = false): void {
  const smoother = getSmoother();
  if (smoother) {
    smoother.scrollTo(0, smooth);
    return;
  }
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
}
