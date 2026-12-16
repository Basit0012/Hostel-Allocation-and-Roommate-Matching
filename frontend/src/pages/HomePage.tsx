import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { useAuth } from '../context/AuthContext';
import { applicationsApi } from '../api/applicationsApi';
import { hostelsApi } from '../api/hostelsApi';
import { roommatesApi } from '../api/roommatesApi';
import type { DashboardSummary, HostelApplicationItem } from '../types/application';
import type { HostelSummary } from '../types/hostel';
import type { RoommateGroupData } from '../types/roommate';
import { StudentStageRail } from '../components/allocation/StudentStageRail';
import { ChoiceList } from '../components/allocation/ChoiceList';
import { CampusScene } from '../components/home/CampusScene';
import { Button, ButtonLink, buttonClass } from '../components/common/Button';
import { EmptyState, ErrorState, Notice, Skeleton } from '../components/common/Feedback';
import { usePageTitle } from '../components/layout/Page';
import { EconomicsCalculatorModal } from '../components/economics/EconomicsCalculatorModal';
import { ContinuousTabs } from '../components/watermelon/ContinuousTabs';
import { CardSplitAccordion, type AccordionItemData } from '../components/watermelon/CardSplitAccordion';
import { HOSTEL_POLICY_STATUS, PROHIBITED_APPLIANCES, PROHIBITED_POLICY_NOTE } from '../constants/hostelRules';
import { errorMessage, formatNumber, formatRupees } from '@/lib/format';
import { cn } from '@/lib/utils';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Mirrors LPU_FEE_CATALOG in backend/apps/hostels/services/fee_structure.py (ten-month session).
const FEE_TIERS = [
  { name: 'Studio, 1 bed, AC', fee: 200000, early: 190000, units: 1000, href: '/rooms?seater=1&cooling=AC&category=STUDIO_APARTMENT' },
  { name: 'Standard, 1 bed, AC', fee: 163000, early: 153000, units: 1000, href: '/rooms?seater=1&cooling=AC&category=STANDARD' },
  { name: 'Standard, 2 beds, AC', fee: 143000, early: 133000, units: 750, href: '/rooms?seater=2&cooling=AC&category=STANDARD' },
  { name: 'Standard, 2 beds, cooler', fee: 123000, early: 113000, units: 400, href: '/rooms?seater=2&cooling=COOLER&category=STANDARD' },
  { name: 'Standard, 3 beds, AC', fee: 123000, early: 113000, units: 550, href: '/rooms?seater=3&cooling=AC&category=STANDARD' },
  { name: 'Standard, 4 beds, AC', fee: 103000, early: 93000, units: 500, href: '/rooms?seater=4&cooling=AC&category=STANDARD' },
  { name: 'Standard, 4 beds, cooler', fee: 93000, early: 83000, units: 300, href: '/rooms?seater=4&cooling=COOLER&category=STANDARD' },
] as const;

const DINING_PLANS = [
  { name: 'North Indian Royal Feast', monthlyFee: 4500 },
  { name: 'South Indian Traditional', monthlyFee: 4400 },
  { name: 'Rajasthani Marwari Thali', monthlyFee: 4600 },
  { name: 'Kathiyawadi & Gujarati Sattvik', monthlyFee: 4400 },
  { name: 'Haryanvi Desi Diet', monthlyFee: 4600 },
  { name: 'Eastern & Bengali Coastal', monthlyFee: 4800 },
] as const;

const ROOMMATE_FACTORS = [
  { name: 'Sleep schedule', weight: 22 },
  { name: 'Cleanliness', weight: 17 },
  { name: 'Study habits', weight: 17 },
  { name: 'Noise tolerance', weight: 11 },
  { name: 'Diet', weight: 11 },
  { name: 'Social preference', weight: 11 },
  { name: 'Room temperature', weight: 11 },
] as const;

const RULES: AccordionItemData[] = [
  {
    id: 'appliances',
    title: 'Appliances not allowed in rooms',
    content: (
      <>
        <ul className="list-disc space-y-1 pl-5">
          {PROHIBITED_APPLIANCES.map((item) => (
            <li key={item.id}>
              <span className="font-medium text-foreground">{item.label}.</span> {item.reason}
            </li>
          ))}
        </ul>
        <p className="mt-3">
          Status: {HOSTEL_POLICY_STATUS}. {PROHIBITED_POLICY_NOTE}
        </p>
      </>
    ),
  },
  {
    id: 'choices',
    title: 'How choices are considered',
    content:
      'You rank up to three hostels or rooms and the warden reviews them for the current intake. Selecting a room does not hold it: your bed is assigned only when you are allotted.',
  },
  {
    id: 'fees',
    title: 'Fee payment and confirmation',
    content:
      'This portal does not record fee payments or check-in yet, so those two stages read "Not tracked yet". Keep your payment receipt and confirm with the hostel office.',
  },
  {
    id: 'matching',
    title: 'How roommate matches are worked out',
    content:
      'Your answers to seven questions are compared with those of other students of the same gender, and the result is one overall percentage. Nobody sees your individual answers.',
  },
];

const PANEL = 'panel min-w-0 p-5 sm:p-6';

export const HomePage: React.FC = () => {
  usePageTitle('Home');
  const { user, isAuthenticated, isStudent, isLoading: isAuthLoading } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [hostels, setHostels] = useState<HostelSummary[]>([]);
  const [campusError, setCampusError] = useState('');
  const [latestApp, setLatestApp] = useState<HostelApplicationItem | null>(null);
  const [roommateGroup, setRoommateGroup] = useState<RoommateGroupData | null>(null);
  const [progress, setProgress] = useState<'loading' | 'ready' | 'error'>('loading');
  const [referenceTab, setReferenceTab] = useState('tiers');
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const sectionsRef = useRef<HTMLDivElement>(null);

  const loadCampus = useCallback(() => {
    setCampusError('');
    Promise.all([applicationsApi.getDashboardSummary(), hostelsApi.getHostels()])
      .then(([summaryData, hostelData]) => {
        setSummary(summaryData);
        setHostels(hostelData.hostels);
      })
      .catch((err) => setCampusError(errorMessage(err, 'Campus vacancies could not be loaded.')));
  }, []);

  const loadProgress = useCallback(() => {
    setProgress('loading');
    Promise.all([applicationsApi.getApplications(), roommatesApi.getGroup()])
      .then(([apps, groupData]) => {
        setLatestApp(apps.applications[0] ?? null);
        setRoommateGroup(groupData.group);
        setProgress('ready');
      })
      .catch(() => setProgress('error'));
  }, []);

  useEffect(loadCampus, [loadCampus]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (isStudent) {
      loadProgress();
      return;
    }
    setLatestApp(null);
    setRoommateGroup(null);
    setProgress('ready');
  }, [isAuthLoading, isStudent, loadProgress]);

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((section) => {
          gsap.from(section, {
            opacity: 0,
            y: 24,
            duration: 0.5,
            ease: 'power3.out',
            clearProps: 'opacity,transform',
            scrollTrigger: { trigger: section, start: 'top 92%', once: true },
          });
        });
      });
    },
    { scope: sectionsRef },
  );

  const campus = summary?.campus;
  const allocation = user?.student?.active_allocation;

  const hero = (() => {
    if (!isAuthenticated) {
      return {
        title: 'Choose where you will live on campus',
        text: 'Compare hostels and floor plans, rank up to three choices, and find a roommate who keeps the same hours.',
        cta: { label: 'Sign in to apply', to: '/login' },
      };
    }
    if (!isStudent) {
      return {
        title: 'Hostels, residents and requests in one place',
        text: 'Decide gate passes, follow maintenance tickets and check vacancies in the hostels you look after.',
        cta: { label: user?.role === 'ADMIN' ? 'Open the hostel office' : 'Open the warden desk', to: '/dashboard' },
      };
    }
    if (allocation) {
      return {
        title: `You are in room ${allocation.room_number}, bed ${allocation.bed_identifier}`,
        text: `${allocation.hostel_name}. Request gate passes and report room problems from your residence page.`,
        cta: { label: 'Go to my residence', to: '/dashboard' },
      };
    }
    if (latestApp) {
      return {
        title: `Your application is ${latestApp.status_display.toLowerCase()}`,
        text: 'You can follow it here. The hostel office assigns your bed once the review is complete.',
        cta: { label: 'View my application', to: '/apply' },
      };
    }
    return {
      title: 'Choose where you will live on campus',
      text: 'Compare hostels and floor plans, then rank up to three choices. You can look for a roommate at any time.',
      cta: { label: 'Start my application', to: '/apply' },
    };
  })();

  return (
    <>
      <section aria-labelledby="home-heading" className="overflow-hidden bg-campus text-campus-foreground">
        <div className="mx-auto max-w-[1168px] px-4 pt-8 sm:px-6 sm:pt-12">
          <div className="max-w-[44rem]">
            <h1
              id="home-heading"
              className="text-[2rem] leading-[1.1] font-bold tracking-[-0.03em] sm:text-[clamp(2.5rem,4.2vw,3.25rem)]"
            >
              {hero.title}
            </h1>
            <p className="mt-4 max-w-[58ch] text-base text-campus-muted sm:text-lg">{hero.text}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink to={hero.cta.to} variant="accent">
                {hero.cta.label}
                <ArrowRight size={17} aria-hidden="true" />
              </ButtonLink>
              <Link
                to="/hostels"
                className={buttonClass(
                  'ghost',
                  'md',
                  'border-campus-border text-campus-foreground hover:bg-campus-raised',
                )}
              >
                Browse hostels
              </Link>
            </div>
            <p className="mt-6 text-sm text-campus-muted" aria-live="polite">
              {campus && (
                <>
                  <strong className="font-semibold text-campus-foreground">
                    {formatNumber(campus.vacant_beds)} of {formatNumber(campus.total_beds)} beds
                  </strong>{' '}
                  vacant across {campus.total_hostels} hostels.{' '}
                  {campus.active_cycle_name && <>Current intake: {campus.active_cycle_name}.</>}
                </>
              )}
            </p>
          </div>
          <div className="mt-8 min-h-[190px] sm:mt-10">
            {hostels.length > 0 && <CampusScene hostels={hostels} />}
            {campusError && (
              <div className="pb-8">
                <ErrorState title="Vacancies are not available" message={campusError} onRetry={loadCampus} />
              </div>
            )}
          </div>
        </div>
      </section>

      <div ref={sectionsRef} className="page grid grid-cols-[minmax(0,1fr)] gap-12">
        <section aria-labelledby="progress-heading" data-reveal>
          <h2 id="progress-heading" className="mb-6 text-xl font-bold sm:text-2xl">
            {isStudent ? 'Your progress' : 'How allotment works'}
          </h2>
          {isAuthLoading || progress === 'loading' ? (
            <Skeleton
              label="Loading your progress"
              rows={7}
              rowClassName="h-20"
              className="grid gap-3 lg:grid-cols-7"
            />
          ) : progress === 'error' ? (
            <ErrorState
              title="Your progress could not be loaded"
              message="Your application and roommate group are safe. Try loading them again."
              onRetry={loadProgress}
            />
          ) : (
            <StudentStageRail user={user} latestApp={latestApp} roommateGroup={roommateGroup} />
          )}
        </section>

        <div className="grid items-start gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section aria-labelledby="reference-heading" data-reveal className={PANEL}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="reference-heading" className="text-lg font-semibold">
                Fees, mess plans and matching
              </h2>
              <Button variant="secondary" size="sm" onClick={() => setIsCalcOpen(true)}>
                <Calculator size={16} aria-hidden="true" />
                Estimate my fees
              </Button>
            </div>
            <ContinuousTabs
              label="Reference tables"
              value={referenceTab}
              onChange={setReferenceTab}
              tabs={[
                { id: 'tiers', label: 'Room fees' },
                { id: 'dining', label: 'Mess plans' },
                { id: 'matching', label: 'Roommate matching' },
              ]}
              panelClassName="mt-3 min-h-[24rem]"
            >
              {referenceTab === 'tiers' && (
                <>
                  <ReferenceTable
                    caption="Room fee for each resident, ten-month session"
                    head={['Room', 'Fee', 'Early fee', 'Units included']}
                    rows={FEE_TIERS.map((tier) => [
                      <Link key="name" to={tier.href} className="text-link">
                        {tier.name}
                      </Link>,
                      formatRupees(tier.fee),
                      formatRupees(tier.early),
                      formatNumber(tier.units),
                    ])}
                    hideLastOnMobile
                  />
                  <p className="mt-3 text-sm text-muted-foreground">
                    The early fee applies with the Early Decision Benefit. Electricity units are for the whole room.
                  </p>
                </>
              )}
              {referenceTab === 'dining' && (
                <ReferenceTable
                  caption="Mess plans, four meals a day"
                  head={['Mess plan', 'A month']}
                  rows={DINING_PLANS.map((plan) => [plan.name, formatRupees(plan.monthlyFee)])}
                />
              )}
              {referenceTab === 'matching' && (
                <ReferenceTable
                  caption="How much each answer counts towards a match"
                  head={['Question', 'Share of the match']}
                  rows={ROOMMATE_FACTORS.map((factor) => [factor.name, `${factor.weight}%`])}
                />
              )}
            </ContinuousTabs>
          </section>

          <div className="grid min-w-0 gap-12">
            {isStudent && progress === 'ready' && (
              <section aria-labelledby="choices-heading" data-reveal>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
                  <h2 id="choices-heading" className="text-lg font-semibold">
                    Your ranked choices
                  </h2>
                  {latestApp && (
                    <Link to="/apply" className="text-link text-sm">
                      View application
                    </Link>
                  )}
                </div>
                {latestApp ? (
                  <ChoiceList choices={latestApp.choices} />
                ) : (
                  <EmptyState
                    title="No choices submitted"
                    action={
                      !allocation && (
                        <ButtonLink to="/apply" variant="secondary" size="sm">
                          Rank my choices
                        </ButtonLink>
                      )
                    }
                  >
                    {allocation
                      ? 'You already have a bed for this session.'
                      : 'Pick up to three hostels or rooms in order of preference.'}
                  </EmptyState>
                )}
              </section>
            )}

            <section aria-labelledby="rules-heading" data-reveal>
              <h2 id="rules-heading" className="mb-3 text-lg font-semibold">
                Residence rules and notes
              </h2>
              <CardSplitAccordion items={RULES} defaultOpenId="appliances" />
            </section>
          </div>
        </div>

        {!isAuthenticated && !isAuthLoading && (
          <Notice
            title="New to the portal?"
            action={
              <ButtonLink to="/register" variant="secondary" size="sm">
                Activate my account
              </ButtonLink>
            }
          >
            Enrolled students can activate an account with their student ID and university email.
          </Notice>
        )}
      </div>

      <EconomicsCalculatorModal isOpen={isCalcOpen} onClose={() => setIsCalcOpen(false)} />
    </>
  );
};

interface ReferenceTableProps {
  caption: string;
  head: string[];
  rows: React.ReactNode[][];
  hideLastOnMobile?: boolean;
}

const ReferenceTable: React.FC<ReferenceTableProps> = ({ caption, head, rows, hideLastOnMobile }) => {
  const cellClass = (index: number) =>
    cn(index > 0 && 'text-right', hideLastOnMobile && index === head.length - 1 && 'max-sm:hidden');
  return (
    <table className="data-table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {head.map((label, i) => (
            <th key={label} scope="col" className={cellClass(i)}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells, rowIndex) => (
          <tr key={rowIndex}>
            {cells.map((cell, i) => (
              <td key={i} className={cellClass(i)}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};
