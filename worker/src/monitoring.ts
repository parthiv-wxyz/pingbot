import type { EndpointRow, Env } from "./types";
import { id, nowIso } from "./utils";

const timeout = 10000;
export async function checkEndpoint(endpoint: EndpointRow) {
  const started = Date.now();
  let status: number | null = null;
  let error: string | null = null;
  let up = false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const response = await fetch(endpoint.url, {
      method: endpoint.method,
      redirect: "manual",
      signal: controller.signal,
      headers: { "User-Agent": "Pingbot-Monitor/1.0" },
    });
    clearTimeout(timer);
    status = response.status;
    up = endpoint.expected_status
      ? status === endpoint.expected_status
      : status >= 200 && status < 400;
    if (!up)
      error = endpoint.expected_status
        ? `Expected HTTP ${endpoint.expected_status}, received ${status}.`
        : `Received HTTP ${status}.`;
  } catch (e) {
    error =
      e instanceof Error && e.name === "AbortError"
        ? "Request timed out."
        : "Request failed.";
  }
  return {
    id: id(),
    endpoint_id: endpoint.id,
    status_code: status,
    response_time_ms: Date.now() - started,
    is_up: up ? 1 : 0,
    error_message: error,
    checked_at: nowIso(),
  };
}
export async function runDueChecks(env: Env, userId?: string) {
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const budget = Math.max(1, Number(env.DAILY_CHECK_BUDGET ?? 10000));
  const usage = await env.DB.prepare("SELECT checks FROM monitor_usage WHERE usage_day=?")
    .bind(day)
    .first<{ checks: number }>();
  const remaining = budget - (usage?.checks ?? 0);
  if (remaining <= 0) return { checked: 0, success: 0, failed: 0, budget_exhausted: true };
  const limit = Math.min(40, remaining);
  const query = userId
    ? "SELECT * FROM endpoints WHERE user_id=? AND enabled=1 AND (last_checked_at IS NULL OR (julianday(?) - julianday(last_checked_at))*1440 >= interval_minutes) LIMIT ?"
    : "SELECT * FROM endpoints WHERE enabled=1 AND (last_checked_at IS NULL OR (julianday(?) - julianday(last_checked_at))*1440 >= interval_minutes) LIMIT ?";
  const bindings = userId
    ? [userId, new Date(now).toISOString(), limit]
    : [new Date(now).toISOString(), limit];
  const { results } = await env.DB.prepare(query)
    .bind(...bindings)
    .all<EndpointRow>();
  let success = 0;
  let failed = 0;
  for (let i = 0; i < results.length; i += 10) {
    const batch = results.slice(i, i + 10);
    const checked = await Promise.all(batch.map(checkEndpoint));
    for (const result of checked) {
      if (result.is_up) success++;
      else failed++;
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO ping_results (id,endpoint_id,status_code,response_time_ms,is_up,error_message,checked_at) VALUES (?,?,?,?,?,?,?)",
        ).bind(
          result.id,
          result.endpoint_id,
          result.status_code,
          result.response_time_ms,
          result.is_up,
          result.error_message,
          result.checked_at,
        ),
        env.DB.prepare(
          "UPDATE endpoints SET last_checked_at=?, updated_at=? WHERE id=?",
        ).bind(result.checked_at, result.checked_at, result.endpoint_id),
      ]);
    }
  }
  await env.DB.prepare("INSERT INTO monitor_usage(usage_day,checks) VALUES(?,?) ON CONFLICT(usage_day) DO UPDATE SET checks=checks+excluded.checks")
    .bind(day, results.length)
    .run();
  return { checked: results.length, success, failed, budget_exhausted: results.length >= remaining };
}
