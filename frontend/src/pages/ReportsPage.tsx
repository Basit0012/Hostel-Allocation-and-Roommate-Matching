import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { reportsApi } from '../api/reportsApi';
import { useAuth } from '../context/AuthContext';
import type { AuditEntry, ReportSummary } from '../types/report';
import { buttonClass } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { Field } from '../components/common/Field';
import { Page, PageHeader } from '../components/layout/Page';
import { ContinuousTabs } from '../components/watermelon/ContinuousTabs';
import { errorMessage, formatDateTime, formatNumber, plural, shortHostelName } from '@/lib/format';

type TabId = 'OCCUPANCY' | 'APPLICATIONS' | 'ACTIVITY';

const byCode = (a: { hostel_code: string }, b: { hostel_code: string }) =>
  a.hostel_code.localeCompare(b.hostel_code, undefined, { numeric: true });

export const ReportsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabId>('OCCUPANCY');
  const [hostelId, setHostelId] = useState('');

  const load = useCallback(() => {
    setError('');
    reportsApi
      .getSummary()
      .then((data) => setReport({ ...data, hostels: [...data.hostels].sort(byCode) }))
      .catch((err) => setError(errorMessage(err, 'The report could not be loaded.')));
  }, []);

  useEffect(load, [load]);

  const occupancy = report?.occupancy;

  return (
    <Page title="Reports" ready={Boolean(report)}>
      <PageHeader
        title="Reports"
        description={
          occupancy
            ? `${formatNumber(occupancy.occupied_beds)} of ${formatNumber(occupancy.total_beds)} beds are occupied (${occupancy.occupancy_rate}%), and ${formatNumber(occupancy.vacant_beds)} are vacant.`
            : isAdmin
              ? 'Beds, applications and recorded actions for every hostel.'
              : 'Beds and applications for the hostels you look after.'
        }
      />

      {error ? (
        <ErrorState title="The report is not available" message={error} onRetry={load} />
      ) : !report ? (
        <Skeleton label="Loading the report" rows={4} rowClassName="h-24" />
      ) : report.hostels.length === 0 ? (
        <EmptyState title="No hostels assigned">An administrator can assign hostels to you on the admin site.</EmptyState>
      ) : (
        <div data-enter>
          <ContinuousTabs
            label="Report sections"
            value={tab}
            onChange={(id) => setTab(id as TabId)}
            tabs={[
              { id: 'OCCUPANCY', label: 'Beds' },
              { id: 'APPLICATIONS', label: 'Applications' },
              ...(isAdmin ? [{ id: 'ACTIVITY', label: 'Activity log' }] : []),
            ]}
            panelClassName="mt-6"
          >
            {tab === 'OCCUPANCY' && (
              <>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <p className="text-sm text-muted-foreground">As of {formatDateTime(report.generated_at)}</p>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Bed list with resident names" className="w-64 max-sm:w-full">
                      {(control) => (
                        <select {...control} value={hostelId} onChange={(e) => setHostelId(e.target.value)}>
                          <option value="">All {report.hostels.length} hostels</option>
                          {report.hostels.map((h) => (
                            <option key={h.hostel_id} value={h.hostel_id}>
                              {h.hostel_code}, {shortHostelName(h.hostel_name)}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    <a href={reportsApi.occupancyCsvUrl(hostelId)} download className={buttonClass('primary', 'sm')}>
                      <Download size={16} aria-hidden="true" />
                      Download for Excel
                    </a>
                  </div>
                </div>
                <OccupancyTable report={report} />
              </>
            )}
            {tab === 'APPLICATIONS' && <PeopleFigures report={report} />}
            {tab === 'ACTIVITY' && <ActivityLog />}
          </ContinuousTabs>
        </div>
      )}
    </Page>
  );
};

/** Share of a total. The figures are always written next to it. */
const Bar: React.FC<{ value: number; max: number }> = ({ value, max }) => (
  <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-[2px] bg-border">
    <div className="h-full rounded-r-[2px] bg-accent-brand" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
  </div>
);

const OccupancyTable: React.FC<{ report: ReportSummary }> = ({ report }) => (
  <div className="panel overflow-hidden">
    <table className="data-table tabular-nums">
      <caption className="sr-only">Occupied and vacant beds in each hostel</caption>
      <thead>
        <tr>
          <th scope="col">Hostel</th>
          <th scope="col" className="w-2/5 max-md:hidden">
            Share occupied
          </th>
          <th scope="col" className="text-right">
            Occupied
          </th>
          <th scope="col" className="text-right">
            Vacant
          </th>
          <th scope="col" className="text-right max-sm:hidden">
            Beds
          </th>
        </tr>
      </thead>
      <tbody>
        {report.hostels.map((h) => (
          <tr key={h.hostel_id}>
            <td>
              <Link to={`/hostels/${h.hostel_id}`} className="text-link">
                {h.hostel_code}
              </Link>{' '}
              <span className="max-sm:block">{shortHostelName(h.hostel_name)}</span>
            </td>
            <td className="max-md:hidden">
              <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-3">
                <Bar value={h.occupied_beds} max={h.total_beds} />
                <span className="text-right">{h.occupancy_rate_percent}%</span>
              </div>
            </td>
            <td className="text-right">{formatNumber(h.occupied_beds)}</td>
            <td className="text-right">{formatNumber(h.vacant_beds)}</td>
            <td className="text-right max-sm:hidden">{formatNumber(h.total_beds)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const BarList: React.FC<{ rows: { label: string; count: number }[] }> = ({ rows }) => {
  const max = Math.max(...rows.map((row) => row.count), 1);
  return (
    <ul className="grid gap-4">
      {rows.map((row) => (
        <li key={row.label}>
          <p className="mb-1.5 flex justify-between gap-4">
            <span>{row.label}</span>
            <span className="font-bold tabular-nums">{formatNumber(row.count)}</span>
          </p>
          <Bar value={row.count} max={max} />
        </li>
      ))}
    </ul>
  );
};

const PeopleFigures: React.FC<{ report: ReportSummary }> = ({ report }) => {
  const total = report.applications.reduce((sum, a) => sum + a.count, 0);
  const { maintenance, gate } = report;
  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
      <section aria-labelledby="intake-heading">
        <h2 id="intake-heading" className="text-2xl">
          {plural(total, 'application')}
        </h2>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">{report.cycle_name ?? 'No intake is open'}</p>
        <BarList rows={report.applications} />
      </section>
      <div className="grid gap-10">
        <section aria-labelledby="branch-heading">
          <h2 id="branch-heading" className="mb-5 text-2xl">
            Residents by branch
          </h2>
          {report.branches.length === 0 ? (
            <EmptyState title="No residents yet">Students appear here once they are allotted a bed.</EmptyState>
          ) : (
            <BarList rows={report.branches.map((b) => ({ label: b.name, count: b.count }))} />
          )}
        </section>
        <section aria-labelledby="work-heading">
          <h2 id="work-heading" className="mb-3 text-2xl">
            Repairs and gate
          </h2>
          <dl className="divide-y divide-border border-y border-border">
            {[
              ['Repairs open', maintenance.open],
              ['Repairs past their target time', maintenance.late],
              ['Repairs finished', maintenance.resolved],
              ['Residents outside on a pass', gate.outside],
              ['Residents late to return', gate.late],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt>{label}</dt>
                <dd className="font-bold tabular-nums">{formatNumber(Number(value))}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
};

const ACTIONS: Record<string, string> = {
  BED_ALLOTTED: 'Bed allotted',
  APPLICATION_REJECTED: 'Application rejected',
  APPLICATION_WITHDRAWN: 'Application withdrawn',
  APPLICATION_WAITLISTED: 'Placed on the waiting list',
  GATE_PASS_PARENT_CONSENT: 'Parent consent recorded',
  GATE_PASS_WARDEN_APPROVE: 'Gate pass approved',
  GATE_PASS_WARDEN_REJECT: 'Gate pass rejected',
  GATE_PASS_SECURITY_EXIT: 'Exit recorded',
  GATE_PASS_SECURITY_RETURN: 'Return recorded',
  GATE_PASS_CANCEL: 'Gate pass cancelled',
  TICKET_UPDATED: 'Repair updated',
  OCCUPANCY_EXPORTED: 'Bed list downloaded',
};

const readable = (text: string) => text.replaceAll('_', ' ').toLowerCase();

function describe({ action, details: d }: AuditEntry): string {
  if (action === 'BED_ALLOTTED') return `${d.student_id}: ${d.hostel}, room ${d.room}, bed ${d.bed}`;
  if (action === 'TICKET_UPDATED') return `${d.ticket}: ${readable(String(d.old))} to ${readable(String(d.new))}`;
  if (action === 'OCCUPANCY_EXPORTED') return d.scope === 'ALL' ? 'All of their hostels' : String(d.scope);
  return [d.student_id, d.reason].filter(Boolean).join(': ');
}

const ActivityLog: React.FC = () => {
  const [log, setLog] = useState<{ total: number; entries: AuditEntry[] } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    reportsApi
      .getAudit()
      .then(setLog)
      .catch((err) => setError(errorMessage(err, 'The recorded actions could not be loaded.')));
  }, []);

  useEffect(load, [load]);

  if (error) return <ErrorState title="Recorded actions are not available" message={error} onRetry={load} />;
  if (!log) return <Skeleton label="Loading recorded actions" rows={5} rowClassName="h-12" />;
  if (log.entries.length === 0) {
    return (
      <EmptyState title="Nothing recorded yet">
        Allotments, decisions, gate movements and downloads are recorded here with the person who made them.
      </EmptyState>
    );
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        {log.total > log.entries.length
          ? `The latest ${log.entries.length} of ${formatNumber(log.total)} recorded actions`
          : plural(log.total, 'recorded action')}
      </p>
      <div className="panel overflow-hidden">
        <table className="data-table">
          <caption className="sr-only">Recorded actions, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col" className="max-md:hidden">
                Details
              </th>
              <th scope="col" className="max-sm:hidden">
                By
              </th>
              <th scope="col" className="text-right">
                When
              </th>
            </tr>
          </thead>
          <tbody>
            {log.entries.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <span className="font-semibold">{ACTIONS[entry.action] ?? readable(entry.action)}</span>
                  <span className="block text-sm break-words text-muted-foreground md:hidden">{describe(entry)}</span>
                  <span className="block text-sm break-all text-muted-foreground sm:hidden">{entry.actor ?? 'System'}</span>
                </td>
                <td className="break-words max-md:hidden">{describe(entry)}</td>
                <td className="max-sm:hidden">{entry.actor ?? 'System'}</td>
                <td className="text-right whitespace-nowrap">{formatDateTime(entry.timestamp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};
