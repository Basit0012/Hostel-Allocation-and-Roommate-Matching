import React from 'react';
import { Check, Minus, X } from 'lucide-react';
import type { User } from '../../types/auth';
import type { HostelApplicationItem } from '../../types/application';
import type { RoommateGroupData } from '../../types/roommate';
import { cn } from '@/lib/utils';

type StageState = 'done' | 'active' | 'danger' | 'upcoming' | 'untracked';

interface LifecycleStage {
  label: string;
  state: StageState;
  detail: string;
}

interface StageInput {
  user: User | null;
  latestApp: HostelApplicationItem | null;
  roommateGroup: RoommateGroupData | null;
}

// The portal has no fee ledger or check-in record, so these two never claim a state.
const UNTRACKED_STAGES: LifecycleStage[] = [
  { label: 'Fee', state: 'untracked', detail: 'Not tracked yet' },
  { label: 'Confirmed', state: 'untracked', detail: 'Not tracked yet' },
];

/** What each stage means, for visitors and staff. */
const GUIDE: LifecycleStage[] = [
  { label: 'Eligible', state: 'upcoming', detail: 'Checked against the enrolment register' },
  { label: 'Choices (max 3)', state: 'upcoming', detail: 'Rank up to three hostels or rooms' },
  { label: 'Under Review', state: 'upcoming', detail: 'The warden reviews your choices' },
  { label: 'Allocated', state: 'upcoming', detail: 'You are assigned a room and bed' },
  { label: 'Roommate', state: 'upcoming', detail: 'Optional: form a group with a match' },
  ...UNTRACKED_STAGES,
];

function buildStages({ user, latestApp, roommateGroup }: StageInput): LifecycleStage[] {
  const student = user?.student;
  if (!student) return GUIDE;

  const allocation = student.active_allocation;
  const choiceCount = latestApp?.choices.length ?? 0;
  const isEligible = student.enrollment_status === 'ACTIVE';

  const review = ((): LifecycleStage => {
    const label = 'Under Review';
    if (!latestApp) return { label, state: allocation ? 'done' : 'upcoming', detail: allocation ? 'Completed' : 'Starts after you apply' };
    if (['APPROVED', 'ALLOCATED'].includes(latestApp.status)) return { label, state: 'done', detail: latestApp.status_display };
    if (latestApp.status === 'REJECTED') return { label, state: 'danger', detail: latestApp.status_display };
    return { label, state: 'active', detail: latestApp.status_display };
  })();

  const roommate = ((): LifecycleStage => {
    const label = 'Roommate';
    if (roommateGroup) {
      const filled = `${roommateGroup.member_count} of ${roommateGroup.capacity} in group`;
      return { label, state: roommateGroup.is_confirmed ? 'done' : 'active', detail: filled };
    }
    return student.has_roommate_preferences
      ? { label, state: 'active', detail: 'Preferences saved' }
      : { label, state: 'upcoming', detail: 'Optional' };
  })();

  return [
    {
      label: 'Eligible',
      state: isEligible ? 'done' : 'danger',
      detail: isEligible ? 'Enrolment active' : 'Enrolment not active',
    },
    choiceCount > 0
      ? { label: 'Choices (max 3)', state: 'done', detail: `${choiceCount} of 3 submitted` }
      : { label: 'Choices (max 3)', state: allocation ? 'upcoming' : 'active', detail: 'None submitted' },
    review,
    allocation
      ? {
          label: 'Allocated',
          state: 'done',
          detail: `${allocation.hostel_code}, room ${allocation.room_number}, bed ${allocation.bed_identifier}`,
        }
      : { label: 'Allocated', state: 'upcoming', detail: 'No bed assigned yet' },
    roommate,
    ...UNTRACKED_STAGES,
  ];
}

const MARKERS: Record<StageState, { className: string; icon?: React.ReactNode; srText: string }> = {
  done: {
    className: 'border-accent-brand bg-accent-brand text-accent-ink',
    icon: <Check size={16} strokeWidth={3} aria-hidden="true" />,
    srText: 'Done',
  },
  active: { className: 'border-accent-text bg-background text-accent-text ring-4 ring-accent-soft', srText: 'In progress' },
  danger: {
    className: 'border-bad bg-bad-bg text-bad',
    icon: <X size={16} strokeWidth={3} aria-hidden="true" />,
    srText: 'Needs attention',
  },
  upcoming: { className: 'border-control bg-background text-muted-foreground', srText: 'Not started' },
  untracked: {
    className: 'border-dashed border-control bg-background text-muted-foreground',
    icon: <Minus size={16} aria-hidden="true" />,
    srText: '',
  },
};

export const StudentStageRail: React.FC<StageInput> = (props) => {
  const stages = buildStages(props);
  const isPersonal = Boolean(props.user?.student);

  return (
    <ol className="grid lg:grid-cols-7">
      {stages.map((stage, index) => {
        const marker = MARKERS[stage.state];
        const isLast = index === stages.length - 1;
        return (
          <li key={stage.label} className="relative flex gap-3.5 pb-6 last:pb-0 lg:flex-col lg:gap-3 lg:pr-4 lg:pb-0">
            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-8 bottom-0 left-4 w-0.5 -translate-x-1/2 lg:top-4 lg:right-0 lg:bottom-auto lg:left-8 lg:h-0.5 lg:w-auto lg:translate-x-0 lg:-translate-y-1/2',
                  stage.state === 'done' ? 'bg-accent-brand' : 'bg-border-strong',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold tabular-nums',
                marker.className,
              )}
            >
              {marker.icon ?? <span aria-hidden="true">{index + 1}</span>}
            </span>
            <div className="min-w-0 pt-1 lg:pt-0">
              <p className={cn('font-semibold', stage.state === 'untracked' && 'text-muted-foreground')}>
                {stage.label}
                {isPersonal && marker.srText && <span className="sr-only">: {marker.srText}</span>}
              </p>
              <p className={cn('text-sm', stage.state === 'danger' ? 'font-medium text-bad' : 'text-muted-foreground')}>
                {stage.detail}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
