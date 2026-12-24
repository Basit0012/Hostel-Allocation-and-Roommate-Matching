import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { livingApi } from '../../api/livingApi';
import { useNotifications } from '../../context/NotificationsContext';
import type { RMSTicketItem, RMSTicketPriority, RMSTradeCategory } from '../../types/living';
import { errorMessage, formatDateTime } from '@/lib/format';
import { Badge, StatusBadge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Dialog';
import { EmptyState, ErrorState, Notice, Skeleton } from '../common/Feedback';
import { Field } from '../common/Field';

const COLLAPSED = 3;

export const RMSDeskWidget: React.FC<{ canReport: boolean }> = ({ canReport }) => {
  const [tickets, setTickets] = useState<RMSTicketItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    setLoadError('');
    return livingApi
      .getRMSTickets()
      .then((res) => setTickets(res.tickets))
      .catch((err) => setLoadError(errorMessage(err, 'Your maintenance reports could not be loaded.')));
  }, []);

  const { arrivals } = useNotifications();
  useEffect(() => {
    void load();
  }, [load, arrivals]);

  const visible = showAll ? tickets : tickets?.slice(0, COLLAPSED);

  return (
    <section aria-labelledby="maintenance-heading" className="panel p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="maintenance-heading" className="text-2xl">
          Room maintenance
        </h2>
        {canReport && (
          <Button size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setIsFormOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            Report a problem
          </Button>
        )}
      </div>

      {sent && (
        <Notice tone="success" onDismiss={() => setSent(false)} className="mb-3">
          Report sent. Its status is shown here.
        </Notice>
      )}

      {loadError ? (
        <ErrorState title="Maintenance reports are not available" message={loadError} onRetry={load} />
      ) : !visible ? (
        <Skeleton label="Loading maintenance reports" rows={2} rowClassName="h-20" />
      ) : visible.length === 0 ? (
        <EmptyState title={canReport ? 'No problems reported' : 'Available after allotment'}>
          {canReport
            ? 'Report a fault in your room, such as a light, a tap or the Wi-Fi.'
            : 'You can report room problems once you have a bed.'}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {visible.map((ticket) => (
            <TicketRow key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      )}

      {tickets && tickets.length > COLLAPSED && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${tickets.length} reports`}
        </Button>
      )}

      <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="Report a room problem">
        <TicketForm
          onDone={() => {
            setIsFormOpen(false);
            setSent(true);
            void load();
          }}
        />
      </Modal>
    </section>
  );
};

const TicketRow: React.FC<{ ticket: RMSTicketItem }> = ({ ticket }) => {
  const isFinished = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 font-semibold break-words">{ticket.title}</p>
        {ticket.is_escalated && !isFinished ? (
          <Badge tone="danger">Past target time</Badge>
        ) : (
          <StatusBadge status={ticket.status} label={ticket.status_display} />
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {ticket.category_display}, room {ticket.room_number}, {ticket.ticket_number}
      </p>
      <p className="text-sm text-muted-foreground">
        {isFinished
          ? `Resolved ${formatDateTime(ticket.resolved_at)}`
          : `Target for a fix: ${formatDateTime(ticket.sla_deadline)}`}
      </p>
    </li>
  );
};

const TicketForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [form, setForm] = useState({
    category: 'ELECTRICAL' as RMSTradeCategory,
    priority: 'MEDIUM' as RMSTicketPriority,
    title: '',
    description: '',
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await livingApi.createRMSTicket(form);
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Your report could not be sent. Try again.'));
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      {error && (
        <Notice tone="error" className="sm:col-span-2">
          {error}
        </Notice>
      )}
      <Field label="What is it about?">
        {(control) => (
          <select {...control} value={form.category} onChange={(e) => set({ category: e.target.value as RMSTradeCategory })}>
            <option value="PLUMBING">Plumbing and water</option>
            <option value="ELECTRICAL">Electrical and lighting</option>
            <option value="WIFI_LAN">Wi-Fi or LAN</option>
            <option value="CARPENTRY">Carpentry and furniture</option>
            <option value="APPLIANCE">Appliance or AC</option>
            <option value="PEST_CONTROL">Pests and sanitation</option>
          </select>
        )}
      </Field>
      <Field label="How urgent is it?">
        {(control) => (
          <select
            {...control}
            value={form.priority}
            onChange={(e) => set({ priority: e.target.value as RMSTicketPriority })}
          >
            <option value="LOW">Low, target 48 hours</option>
            <option value="MEDIUM">Medium, target 24 hours</option>
            <option value="HIGH">High, target 12 hours</option>
            <option value="EMERGENCY">Emergency, target 4 hours</option>
          </select>
        )}
      </Field>
      <Field label="Short title" className="sm:col-span-2">
        {(control) => (
          <input
            {...control}
            required
            maxLength={200}
            placeholder="Desk light keeps flickering"
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        )}
      </Field>
      <Field label="Details" hint="Say where in the room it is." className="sm:col-span-2">
        {(control) => (
          <textarea
            {...control}
            required
            rows={4}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        )}
      </Field>
      <Button type="submit" isLoading={isSubmitting} className="sm:col-span-2">
        Send report
      </Button>
    </form>
  );
};
