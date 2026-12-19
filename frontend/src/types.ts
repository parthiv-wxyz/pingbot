export interface User {
  id: string;
  email: string;
  is_owner?: boolean;
}
export interface Endpoint {
  id: string;
  name: string;
  url: string;
  method: "GET" | "HEAD";
  expected_status: number | null;
  interval_minutes: number;
  enabled: number;
  last_checked_at: string | null;
  uptime_percentage?: number | null;
  last_status_code?: number | null;
  last_response_time_ms?: number | null;
  last_is_up?: number | null;
}
export interface Summary {
  total: number;
  healthy: number;
  down: number;
  paused: number;
  uptime_percentage: number;
}
export interface Result {
  id: string;
  status_code: number | null;
  response_time_ms: number | null;
  is_up: number;
  error_message: string | null;
  checked_at: string;
}
