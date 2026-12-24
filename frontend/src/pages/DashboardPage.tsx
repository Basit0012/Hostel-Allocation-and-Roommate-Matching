import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import { applicationsApi } from '../api/applicationsApi';
import type { HostelApplicationItem } from '../types/application';
import type { ActiveAllocation, StudentDetails } from '../types/auth';
import { ApplicationRecord } from '../components/allocation/ApplicationRecord';
import { Button, ButtonLink, buttonClass } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { Page, PageHeader } from '../components/layout/Page';
import { GatePassWidget } from '../components/living/GatePassWidget';
import { RMSDeskWidget } from '../components/living/RMSDeskWidget';
import { WardenCommandCenter } from '../components/warden/WardenCommandCenter';
import { EconomicsCalculatorModal } from '../components/economics/EconomicsCalculatorModal';
import { ContinuousTabs } from '../components/watermelon/ContinuousTabs';
import { errorMessage, formatDate, plural } from '@/lib/format';

type AppFilter = 'ALL' | 'PENDING' | 'ALLOCATED';
const IN_PROGRESS = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'WAITLISTED'];

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;
  return user.student ? <StudentDashboard student={user.student} email={user.email} /> : <WardenCommandCenter user={user} />;
};

const StudentDashboard: React.FC<{ student: StudentDetails; email: string }> = ({ student, email }) => {
  const [applications, setApplications] = useState<HostelApplicationItem[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<AppFilter>('ALL');
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const allocation = student.active_allocation;

  const load = useCallback(() => {
    setError('');
    applicationsApi
      .getApplications()
      .then((res) => setApplications(res.applications))
      .catch((err) => setError(errorMessage(err, 'Your applications could not be loaded.')));
  }, []);

  const { arrivals } = useNotifications();
  useEffect(load, [load, arrivals]);

  const filtered = (applications ?? []).filter((app) => {
    if (filter === 'ALLOCATED') return app.status === 'ALLOCATED';
    if (filter === 'PENDING') return IN_PROGRESS.includes(app.status);
    return true;
  });

  const list =
    filtered.length > 0 ? (
      <div className="grid gap-4">
        {filtered.map((app) => (
          <ApplicationRecord key={app.id} application={app} onWithdrawn={load} />
        ))}
      </div>
    ) : (
      <EmptyState title="None in this group">Choose All to see every application.</EmptyState>
    );

  return (
    <Page title="My residence">
      <PageHeader
        title={student.full_name}
        description={[student.student_id, student.branch, email].filter(Boolean).join(', ')}
        actions={
          <Button variant="secondary" onClick={() => setIsCalcOpen(true)}>
            <Calculator size={17} aria-hidden="true" />
            Estimate fees
          </Button>
        }
      />

      <div data-enter className="mb-8">
        {allocation ? (
          <AllocationPanel allocation={allocation} />
        ) : (
          <NextStepPanel latest={applications?.[0] ?? null} isLoading={!applications && !error} />
        )}
      </div>

      <div data-enter className="mb-10 grid items-start gap-5 lg:grid-cols-2">
        <GatePassWidget canRequest={Boolean(allocation)} />
        <RMSDeskWidget canReport={Boolean(allocation)} />
      </div>

      <section data-enter aria-labelledby="applications-heading">
        <h2 id="applications-heading" className="mb-4 text-2xl">
          My applications
        </h2>
        {error ? (
          <ErrorState title="Applications are not available" message={error} onRetry={load} />
        ) : !applications ? (
          <Skeleton label="Loading your applications" rows={1} rowClassName="h-52" />
        ) : applications.length === 0 ? (
          <EmptyState title="No applications yet">
            {allocation
              ? 'Your bed was assigned by the hostel office.'
              : 'Rank up to three hostels or rooms to apply for the current intake.'}
          </EmptyState>
        ) : applications.length === 1 ? (
          list
        ) : (
          <ContinuousTabs
            label="Filter applications"
            value={filter}
            onChange={(id) => setFilter(id as AppFilter)}
            tabs={[
              { id: 'ALL', label: 'All' },
              { id: 'PENDING', label: 'In progress' },
              { id: 'ALLOCATED', label: 'Allocated' },
            ]}
            panelClassName="mt-4"
          >
            {list}
          </ContinuousTabs>
        )}
      </section>

      <EconomicsCalculatorModal isOpen={isCalcOpen} onClose={() => setIsCalcOpen(false)} />
    </Page>
  );
};

const PANEL = 'rounded-xl bg-campus px-5 py-7 text-campus-foreground sm:px-9 sm:py-9';

const AllocationPanel: React.FC<{ allocation: ActiveAllocation }> = ({ allocation }) => (
  <section aria-labelledby="allocation-heading" className={PANEL}>
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div>
        <h2 id="allocation-heading" className="sign-type text-5xl text-campus-accent sm:text-7xl">
          Room {allocation.room_number}, bed {allocation.bed_identifier}
        </h2>
        <p className="mt-4 text-xl text-campus-foreground">{allocation.hostel_name}</p>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        <div>
          <dt className="text-campus-muted">Room</dt>
          <dd className="font-semibold">
            {plural(allocation.seater, 'bed')}, {allocation.cooling_type === 'AIR_CONDITIONED' ? 'AC' : 'air cooled'}
          </dd>
        </div>
        <div>
          <dt className="text-campus-muted">Allotted for</dt>
          <dd className="font-semibold">
            {formatDate(allocation.start_date)} to {formatDate(allocation.end_date)}
          </dd>
        </div>
      </dl>
    </div>
  </section>
);

const NextStepPanel: React.FC<{ latest: HostelApplicationItem | null; isLoading: boolean }> = ({
  latest,
  isLoading,
}) => {
  if (isLoading) return <Skeleton label="Loading your status" rows={1} rowClassName="h-44" />;
  const needsChoices = !latest || ['REJECTED', 'CANCELLED', 'DRAFT'].includes(latest.status);
  return (
    <section aria-labelledby="status-heading" className={PANEL}>
      <h2 id="status-heading" className="sign-type text-4xl text-campus-accent sm:text-5xl">
        {latest ? `Application ${latest.status_display.toLowerCase()}` : 'You have not applied yet'}
      </h2>
      <p className="mt-4 max-w-[60ch] text-lg text-campus-muted">
        {needsChoices
          ? 'Rank up to three hostels or rooms. The warden reviews them and the hostel office assigns your bed.'
          : 'You do not need to do anything. Your room and bed appear here once they are assigned.'}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink to={needsChoices ? '/apply' : '/roommates'} variant="accent">
          {needsChoices ? 'Rank my choices' : 'Find a roommate'}
          <ArrowRight size={17} aria-hidden="true" />
        </ButtonLink>
        <Link
          to={needsChoices ? '/roommates' : '/apply'}
          className={buttonClass('ghost', 'md', 'border-campus-foreground text-campus-foreground hover:bg-campus-raised')}
        >
          {needsChoices ? 'Find a roommate' : 'View my application'}
        </Link>
      </div>
    </section>
  );
};
