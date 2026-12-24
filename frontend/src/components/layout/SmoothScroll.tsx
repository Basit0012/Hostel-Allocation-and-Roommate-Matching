import React, { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { scrollToTop, setLenis } from '@/lib/scroll';

gsap.registerPlugin(ScrollTrigger);
// Entrances keep to real time, so a slow phone skips frames instead of holding content half faded.
gsap.ticker.lagSmoothing(0);

/** Lenis smooth scrolling driven by the GSAP ticker. Native scrolling is kept for reduced motion. */
export const SmoothScroll: React.FC = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const lenis = new Lenis({ lerp: 0.14, anchors: true });
      const tick = (time: number) => lenis.raf(time * 1000);
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      setLenis(lenis);
      return () => {
        setLenis(null);
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    });
    return () => media.revert();
  }, []);

  // A new page starts at the top; Back and Forward keep the browser's own position.
  useEffect(() => {
    if (navigationType !== 'POP') scrollToTop();
  }, [pathname, navigationType]);

  return null;
};
