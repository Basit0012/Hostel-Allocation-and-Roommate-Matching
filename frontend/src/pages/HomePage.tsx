import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { SignBoard } from '../components/home/SignBoard';
import { RoomPlan, exampleBeds } from '../components/hostel/RoomPlan';
import { ChoiceGroup } from '../components/common/Field';
import { Button, ButtonLink } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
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

/** One example of each common room size, drawn from above. */
const ROOM_SIZES = [
  { beds: 1, name: 'Single', tier: FEE_TIERS[1] },
  { beds: 2, name: 'Double', tier: FEE_TIERS[2] },
  { beds: 3, name: 'Triple', tier: FEE_TIERS[4] },
  { beds: 4, name: 'Four beds', tier: FEE_TIERS[5] },
] as const;

type Residents = 'MALE' | 'FEMALE';
type Cooling = '' | 'AC' | 'COOLER';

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
  const [pickedResidents, setPickedResidents] = useState<Residents | '' | null>(null);
  const [seater, setSeater] = useState('');
  const [cooling, setCooling] = useState<Cooling>('');
  const navigate = useNavigate();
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

  // Students start on the hostels they can apply to.
  const ownGender = user?.student?.gender;
  const residents = pickedResidents ?? (ownGender === 'MALE' || ownGender === 'FEMALE' ? ownGender : '');
  const fitsFinder = (hostel: HostelSummary) =>
    (!residents || hostel.gender_policy === residents || hostel.gender_policy === 'CO_ED') &&
    (cooling !== 'AC' || hostel.ac_rooms_count > 0) &&
    (cooling !== 'COOLER' || hostel.cooler_rooms_count > 0);

  const findRooms = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({ vacant_only: 'true' });
    if (residents) params.set('gender', residents);
    if (seater) params.set('seater', seater);
    if (cooling) params.set('cooling', cooling);
    navigate(`/rooms?${params}`);
  };

  return (
    <>
      <section aria-labelledby="home-heading" className="bg-band text-band-foreground">
        <div className="mx-auto max-w-[1280px] px-4 pt-8 pb-8 sm:px-6 sm:pt-11 sm:pb-10">
          <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
            <h1
              id="home-heading"
              className="sign-type max-w-[15ch] text-[clamp(2.75rem,12vw,3.5rem)] sm:text-[clamp(3.5rem,5.9vw,4.75rem)]"
            >
              {hero.title}
            </h1>
            <div className="max-w-[27rem]">
              <p className="text-lg text-band-muted sm:text-xl sm:leading-snug">{hero.text}</p>
              <ButtonLink to={hero.cta.to} className="mt-5">
                {hero.cta.label}
                <ArrowRight size={19} aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>

          {!allocation && (
            <form
              onSubmit={findRooms}
              aria-label="Find a room"
              className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-5 rounded-xl bg-background p-4 text-foreground sm:mt-9 sm:p-5"
            >
              <ChoiceGroup<Residents | ''>
                legend="Residents"
                value={residents}
                onChange={setPickedResidents}
                options={[
                  { value: '', label: 'All' },
                  { value: 'MALE', label: 'Boys' },
                  { value: 'FEMALE', label: 'Girls' },
                ]}
              />
              <ChoiceGroup
                legend="Beds in the room"
                value={seater}
                onChange={setSeater}
                options={[
                  { value: '', label: 'Any' },
                  ...['1', '2', '3', '4'].map((value) => ({ value, label: value })),
                ]}
              />
              <ChoiceGroup<Cooling>
                legend="Cooling"
                value={cooling}
                onChange={setCooling}
                options={[
                  { value: '', label: 'Any' },
                  { value: 'AC', label: 'AC' },
                  { value: 'COOLER', label: 'Cooler' },
                ]}
              />
              <Button type="submit" className="max-sm:w-full lg:ml-auto">
                Show vacant rooms
              </Button>
            </form>
          )}

          <div className="mt-8">
            {campusError ? (
              <ErrorState title="Vacancies are not available" message={campusError} onRetry={loadCampus} />
            ) : hostels.length > 0 ? (
              <SignBoard hostels={hostels} matches={fitsFinder} />
            ) : (
              <p role="status" className="flex min-h-80 items-center text-lg text-band-muted">
                Loading vacancies
              </p>
            )}
          </div>
          <p className="mt-5 min-h-6 text-band-muted" aria-live="polite">
            {campus && (
              <>
                <strong className="font-bold text-band-foreground">
                  {formatNumber(campus.vacant_beds)} of {formatNumber(campus.total_beds)} beds
                </strong>{' '}
                vacant across {campus.total_hostels} hostels.{' '}
                {campus.active_cycle_name && <>Current intake: {campus.active_cycle_name}.</>}
              </>
            )}
          </p>
        </div>
      </section>

      <div ref={sectionsRef}>
        <section aria-labelledby="progress-heading" data-reveal className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 sm:py-20">
          <h2 id="progress-heading" className="mb-8 text-3xl sm:text-4xl">
            {isStudent ? 'Your progress' : 'How allotment works'}
          </h2>
          {isAuthLoading || progress === 'loading' ? (
            <Skeleton
              label="Loading your progress"
              rows={7}
              rowClassName="h-28"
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

          {isStudent && progress === 'ready' && (
            <div className="mt-12 max-w-3xl">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="text-2xl">Your ranked choices</h3>
                {latestApp && (
                  <Link to="/apply" className="text-link">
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
            </div>
          )}
        </section>

        <section aria-labelledby="sizes-heading" className="bg-muted">
          <div data-reveal className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 sm:py-20">
            <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
              <h2 id="sizes-heading" className="max-w-[26ch] text-3xl sm:text-4xl">
                A room to yourself, or three people to share it with
              </h2>
              <Button variant="secondary" onClick={() => setIsCalcOpen(true)}>
                <Calculator size={18} aria-hidden="true" />
                Estimate my fees
              </Button>
            </div>
            <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {ROOM_SIZES.map((size) => (
                <li key={size.beds}>
                  <Link to={size.tier.href} className="group block rounded-md">
                    <RoomPlan
                      beds={exampleBeds(size.beds)}
                      className="transition-transform duration-300 ease-(--ease-out) group-hover:-translate-y-1.5"
                    />
                    <span className="mt-4 flex items-baseline justify-between gap-3">
                      <span className="text-xl font-bold underline-offset-4 group-hover:underline">{size.name}</span>
                      <span className="text-xl font-bold">{formatRupees(size.tier.fee)}</span>
                    </span>
                    <span className="block text-muted-foreground">
                      Air conditioned, each resident, ten months
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div
          data-reveal
          className="mx-auto grid max-w-[1280px] items-start gap-x-16 gap-y-14 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
        >
          <section aria-labelledby="reference-heading" className="min-w-0">
            <h2 id="reference-heading" className="mb-4 text-3xl">
              Fees, mess plans and matching
            </h2>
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
          <section aria-labelledby="rules-heading">
            <h2 id="rules-heading" className="mb-5 text-3xl">
              Residence rules and notes
            </h2>
            <CardSplitAccordion items={RULES} defaultOpenId="appliances" />
          </section>
        </div>

        {!isAuthenticated && !isAuthLoading && (
          <section aria-labelledby="start-heading" className="bg-band text-band-foreground">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-x-12 gap-y-7 px-4 py-14 sm:px-6 sm:py-20">
              <div>
                <h2 id="start-heading" className="sign-type max-w-[16ch] text-4xl sm:text-6xl">
                  New to the portal?
                </h2>
                <p className="mt-4 max-w-[44ch] text-lg text-band-muted">
                  Enrolled students can activate an account with their student ID and university email.
                </p>
              </div>
              <ButtonLink to="/register">
                Activate my account
                <ArrowRight size={19} aria-hidden="true" />
              </ButtonLink>
            </div>
          </section>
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
