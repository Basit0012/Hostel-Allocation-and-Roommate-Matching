import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { applicationsApi } from '../api/applicationsApi';
import { hostelsApi } from '../api/hostelsApi';
import { useAuth } from '../context/AuthContext';
import type { CycleInfo, HostelApplicationItem } from '../types/application';
import type { HostelSummary } from '../types/hostel';
import type { RoomSummary } from '../types/room';
import { ApplicationRecord } from '../components/allocation/ApplicationRecord';
import { Button, ButtonLink } from '../components/common/Button';
import { EmptyState, ErrorState, Notice, Skeleton } from '../components/common/Feedback';
import { Field } from '../components/common/Field';
import { Page, PageHeader } from '../components/layout/Page';
import { errorMessage, formatDate, formatRupees, plural } from '@/lib/format';

interface Choice {
  hostelId: string;
  roomId: string;
}

interface ApplyData {
  cycle: CycleInfo | null;
  applications: HostelApplicationItem[];
  hostels: HostelSummary[];
  rooms: RoomSummary[];
}

const NO_CHOICE: Choice = { hostelId: '', roomId: '' };
const SLOTS = [
  { title: 'First choice', hint: 'Considered first.' },
  { title: 'Second choice', hint: 'Optional. Considered if your first choice is not possible.' },
  { title: 'Third choice', hint: 'Optional. Considered last.' },
];
/** A rejected or cancelled application can be replaced; any other one is on file. */
const REPLACEABLE = ['REJECTED', 'CANCELLED', 'DRAFT'];

export const ApplyPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const gender = user?.student?.gender;
  const allocation = user?.student?.active_allocation;
  const wantedHostel = searchParams.get('hostel') ?? '';
  const wantedRoom = searchParams.get('room') ?? '';

  const [data, setData] = useState<ApplyData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [choices, setChoices] = useState<Choice[]>([NO_CHOICE, NO_CHOICE, NO_CHOICE]);
  const [prefillNote, setPrefillNote] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    // Only the newest load may fill in the form, so it never resets choices being made.
    const loadId = ++latestLoad.current;
    setData(null);
    setLoadError('');
    try {
      const [appData, hostelData, roomData] = await Promise.all([
        applicationsApi.getApplications(),
        hostelsApi.getHostels(),
        hostelsApi.getRooms({ vacant_only: true }),
      ]);
      if (loadId !== latestLoad.current) return;
      const hostels = hostelData.hostels
        .filter((h) => h.status === 'ACTIVE' && (h.gender_policy === 'CO_ED' || h.gender_policy === gender))
        .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
      setData({ cycle: appData.active_cycle, applications: appData.applications, hostels, rooms: roomData.rooms });

      if (!wantedHostel && !wantedRoom) return;
      const room = roomData.rooms.find((r) => String(r.id) === wantedRoom);
      const hostelId = room ? String(room.hostel_id) : wantedHostel;
      const hostel = hostels.find((h) => String(h.id) === hostelId);
      if (!hostel) {
        setPrefillNote({ tone: 'warning', text: 'The hostel you picked is not open to you. Choose one from the list.' });
        return;
      }
      setChoices([{ hostelId, roomId: room ? String(room.id) : '' }, NO_CHOICE, NO_CHOICE]);
      if (room) {
        setPrefillNote({
          tone: 'info',
          text: `${hostel.code}, room ${room.room_number} is filled in as your first choice. You can change it before you submit.`,
        });
      } else if (wantedRoom) {
        setPrefillNote({
          tone: 'warning',
          text: `The room you picked in ${hostel.code} has no vacant beds now. Choose another room, or any available room.`,
        });
      }
    } catch (err) {
      if (loadId !== latestLoad.current) return;
      setLoadError(errorMessage(err, 'The application form could not be loaded.'));
    }
  }, [gender, wantedHostel, wantedRoom]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateChoice = (index: number, next: Choice) => {
    setChoices((current) => current.map((choice, i) => (i === index ? next : choice)));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filled = choices.filter((choice) => choice.hostelId);
    if (new Set(filled.map((c) => `${c.hostelId}/${c.roomId}`)).size !== filled.length) {
      setError('Two of your choices are the same. Pick a different hostel or room for one of them.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await applicationsApi.submitApplication(
        filled.map((choice, i) => ({
          priority: i + 1,
          hostel_id: Number(choice.hostelId),
          room_id: choice.roomId ? Number(choice.roomId) : undefined,
        })),
      );
      setSuccess('Your application has been submitted. The warden will review your choices.');
      const updated = await applicationsApi.getApplications();
      setData((current) => current && { ...current, applications: updated.applications });
    } catch (err) {
      setError(errorMessage(err, 'Your application could not be submitted. Try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const cycle = data?.cycle;
  const current = cycle && data.applications.find((a) => a.cycle_name === cycle.name);
  const onFile = current && !REPLACEABLE.includes(current.status);

  const renderBody = () => {
    if (loadError) {
      return <ErrorState title="The form is not available" message={loadError} onRetry={load} />;
    }
    if (!data) return <Skeleton label="Loading the application form" rows={3} rowClassName="h-40" />;

    const records = data.applications.length > 0 && (
      <section aria-labelledby="records-heading" data-enter className="mt-8">
        <h2 id="records-heading" className="mb-4 text-2xl">
          {data.applications.length > 1 ? 'Your applications' : 'Your application'}
        </h2>
        <div className="grid gap-4">
          {data.applications.map((app) => (
            <ApplicationRecord
              key={app.id}
              application={app}
              onWithdrawn={() => {
                setSuccess('');
                setChoices([NO_CHOICE, NO_CHOICE, NO_CHOICE]);
                void load();
              }}
            />
          ))}
        </div>
      </section>
    );

    if (success || onFile) {
      return (
        <>
          <Notice
            tone={success ? 'success' : 'info'}
            title={success ? 'Application submitted' : 'Your application is on file'}
            action={
              <ButtonLink to="/dashboard" variant="secondary" size="sm">
                Go to my residence
              </ButtonLink>
            }
          >
            {success || `You can have one application for ${cycle?.name}. Its status is shown below.`}
          </Notice>
          {records}
        </>
      );
    }

    if (allocation) {
      return (
        <>
          <Notice title="You already have a bed for this session">
            {allocation.hostel_name}, room {allocation.room_number}, bed {allocation.bed_identifier}. Contact the hostel
            office if you need to move.
          </Notice>
          {records}
        </>
      );
    }

    if (!cycle || !cycle.is_open) {
      const upcoming = cycle && new Date(cycle.start_date) > new Date();
      return (
        <>
          <EmptyState
            title="Applications are closed"
            action={
              <ButtonLink to="/hostels" variant="secondary" size="sm">
                Browse hostels
              </ButtonLink>
            }
          >
            {!cycle
              ? 'No intake is open right now. You can still compare hostels and rooms.'
              : upcoming
                ? `Applications for ${cycle.name} open on ${formatDate(cycle.start_date)}.`
                : `Applications for ${cycle.name} closed on ${formatDate(cycle.end_date)}.`}
          </EmptyState>
          {records}
        </>
      );
    }

    return (
      <>
        <form onSubmit={handleSubmit} data-enter>
          {current?.status === 'REJECTED' && (
            <Notice tone="warning" className="mb-4">
              Your last application was not approved. You can submit new choices.
            </Notice>
          )}
          {prefillNote && (
            <Notice tone={prefillNote.tone} className="mb-4">
              {prefillNote.text}
            </Notice>
          )}
          <ol className="panel divide-y divide-border">
            {SLOTS.map((slot, index) => {
              const choice = choices[index];
              const rooms = data.rooms.filter((r) => String(r.hostel_id) === choice.hostelId);
              const room = rooms.find((r) => String(r.id) === choice.roomId);
              return (
                <li key={slot.title}>
                  <fieldset className="grid gap-4 p-4 sm:p-6 md:grid-cols-[13rem_minmax(0,1fr)]">
                    <legend className="sr-only">{slot.title}</legend>
                    <div className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex sign-type size-14 shrink-0 items-center justify-center rounded-md bg-campus-accent text-3xl text-accent-ink"
                      >
                        {index + 1}
                      </span>
                      <div>
                        <p className="pt-1 text-lg leading-tight font-bold">{slot.title}</p>
                        <p className="mt-0.5 text-sm text-muted-foreground">{slot.hint}</p>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Hostel">
                        {(control) => (
                          <select
                            {...control}
                            required={index === 0}
                            value={choice.hostelId}
                            onChange={(e) => updateChoice(index, { hostelId: e.target.value, roomId: '' })}
                          >
                            <option value="">{index === 0 ? 'Select a hostel' : 'No choice'}</option>
                            {data.hostels.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.name}, {h.vacant_beds} vacant
                              </option>
                            ))}
                          </select>
                        )}
                      </Field>
                      <Field label="Room">
                        {(control) => (
                          <select
                            {...control}
                            disabled={!choice.hostelId}
                            value={choice.roomId}
                            onChange={(e) => updateChoice(index, { ...choice, roomId: e.target.value })}
                          >
                            <option value="">Any available room</option>
                            {rooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.room_number}, {r.block_name}, {plural(r.capacity, 'bed')},{' '}
                                {r.is_air_conditioned ? 'AC' : 'cooler'}
                              </option>
                            ))}
                          </select>
                        )}
                      </Field>
                      {room && (
                        <p className="text-sm text-muted-foreground sm:col-span-2" aria-live="polite">
                          <strong className="text-foreground">{formatRupees(room.standard_fee)}</strong> for the session,{' '}
                          {room.vacant_beds_count} of {plural(room.capacity, 'bed')} vacant,{' '}
                          {room.washroom_type_display.toLowerCase()}
                        </p>
                      )}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>
          {error && (
            <Notice tone="error" className="mt-4">
              {error}
            </Notice>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-[52ch] flex-1 basis-64 text-sm text-muted-foreground">
              You can have one application for this intake. To change it later, withdraw it and apply again. Submitting does
              not hold a bed.
            </p>
            <Button type="submit" isLoading={isSubmitting}>
              Submit application
              <ArrowRight size={17} aria-hidden="true" />
            </Button>
          </div>
        </form>
        {records}
      </>
    );
  };

  return (
    <Page title="Application" ready={Boolean(data)} className="max-w-[1080px]">
      <PageHeader
        title="Hostel application"
        description={
          cycle?.is_open && !onFile && !success && !allocation
            ? `Rank up to three choices for ${cycle.name}. Applications close on ${formatDate(cycle.end_date)}.`
            : 'Rank up to three hostels or rooms for each intake.'
        }
      />
      {renderBody()}
    </Page>
  );
};
