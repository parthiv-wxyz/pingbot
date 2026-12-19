import type { EndpointRow, Env, Method } from "./types";
import {
  hashPassword,
  requireUser,
  sessionUser,
  setSessionCookie,
  verifyPassword,
} from "./auth";
import {
  assertSafeTarget,
  cors,
  id,
  isEmail,
  isStrongPassword,
  json,
  nowIso,
  parseJson,
} from "./utils";
import { runDueChecks } from "./monitoring";

const intervals = [1, 5, 15, 60];
const maxEndpoints = 10;
const maxCustomIntervalMinutes = 1440;
const headers = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};
function response(
  data: unknown,
  status: number,
  env: Env,
  request: Request,
  extra: HeadersInit = {},
) {
  const common: Record<string, string> = {
    ...headers,
    ...cors(request.headers.get("Origin") ?? "", env.FRONTEND_ORIGIN),
  };
  const result = new Headers(common);
  new Headers(extra).forEach((value, key) => result.set(key, value));
  return json(data, status, result);
}
async function limited(
  env: Env,
  bucket: string,
  limit: number,
  windowMs = 15 * 60_000,
) {
  const current = Date.now();
  const row = await env.DB.prepare(
    "SELECT count,window_started_at FROM rate_limits WHERE bucket=?",
  )
    .bind(bucket)
    .first<{ count: number; window_started_at: number }>();
  if (!row || current - row.window_started_at >= windowMs) {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO rate_limits(bucket,count,window_started_at) VALUES(?,?,?)",
    )
      .bind(bucket, 1, current)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare("UPDATE rate_limits SET count=count+1 WHERE bucket=?")
    .bind(bucket)
    .run();
  return true;
}
function bodyError(message: string) {
  return { error: message };
}
function isOwner(env: Env, email: string) {
  return Boolean(
    env.OWNER_EMAIL &&
      env.OWNER_EMAIL.trim().toLowerCase() === email.toLowerCase(),
  );
}
async function endpointFor(env: Env, userId: string, endpointId: string) {
  return env.DB.prepare("SELECT * FROM endpoints WHERE id=? AND user_id=?")
    .bind(endpointId, userId)
    .first<EndpointRow>();
}
async function endpointInput(request: Request, existing?: EndpointRow, owner = false) {
  const input = await parseJson<{
    name?: string;
    url?: string;
    method?: Method;
    expected_status?: number | null;
    interval_minutes?: number;
    enabled?: boolean;
  }>(request);
  const name = input.name?.trim() ?? existing?.name;
  const url = input.url?.trim() ?? existing?.url;
  const method = input.method ?? existing?.method ?? "GET";
  const interval = input.interval_minutes ?? existing?.interval_minutes ?? 15;
  if (!name || name.length > 100)
    throw new Error("Name is required and must be at most 100 characters.");
  if (
    !url ||
    !["GET", "HEAD"].includes(method) ||
    !(owner
      ? Number.isInteger(interval) && interval >= 1 && interval <= maxCustomIntervalMinutes
      : intervals.includes(interval))
  )
    throw new Error("URL, method, and interval are invalid.");
  await assertSafeTarget(url);
  const expected =
    input.expected_status === null
      ? null
      : (input.expected_status ?? existing?.expected_status ?? null);
  if (
    expected !== null &&
    (!Number.isInteger(expected) || expected < 100 || expected > 599)
  )
    throw new Error("Expected status must be between 100 and 599.");
  const enabled =
    input.enabled === undefined
      ? existing
        ? existing.enabled === 1
        : true
      : input.enabled;
  return { name, url, method, interval, expected, enabled };
}
function route(path: string, pattern: RegExp) {
  const m = path.match(pattern);
  return m?.[1];
}

async function api(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (method === "OPTIONS") {
    const common: Record<string, string> = {
      ...cors(request.headers.get("Origin") ?? "", env.FRONTEND_ORIGIN),
      ...headers,
    };
    return new Response(null, { status: 204, headers: new Headers(common) });
  }
  try {
    if (path === "/api/auth/register" && method === "POST") {
      if (
        !(await limited(
          env,
          `register:${request.headers.get("CF-Connecting-IP") ?? "unknown"}`,
          5,
        ))
      )
        return response(bodyError("Too many attempts."), 429, env, request);
      const input = await parseJson<{ email?: string; password?: string }>(
        request,
      );
      const email = input.email?.trim().toLowerCase() ?? "";
      if (
        !isEmail(email) ||
        !input.password ||
        !isStrongPassword(input.password)
      )
        return response(
          bodyError(
            "Use a valid email and a password of at least 8 characters with upper, lower, and numeric characters.",
          ),
          400,
          env,
          request,
        );
      if (
        await env.DB.prepare("SELECT id FROM users WHERE email=?")
          .bind(email)
          .first()
      )
        return response(
          bodyError("Unable to create account with those details."),
          409,
          env,
          request,
        );
      const userId = id();
      await env.DB.prepare(
        "INSERT INTO users(id,email,password_hash) VALUES(?,?,?)",
      )
        .bind(userId, email, await hashPassword(input.password))
        .run();
      return response({ user: { id: userId, email } }, 201, env, request);
    }
    if (path === "/api/auth/login" && method === "POST") {
      if (
        !(await limited(
          env,
          `login:${request.headers.get("CF-Connecting-IP") ?? "unknown"}`,
          10,
        ))
      )
        return response(bodyError("Too many attempts."), 429, env, request);
      const input = await parseJson<{ email?: string; password?: string }>(
        request,
      );
      const user = await env.DB.prepare("SELECT * FROM users WHERE email=?")
        .bind(input.email?.trim().toLowerCase() ?? "")
        .first<{ id: string; email: string; password_hash: string }>();
      if (
        !user ||
        !input.password ||
        !(await verifyPassword(input.password, user.password_hash))
      )
        return response(
          bodyError("Invalid email or password."),
          401,
          env,
          request,
        );
      const sessionId = id();
      const expires = new Date(
        Date.now() + Number(env.SESSION_TTL_DAYS ?? 30) * 86400000,
      );
      await env.DB.prepare(
        "INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)",
      )
        .bind(sessionId, user.id, expires.toISOString())
        .run();
      return response(
        { user: { id: user.id, email: user.email, is_owner: isOwner(env, user.email) } },
        200,
        env,
        request,
        { "Set-Cookie": setSessionCookie(sessionId, expires) },
      );
    }
    if (path === "/api/auth/logout" && method === "POST") {
      const cookie = request.headers
        .get("Cookie")
        ?.match(/(?:^|; )pingbot_session=([^;]+)/)?.[1];
      if (cookie)
        await env.DB.prepare("DELETE FROM sessions WHERE id=?")
          .bind(cookie)
          .run();
      return response({ ok: true }, 200, env, request, {
        "Set-Cookie":
          "pingbot_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax",
      });
    }
    if (path === "/api/auth/me" && method === "GET") {
      const user = await sessionUser(request, env);
      return user
        ? response({ user: { ...user, is_owner: isOwner(env, user.email) } }, 200, env, request)
        : response(bodyError("Authentication required."), 401, env, request);
    }
    const auth = await requireUser(request, env);
    if (auth.response)
      return response(bodyError("Authentication required."), 401, env, request);
    const user = auth.user!;
    if (path === "/api/dashboard/summary" && method === "GET") {
      const summary = await env.DB.prepare(
        "SELECT COUNT(*) total, SUM(CASE WHEN enabled=1 THEN 1 ELSE 0 END) active, SUM(CASE WHEN enabled=0 THEN 1 ELSE 0 END) paused, SUM(CASE WHEN enabled=1 AND id IN (SELECT endpoint_id FROM ping_results WHERE checked_at=(SELECT MAX(r2.checked_at) FROM ping_results r2 WHERE r2.endpoint_id=ping_results.endpoint_id) AND is_up=1) THEN 1 ELSE 0 END) healthy FROM endpoints WHERE user_id=?",
      )
        .bind(user.id)
        .first<{
          total: number;
          active: number;
          paused: number;
          healthy: number;
        }>();
      const uptime = await env.DB.prepare(
        "SELECT AVG(is_up)*100 value FROM ping_results r JOIN endpoints e ON e.id=r.endpoint_id WHERE e.user_id=? AND r.checked_at>=datetime('now','-30 days')",
      )
        .bind(user.id)
        .first<{ value: number | null }>();
      return response(
        {
          total: summary?.total ?? 0,
          healthy: summary?.healthy ?? 0,
          down: Math.max(0, (summary?.active ?? 0) - (summary?.healthy ?? 0)),
          paused: summary?.paused ?? 0,
          uptime_percentage: uptime?.value ?? 0,
        },
        200,
        env,
        request,
      );
    }
    if (path === "/api/endpoints" && method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT e.*, (SELECT AVG(is_up)*100 FROM ping_results r WHERE r.endpoint_id=e.id AND r.checked_at>=datetime('now','-30 days')) uptime_percentage, (SELECT status_code FROM ping_results r WHERE r.endpoint_id=e.id ORDER BY checked_at DESC LIMIT 1) last_status_code, (SELECT response_time_ms FROM ping_results r WHERE r.endpoint_id=e.id ORDER BY checked_at DESC LIMIT 1) last_response_time_ms, (SELECT is_up FROM ping_results r WHERE r.endpoint_id=e.id ORDER BY checked_at DESC LIMIT 1) last_is_up FROM endpoints e WHERE user_id=? ORDER BY created_at DESC",
      )
        .bind(user.id)
        .all();
      return response({ endpoints: results }, 200, env, request);
    }
    if (path === "/api/endpoints" && method === "POST") {
      const owner = isOwner(env, user.email);
      if (!owner && !(await limited(env, `create:${user.id}`, 20, 3600000)))
        return response(
          bodyError("Too many endpoint creation attempts."),
          429,
          env,
          request,
        );
      const count = await env.DB.prepare(
        "SELECT COUNT(*) count FROM endpoints WHERE user_id=?",
      )
        .bind(user.id)
        .first<{ count: number }>();
      if (!owner && (count?.count ?? 0) >= maxEndpoints)
        return response(
          bodyError("Free-tier limit reached: 10 endpoints per user."),
          409,
          env,
          request,
        );
      const input = await endpointInput(request, undefined, owner);
      const endpointId = id();
      const now = nowIso();
      await env.DB.prepare(
        "INSERT INTO endpoints(id,user_id,name,url,method,expected_status,interval_minutes,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      )
        .bind(
          endpointId,
          user.id,
          input.name,
          input.url,
          input.method,
          input.expected,
          input.interval,
          input.enabled ? 1 : 0,
          now,
          now,
        )
        .run();
      return response(
        { endpoint: await endpointFor(env, user.id, endpointId) },
        201,
        env,
        request,
      );
    }
    const endpointId = route(path, /^\/api\/endpoints\/([^/]+)(?:\/|$)/);
    if (endpointId) {
      const endpoint = await endpointFor(env, user.id, endpointId);
      if (!endpoint)
        return response(bodyError("Endpoint not found."), 404, env, request);
      if (
        (path.endsWith("/pause") && method === "POST") ||
        (path.endsWith("/resume") && method === "POST")
      ) {
        const enabled = path.endsWith("/resume") ? 1 : 0;
        await env.DB.prepare(
          "UPDATE endpoints SET enabled=?,updated_at=? WHERE id=? AND user_id=?",
        )
          .bind(enabled, nowIso(), endpointId, user.id)
          .run();
        return response(
          { endpoint: await endpointFor(env, user.id, endpointId) },
          200,
          env,
          request,
        );
      }
      if (path.endsWith("/results") && method === "GET") {
        const limit = Math.min(
          Number(url.searchParams.get("limit") ?? 50),
          100,
        );
        const { results } = await env.DB.prepare(
          "SELECT * FROM ping_results WHERE endpoint_id=? ORDER BY checked_at DESC LIMIT ?",
        )
          .bind(endpointId, limit)
          .all();
        return response({ results }, 200, env, request);
      }
      if (path === `/api/endpoints/${endpointId}` && method === "GET")
        return response({ endpoint }, 200, env, request);
      if (path === `/api/endpoints/${endpointId}` && method === "PUT") {
        const input = await endpointInput(request, endpoint, isOwner(env, user.email));
        await env.DB.prepare(
          "UPDATE endpoints SET name=?,url=?,method=?,expected_status=?,interval_minutes=?,enabled=?,updated_at=? WHERE id=? AND user_id=?",
        )
          .bind(
            input.name,
            input.url,
            input.method,
            input.expected,
            input.interval,
            input.enabled ? 1 : 0,
            nowIso(),
            endpointId,
            user.id,
          )
          .run();
        return response(
          { endpoint: await endpointFor(env, user.id, endpointId) },
          200,
          env,
          request,
        );
      }
      if (path === `/api/endpoints/${endpointId}` && method === "DELETE") {
        await env.DB.prepare("DELETE FROM endpoints WHERE id=? AND user_id=?")
          .bind(endpointId, user.id)
          .run();
        return response({ ok: true }, 200, env, request);
      }
    }
    if (path === "/api/monitor/run" && method === "POST") {
      if (!isOwner(env, user.email) && !(await limited(env, `manual:${user.id}`, 3, 3600000)))
        return response(
          bodyError("Manual monitoring limit reached."),
          429,
          env,
          request,
        );
      const result = await runDueChecks(env, user.id);
      return response(result, 200, env, request);
    }
    return response(bodyError("Not found."), 404, env, request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      message.includes("URL") ||
      message.includes("Private") ||
      message.includes("Name") ||
      message.includes("status")
    )
      return response(bodyError(message), 400, env, request);
    console.error(error);
    return response(bodyError("Internal server error."), 500, env, request);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    return api(request, env);
  },
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDueChecks(env));
  },
};
export { api };
