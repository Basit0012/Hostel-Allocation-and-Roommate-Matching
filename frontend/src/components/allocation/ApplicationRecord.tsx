import React from 'react';
import type { HostelApplicationItem } from '../../types/application';
import { formatDate } from '@/lib/format';
import { StatusBadge } from '../common/Badge';
import { Notice } from '../common/Feedback';
import { ChoiceList } from './ChoiceList';

/** One submitted application: intake, status, ranked choices and any note from the warden. */
export const ApplicationRecord: React.FC<{ application: HostelApplicationItem }> = ({ application }) => (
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
    {application.review_notes && (
      <Notice className="mt-3" title="Note from the warden">
        {application.review_notes}
      </Notice>
    )}
  </article>
);
