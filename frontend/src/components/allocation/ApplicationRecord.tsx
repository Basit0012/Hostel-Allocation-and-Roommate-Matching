import React, { useState } from 'react';
import { applicationsApi } from '../../api/applicationsApi';
import type { HostelApplicationItem } from '../../types/application';
import { errorMessage, formatDate } from '@/lib/format';
import { StatusBadge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Dialog';
import { Notice } from '../common/Feedback';
import { ChoiceList } from './ChoiceList';

interface ApplicationRecordProps {
  application: HostelApplicationItem;
  /** Called after the student withdraws it, to load the applications again. */
  onWithdrawn: () => void;
}

/** One submitted application: intake, status, ranked choices and any note from the warden. */
export const ApplicationRecord: React.FC<ApplicationRecordProps> = ({ application, onWithdrawn }) => {
  const [isAsking, setIsAsking] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  const withdraw = async () => {
    setIsBusy(true);
    setError('');
    try {
      await applicationsApi.withdrawApplication(application.id);
      setIsAsking(false);
      onWithdrawn();
    } catch (err) {
      setError(errorMessage(err, 'Your application could not be withdrawn. Try again.'));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <article className="panel p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{application.cycle_name}</h3>
          <p className="text-sm text-muted-foreground">
            Submitted {formatDate(application.submitted_at)}, reference {application.id}
          </p>
        </div>
        <StatusBadge status={application.status} label={application.status_display} />
      </div>
      <ChoiceList choices={application.choices} />
      {application.review_notes && application.status !== 'CANCELLED' && (
        <Notice className="mt-3" title="Note from the warden">
          {application.review_notes}
        </Notice>
      )}
      {application.can_withdraw && (
        <Button
          variant="danger"
          size="sm"
          className="mt-4"
          aria-haspopup="dialog"
          onClick={() => {
            setError('');
            setIsAsking(true);
          }}
        >
          Withdraw application
        </Button>
      )}

      <Modal isOpen={isAsking} onClose={() => setIsAsking(false)} title="Withdraw this application?">
        <p>
          You lose your place in the queue and leave your roommate group if you are in one. You can apply again with new
          choices while the intake is open.
        </p>
        {error && (
          <Notice tone="error" className="mt-4">
            {error}
          </Notice>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="danger" isLoading={isBusy} onClick={withdraw}>
            Withdraw application
          </Button>
          <Button variant="secondary" disabled={isBusy} onClick={() => setIsAsking(false)}>
            Keep it
          </Button>
        </div>
      </Modal>
    </article>
  );
};
