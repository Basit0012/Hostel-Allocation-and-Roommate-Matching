import { API_BASE, apiClient } from './client';
import type { AuditEntry, ReportSummary } from '../types/report';

export const reportsApi = {
  getSummary: () => apiClient<ReportSummary>('/api/reports/summary/'),

  getAudit: () => apiClient<{ total: number; entries: AuditEntry[] }>('/api/audit/'),

  /** Address of the spreadsheet; the browser downloads it with the session cookie. */
  occupancyCsvUrl: (hostelId?: string) =>
    `${API_BASE}/api/reports/occupancy.csv${hostelId ? `?hostel_id=${encodeURIComponent(hostelId)}` : ''}`,
};
