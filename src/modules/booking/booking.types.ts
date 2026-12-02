export type BookingStatus = "confirmed" | "cancelled";

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  updated_at: Date;
}

export interface BookingEventSummary {
  id: number;
  title: string;
  date: Date;
  location: string;
}

export interface BookingWithEvent {
  id: number;
  event: BookingEventSummary;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
}

export interface CreateBookingInput {
  event_id: number;
  tickets_booked: number;
}
