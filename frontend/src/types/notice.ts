export type NoticeType = 'SYSTEM' | 'APPLICATION' | 'ROOMMATE' | 'ALLOCATION' | 'GATE_PASS' | 'MAINTENANCE';

export interface NoticeItem {
  id: number;
  type: NoticeType;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
