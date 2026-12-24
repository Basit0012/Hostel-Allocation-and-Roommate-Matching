import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BedDouble, Bell, DoorOpen, FileCheck2, Info, Users, Wrench, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import type { NoticeItem, NoticeType } from '../../types/notice';
import { formatAgo, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '../common/Button';
import { Dialog } from '../common/Dialog';
import { EmptyState, ErrorState, Skeleton } from '../common/Feedback';

/** The icon of each kind of notice and the student page it is about. Staff handle all of them at their desk. */
const KINDS: Record<NoticeType, { icon: LucideIcon; to?: string }> = {
  SYSTEM: { icon: Info },
  APPLICATION: { icon: FileCheck2, to: '/apply' },
  ROOMMATE: { icon: Users, to: '/roommates' },
  ALLOCATION: { icon: BedDouble, to: '/dashboard' },
  GATE_PASS: { icon: DoorOpen, to: '/dashboard' },
  MAINTENANCE: { icon: Wrench, to: '/dashboard' },
};

const iconButton = 'inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted';

export const NotificationCenter: React.FC = () => {
  const { isStudent } = useAuth();
  const { notices, unreadCount, error, refresh, markRead, markAllRead } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();

  const open = (notice: NoticeItem) => {
    if (!notice.is_read) void markRead(notice.id);
    const { to } = KINDS[notice.type] ?? KINDS.SYSTEM;
    if (!to) return;
    setIsOpen(false);
    navigate(isStudent ? to : '/dashboard');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          void refresh();
        }}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notices, ${unreadCount} unread` : 'Notices'}
        title="Notices"
        className={cn(iconButton, 'relative')}
      >
        <Bell size={21} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-accent-brand px-1 text-[0.8125rem] leading-none font-bold text-accent-ink"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <Dialog isOpen={isOpen} onClose={() => setIsOpen(false)} label="Notices" className="dialog-notices">
        <div className="flex max-h-[inherit] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-border py-2 pr-2 pl-5">
            <h2 className="text-2xl">Notices</h2>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" className="px-3" onClick={() => void markAllRead()}>
                  Mark all as read
                </Button>
              )}
              <button type="button" onClick={() => setIsOpen(false)} aria-label="Close" className={iconButton}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto">
            {error && (
              <div className="p-4">
                <ErrorState title="Notices are not up to date" message={error} onRetry={() => void refresh()} />
              </div>
            )}
            {!notices ? (
              !error && <Skeleton label="Loading your notices" rows={3} rowClassName="h-16" className="grid gap-3 p-5" />
            ) : notices.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No notices yet">
                  {isStudent
                    ? 'Decisions on your application, roommate requests, gate passes and repairs appear here.'
                    : 'New gate pass requests and room problems in your hostels appear here.'}
                </EmptyState>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {notices.map((notice) => (
                  <NoticeRow key={notice.id} notice={notice} onOpen={() => open(notice)} />
                ))}
              </ul>
            )}
          </div>
        </div>
      </Dialog>
    </>
  );
};

const NoticeRow: React.FC<{ notice: NoticeItem; onOpen: () => void }> = ({ notice, onOpen }) => {
  const Icon = (KINDS[notice.type] ?? KINDS.SYSTEM).icon;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors -outline-offset-2! hover:bg-muted"
      >
        <span
          className={cn(
            'inline-flex size-10 shrink-0 items-center justify-center rounded-md',
            notice.is_read ? 'bg-muted text-muted-foreground' : 'bg-campus-accent text-accent-ink',
          )}
        >
          <Icon size={19} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className={cn('leading-snug', notice.is_read ? 'font-medium' : 'font-bold')}>
              {!notice.is_read && <span className="sr-only">Unread: </span>}
              {notice.title}
            </span>
            <time
              dateTime={notice.created_at}
              title={formatDateTime(notice.created_at)}
              className="text-sm whitespace-nowrap text-muted-foreground"
            >
              {formatAgo(notice.created_at)}
            </time>
          </span>
          <span className="mt-0.5 block text-sm break-words whitespace-pre-line text-muted-foreground">
            {notice.message}
          </span>
        </span>
      </button>
    </li>
  );
};
