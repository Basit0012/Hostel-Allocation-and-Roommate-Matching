import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Page } from './Page';

interface AuthLayoutProps {
  title: string;
  description: string;
  aside: { title: string; points: string[] };
  footer: React.ReactNode;
  children: React.ReactNode;
}

/** Sign-in and activation: the form, with a campus sign beside it on wide screens. */
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, description, aside, footer, children }) => (
  <Page title={title} className="max-w-none p-0! sm:p-0!">
    <div className="grid lg:min-h-[calc(100dvh-7.5rem)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="hidden flex-col justify-between gap-12 bg-band px-10 py-14 text-band-foreground lg:flex xl:pl-[max(2.5rem,calc((100vw-1280px)/2+1.5rem))]">
        <h2 className="sign-type max-w-[12ch] text-[clamp(2.75rem,4.6vw,4.25rem)]">{aside.title}</h2>
        <ul data-enter className="max-w-xl divide-y divide-campus-border rounded-xl bg-campus px-6 text-campus-foreground">
          {aside.points.map((point) => (
            <li key={point} className="flex items-center justify-between gap-5 py-5 text-xl leading-snug font-semibold">
              {point}
              <ArrowUpRight size={28} strokeWidth={2.5} className="shrink-0 text-campus-accent" aria-hidden="true" />
            </li>
          ))}
        </ul>
      </div>
      <div data-enter className="mx-auto w-full max-w-[34rem] px-4 py-10 sm:px-8 sm:py-14 lg:self-center">
        <h1 className="sign-type text-[2.5rem] sm:text-5xl">{title}</h1>
        <p className="mt-3 mb-8 text-lg text-muted-foreground">{description}</p>
        {children}
        <p className="mt-8 text-muted-foreground">{footer}</p>
      </div>
    </div>
  </Page>
);
