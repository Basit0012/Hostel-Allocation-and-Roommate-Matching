import type Lenis from 'lenis';

/** The running smooth-scroll instance, or null when the visitor prefers reduced motion. */
let lenis: Lenis | null = null;
let locks = 0;

export function setLenis(instance: Lenis | null) {
  lenis = instance;
  if (locks > 0) lenis?.stop();
}

/** Stops the page behind a dialog from scrolling. Returns the matching unlock. */
export function lockScroll(): () => void {
  locks += 1;
  document.documentElement.style.overflow = 'hidden';
  lenis?.stop();
  return () => {
    locks -= 1;
    if (locks > 0) return;
    document.documentElement.style.overflow = '';
    lenis?.start();
  };
}

export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}
