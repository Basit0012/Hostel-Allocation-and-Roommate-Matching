import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/utils';

gsap.registerPlugin(useGSAP);

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | LPU Hostel Allocation`;
  }, [title]);
}

interface PageProps {
  /** Browser tab title. */
  title: string;
  /** Set to false while loading: blocks that arrive later get the same short entrance. */
  ready?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Page frame: sets the tab title and gives each [data-enter] block one quick entrance. */
export const Page: React.FC<PageProps> = ({ title, ready = true, className, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const entered = useRef(new WeakSet<HTMLElement>());
  usePageTitle(title);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const blocks = gsap.utils
          .toArray<HTMLElement>('[data-enter]', ref.current)
          .filter((block) => !entered.current.has(block));
        if (blocks.length === 0 || document.hidden) return;
        gsap.from(blocks, {
          opacity: 0,
          y: 12,
          duration: 0.28,
          stagger: 0.04,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
          onComplete: () => blocks.forEach((block) => entered.current.add(block)),
        });
      });
    },
    { scope: ref, dependencies: [ready] },
  );

  return (
    <div ref={ref} className={cn('page', className)}>
      {children}
    </div>
  );
};

interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Link to the page above, shown over the title. */
  back?: React.ReactNode;
  /** A sign plate or similar, shown before the title. */
  mark?: React.ReactNode;
  children?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, actions, back, mark, children }) => (
  <header className="band">
    {back}
    <div data-enter className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
      <div className="flex min-w-0 items-start gap-4 sm:gap-6">
        {mark}
        <div className="max-w-[46rem] min-w-0">
          <h1 className="sign-type text-[2rem] break-words sm:text-[clamp(2.5rem,4.4vw,3.5rem)]">{title}</h1>
          {description && <p className="mt-3 max-w-[62ch] text-band-muted sm:text-lg">{description}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  </header>
);
