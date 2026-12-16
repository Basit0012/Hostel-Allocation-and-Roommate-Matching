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
        if (blocks.length === 0) return;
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
  children?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, actions, children }) => (
  <header data-enter className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
    <div className="max-w-[68ch] min-w-0">
      <h1 className="text-[1.625rem] font-bold tracking-[-0.025em] sm:text-[2rem]">{title}</h1>
      {description && <p className="mt-2 text-muted-foreground">{description}</p>}
      {children}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);
