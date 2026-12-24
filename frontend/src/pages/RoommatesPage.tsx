import React, { useCallback, useEffect, useState } from 'react';
import { roommatesApi, type DiscoverResponse, type RequestsResponse } from '../api/roommatesApi';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import type {
  CandidateMatch,
  RoommateGroupData,
  RoommatePreferences,
  RoommateRequestItem,
} from '../types/roommate';
import { Badge, StatusBadge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Dialog';
import { EmptyState, ErrorState, Notice, Skeleton } from '../components/common/Feedback';
import { Field } from '../components/common/Field';
import { CandidateCard } from '../components/roommate/CandidateCard';
import { PreferenceForm } from '../components/roommate/PreferenceForm';
import { Page, PageHeader } from '../components/layout/Page';
import { ContinuousTabs } from '../components/watermelon/ContinuousTabs';
import { errorMessage, formatDate } from '@/lib/format';

type TabId = 'DISCOVER' | 'REQUESTS' | 'GROUP' | 'PREFERENCES';

interface RoommateData {
  discover: DiscoverResponse;
  requests: RequestsResponse;
  preferences: RoommatePreferences | null;
  group: RoommateGroupData | null;
}

type Lookup = { query: string; result: CandidateMatch | null };

const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';

export const RoommatesPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<TabId>('DISCOVER');
  const [data, setData] = useState<RoommateData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  /** The student or request being acted on; one action at a time. */
  const [busy, setBusy] = useState<string | number | null>(null);

  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [discover, requests, preferences, group] = await Promise.all([
        roommatesApi.discoverCandidates(),
        roommatesApi.getRequests(),
        roommatesApi.getPreferences(),
        roommatesApi.getGroup(),
      ]);
      setData({ discover, requests, preferences: preferences.preferences, group: group.group });
    } catch (err) {
      setLoadError(errorMessage(err, 'Roommate matching could not be loaded.'));
    }
  }, []);

  const { arrivals } = useNotifications();
  useEffect(() => {
    void load();
  }, [load, arrivals]);

  const act = async (id: string | number, action: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setFeedback(null);
    try {
      await action();
      setFeedback({ tone: 'success', text: done });
      await load();
    } catch (err) {
      setFeedback({ tone: 'error', text: errorMessage(err, 'That did not work. Try again.') });
    } finally {
      setBusy(null);
    }
  };

  const sendRequest = (studentId: string) =>
    act(
      studentId,
      async () => {
        await roommatesApi.sendRequest(studentId);
        setLookup((current) =>
          current?.result?.student_id === studentId
            ? { ...current, result: { ...current.result, has_pending_request: true } }
            : current,
        );
      },
      'Request sent. It is under Requests until the other student answers.',
    );

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const studentId = query.trim();
    setIsSearching(true);
    setLookupError('');
    try {
      const res = await roommatesApi.discoverCandidates(studentId);
      setLookup({ query: studentId, result: res.search_result });
    } catch (err) {
      setLookup(null);
      setLookupError(errorMessage(err, 'The search did not work. Try again.'));
    } finally {
      setIsSearching(false);
    }
  };

  const savePreferences = async (values: RoommatePreferences) => {
    await roommatesApi.savePreferences(values);
    setLookup(null);
    await Promise.all([load(), refreshUser()]);
    setFeedback({ tone: 'success', text: 'Preferences saved. Your matches are up to date.' });
    setTab('DISCOVER');
  };

  const received = data?.requests.received_requests ?? [];
  const sent = data?.requests.sent_requests ?? [];
  const waiting = received.filter((r) => r.status === 'PENDING').length;

  const renderTab = () => {
    if (!data) return null;
    const { discover, group, preferences } = data;

    if (tab === 'DISCOVER') {
      return (
        <div className="grid gap-8">
          {!discover.has_preferences && (
            <Notice
              tone="warning"
              title="Answer seven short questions to see matches"
              action={
                <Button size="sm" onClick={() => setTab('PREFERENCES')}>
                  Set my lifestyle
                </Button>
              }
            >
              Matches are based on sleep, study, cleanliness, food and similar habits.
            </Notice>
          )}

          <section aria-labelledby="lookup-heading">
            <h2 id="lookup-heading" className="text-2xl">
              Find someone you know
            </h2>
            <form onSubmit={handleLookup} className="mt-3 flex max-w-xl flex-wrap items-end gap-3">
              <Field label="Student ID" className="min-w-0 flex-1 basis-52">
                {(control) => (
                  <input
                    {...control}
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="12400002"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                )}
              </Field>
              <Button type="submit" variant="secondary" isLoading={isSearching}>
                Look up
              </Button>
              {lookup && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setLookup(null);
                    setQuery('');
                  }}
                >
                  Clear
                </Button>
              )}
            </form>
            <div aria-live="polite" className="mt-4 max-w-sm empty:hidden">
              {lookupError && <Notice tone="error">{lookupError}</Notice>}
              {lookup?.result && (
                <CandidateCard
                  candidate={lookup.result}
                  onSendRequest={sendRequest}
                  isSending={busy === lookup.result.student_id}
                  disabled={busy !== null}
                />
              )}
              {lookup && !lookup.result && (
                <Notice title={`No match for ${lookup.query}`}>
                  Check the ID. You can only find other students of the same gender who have activated their account.
                </Notice>
              )}
            </div>
          </section>

          {discover.has_preferences && (
            <section aria-labelledby="matches-heading">
              <h2 id="matches-heading" className="mb-4 text-2xl">
                Best matches for you
              </h2>
              {discover.recommendations.length > 0 ? (
                <ul className={GRID}>
                  {discover.recommendations.map((candidate) => (
                    <li key={candidate.student_id}>
                      <CandidateCard
                        candidate={candidate}
                        onSendRequest={sendRequest}
                        isSending={busy === candidate.student_id}
                        disabled={busy !== null}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No matches yet">
                  Matches appear as more students of the same gender save their preferences for this intake.
                </EmptyState>
              )}
            </section>
          )}
        </div>
      );
    }

    if (tab === 'REQUESTS') {
      return (
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <RequestList
            title="Received"
            empty="When a student asks to room with you, it shows here."
            requests={received}
            renderActions={(r) => (
              <>
                <Button
                  size="sm"
                  disabled={busy !== null}
                  isLoading={busy === r.id}
                  aria-label={`Accept the request from ${r.other_full_name}`}
                  onClick={() =>
                    act(r.id, () => roommatesApi.respondRequest(r.id, 'ACCEPT'), `You accepted ${r.other_full_name}.`)
                  }
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  aria-label={`Decline the request from ${r.other_full_name}`}
                  onClick={() =>
                    act(r.id, () => roommatesApi.respondRequest(r.id, 'REJECT'), `You declined ${r.other_full_name}.`)
                  }
                >
                  Decline
                </Button>
              </>
            )}
          />
          <RequestList
            title="Sent"
            empty="Requests you send from Matches show here."
            requests={sent}
            renderActions={(r) => (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy !== null}
                isLoading={busy === r.id}
                aria-label={`Cancel the request to ${r.other_full_name}`}
                onClick={() => act(r.id, () => roommatesApi.cancelRequest(r.id), 'Request cancelled.')}
              >
                Cancel request
              </Button>
            )}
          />
        </div>
      );
    }

    if (tab === 'GROUP') {
      return group ? (
        <GroupPanel
          group={group}
          canLeave={!user?.student?.active_allocation}
          isLeaving={busy === 'leave'}
          onLeave={() => act('leave', roommatesApi.leaveGroup, 'You left the group.')}
        />
      ) : (
        <EmptyState
          title="You are not in a group yet"
          action={
            <Button variant="secondary" size="sm" onClick={() => setTab('DISCOVER')}>
              See matches
            </Button>
          }
        >
          A group forms when you and another student choose the same room and one of you accepts the other's request.
        </EmptyState>
      );
    }

    return (
      <section aria-labelledby="preferences-heading" className="panel max-w-2xl p-5 sm:p-7">
        <h2 id="preferences-heading" className="text-2xl">
          How you live
        </h2>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">
          Other students see one overall match percentage, never your answers.
        </p>
        <PreferenceForm initialValues={preferences} onSave={savePreferences} />
      </section>
    );
  };

  return (
    <Page title="Roommates" ready={Boolean(data)}>
      <PageHeader
        title="Roommates"
        description="See who lives the way you do, send a request, and form a group for the same room."
      />
      {feedback && (
        <Notice tone={feedback.tone} onDismiss={() => setFeedback(null)} className="mb-5">
          {feedback.text}
        </Notice>
      )}
      {loadError ? (
        <ErrorState title="Roommates are not available" message={loadError} onRetry={load} />
      ) : !data ? (
        <Skeleton label="Loading your matches" rows={6} rowClassName="h-44" className={GRID} />
      ) : (
        <div data-enter>
          <ContinuousTabs
            label="Roommate sections"
            value={tab}
            onChange={(id) => setTab(id as TabId)}
            tabs={[
              { id: 'DISCOVER', label: 'Matches' },
              { id: 'REQUESTS', label: waiting > 0 ? `Requests (${waiting} new)` : 'Requests' },
              { id: 'GROUP', label: 'Group' },
              { id: 'PREFERENCES', label: 'Lifestyle' },
            ]}
            panelClassName="mt-6"
          >
            {renderTab()}
          </ContinuousTabs>
        </div>
      )}
    </Page>
  );
};

interface RequestListProps {
  title: string;
  empty: string;
  requests: RoommateRequestItem[];
  renderActions: (request: RoommateRequestItem) => React.ReactNode;
}

const RequestList: React.FC<RequestListProps> = ({ title, empty, requests, renderActions }) => (
  <section aria-label={title}>
    <h2 className="mb-4 text-2xl">{title}</h2>
    {requests.length === 0 ? (
      <EmptyState title="None yet">{empty}</EmptyState>
    ) : (
      <ul className="panel divide-y divide-border">
        {requests.map((r) => (
          <li key={r.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{r.other_full_name}</p>
                <p className="text-sm text-muted-foreground">
                  {r.other_student_id}
                  {r.other_branch && `, ${r.other_branch}`}
                </p>
                <p className="text-sm text-muted-foreground">{formatDate(r.created_at)}</p>
              </div>
              <StatusBadge status={r.status} label={r.status_display} />
            </div>
            {r.status === 'PENDING' && <div className="mt-3 flex flex-wrap gap-2">{renderActions(r)}</div>}
          </li>
        ))}
      </ul>
    )}
  </section>
);

interface GroupPanelProps {
  group: RoommateGroupData;
  canLeave: boolean;
  isLeaving: boolean;
  onLeave: () => void;
}

const GroupPanel: React.FC<GroupPanelProps> = ({ group, canLeave, isLeaving, onLeave }) => {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <section aria-labelledby="group-heading" className="panel max-w-2xl p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="group-heading" className="text-2xl">
            Room {group.target_room.room_number}, {group.target_room.hostel_name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {group.member_count} of {group.capacity} places filled
          </p>
        </div>
        <Badge tone={group.is_confirmed ? 'success' : 'warning'}>
          {group.is_confirmed ? 'Group complete' : 'Looking for members'}
        </Badge>
      </div>
      <ul className="mt-5 divide-y divide-border border-y border-border">
        {group.members.map((member) => (
          <li key={member.student_id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <div>
              <p className="font-medium">{member.full_name}</p>
              <p className="text-sm text-muted-foreground">
                {member.student_id}
                {member.branch && `, ${member.branch}`}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">Joined {formatDate(member.joined_at)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">
        {canLeave
          ? 'A group does not hold the room. The hostel office still assigns the beds.'
          : 'Your bed is allotted. To change roommates, ask the hostel office.'}
      </p>
      {canLeave && (
        <Button
          variant="danger"
          size="sm"
          className="mt-4"
          aria-haspopup="dialog"
          isLoading={isLeaving}
          onClick={() => setIsAsking(true)}
        >
          Leave the group
        </Button>
      )}
      <Modal
        isOpen={isAsking}
        onClose={() => setIsAsking(false)}
        title="Leave this group?"
        description={`Room ${group.target_room.room_number}, ${group.target_room.hostel_name}`}
      >
        <p>
          {group.member_count <= 2
            ? 'The group closes, because only one person would be left. Your application does not change.'
            : 'The others stay in the group and can ask someone else. Your application does not change.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            variant="danger"
            onClick={() => {
              setIsAsking(false);
              onLeave();
            }}
          >
            Leave the group
          </Button>
          <Button variant="secondary" onClick={() => setIsAsking(false)}>
            Stay
          </Button>
        </div>
      </Modal>
    </section>
  );
};
