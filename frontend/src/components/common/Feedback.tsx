import React from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

type NoticeTone = 'info' | 'success' | 'warning' | 'error';

const NOTICES: Record<NoticeTone, { className: string; icon: LucideIcon }> = {
  info: { className: 'border-border-strong bg-card text-foreground', icon: Info },
  success: { className: 'border-ok-border bg-ok-bg text-ok', icon: CheckCircle2 },
  warning: { className: 'border-warn-border bg-warn-bg text-warn', icon: AlertTriangle },
  error: { className: 'border-bad-border bg-bad-bg text-bad', icon: AlertTriangle },
};

interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
  children?: React.ReactNode;
}

export const Notice: React.FC<NoticeProps> = ({ tone = 'info', title, action, onDismiss, className, children }) => {
  const Icon = NOTICES[tone].icon;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border px-4 py-3 text-sm',
        NOTICES[tone].className,
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <Icon size={18} className="mt-px shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
        </div>
      </div>
      {action}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="-my-2 -mr-2 inline-flex size-11 items-center justify-center rounded-md hover:bg-foreground/5"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

interface EmptyStateProps {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, children, action, className }) => (
  <div className={cn('rounded-lg border border-dashed border-border-strong px-5 py-8 text-center', className)}>
    <p className="font-semibold">{title}</p>
    {children && <p className="mx-auto mt-1 max-w-[52ch] text-sm text-muted-foreground">{children}</p>}
    {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ title: string; message: string; onRetry?: () => void }> = ({
  title,
  message,
  onRetry,
}) => (
  <Notice
    tone="error"
    title={title}
    action={
      onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw size={15} aria-hidden="true" />
          Try again
        </Button>
      )
    }
  >
    {message}
  </Notice>
);

interface SkeletonProps {
  label: string;
  rows?: number;
  rowClassName?: string;
  className?: string;
}

/** Placeholder blocks shaped like the content that is loading. */
export const Skeleton: React.FC<SkeletonProps> = ({
  label,
  rows = 3,
  rowClassName = 'h-16',
  className = 'grid gap-3',
}) => (
  <div role="status" className={className}>
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} aria-hidden="true" className={cn('skeleton', rowClassName)} />
    ))}
  </div>
);
