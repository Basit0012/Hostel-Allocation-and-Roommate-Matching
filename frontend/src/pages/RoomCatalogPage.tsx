import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { hostelsApi } from '../api/hostelsApi';
import type { HostelSummary } from '../types/hostel';
import type { RoomSummary } from '../types/room';
import { Button, ButtonLink } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { Field } from '../components/common/Field';
import { RoomCard } from '../components/hostel/RoomCard';
import { useRoomRestriction } from '../components/hostel/RoomInspectionModal';
import { Page, PageHeader } from '../components/layout/Page';
import { errorMessage, plural } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 24;
const FILTERS = ['hostel_id', 'gender', 'seater', 'cooling', 'category', 'washroom_type', 'vacant_only', 'q'] as const;
type FilterName = (typeof FILTERS)[number];

const SELECTS: ReadonlyArray<{ name: FilterName; label: string; options: ReadonlyArray<[string, string]> }> = [
  { name: 'gender', label: 'Residents', options: [['', 'Boys and girls'], ['MALE', 'Boys'], ['FEMALE', 'Girls']] },
  {
    name: 'seater',
    label: 'Beds in the room',
    options: [['', 'Any number'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n): [string, string] => [String(n), plural(n, 'bed')])],
  },
  { name: 'cooling', label: 'Cooling', options: [['', 'AC or cooler'], ['AC', 'Air conditioned'], ['COOLER', 'Air cooled']] },
  {
    name: 'category',
    label: 'Room type',
    options: [['', 'Any type'], ['STANDARD', 'Standard'], ['STUDIO_APARTMENT', 'Studio apartment'], ['DORMITORY', 'Dormitory']],
  },
  {
    name: 'washroom_type',
    label: 'Washroom',
    options: [['', 'Any'], ['ATTACHED', 'Attached'], ['SHARED', 'Shared']],
  },
];

export const RoomCatalogPage: React.FC = () => {
  // The address holds the filters, so a search can be bookmarked, shared or returned to.
  const [searchParams, setSearchParams] = useSearchParams();
  const restrictionFor = useRoomRestriction();
  const [hostels, setHostels] = useState<HostelSummary[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [searchText, setSearchText] = useState(searchParams.get('q') ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const value = (name: FilterName) => searchParams.get(name) ?? '';
  const activeFilters = FILTERS.filter((name) => value(name));
  const filterKey = FILTERS.map(value).join('|');

  const setFilter = useCallback(
    (name: FilterName, next: string) => {
      // Read the live address: two quick changes must not overwrite each other.
      const params = new URLSearchParams(window.location.search);
      if (next) params.set(name, next);
      else params.delete(name);
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (searchText.trim() === (searchParams.get('q') ?? '')) return;
    const timer = window.setTimeout(() => setFilter('q', searchText.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchText, searchParams, setFilter]);

  useEffect(() => {
    // Only the hostel filter needs this list; rooms still load without it.
    hostelsApi
      .getHostels()
      .then((res) => setHostels([...res.hostels].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))))
      .catch(() => setHostels([]));
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    hostelsApi
      .getRooms(
        {
          hostel_id: value('hostel_id'),
          gender: value('gender'),
          seater: value('seater'),
          cooling: value('cooling'),
          category: value('category'),
          washroom_type: value('washroom_type'),
          vacant_only: value('vacant_only') === 'true',
          search: value('q'),
        },
        controller.signal,
      )
      .then((res) => {
        // The sort is stable, so rooms keep their order inside each hostel.
        setRooms([...res.rooms].sort((a, b) => a.hostel_code.localeCompare(b.hostel_code, undefined, { numeric: true })));
        setShown(PAGE_SIZE);
        setError('');
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err, 'The room list could not be loaded.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey stands for every filter value
  }, [filterKey, attempt]);

  const clearFilters = () => {
    setSearchText('');
    setSearchParams({}, { replace: true });
  };

  const visible = useMemo(() => rooms.slice(0, shown), [rooms, shown]);
  const hasLoaded = rooms.length > 0 || !isLoading;

  return (
    <Page title="Rooms and fees">
      <PageHeader
        title="Rooms and fees"
        description="Fees are for each resident over a ten-month session. Choosing a room adds it to your application and does not hold a bed."
      />

      <div data-enter className="panel mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="min-w-0 flex-1 basis-56">
            {(control) => (
              <input
                {...control}
                type="search"
                placeholder="Room number or hostel"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            )}
          </Field>
          <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5"
              checked={value('vacant_only') === 'true'}
              onChange={(e) => setFilter('vacant_only', e.target.checked ? 'true' : '')}
            />
            Vacant beds only
          </label>
          <Button
            variant="secondary"
            size="sm"
            className="md:hidden"
            aria-expanded={filtersOpen}
            aria-controls="room-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {filtersOpen ? 'Hide filters' : 'More filters'}
          </Button>
        </div>
        <div
          id="room-filters"
          className={cn('mt-4 grid gap-4 sm:grid-cols-2 md:grid lg:grid-cols-3 xl:grid-cols-6', !filtersOpen && 'max-md:hidden')}
        >
          <Field label="Hostel">
            {(control) => (
              <select {...control} value={value('hostel_id')} onChange={(e) => setFilter('hostel_id', e.target.value)}>
                <option value="">All hostels</option>
                {hostels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {SELECTS.map(({ name, label, options }) => (
            <Field key={name} label={label}>
              {(control) => (
                <select {...control} value={value(name)} onChange={(e) => setFilter(name, e.target.value)}>
                  {options.map(([optionValue, text]) => (
                    <option key={optionValue} value={optionValue}>
                      {text}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState title="Rooms are not available" message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !hasLoaded ? (
        <Skeleton
          label="Loading rooms"
          rows={6}
          rowClassName="h-60"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        />
      ) : (
        <section aria-label="Matching rooms" aria-busy={isLoading}>
          <h2 className="sr-only">Matching rooms</h2>
          <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {isLoading ? 'Updating rooms' : plural(rooms.length, 'room')}
            </p>
            {activeFilters.length > 0 && rooms.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
          {rooms.length === 0 ? (
            <EmptyState
              title="No room matches these filters"
              action={
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            >
              Some combinations do not exist, such as an air cooled single room.
            </EmptyState>
          ) : (
            <ul className={cn('grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3', isLoading && 'opacity-60')}>
              {visible.map((room) => {
                const restriction =
                  room.vacant_beds_count === 0 ? 'No vacant beds' : restrictionFor(room.gender_policy);
                return (
                  <li key={room.id}>
                    <RoomCard
                      room={room}
                      location={`${room.hostel_code}, ${room.block_name}, floor ${room.floor_number}`}
                      action={
                        restriction ? (
                          <span className="max-w-40 text-right text-[0.8125rem] text-muted-foreground">{restriction}</span>
                        ) : (
                          <ButtonLink
                            to={`/apply?hostel=${room.hostel_id}&room=${room.id}`}
                            variant="secondary"
                            size="sm"
                            aria-label={`Choose room ${room.room_number} in ${room.hostel_code}`}
                          >
                            Choose
                          </ButtonLink>
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {shown < rooms.length && (
            <div className="mt-6 text-center">
              <p className="mb-3 text-sm text-muted-foreground">
                Showing {shown} of {rooms.length} rooms
              </p>
              <Button variant="secondary" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                Show more rooms
              </Button>
            </div>
          )}
        </section>
      )}
    </Page>
  );
};
