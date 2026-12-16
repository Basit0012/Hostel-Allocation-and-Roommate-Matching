import React, { useState } from 'react';
import { livingApi } from '../../api/livingApi';
import type { GatePassItem } from '../../types/living';
import { formatDateTime, plural } from '@/lib/format';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { EmptyState } from '../common/Feedback';
import { Field } from '../common/Field';
import type { DeskAct } from './desk';

const isOutside = (pass: GatePassItem) => pass.status === 'ACTIVE_OUTSIDE' || pass.status === 'OVERDUE';

interface GateDeskProps {
  passes: GatePassItem[];
  busy: string | null;
  act: DeskAct;
}

/** Records residents leaving and returning. A scanner that types into the search box works too. */
export const GateDesk: React.FC<GateDeskProps> = ({ passes, busy, act }) => {
  const [query, setQuery] = useState('');
  const now = Date.now();
  const endOfToday = new Date().setHours(23, 59, 59, 999);
  const time = (value: string) => new Date(value).getTime();

  const outside = passes.filter(isOutside).sort((a, b) => time(a.expected_return_date) - time(b.expected_return_date));
  const approved = passes.filter((p) => p.status === 'APPROVED' && time(p.expected_return_date) > now);
  const leaving = approved
    .filter((p) => time(p.departure_date) <= endOfToday)
    .sort((a, b) => time(a.departure_date) - time(b.departure_date));
  const later = approved.length - leaving.length;

  const needle = query.trim().toLowerCase();
  const listed = [...outside, ...leaving].filter((p) =>
    [p.student_id, p.student_name, p.qr_token ?? ''].some((text) => text.toLowerCase().includes(needle)),
  );

  return (
    <section aria-labelledby="gate-heading" className="panel p-4 sm:p-5">
      <h2 id="gate-heading" className="text-lg font-semibold">
        At the gate ({outside.length + leaving.length})
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {plural(outside.length, 'resident')} outside campus now
        {later > 0 && `, ${plural(later, 'approved pass', 'approved passes')} for a later day`}
      </p>
      {outside.length + leaving.length === 0 ? (
        <EmptyState title="Nobody to check in or out">Passes show here on the day they start.</EmptyState>
      ) : (
        <>
          <Field label="Find a resident" hint="Student ID, name, or the scanned gate code" className="mb-4">
            {(control) => (
              <input
                {...control}
                type="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
          </Field>
          {listed.length === 0 ? (
            <div role="status">
              <EmptyState title="No usable pass found">
                The pass may be rejected, expired, used already, or for another day.
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {listed.map((pass) => {
                const out = isOutside(pass);
                const isLate = out && time(pass.expected_return_date) < now;
                return (
                  <li key={pass.id} className="py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold">{pass.student_name}</h3>
                        <p className="text-sm text-muted-foreground">{pass.student_id}</p>
                      </div>
                      <Badge tone={isLate ? 'danger' : out ? 'warning' : 'success'}>
                        {isLate ? 'Late' : out ? 'Outside' : 'May leave'}
                      </Badge>
                    </div>
                    <p className="mt-2 break-words">{pass.destination}</p>
                    <p className="text-sm text-muted-foreground">
                      {out
                        ? `Left ${formatDateTime(pass.actual_exit_time)}, due back ${formatDateTime(pass.expected_return_date)}`
                        : `${formatDateTime(pass.departure_date)} to ${formatDateTime(pass.expected_return_date)}`}
                    </p>
                    <Button
                      size="sm"
                      variant={out ? 'primary' : 'secondary'}
                      className="mt-3"
                      isLoading={busy === `pass-${pass.id}`}
                      disabled={busy !== null}
                      aria-label={`Record that ${pass.student_name} ${out ? 'returned' : 'left'}`}
                      onClick={() =>
                        act(`pass-${pass.id}`, async () => {
                          await livingApi.gatePassAction(pass.id, out ? 'security_return' : 'security_exit');
                          setQuery('');
                          return `${pass.student_name} is marked as ${out ? 'returned' : 'outside campus'}.`;
                        })
                      }
                    >
                      {out ? 'Record return' : 'Record exit'}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
