import React, { useState } from 'react';
import { allotmentsApi } from '../../api/allotmentsApi';
import type { AllotmentQueue, StayDates, WaitingApplication } from '../../types/allotment';
import { formatDate } from '@/lib/format';
import { StatusBadge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Dialog';
import { EmptyState, Notice } from '../common/Feedback';
import { Field } from '../common/Field';
import { ReasonForm } from '../common/ReasonForm';
import type { DeskAct } from './desk';

interface AllotmentDeskProps {
  queue: AllotmentQueue;
  busy: string | null;
  act: DeskAct;
}

export const AllotmentDesk: React.FC<AllotmentDeskProps> = ({ queue, busy, act }) => {
  const [assigning, setAssigning] = useState<WaitingApplication | null>(null);
  const [rejecting, setRejecting] = useState<WaitingApplication | null>(null);
  const { applications, total, default_dates } = queue;

  return (
    <section aria-labelledby="allotment-heading" className="panel p-4 sm:p-6">
      <h2 id="allotment-heading" className="text-2xl">
        Applications waiting for a bed ({total})
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {total > applications.length ? `The oldest ${applications.length} are shown` : 'Oldest first'}
      </p>
      {applications.length === 0 ? (
        <EmptyState title="Nobody is waiting">New hostel applications appear here.</EmptyState>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {applications.map((application) => (
            <li key={application.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">{application.student_name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {application.student_id}, applied {formatDate(application.submitted_at)}
                  </p>
                </div>
                <StatusBadge status={application.status} label={application.status_display} />
              </div>
              <ol className="mt-2 text-sm">
                {application.choices.map((choice) => (
                  <li key={choice.priority}>
                    <span className="text-muted-foreground">Choice {choice.priority}: </span>
                    {choice.hostel_code}, {choice.room_number ? `room ${choice.room_number}` : 'any room'}
                  </li>
                ))}
              </ol>
              {application.group && (
                <p className="mt-1 text-sm">
                  <span className="text-muted-foreground">Roommate group: </span>
                  {application.group.members.join(', ')}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  isLoading={busy === `application-${application.id}`}
                  disabled={busy !== null}
                  aria-haspopup="dialog"
                  aria-label={`${application.group ? 'Allot beds to the group of' : 'Allot a bed to'} ${application.student_name}`}
                  onClick={() => setAssigning(application)}
                >
                  {application.group ? 'Allot beds to the group' : 'Allot a bed'}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy !== null}
                  aria-haspopup="dialog"
                  aria-label={`Reject the application of ${application.student_name}`}
                  onClick={() => setRejecting(application)}
                >
                  Reject
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={Boolean(assigning)}
        onClose={() => setAssigning(null)}
        title={assigning?.group ? 'Allot beds to this group?' : 'Allot a bed?'}
        description={assigning ? (assigning.group?.members.join(', ') ?? assigning.student_name) : undefined}
      >
        {assigning && (
          <AllotForm
            application={assigning}
            defaults={default_dates}
            onSubmit={(dates) => {
              setAssigning(null);
              void act(`application-${assigning.id}`, async () => (await allotmentsApi.assign(assigning.id, dates)).message);
            }}
          />
        )}
      </Modal>

      <Modal
        isOpen={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject this application?"
        description={rejecting?.student_name}
      >
        <p className="mb-4">
          The student can apply again while the intake is open.
          {rejecting?.group && ' They also leave their roommate group.'}
        </p>
        <ReasonForm
          submitLabel="Reject the application"
          onSubmit={(reason) => {
            const application = rejecting;
            setRejecting(null);
            if (application) {
              void act(
                `application-${application.id}`,
                async () => (await allotmentsApi.reject(application.id, reason)).message,
              );
            }
          }}
        />
      </Modal>
    </section>
  );
};

const AllotForm: React.FC<{
  application: WaitingApplication;
  defaults: StayDates | null;
  onSubmit: (dates: StayDates) => void;
}> = ({ application, defaults, onSubmit }) => {
  const [dates, setDates] = useState<StayDates>(defaults ?? { start_date: '', end_date: '' });
  const isBackwards = Boolean(dates.start_date && dates.end_date && dates.end_date <= dates.start_date);
  const { group } = application;

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!isBackwards) onSubmit(dates);
      }}
    >
      <p>
        {group
          ? `Everyone in the group gets a bed in ${group.hostel_code}, room ${group.room_number}. If the room does not have enough free beds, nothing is allotted.`
          : 'The first free bed is used: the chosen room, then the same hostel, then the next choice. If everything is full, the application goes on the waiting list.'}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day">
          {(control) => (
            <input
              {...control}
              type="date"
              required
              value={dates.start_date}
              onChange={(e) => setDates({ ...dates, start_date: e.target.value })}
            />
          )}
        </Field>
        <Field label="Last day" error={isBackwards ? 'The last day must be after the first day.' : undefined}>
          {(control) => (
            <input
              {...control}
              type="date"
              required
              value={dates.end_date}
              onChange={(e) => setDates({ ...dates, end_date: e.target.value })}
            />
          )}
        </Field>
      </div>
      <Notice>The student sees the room straight away. It cannot be undone from this page.</Notice>
      <Button type="submit">{group ? `Allot ${group.members.length} beds` : 'Allot the bed'}</Button>
    </form>
  );
};
