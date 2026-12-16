import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { allotmentsApi } from '../../api/allotmentsApi';
import { hostelsApi } from '../../api/hostelsApi';
import { livingApi } from '../../api/livingApi';
import type { AllotmentQueue } from '../../types/allotment';
import type { User } from '../../types/auth';
import type { HostelSummary } from '../../types/hostel';
import type { GatePassItem, RMSTicketItem } from '../../types/living';
import { errorMessage, formatDateTime, formatNumber, shortHostelName } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge, type Tone } from '../common/Badge';
import { Button, buttonClass } from '../common/Button';
import { Modal } from '../common/Dialog';
import { EmptyState, ErrorState, Notice, Skeleton } from '../common/Feedback';
import { Field } from '../common/Field';
import { Page, PageHeader } from '../layout/Page';
import { AllotmentDesk } from './AllotmentDesk';
import { GateDesk } from './GateDesk';
import type { DeskAct } from './desk';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const AWAITING_DECISION = ['SUBMITTED', 'PENDING_PARENT', 'PENDING_WARDEN'];
const PRIORITY_TONES: Record<string, Tone> = { EMERGENCY: 'danger', HIGH: 'warning', MEDIUM: 'neutral', LOW: 'neutral' };

interface DeskData {
  passes: GatePassItem[];
  tickets: RMSTicketItem[];
  hostels: HostelSummary[];
  allotments: AllotmentQueue;
}

export const WardenCommandCenter: React.FC<{ user: User }> = ({ user }) => {
  const [data, setData] = useState<DeskData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  /** "pass-3", "ticket-3" or "application-3": the item being updated. */
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<GatePassItem | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [passes, tickets, hostels, allotments] = await Promise.all([
        livingApi.getGatePasses(),
        livingApi.getRMSTickets(),
        hostelsApi.getHostels(),
        allotmentsApi.getQueue(),
      ]);
      setData({ passes: passes.gate_passes, tickets: tickets.tickets, hostels: hostels.hostels, allotments });
    } catch (err) {
      setLoadError(errorMessage(err, 'The desk could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act: DeskAct = async (key, action) => {
    setBusy(key);
    setFeedback(null);
    try {
      const done = await action();
      setFeedback({ tone: 'success', text: done });
      await load();
    } catch (err) {
      setFeedback({ tone: 'error', text: errorMessage(err, 'That did not work. Try again.') });
    } finally {
      setBusy(null);
    }
  };

  const isAdmin = user.role === 'ADMIN' || user.is_superuser;
  const assigned = new Set((user.warden?.hostels ?? []).map((h) => h.code));
  const hostels = (data?.hostels ?? [])
    .filter((h) => isAdmin || assigned.has(h.code))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  const pending = (data?.passes ?? []).filter((p) => AWAITING_DECISION.includes(p.status));
  const openTickets = (data?.tickets ?? [])
    .filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED')
    .sort((a, b) => a.sla_deadline.localeCompare(b.sla_deadline));

  const jumps = [
    { id: 'queue-heading', label: 'Gate passes to decide', count: pending.length },
    ...(data?.allotments.can_assign
      ? [{ id: 'allotment-heading', label: 'Waiting for a bed', count: data.allotments.total }]
      : []),
    { id: 'tickets-heading', label: 'Open maintenance', count: openTickets.length },
    { id: 'vacancy-heading', label: 'Vacant beds', count: hostels.reduce((sum, h) => sum + h.vacant_beds, 0) },
  ];

  return (
    <Page title={isAdmin ? 'Hostel office' : 'Warden desk'} ready={Boolean(data)}>
      <PageHeader
        title={isAdmin ? 'Hostel office' : 'Warden desk'}
        description={
          isAdmin
            ? 'Allotments, gate passes, maintenance and vacancies for every hostel.'
            : `Gate passes, maintenance and vacancies for ${hostels.map((h) => h.code).join(', ') || 'your hostels'}.`
        }
        actions={
          <a href={`${API_BASE}/admin/`} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')}>
            Open the admin site
            <ExternalLink size={16} aria-hidden="true" />
            <span className="sr-only">(new tab)</span>
          </a>
        }
      />

      {feedback && (
        <Notice tone={feedback.tone} onDismiss={() => setFeedback(null)} className="mb-5">
          {feedback.text}
        </Notice>
      )}

      {loadError ? (
        <ErrorState title="The desk is not available" message={loadError} onRetry={load} />
      ) : !data ? (
        <Skeleton label="Loading the desk" rows={4} rowClassName="h-48" className="grid gap-5 lg:grid-cols-2" />
      ) : (
        <>
          <nav data-enter aria-label="On this page" className="mb-6">
            <ul className="flex flex-wrap gap-2.5">
              {jumps.map((jump) => (
                <li key={jump.id} className="grow basis-40">
                  <a
                    href={`#${jump.id}`}
                    className="flex min-h-16 items-center justify-between gap-3 rounded-lg bg-campus px-4 py-2 text-campus-foreground transition-colors hover:bg-campus-raised"
                  >
                    <span className="leading-tight font-semibold">{jump.label}</span>
                    <span className={cn('sign-type text-4xl', jump.count > 0 ? 'text-campus-accent' : 'text-campus-muted')}>
                      {formatNumber(jump.count)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div data-enter className="grid items-start gap-5 lg:grid-cols-2">
            <section aria-labelledby="queue-heading" className="panel p-4 sm:p-6">
              <h2 id="queue-heading" className="text-2xl">
                Gate passes to decide ({pending.length})
              </h2>
              <p className="mb-3 text-sm text-muted-foreground">Newest first</p>
              {pending.length === 0 ? (
                <EmptyState title="Nothing to decide">New requests from residents appear here.</EmptyState>
              ) : (
                <ul className="divide-y divide-border border-t border-border">
                  {pending.map((pass) => (
                    <li key={pass.id} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold">{pass.student_name}</h3>
                          <p className="text-sm text-muted-foreground">{pass.student_id}</p>
                        </div>
                        <Badge icon={null}>{pass.pass_type_display}</Badge>
                      </div>
                      <p className="mt-2 break-words">
                        {pass.destination}. <span className="text-muted-foreground">{pass.reason}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatDateTime(pass.departure_date)} to {formatDateTime(pass.expected_return_date)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {pass.parent_consent_at
                          ? `Parent consent recorded ${formatDateTime(pass.parent_consent_at)}`
                          : 'Parent consent is not recorded'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          isLoading={busy === `pass-${pass.id}`}
                          disabled={busy !== null}
                          aria-label={`Approve the gate pass for ${pass.student_name} to ${pass.destination}`}
                          onClick={() =>
                            act(`pass-${pass.id}`, async () => {
                              await livingApi.gatePassAction(pass.id, 'warden_approve');
                              return `Gate pass approved for ${pass.student_name}.`;
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy !== null}
                          aria-haspopup="dialog"
                          aria-label={`Reject the gate pass for ${pass.student_name} to ${pass.destination}`}
                          onClick={() => setRejecting(pass)}
                        >
                          Reject
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <GateDesk passes={data.passes} busy={busy} act={act} />

            {data.allotments.can_assign && <AllotmentDesk queue={data.allotments} busy={busy} act={act} />}

            <section aria-labelledby="tickets-heading" className="panel p-4 sm:p-6">
              <h2 id="tickets-heading" className="text-2xl">
                Open maintenance ({openTickets.length})
              </h2>
              <p className="mb-3 text-sm text-muted-foreground">Earliest target time first</p>
              {openTickets.length === 0 ? (
                <EmptyState title="No open maintenance">Problems reported by residents appear here.</EmptyState>
              ) : (
                <ul className="divide-y divide-border border-t border-border">
                  {openTickets.map((ticket) => (
                    <li key={ticket.id} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="min-w-0 text-base font-semibold break-words">{ticket.title}</h3>
                        <Badge tone={PRIORITY_TONES[ticket.priority]} icon={null}>
                          {ticket.priority_display}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {ticket.hostel_code}, room {ticket.room_number}, {ticket.category_display}, {ticket.ticket_number}
                      </p>
                      <p className="mt-2 break-words">{ticket.description}</p>
                      <p className={ticket.is_escalated ? 'text-sm font-medium text-bad' : 'text-sm text-muted-foreground'}>
                        {ticket.is_escalated ? 'Past target time: ' : 'Target time: '}
                        {formatDateTime(ticket.sla_deadline)}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          isLoading={busy === `ticket-${ticket.id}`}
                          disabled={busy !== null}
                          aria-label={`Mark ${ticket.ticket_number} as resolved`}
                          onClick={() =>
                            act(`ticket-${ticket.id}`, async () => {
                              await livingApi.updateRMSTicketStatus(ticket.id, 'RESOLVED', 'Resolved by hostel staff.');
                              return `${ticket.ticket_number} marked as resolved.`;
                            })
                          }
                        >
                          Mark resolved
                        </Button>
                        {ticket.status === 'IN_PROGRESS' ? (
                          <span className="inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground">
                            Work in progress
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy !== null}
                            aria-label={`Mark ${ticket.ticket_number} as in progress`}
                            onClick={() =>
                              act(`ticket-${ticket.id}`, async () => {
                                await livingApi.updateRMSTicketStatus(ticket.id, 'IN_PROGRESS', 'Work started by hostel staff.');
                                return `${ticket.ticket_number} marked as in progress.`;
                              })
                            }
                          >
                            Start work
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section data-enter aria-labelledby="vacancy-heading" className="mt-10">
            <h2 id="vacancy-heading" className="mb-4 text-2xl">
              Vacancies
            </h2>
            {hostels.length === 0 ? (
              <EmptyState title="No hostels assigned">An administrator can assign hostels to you on the admin site.</EmptyState>
            ) : (
              <VacancyTable hostels={hostels} />
            )}
          </section>
        </>
      )}

      <Modal
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject this gate pass?"
        description={rejecting ? `${rejecting.student_name}, ${rejecting.destination}` : undefined}
      >
        <RejectForm
          onSubmit={(reason) => {
            const pass = rejecting;
            setRejecting(null);
            if (pass) {
              void act(`pass-${pass.id}`, async () => {
                await livingApi.gatePassAction(pass.id, 'warden_reject', reason);
                return `Gate pass rejected for ${pass.student_name}.`;
              });
            }
          }}
        />
      </Modal>
    </Page>
  );
};

const RejectForm: React.FC<{ onSubmit: (reason: string) => void }> = ({ onSubmit }) => {
  const [reason, setReason] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) onSubmit(reason.trim());
      }}
    >
      <Field label="Reason" hint="The student will see this.">
        {(control) => (
          <textarea
            {...control}
            data-autofocus
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant="danger" className="mt-4 w-full">
        Reject the pass
      </Button>
    </form>
  );
};

const VacancyTable: React.FC<{ hostels: HostelSummary[] }> = ({ hostels }) => (
  <div className="panel overflow-hidden">
    <table className="data-table">
      <thead>
        <tr>
          <th scope="col">Hostel</th>
          <th scope="col" className="max-sm:hidden">
            Residents
          </th>
          <th scope="col" className="text-right">
            Vacant beds
          </th>
          <th scope="col" className="text-right">
            Occupied
          </th>
        </tr>
      </thead>
      <tbody>
        {hostels.map((hostel) => (
          <tr key={hostel.id}>
            <td>
              <Link to={`/hostels/${hostel.id}`} className="text-link">
                {hostel.code}
              </Link>{' '}
              <span className="max-sm:block">{shortHostelName(hostel.name)}</span>
            </td>
            <td className="max-sm:hidden">{hostel.gender_policy_display}</td>
            <td className="text-right">
              {formatNumber(hostel.vacant_beds)} of {formatNumber(hostel.total_beds)}
            </td>
            <td className="text-right">{formatNumber(hostel.total_beds - hostel.vacant_beds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
