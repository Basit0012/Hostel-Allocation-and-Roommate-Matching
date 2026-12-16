import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { HostelSummary } from '../../types/hostel';
import { formatNumber } from '@/lib/format';

gsap.registerPlugin(useGSAP);

const WINDOWS = 30;
/** Every building has the same 30 windows; only the massing differs. */
const WINDOW_COLUMNS = [5, 3, 6, 5, 3, 5, 6, 3, 5, 6, 3, 5, 6, 5];
const PANE = { width: 6, height: 8, gapX: 5, gapY: 6 };
const PAD = 8;
const ROOF = 12;
const BASE = 18;

const byCode = (a: HostelSummary, b: HostelSummary) => a.code.localeCompare(b.code, undefined, { numeric: true });

function litWindows(hostel: HostelSummary): number {
  if (hostel.total_beds === 0 || hostel.vacant_beds === 0) return 0;
  const lit = Math.floor((hostel.vacant_beds / hostel.total_beds) * WINDOWS);
  return Math.max(1, lit);
}

const Building: React.FC<{ hostel: HostelSummary; index: number }> = ({ hostel, index }) => {
  const columns = WINDOW_COLUMNS[index % WINDOW_COLUMNS.length];
  const rows = WINDOWS / columns;
  const width = PAD * 2 + columns * PANE.width + (columns - 1) * PANE.gapX;
  const wall = PAD + rows * PANE.height + (rows - 1) * PANE.gapY + BASE;
  const height = ROOF + wall;
  const lit = litWindows(hostel);
  const roof = index % 3;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" aria-hidden="true">
      <g className="fill-campus-raised stroke-campus-border transition-colors group-hover:stroke-campus-accent group-focus-visible:stroke-campus-accent">
        {roof === 0 && <path d={`M2 ${ROOF} L${width / 2} 1 L${width - 2} ${ROOF}Z`} />}
        {roof === 1 && <path d={`M${width * 0.3} ${ROOF}V4H${width * 0.7}V${ROOF}Z`} />}
        {roof === 2 && <path d={`M${PAD} ${ROOF}V7H${PAD + 10}V${ROOF}Z`} />}
        <rect x="0.5" y={ROOF} width={width - 1} height={wall} />
      </g>
      {Array.from({ length: WINDOWS }, (_, i) => {
        const x = PAD + (i % columns) * (PANE.width + PANE.gapX);
        const y = ROOF + PAD + Math.floor(i / columns) * (PANE.height + PANE.gapY);
        return (
          <React.Fragment key={i}>
            <rect x={x} y={y} width={PANE.width} height={PANE.height} className="fill-campus" />
            {i < lit && (
              <rect data-lit x={x} y={y} width={PANE.width} height={PANE.height} className="fill-campus-accent" />
            )}
          </React.Fragment>
        );
      })}
      <path
        className="fill-campus"
        d={`M${width / 2 - 5} ${height}v-7a5 5 0 0 1 10 0v7Z`}
      />
    </svg>
  );
};

/** The university gateway between the boys' and girls' hostels. Purely illustrative. */
const Gateway: React.FC = () => (
  <svg viewBox="0 0 112 132" className="block h-auto w-full" aria-hidden="true">
    <g className="fill-campus-raised stroke-campus-border">
      <path d="M46 44V16h20v28Z" />
      <path d="M44 16 56 3l12 13Z" />
      <path d="M6 62 56 40l50 22Z" />
      <rect x="6.500" y="62" width="99" height="10" />
      {[12, 32, 72, 92].map((x) => (
        <rect key={x} x={x} y="72" width="8" height="50" />
      ))}
      <path d="M46 122V94a10 10 0 0 1 20 0v28Z" className="fill-campus" />
      <rect x="2.500" y="122" width="107" height="9.500" />
    </g>
    <circle cx="56" cy="28" r="6" className="fill-campus-foreground" />
    <path d="M56 24v4l3 2" className="fill-none stroke-campus" strokeWidth="1.500" strokeLinecap="round" />
  </svg>
);

interface CampusSceneProps {
  hostels: HostelSummary[];
}

/** The hostels at dusk. Each building links to its hostel and is lit by its real vacancy. */
export const CampusScene: React.FC<CampusSceneProps> = ({ hostels }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<HostelSummary | null>(null);

  const { boys, girls, coEd } = useMemo(() => {
    const sorted = [...hostels].sort(byCode);
    return {
      boys: sorted.filter((h) => h.gender_policy === 'MALE'),
      girls: sorted.filter((h) => h.gender_policy === 'FEMALE'),
      coEd: sorted.filter((h) => h.gender_policy === 'CO_ED'),
    };
  }, [hostels]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap
          .timeline({ defaults: { ease: 'power3.out' } })
          .from('[data-building]', { yPercent: 105, duration: 0.9, stagger: { amount: 0.45, from: 'center' } })
          .from('[data-lit]', { opacity: 0, duration: 0.25, stagger: { amount: 1.1, from: 'random' } }, 0.55);
      });
    },
    { scope: ref },
  );

  const renderHostel = (hostel: HostelSummary, index: number) => {
    const columns = WINDOW_COLUMNS[index % WINDOW_COLUMNS.length];
    return (
      <li
        key={hostel.id}
        className="min-w-0 self-end"
        style={{ flex: `${PAD * 2 + columns * 11 - 5} 1 0` }}
      >
        <Link
          to={`/hostels/${hostel.id}`}
          aria-label={`${hostel.name}: ${hostel.vacant_beds} of ${hostel.total_beds} beds vacant`}
          className="group block rounded-sm"
          onMouseEnter={() => setFocused(hostel)}
          onMouseLeave={() => setFocused(null)}
          onFocus={() => setFocused(hostel)}
          onBlur={() => setFocused(null)}
        >
          <span className="block overflow-hidden border-b-2 border-campus-border">
            <span data-building className="block">
              <Building hostel={hostel} index={index} />
            </span>
          </span>
          <span className="block py-2 text-center text-[0.8125rem] font-medium text-campus-muted tabular-nums group-hover:text-campus-foreground">
            {hostel.code}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div ref={ref}>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
        <ul aria-label="Hostels" className="flex min-w-[860px] gap-2">
          {boys.map(renderHostel)}
          <li aria-hidden="true" className="self-end" style={{ flex: '112 1 0' }}>
            <span className="block overflow-hidden border-b-2 border-campus-border">
              <span data-building className="block">
                <Gateway />
              </span>
            </span>
            <span className="block py-2 text-[0.8125rem]">&nbsp;</span>
          </li>
          {[...girls, ...coEd].map((hostel, i) => renderHostel(hostel, boys.length + i))}
        </ul>
      </div>
      <p className="min-h-12 pt-1 pb-4 text-sm text-campus-muted sm:min-h-0">
        {focused ? (
          <>
            <span className="font-semibold text-campus-foreground">{focused.name}</span>:{' '}
            {formatNumber(focused.vacant_beds)} of {formatNumber(focused.total_beds)} beds vacant
          </>
        ) : (
          'Each building is a hostel. Lit windows show the share of its beds that are vacant.'
        )}
      </p>
    </div>
  );
};
