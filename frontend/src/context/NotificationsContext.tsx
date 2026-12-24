import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notificationsApi } from '../api/notificationsApi';
import type { NoticeItem } from '../types/notice';
import { errorMessage } from '@/lib/format';
import { useAuth } from './AuthContext';

const POLL_MS = 45_000;

interface NotificationsContextType {
  notices: NoticeItem[] | null;
  unreadCount: number;
  error: string;
  /** Goes up when a new notice arrives, so open pages can reload what they show. */
  arrivals: number;
  refresh: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export const NotificationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, refreshUser } = useAuth();
  const userId = user?.id;
  const [notices, setNotices] = useState<NoticeItem[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const [arrivals, setArrivals] = useState(0);
  const newestId = useRef<number | null>(null);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const data = await notificationsApi.getNotices();
      // Someone else may have signed in while this was on its way.
      if (currentUser.current !== userId) return;
      setNotices(data.notifications);
      setUnreadCount(data.unread_count);
      setError('');
      const previous = newestId.current;
      newestId.current = data.notifications[0]?.id ?? 0;
      if (previous === null) return;
      const fresh = data.notifications.filter((n) => n.id > previous);
      if (fresh.length === 0) return;
      setArrivals((n) => n + 1);
      if (fresh.some((n) => n.type === 'ALLOCATION')) void refreshUser();
    } catch (err) {
      if (currentUser.current === userId) setError(errorMessage(err, 'Your notices could not be loaded.'));
    }
  }, [userId, refreshUser]);

  useEffect(() => {
    setNotices(null);
    setUnreadCount(0);
    setError('');
    newestId.current = null;
    if (!userId) return;
    void refresh();
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(refreshIfVisible, POLL_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [userId, refresh]);

  const markRead = useCallback(async (id: number) => {
    setNotices((current) => current && current.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    // A notice that could not be marked simply stays unread at the next refresh.
    await notificationsApi.markRead(id).then((res) => setUnreadCount(res.unread_count), () => undefined);
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await notificationsApi.markAllRead();
      setNotices((current) => current && current.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(errorMessage(err, 'Your notices could not be updated.'));
    }
  }, []);

  const value = useMemo(
    () => ({ notices, unreadCount, error, arrivals, refresh, markRead, markAllRead }),
    [notices, unreadCount, error, arrivals, refresh, markRead, markAllRead],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error('useNotifications must be used within a NotificationsProvider');
  return context;
};
