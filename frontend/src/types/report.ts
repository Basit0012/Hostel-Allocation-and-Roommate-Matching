export interface HostelOccupancy {
  hostel_id: number;
  hostel_name: string;
  hostel_code: string;
  gender_display: string;
  total_beds: number;
  occupied_beds: number;
  vacant_beds: number;
  occupancy_rate_percent: number;
}

export interface ReportSummary {
  generated_at: string;
  cycle_name: string | null;
  occupancy: {
    total_beds: number;
    occupied_beds: number;
    vacant_beds: number;
    /** Reserved or under maintenance. */
    other_beds: number;
    occupancy_rate: number;
  };
  hostels: HostelOccupancy[];
  applications: { status: string; label: string; count: number }[];
  branches: { name: string; count: number }[];
  maintenance: { open: number; late: number; resolved: number };
  gate: { outside: number; late: number };
}

export interface AuditEntry {
  id: number;
  actor: string | null;
  action: string;
  target: string;
  details: Record<string, string | number | null>;
  timestamp: string;
}
