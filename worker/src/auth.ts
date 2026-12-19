import type { Env } from "./types";
import { id, json, nowIso } from "./utils";

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (value: string) =>
  new Uint8Array(value.match(/.{2}/g)?.map((x) => parseInt(x, 16)) ?? []);
async function derive(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const safeSalt = new ArrayBuffer(salt.byteLength);
  new Uint8Array(safeSalt).set(salt);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: safeSalt, iterations: 120000, hash: "SHA-256" },
      key,
      256,
    ),
  );
}
export async function hashPassword(
  password: string,
  salt = toHex(crypto.getRandomValues(new Uint8Array(16))),
) {
  return `v1:${salt}:${toHex(await derive(password, fromHex(salt)))}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [, salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = toHex(await derive(password, fromHex(salt)));
  return actual.length === expected.length && actual === expected;
}
export async function sessionUser(request: Request, env: Env) {
  const cookie = request.headers
    .get("Cookie")
    ?.match(/(?:^|; )pingbot_session=([^;]+)/)?.[1];
  if (!cookie) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?",
  )
    .bind(cookie, nowIso())
    .first<{ id: string; email: string }>();
  return row ?? null;
}
export function setSessionCookie(sessionId: string, expires: Date) {
  return `pingbot_session=${sessionId}; Max-Age=${Math.floor((expires.getTime() - Date.now()) / 1000)}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
export async function requireUser(request: Request, env: Env) {
  const user = await sessionUser(request, env);
  if (!user)
    return {
      response: json({ error: "Authentication required." }, 401),
      user: null,
    };
  return { response: null, user };
}
export { id };
