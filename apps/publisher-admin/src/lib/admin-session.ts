import { createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "wacrm_publisher_admin";
const SESSION_SECONDS = 60 * 60 * 8;

function secret(): string | null {
  const dedicated = process.env.PUBLISHER_ADMIN_SESSION_SECRET?.trim() || "";
  if (dedicated.length >= 32) return dedicated;
  // Domain separation prevents the session key from being the sync key.
  // The known legacy default and short or absent secrets must never be used.
  const sync = process.env.PUBLISHER_SYNC_SECRET?.trim() || "";
  if (sync.length < 32 || sync === "wacrm-publisher-sync-v42-default-key") return null;
  return createHmac("sha256", sync).update("publisher-admin-session-key-v1").digest("hex");
}
export function adminAllowed(email: string): boolean {
  return (process.env.PUBLISHER_ADMIN_EMAILS || "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}
export function adminConfigured(): boolean {
  return !!secret() && !!(process.env.PUBLISHER_ADMIN_EMAILS || "").trim();
}
export function issueAdminSession(email: string): string {
  const key = secret();
  if (!key || !adminAllowed(email)) throw new Error("Admin authentication not configured");
  const payload = Buffer.from(JSON.stringify({ email: email.trim().toLowerCase(), exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS })).toString("base64url");
  const sig = createHmac("sha256", key).update(`publisher-admin-v1.${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}
export function verifyAdminSession(token: string | null | undefined): boolean {
  const key = secret();
  if (!key || !token || token.length > 2048) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expected = createHmac("sha256", key).update(`publisher-admin-v1.${parts[0]}`).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(parts[1], "base64url"); } catch { return false; }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return typeof data.email === "string" && typeof data.exp === "number" && data.exp > Math.floor(Date.now() / 1000) && adminAllowed(data.email);
  } catch { return false; }
}
export function hasAdminSession(request: Request): boolean {
  const cookies = request.headers.get("cookie") || "";
  const token = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  return verifyAdminSession(token);
}
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
export function adminCookie(token: string, maxAge = SESSION_SECONDS): string {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
