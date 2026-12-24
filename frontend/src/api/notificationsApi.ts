import { apiClient } from './client';
import type { NoticeItem } from '../types/notice';

export const notificationsApi = {
  getNotices: () => apiClient<{ unread_count: number; notifications: NoticeItem[] }>('/api/notifications/'),

  markRead: (id: number) => apiClient<{ unread_count: number }>(`/api/notifications/${id}/read/`, { method: 'POST' }),

  markAllRead: () => apiClient<{ unread_count: number }>('/api/notifications/read-all/', { method: 'POST' }),
};
