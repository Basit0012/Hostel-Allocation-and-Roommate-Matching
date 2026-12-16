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

const MARKERS: Record<StageState, { plate: string; icon?: React.ReactNode; srText: string }> = {
  done: {
    plate: 'bg-campus-accent text-accent-ink',
    icon: <Check size={26} strokeWidth={3.5} aria-hidden="true" />,
    srText: 'Done',
  },
  active: { plate: 'bg-campus text-campus-foreground', srText: 'In progress' },
  danger: {
    plate: 'border-2 border-bad bg-bad-bg text-bad',
    icon: <X size={26} strokeWidth={3.5} aria-hidden="true" />,
    srText: 'Needs attention',
  },
  upcoming: { plate: 'bg-muted text-foreground', srText: 'Not started' },
  untracked: {
    plate: 'border-2 border-dashed border-control text-muted-foreground',
    icon: <Minus size={26} aria-hidden="true" />,
    srText: '',
  },
};

/** The seven stages as a run of signs: marigold is done, black is where you are now. */
export const StudentStageRail: React.FC<StageInput> = (props) => {
  const stages = buildStages(props);
  const isPersonal = Boolean(props.user?.student);

  return (
    <ol className="grid gap-x-2.5 gap-y-2.5 lg:grid-cols-7">
      {stages.map((stage, index) => {
        const marker = MARKERS[stage.state];
        return (
          <li key={stage.label} className="flex items-center gap-4 lg:block">
            <span
              className={cn(
                'sign-type flex size-14 shrink-0 items-center justify-center rounded-md text-3xl lg:mb-4 lg:h-20 lg:w-full lg:justify-start lg:px-4 lg:text-5xl',
                marker.plate,
              )}
            >
              {marker.icon ?? (
                <span aria-hidden="true" className="translate-y-[0.06em]">
                  {index + 1}
                </span>
              )}
            </span>
            <div className="min-w-0 lg:pr-2">
              <p className={cn('text-lg leading-tight font-bold', stage.state === 'untracked' && 'text-muted-foreground')}>
                {stage.label}
                {isPersonal && marker.srText && <span className="sr-only">: {marker.srText}</span>}
              </p>
              <p
                className={cn(
                  'mt-0.5 leading-snug lg:mt-1.5',
                  stage.state === 'danger' ? 'font-semibold text-bad' : 'text-muted-foreground',
                )}
              >
                {stage.detail}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
};
