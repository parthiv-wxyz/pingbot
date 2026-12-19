export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(data, { status, headers });
export const nowIso = () => new Date().toISOString();
export const id = () => crypto.randomUUID();
export function parseJson<T>(request: Request): Promise<T> {
  return request.json() as Promise<T>;
}
export function isEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
export function isStrongPassword(password: string) {
  return (
    password.length >= 8 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password)
  );
}
export function allowedUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      !!u.hostname &&
      !u.username &&
      !u.password &&
      !/\s/.test(value)
    );
  } catch {
    return false;
  }
}
function ipv4(host: string) {
  const p = host.split(".").map(Number);
  return p.length === 4 &&
    p.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ? p
    : null;
}
export function isPrivateHost(hostname: string) {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (
    h === "localhost" ||
    h === "metadata.google.internal" ||
    h === "instance-data.ec2.internal" ||
    h.endsWith(".localhost")
  )
    return true;
  if (h.includes(":")) {
    const compact = h.replace(/^\[|\]$/g, "");
    return (
      compact === "::1" ||
      compact === "::" ||
      compact.startsWith("fc") ||
      compact.startsWith("fd") ||
      compact.startsWith("fe80:")
    );
  }
  const p = ipv4(h);
  if (!p) return false;
  const [a, b] = p;
  return (
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b !== undefined && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a === 0
  );
}
export async function assertSafeTarget(value: string) {
  if (!allowedUrl(value)) throw new Error("URL must use http:// or https://.");
  const u = new URL(value);
  if (isPrivateHost(u.hostname))
    throw new Error("Private and local network targets are not allowed.");
  try {
    const records = await Promise.all(
      ["A", "AAAA"].map(async (type) => {
        const answers = await fetch(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(u.hostname)}&type=${type}`,
          { headers: { accept: "application/dns-json" } },
        );
        return answers.json() as Promise<{ Answer?: Array<{ data?: string }> }>;
      }),
    );
    if (
      records.some((body) =>
        body.Answer?.some((a) => a.data && isPrivateHost(a.data)),
      )
    )
      throw new Error("Private and local network targets are not allowed.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("Private"))
      throw error;
  }
}
export function cors(
  origin: string,
  configured: string,
): Record<string, string> {
  return origin === configured
    ? {
        "Access-Control-Allow-Origin": configured,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      }
    : {};
}
