import React from 'react';
import { CheckCircle2, CircleDashed, Clock, Info, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<Tone, { className: string; icon: LucideIcon }> = {
  neutral: { className: 'border-border-strong bg-muted text-muted-foreground', icon: CircleDashed },
  info: { className: 'border-border-strong bg-background text-foreground', icon: Info },
  success: { className: 'border-ok-border bg-ok-bg text-ok', icon: CheckCircle2 },
  warning: { className: 'border-warn-border bg-warn-bg text-warn', icon: Clock },
  danger: { className: 'border-bad-border bg-bad-bg text-bad', icon: XCircle },
};

interface BadgeProps {
  tone?: Tone;
  /** Pass null for a plain tag that is not a status. */
  icon?: LucideIcon | null;
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', icon, className, children }) => {
  const Icon = icon === undefined ? TONES[tone].icon : icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap',
        TONES[tone].className,
        className,
      )}
    >
      {Icon && <Icon size={13} strokeWidth={2.25} aria-hidden="true" />}
      {children}
    </span>
  );
};

const STATUS_TONES: Record<string, Tone> = {
  // Applications
  SUBMITTED: 'warning',
  UNDER_REVIEW: 'warning',
  WAITLISTED: 'warning',
  APPROVED: 'success',
  ALLOCATED: 'success',
  REJECTED: 'danger',
  // Gate passes
  PENDING_PARENT: 'warning',
  PENDING_WARDEN: 'warning',
  ACTIVE_OUTSIDE: 'info',
  OVERDUE: 'danger',
  // Maintenance
  OPEN: 'warning',
  ASSIGNED: 'info',
  IN_PROGRESS: 'info',
  ESCALATED: 'danger',
  RESOLVED: 'success',
  // Roommate requests
  PENDING: 'warning',
  ACCEPTED: 'success',
  // Hostels
  ACTIVE: 'success',
  MAINTENANCE: 'warning',
};

/** Server status shown as colour, icon and the server's own label. */
export const StatusBadge: React.FC<{ status: string; label: string }> = ({ status, label }) => (
  <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{label}</Badge>
);
