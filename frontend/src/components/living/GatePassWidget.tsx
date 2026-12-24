import React, { useCallback, useEffect, useState } from 'react';
import { Plus, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { livingApi } from '../../api/livingApi';
import { useNotifications } from '../../context/NotificationsContext';
import type { GatePassItem, PassType } from '../../types/living';
import { errorMessage, formatDateTime } from '@/lib/format';
import { Badge, StatusBadge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Dialog';
import { EmptyState, ErrorState, Notice, Skeleton } from '../common/Feedback';
import { Field } from '../common/Field';

const AWAITING_DECISION = ['SUBMITTED', 'PENDING_PARENT', 'PENDING_WARDEN'];
const COLLAPSED = 3;

/** Local wall-clock time in the format datetime-local inputs use. */
const toLocalInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export const GatePassWidget: React.FC<{ canRequest: boolean }> = ({ canRequest }) => {
  const [passes, setPasses] = useState<GatePassItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [shownPass, setShownPass] = useState<GatePassItem | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    setLoadError('');
    return livingApi
      .getGatePasses()
      .then((res) => setPasses(res.gate_passes))
      .catch((err) => setLoadError(errorMessage(err, 'Your gate passes could not be loaded.')));
  }, []);

  const { arrivals } = useNotifications();
  useEffect(() => {
    void load();
  }, [load, arrivals]);

  const cancel = async (pass: GatePassItem) => {
    setCancellingId(pass.id);
    setFeedback(null);
    try {
      await livingApi.gatePassAction(pass.id, 'cancel');
      setFeedback({ tone: 'success', text: `Your request for ${pass.destination} is cancelled.` });
      await load();
    } catch (err) {
      setFeedback({ tone: 'error', text: errorMessage(err, 'The request could not be cancelled.') });
    } finally {
      setCancellingId(null);
    }
  };

  const visible = showAll ? passes : passes?.slice(0, COLLAPSED);

  return (
    <section aria-labelledby="gate-pass-heading" className="panel p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="gate-pass-heading" className="text-2xl">
          Gate passes
        </h2>
        {canRequest && (
          <Button size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setIsFormOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            Request a pass
          </Button>
        )}
      </div>

      {feedback && (
        <Notice tone={feedback.tone} onDismiss={() => setFeedback(null)} className="mb-3">
          {feedback.text}
        </Notice>
      )}

      {loadError ? (
        <ErrorState title="Gate passes are not available" message={loadError} onRetry={load} />
      ) : !visible ? (
        <Skeleton label="Loading gate passes" rows={2} rowClassName="h-20" />
      ) : visible.length === 0 ? (
        <EmptyState title={canRequest ? 'No gate passes yet' : 'Available after allotment'}>
          {canRequest
            ? 'Request one before you leave campus. The warden approves it and you show the code at the gate.'
            : 'You can request gate passes once you have a bed.'}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {visible.map((pass) => (
            <li key={pass.id} className="py-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 font-semibold break-words">{pass.destination}</p>
                <PassStatus pass={pass} />
              </div>
              <p className="text-sm text-muted-foreground">{pass.pass_type_display}</p>
              <p className="text-sm text-muted-foreground">
                {formatDateTime(pass.departure_date)} to {formatDateTime(pass.expected_return_date)}
              </p>
              {pass.status === 'REJECTED' && !isCancelled(pass) && pass.warden_remarks && (
                <p className="mt-1 text-sm">Reason: {pass.warden_remarks}</p>
              )}
              {(pass.qr_token || AWAITING_DECISION.includes(pass.status)) && (
                <div className="mt-2.5">
                  {pass.qr_token ? (
                    <Button size="sm" aria-haspopup="dialog" onClick={() => setShownPass(pass)}>
                      <QrCode size={16} aria-hidden="true" />
                      Show gate code
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      isLoading={cancellingId === pass.id}
                      disabled={cancellingId !== null}
                      aria-label={`Cancel the request for ${pass.destination}`}
                      onClick={() => cancel(pass)}
                    >
                      Cancel request
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {passes && passes.length > COLLAPSED && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${passes.length} passes`}
        </Button>
      )}

      <Modal isOpen={Boolean(shownPass)} onClose={() => setShownPass(null)} title="Gate code" maxWidth="380px">
        {shownPass && (
          <div className="text-center">
            <div className="mx-auto w-fit rounded-lg border border-border bg-white p-4">
              <QRCodeSVG value={shownPass.qr_token ?? ''} size={220} title={`Gate code for ${shownPass.destination}`} />
            </div>
            <p className="mt-4 font-semibold">{shownPass.destination}</p>
            <p className="text-sm text-muted-foreground">
              {formatDateTime(shownPass.departure_date)} to {formatDateTime(shownPass.expected_return_date)}
            </p>
            <p className="mt-3 text-sm">Show this code to security when you leave and when you return.</p>
          </div>
        )}
      </Modal>

      <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="Request a gate pass">
        <GatePassForm
          onDone={() => {
            setIsFormOpen(false);
            setFeedback({ tone: 'success', text: 'Request sent. The warden will review it.' });
            void load();
          }}
        />
      </Modal>
    </section>
  );
};

// The API stores a cancelled request as rejected, with this remark.
const isCancelled = (pass: GatePassItem) => pass.status === 'REJECTED' && pass.warden_remarks.startsWith('Cancelled');

const PassStatus: React.FC<{ pass: GatePassItem }> = ({ pass }) => {
  if (isCancelled(pass)) return <Badge>Cancelled</Badge>;
  return <StatusBadge status={pass.status} label={pass.status === 'APPROVED' ? 'Approved' : pass.status_display} />;
};

const GatePassForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [form, setForm] = useState({
    pass_type: 'DAY_PASS' as PassType,
    destination: '',
    reason: '',
    departure_date: '',
    expected_return_date: '',
  });
  const [error, setError] = useState('');
  const [returnError, setReturnError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [earliest] = useState(() => toLocalInput(new Date()));

  const set = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setReturnError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.expected_return_date <= form.departure_date) {
      setReturnError('The return must be after you leave.');
      return;
    }
    if (form.pass_type === 'DAY_PASS' && !form.expected_return_date.startsWith(form.departure_date.slice(0, 10))) {
      setReturnError('A day pass ends the same day. Choose home leave to stay overnight.');
      return;
    }
    setIsSubmitting(true);
    try {
      await livingApi.createGatePass({
        ...form,
        departure_date: new Date(form.departure_date).toISOString(),
        expected_return_date: new Date(form.expected_return_date).toISOString(),
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Your request could not be sent. Try again.'));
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
      <Field label="Type of pass" className="sm:col-span-2">
        {(control) => (
          <select {...control} value={form.pass_type} onChange={(e) => set({ pass_type: e.target.value as PassType })}>
            <option value="DAY_PASS">Day pass, back the same day</option>
            <option value="OUTSTATION_PASS">Outstation or home leave</option>
            <option value="EMERGENCY_LEAVE">Emergency leave</option>
          </select>
        )}
      </Field>
      <Field label="Destination" className="sm:col-span-2">
        {(control) => (
          <input
            {...control}
            required
            maxLength={200}
            placeholder="Model Town, Jalandhar"
            value={form.destination}
            onChange={(e) => set({ destination: e.target.value })}
          />
        )}
      </Field>
      <Field label="Reason" className="sm:col-span-2">
        {(control) => (
          <input
            {...control}
            required
            placeholder="Doctor's appointment"
            value={form.reason}
            onChange={(e) => set({ reason: e.target.value })}
          />
        )}
      </Field>
      <Field label="Leaving">
        {(control) => (
          <input
            {...control}
            required
            type="datetime-local"
            min={earliest}
            value={form.departure_date}
            onChange={(e) => set({ departure_date: e.target.value })}
          />
        )}
      </Field>
      <Field label="Returning" error={returnError}>
        {(control) => (
          <input
            {...control}
            required
            type="datetime-local"
            min={form.departure_date || earliest}
            value={form.expected_return_date}
            onChange={(e) => set({ expected_return_date: e.target.value })}
          />
        )}
      </Field>
      <Button type="submit" isLoading={isSubmitting} className="sm:col-span-2">
        Send request
      </Button>
    </form>
  );
};
