export interface WaitingApplication {
  id: number;
  student_id: string;
  student_name: string;
  status: string;
  status_display: string;
  submitted_at: string;
  choices: { priority: number; hostel_code: string; room_number: string | null }[];
  /** Set when the student is in a roommate group whose members are allotted together. */
  group: { hostel_code: string; room_number: string; members: string[] } | null;
}

export interface StayDates {
  start_date: string;
  end_date: string;
}

export interface AllotmentQueue {
  can_assign: boolean;
  /** All waiting applications; `applications` holds the oldest ones. */
  total: number;
  applications: WaitingApplication[];
  default_dates: StayDates | null;
}
