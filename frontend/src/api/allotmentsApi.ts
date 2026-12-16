import { apiClient } from './client';
import type { AllotmentQueue, StayDates } from '../types/allotment';

export const allotmentsApi = {
  getQueue: () => apiClient<AllotmentQueue>('/api/allotments/'),

  assign: (applicationId: number, dates: StayDates) =>
    apiClient<{ allotted: unknown[]; message: string }>(`/api/allotments/${applicationId}/assign/`, {
      method: 'POST',
      body: JSON.stringify(dates),
    }),
};
