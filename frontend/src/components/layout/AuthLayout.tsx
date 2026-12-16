import React from 'react';
import { Check } from 'lucide-react';
import { Page } from './Page';

interface AuthLayoutProps {
  title: string;
  description: string;
  aside: { title: string; points: string[] };
  footer: React.ReactNode;
  children: React.ReactNode;
}

/** Sign-in and activation: the form first, with the campus panel beside it on wide screens. */
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, description, aside, footer, children }) => (
  <Page title={title}>
    <div
      data-enter
      className="mx-auto grid max-w-[980px] overflow-hidden rounded-xl border border-border lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      <div className="hidden flex-col justify-between bg-campus p-9 text-campus-foreground lg:flex">
        <div>
          <h2 className="text-2xl font-bold tracking-[-0.02em]">{aside.title}</h2>
          <ul className="mt-6 grid gap-3.5 text-campus-muted">
            {aside.points.map((point) => (
              <li key={point} className="flex gap-3">
                <Check size={18} className="mt-0.5 shrink-0 text-campus-accent" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <HostelFront />
      </div>
      <div className="p-6 sm:p-10">
        <h1 className="text-[1.75rem] font-bold tracking-[-0.025em]">{title}</h1>
        <p className="mt-1 mb-7 text-muted-foreground">{description}</p>
        {children}
        <p className="mt-7 text-sm text-muted-foreground">{footer}</p>
      </div>
    </div>
  </Page>
);

const LIT = new Set([1, 4, 5, 8, 11, 14, 15, 17, 20, 22]);

const HostelFront: React.FC = () => (
  <svg viewBox="0 0 280 130" className="mt-10 block h-auto w-full" aria-hidden="true">
    <g className="fill-campus-raised stroke-campus-border">
      <path d="M100 30 140 8l40 22Z" />
      <rect x="20" y="30" width="240" height="99" />
    </g>
    {Array.from({ length: 24 }, (_, i) => (
      <rect
        key={i}
        x={36 + (i % 8) * 28}
        y={44 + Math.floor(i / 8) * 24}
        width="12"
        height="14"
        className={LIT.has(i) ? 'fill-campus-accent' : 'fill-campus'}
      />
    ))}
    <path d="M126 129v-12a14 14 0 0 1 28 0v12Z" className="fill-campus stroke-campus-border" />
    <path d="M0 129h280" className="stroke-campus-border" strokeWidth="2" />
  </svg>
);
