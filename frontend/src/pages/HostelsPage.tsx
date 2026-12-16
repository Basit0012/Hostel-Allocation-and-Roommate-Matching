import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search } from 'lucide-react';
import { hostelsApi } from '../api/hostelsApi';
import { useAuth } from '../context/AuthContext';
import type { HostelSummary } from '../types/hostel';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { ChoiceGroup, Field } from '../components/common/Field';
import { VacancyMeter } from '../components/hostel/VacancyMeter';
import { Page, PageHeader } from '../components/layout/Page';
import { errorMessage, formatNumber, formatRupees, plural, shortHostelName } from '@/lib/format';

type GenderFilter = 'ALL' | 'MALE' | 'FEMALE';
type SortKey = 'CODE' | 'VACANT' | 'FEE';

export const HostelsPage: React.FC = () => {
  const { user } = useAuth();
  const [hostels, setHostels] = useState<HostelSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<GenderFilter | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('CODE');

  // Students start on the hostels they can apply to.
  const ownGender = user?.student?.gender;
  const gender = picked ?? (ownGender === 'MALE' || ownGender === 'FEMALE' ? ownGender : 'ALL');

  const load = useCallback(() => {
    setIsLoading(true);
    setError('');
    hostelsApi
      .getHostels()
      .then((data) => setHostels(data.hostels))
      .catch((err) => setError(errorMessage(err, 'The hostel list could not be loaded.')))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(load, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hostels
      .filter((h) => gender === 'ALL' || h.gender_policy === gender || h.gender_policy === 'CO_ED')
      .filter((h) => !q || `${h.name} ${h.code} ${h.description}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sortBy === 'VACANT') return b.vacant_beds - a.vacant_beds;
        if (sortBy === 'FEE') return (a.min_standard_fee ?? Infinity) - (b.min_standard_fee ?? Infinity);
        return a.code.localeCompare(b.code, undefined, { numeric: true });
      });
  }, [hostels, gender, search, sortBy]);

  const vacantBeds = visible.reduce((sum, h) => sum + h.vacant_beds, 0);

  return (
    <Page title="Hostels" ready={!isLoading}>
      <PageHeader
        title="Hostels"
        description="Compare vacancies, cooling and fees, then open a hostel to see its floor plan."
      />

      <div data-enter className="mb-5 grid items-end gap-4 md:grid-cols-[auto_minmax(0,1fr)_13rem]">
        <ChoiceGroup<GenderFilter>
          legend="Residents"
          value={gender}
          onChange={setPicked}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'MALE', label: 'Boys' },
            { value: 'FEMALE', label: 'Girls' },
          ]}
        />
        <Field label="Search">
          {(control) => (
            <div className="relative">
              <Search
                size={17}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <input
                {...control}
                type="search"
                style={{ paddingLeft: '2.5rem' }}
                placeholder="Name or code, such as BH-1"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </Field>
        <Field label="Sort by">
          {(control) => (
            <select {...control} value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
              <option value="CODE">Hostel code</option>
              <option value="VACANT">Most vacant beds</option>
              <option value="FEE">Lowest fee</option>
            </select>
          )}
        </Field>
      </div>

      {isLoading ? (
        <Skeleton label="Loading hostels" rows={6} rowClassName="h-24" />
      ) : error ? (
        <ErrorState title="Hostels are not available" message={error} onRetry={load} />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No hostel matches your search"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPicked('ALL');
                setSearch('');
              }}
            >
              Show all hostels
            </Button>
          }
        >
          Check the spelling, or search by code such as BH-1 or GH-3.
        </EmptyState>
      ) : (
        <section data-enter aria-label="Hostel list">
          <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
            {plural(visible.length, 'hostel')}, {plural(vacantBeds, 'vacant bed')}
          </p>
          <ul className="panel divide-y divide-border overflow-hidden">
            {visible.map((hostel) => (
              <HostelRow key={hostel.id} hostel={hostel} />
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
};

const HostelRow: React.FC<{ hostel: HostelSummary }> = ({ hostel }) => (
  <li>
    <Link
      to={`/hostels/${hostel.id}`}
      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 px-4 py-4 transition-colors hover:bg-muted focus-visible:-outline-offset-2 sm:px-5 lg:grid-cols-[minmax(0,1fr)_10rem_9.5rem_auto]"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono text-sm font-semibold text-accent-text">{hostel.code}</span>
          <h2 className="text-base font-semibold">{shortHostelName(hostel.name)}</h2>
          {hostel.status !== 'ACTIVE' && <Badge tone="warning">{hostel.status_display}</Badge>}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{hostel.description}</p>
      </div>
      <ChevronRight
        size={20}
        aria-hidden="true"
        className="text-muted-foreground transition-transform group-hover:translate-x-0.5 lg:order-last"
      />
      <VacancyMeter vacant={hostel.vacant_beds} total={hostel.total_beds} className="max-lg:col-span-2" />
      <div className="text-sm max-lg:col-span-2">
        <p className="font-semibold">From {formatRupees(hostel.min_standard_fee)}</p>
        <p className="text-muted-foreground">
          {formatNumber(hostel.ac_rooms_count)} AC, {formatNumber(hostel.cooler_rooms_count)} cooler rooms
        </p>
      </div>
    </Link>
  </li>
);
