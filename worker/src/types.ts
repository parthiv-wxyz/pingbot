export interface Env {
  DB: D1Database;
  FRONTEND_ORIGIN: string;
  OWNER_EMAIL?: string;
  DAILY_CHECK_BUDGET?: string;
  SESSION_TTL_DAYS?: string;
}

export type Method = "GET" | "HEAD";
export interface EndpointRow {
  id: string;
  user_id: string;
  name: string;
  url: string;
  method: Method;
  expected_status: number | null;
  interval_minutes: number;
  enabled: number;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface ResultRow {
  id: string;
  endpoint_id: string;
  status_code: number | null;
  response_time_ms: number | null;
  is_up: number;
  error_message: string | null;
  checked_at: string;
}
