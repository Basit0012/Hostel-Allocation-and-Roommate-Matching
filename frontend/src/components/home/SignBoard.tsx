import React, { useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { HostelSummary } from '../../types/hostel';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

gsap.registerPlugin(useGSAP);

interface SignBoardProps {
  hostels: HostelSummary[];
  /** Hostels that fit the room finder; the others are shown dimmed. */
  matches: (hostel: HostelSummary) => boolean;
}

const byCode = (a: HostelSummary, b: HostelSummary) => a.code.localeCompare(b.code, undefined, { numeric: true });

/** Every hostel as a hanging campus sign with its vacant beds. Each sign opens its hostel. */
export const SignBoard: React.FC<SignBoardProps> = ({ hostels, matches }) => {
  const ref = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => {
    const sorted = [...hostels].sort(byCode);
    return [
      { title: 'Boys hostels', hostels: sorted.filter((h) => h.gender_policy === 'MALE') },
      { title: 'Girls hostels', hostels: sorted.filter((h) => h.gender_policy === 'FEMALE') },
      { title: 'Co-ed hostels', hostels: sorted.filter((h) => h.gender_policy === 'CO_ED') },
    ].filter((group) => group.hostels.length > 0);
  }, [hostels]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        // Signs are hung on their rail and settle.
        gsap.from('[data-sign]', {
          rotationX: -88,
          transformOrigin: '50% 0%',
          transformPerspective: 700,
          duration: 0.9,
          ease: 'back.out(1.7)',
          stagger: { amount: 0.5, from: 'start' },
          clearProps: 'transform',
        });
      });
    },
    { scope: ref },
  );

  return (
    <div
      ref={ref}
      className="grid gap-x-8 gap-y-7 lg:grid-cols-(--board)"
      style={{
        // Columns in proportion to the signs in each group, so every sign is the same size.
        ['--board' as string]: groups.map((g) => `minmax(0, ${Math.max(2, Math.ceil(g.hostels.length / 2))}fr)`).join(' '),
      }}
    >
      {groups.map((group) => (
        <section key={group.title} aria-label={group.title} className="min-w-0">
          <h2 className="border-b-4 border-band-foreground pb-1.5 text-xl font-bold">{group.title}</h2>
          <ul
            className="grid grid-cols-(--mobile) gap-2 sm:gap-3 lg:grid-cols-(--desktop)"
            style={{
              ['--mobile' as string]: `repeat(${group.hostels.length > 6 ? 4 : 3}, minmax(0, 1fr))`,
              ['--desktop' as string]: `repeat(${Math.max(2, Math.ceil(group.hostels.length / 2))}, minmax(0, 1fr))`,
            }}
          >
            {group.hostels.map((hostel) => (
              <Sign key={hostel.id} hostel={hostel} isMatch={matches(hostel)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

const Sign: React.FC<{ hostel: HostelSummary; isMatch: boolean }> = ({ hostel, isMatch }) => {
  const [letters, number] = hostel.code.includes('-') ? hostel.code.split('-') : ['', hostel.code];
  return (
    <li className="min-w-0">
      {/* The two hooks the sign hangs from */}
      <span aria-hidden="true" className="flex h-3 justify-between px-[18%]">
        <span className="w-1 bg-band-foreground" />
        <span className="w-1 bg-band-foreground" />
      </span>
      <Link
        data-sign
        to={`/hostels/${hostel.id}`}
        aria-label={`${hostel.name}: ${hostel.vacant_beds} of ${hostel.total_beds} beds vacant`}
        className={cn(
          'group flex aspect-[3/4] flex-col justify-between rounded-lg p-2.5 transition-[background-color,color] duration-200 sm:p-3.5 lg:aspect-square',
          isMatch
            ? 'bg-campus text-campus-foreground hover:bg-white hover:text-[#0D0D10]'
            : 'border-2 border-band-foreground/50 text-band-foreground hover:border-band-foreground',
        )}
      >
        <span className="text-lg leading-none font-bold sm:text-xl">{letters}</span>
        <span className="sign-type text-[clamp(2.25rem,11vw,5rem)] leading-[0.7]! lg:text-[clamp(3.5rem,5.6vw,5rem)]">
          {number}
        </span>
        <span className="text-sm leading-tight sm:text-base">
          <strong className="font-bold">{formatNumber(hostel.vacant_beds)}</strong> free
        </span>
      </Link>
    </li>
  );
};
