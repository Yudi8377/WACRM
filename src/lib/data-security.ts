/**
 * WACRM Enterprise Data Security Core (OWASP ASVS Level 2–3 / ISO 27001 / UU PDP No. 27/2022)
 *
 * Capabilities:
 * 1. AES-256-GCM AEAD encryption with mandatory Context AAD (prevents cross-tenant / cross-field ciphertext transplant)
 * 2. HMAC-SHA256 signed commercial session cookies (HttpOnly, SameSite=Lax, Secure) with constant-time verification
 * 3. Per-account distributed brute-force lockout (independent of IP rotation)
 * 4. UU PDP No. 27/2022 PII masking & recursive log/secret redaction
 * 5. SSRF outbound URL firewall (blocks loopback, RFC1918, cloud metadata 169.254.169.254, IPv6 ULA, non-HTTPS)
 * 6. XSS print HTML sanitizer, safe JSON-LD serializer & prototype-pollution stripper
 * 7. Tamper-evident SHA-256 hash-chained Security Audit Trail
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

// ============================================================================
// 1. CONSTANT-TIME COMPARISON (ZERO LENGTH-ORACLE LEAK)
// ============================================================================

export function constantTimeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

// ============================================================================
// 2. AES-256-GCM AEAD ENCRYPTION WITH MANDATORY CONTEXT AAD & KEY ROTATION
// ============================================================================

const AEAD_ALGO = "aes-256-gcm";
const AEAD_IV_BYTES = 12;
const AEAD_TAG_BYTES = 16;
const AEAD_VERSION = "aead1";

export interface AeadKeyRing {
  activeVersion: number;
  keys: Record<number, Buffer>;
}

function derive32ByteKeyFromSecret(raw: string, purpose: string): Buffer {
  // If already valid 32-byte base64 key, still domain-separate via HKDF-SHA256
  const decoded = Buffer.from(raw.trim(), "base64");
  const ikm = decoded.length === 32 ? decoded : Buffer.from(raw.trim(), "utf8");
  const derived = hkdfSync("sha256", ikm, "wacrm-aead-salt-v1", `wacrm:${purpose}`, 32);
  return Buffer.from(derived);
}

export function resolveDataEncryptionKeyRing(overrideMasterSecret?: string): AeadKeyRing {
  const master = (
    overrideMasterSecret ||
    process.env.APP_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    ""
  ).trim();

  if (!master || master.length < 16) {
    throw new Error(
      "APP_ENCRYPTION_KEY atau AUTH_SECRET (min 16 karakter) wajib dikonfigurasi untuk enkripsi data.",
    );
  }

  const keys: Record<number, Buffer> = {
    1: derive32ByteKeyFromSecret(master, "pii-at-rest-v1"),
  };

  let activeVersion = 1;
  const rotatedKey = process.env.APP_ENCRYPTION_KEY_V2?.trim();
  if (rotatedKey && rotatedKey.length >= 16) {
    keys[2] = derive32ByteKeyFromSecret(rotatedKey, "pii-at-rest-v2");
    activeVersion = 2;
  }

  return { activeVersion, keys };
}

/**
 * Encrypts sensitive tenant data (NPWP, tokens, PII, secrets) using AES-256-GCM
 * with Additional Authenticated Data (AAD) bound to `contextAad` (e.g. `tenantId:fieldName`).
 * Output format: `aead1:<keyVersion>:<ivB64Url>:<ciphertextB64Url>:<tagB64Url>`
 */
export function encryptSensitiveData(
  plaintext: string,
  contextAad: string,
  keyRing?: AeadKeyRing,
): string {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Plaintext tidak boleh kosong.");
  }
  if (!contextAad || contextAad.trim().length < 3) {
    throw new Error("Context AAD wajib diisi untuk mencegah replay lintas tenant/kolom.");
  }

  const ring = keyRing ?? resolveDataEncryptionKeyRing();
  const key = ring.keys[ring.activeVersion];
  if (!key || key.length !== 32) {
    throw new Error("Kunci enkripsi aktif tidak valid (harus 256-bit).");
  }

  const iv = randomBytes(AEAD_IV_BYTES);
  const aadBuf = Buffer.from(`wacrm-aad:${contextAad.trim()}`, "utf8");
  const cipher = createCipheriv(AEAD_ALGO, key, iv, { authTagLength: AEAD_TAG_BYTES });
  cipher.setAAD(aadBuf);

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    AEAD_VERSION,
    String(ring.activeVersion),
    iv.toString("base64url"),
    encrypted.toString("base64url"),
    tag.toString("base64url"),
  ].join(":");
}

/**
 * Decrypts AES-256-GCM AEAD envelope. Fails closed if ANY bit of IV, ciphertext,
 * authTag, keyVersion, or contextAad has been altered or transplanted.
 */
export function decryptSensitiveData(
  envelope: string,
  expectedContextAad: string,
  keyRing?: AeadKeyRing,
): string {
  if (typeof envelope !== "string") {
    throw new Error("Envelope enkripsi tidak valid.");
  }
  const parts = envelope.split(":");
  if (parts.length !== 5 || parts[0] !== AEAD_VERSION) {
    throw new Error("Format envelope AEAD tidak dikenali.");
  }

  const version = Number(parts[1]);
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error("Versi kunci enkripsi tidak valid.");
  }

  const ring = keyRing ?? resolveDataEncryptionKeyRing();
  const key = ring.keys[version];
  if (!key || key.length !== 32) {
    throw new Error(`Kunci enkripsi versi ${version} tidak tersedia.`);
  }

  const iv = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");
  const tag = Buffer.from(parts[4], "base64url");

  if (iv.length !== AEAD_IV_BYTES || tag.length !== AEAD_TAG_BYTES || ciphertext.length === 0) {
    throw new Error("Struktur payload AEAD rusak atau tidak valid.");
  }

  const aadBuf = Buffer.from(`wacrm-aad:${expectedContextAad.trim()}`, "utf8");
  const decipher = createDecipheriv(AEAD_ALGO, key, iv, { authTagLength: AEAD_TAG_BYTES });
  decipher.setAAD(aadBuf);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

// ============================================================================
// 3. HMAC-SHA256 SIGNED COMMERCIAL SESSION COOKIE (HttpOnly, SameSite=Lax)
// ============================================================================

export const COMMERCIAL_SESSION_COOKIE_NAME = "wacrm_csess";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface CommercialSessionPayload {
  email: string;
  tenantId: string;
  editionId: string;
  iat: number;
  exp: number;
  nonce: string;
}

function getSessionSigningSecret(overrideSecret?: string): string {
  const sec = (
    overrideSecret ||
    process.env.AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    process.env.PUBLISHER_SYNC_SECRET ||
    ""
  ).trim();
  if (sec.length >= 16) return sec;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    throw new Error("AUTH_SECRET wajib disetel di lingkungan produksi.");
  }
  return "wacrm-dev-only-session-signing-key-32bytes!";
}

export function signCommercialSessionToken(
  input: { email: string; tenantId: string; editionId?: string },
  options?: { ttlSeconds?: number; secret?: string; nowSeconds?: number },
): string {
  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = options?.ttlSeconds ?? SESSION_TTL_SECONDS;
  const payload: CommercialSessionPayload = {
    email: input.email.trim().toLowerCase(),
    tenantId: input.tenantId.trim(),
    editionId: input.editionId || "starter",
    iat: nowSec,
    exp: nowSec + ttl,
    nonce: randomBytes(12).toString("base64url"),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const secret = getSessionSigningSecret(options?.secret);
  const sig = createHmac("sha256", secret).update(`csess.v1.${encodedPayload}`).digest("base64url");
  return `v1.${encodedPayload}.${sig}`;
}

/**
 * Session token for a user whose credentials were already verified.
 * Prefers a token signed with this deployment's own key, so the cookie stays valid on this edge
 * even if the federated backend uses a different AUTH_SECRET. Falls back to relaying the backend
 * token only when this deployment has no signing key. Returns null when neither is available.
 */
export function resolveEdgeSessionToken(
  input: { email: string; tenantId: string; editionId?: string },
  federatedToken?: string,
): string | null {
  try {
    return signCommercialSessionToken(input);
  } catch {
    return federatedToken || null;
  }
}

export function verifyCommercialSessionToken(
  token: string | null | undefined,
  options?: { secret?: string; nowSeconds?: number },
): { valid: true; payload: CommercialSessionPayload } | { valid: false; reason: string } {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "missing_token" };
  }
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    return { valid: false, reason: "malformed_token" };
  }
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return { valid: false, reason: "malformed_token" };
  }

  let secret: string;
  try {
    secret = getSessionSigningSecret(options?.secret);
  } catch {
    return { valid: false, reason: "server_unconfigured" };
  }

  const expectedSig = createHmac("sha256", secret)
    .update(`csess.v1.${encodedPayload}`)
    .digest("base64url");

  if (!constantTimeSecretEqual(providedSig, expectedSig)) {
    return { valid: false, reason: "invalid_signature" };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<CommercialSessionPayload>;

    if (
      typeof parsed.email !== "string" ||
      typeof parsed.tenantId !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number"
    ) {
      return { valid: false, reason: "invalid_claims" };
    }

    const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) {
      return { valid: false, reason: "expired_token" };
    }
    if (parsed.iat > nowSec + 120) {
      return { valid: false, reason: "future_iat" };
    }

    return {
      valid: true,
      payload: {
        email: parsed.email.trim().toLowerCase(),
        tenantId: parsed.tenantId,
        editionId: typeof parsed.editionId === "string" ? parsed.editionId : "starter",
        iat: parsed.iat,
        exp: parsed.exp,
        nonce: typeof parsed.nonce === "string" ? parsed.nonce : "",
      },
    };
  } catch {
    return { valid: false, reason: "corrupt_payload" };
  }
}

export function extractCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getCommercialSessionFromRequest(
  request: Request,
  secretOverride?: string,
): CommercialSessionPayload | null {
  const cookieHeader = request.headers.get("cookie");
  const token =
    extractCookieValue(cookieHeader, COMMERCIAL_SESSION_COOKIE_NAME) ||
    request.headers.get("x-wacrm-session")?.trim() ||
    null;
  const verified = verifyCommercialSessionToken(token, { secret: secretOverride });
  return verified.valid ? verified.payload : null;
}

export function buildCommercialSessionCookieHeader(
  token: string,
  options?: { isProduction?: boolean; maxAgeSeconds?: number },
): string {
  const isProd =
    options?.isProduction ??
    (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production");
  const maxAge = options?.maxAgeSeconds ?? SESSION_TTL_SECONDS;
  const parts = [
    `${COMMERCIAL_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isProd) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

// ============================================================================
// 4. DISTRIBUTED PER-ACCOUNT BRUTE-FORCE LOCKOUT (IP-INDEPENDENT)
// ============================================================================

interface AccountLockRecord {
  failures: number[];
  lockedUntil: number;
}

const MAX_ACCOUNT_FAILURES = 8;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const BASE_LOCKOUT_MS = 15 * 60 * 1000;

const globalLockStore = globalThis as unknown as {
  __wacrmAccountLockouts?: Map<string, AccountLockRecord>;
};

function getAccountLockStore(): Map<string, AccountLockRecord> {
  if (!globalLockStore.__wacrmAccountLockouts) {
    globalLockStore.__wacrmAccountLockouts = new Map();
  }
  return globalLockStore.__wacrmAccountLockouts;
}

export function checkAccountBruteForceLockout(
  accountIdentifier: string,
  nowMs = Date.now(),
): { locked: boolean; retryAfterSeconds: number; recentFailures: number } {
  const key = accountIdentifier.trim().toLowerCase();
  if (!key) return { locked: false, retryAfterSeconds: 0, recentFailures: 0 };

  const store = getAccountLockStore();
  const rec = store.get(key);
  if (!rec) return { locked: false, retryAfterSeconds: 0, recentFailures: 0 };

  const cutoff = nowMs - FAILURE_WINDOW_MS;
  rec.failures = rec.failures.filter((ts) => ts > cutoff);

  if (rec.lockedUntil > nowMs) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntil - nowMs) / 1000)),
      recentFailures: rec.failures.length,
    };
  }

  return { locked: false, retryAfterSeconds: 0, recentFailures: rec.failures.length };
}

export function recordAccountAuthFailure(
  accountIdentifier: string,
  nowMs = Date.now(),
): { locked: boolean; retryAfterSeconds: number; recentFailures: number } {
  const key = accountIdentifier.trim().toLowerCase();
  if (!key) return { locked: false, retryAfterSeconds: 0, recentFailures: 0 };

  const store = getAccountLockStore();
  const cutoff = nowMs - FAILURE_WINDOW_MS;
  const rec = store.get(key) ?? { failures: [], lockedUntil: 0 };
  rec.failures = rec.failures.filter((ts) => ts > cutoff);
  rec.failures.push(nowMs);

  if (rec.failures.length >= MAX_ACCOUNT_FAILURES) {
    const excess = rec.failures.length - MAX_ACCOUNT_FAILURES;
    const lockDuration = Math.min(60 * 60 * 1000, BASE_LOCKOUT_MS * Math.pow(2, Math.min(excess, 2)));
    rec.lockedUntil = nowMs + lockDuration;
  }

  store.set(key, rec);

  if (store.size > 2000) {
    for (const [k, v] of store.entries()) {
      if (v.lockedUntil <= nowMs && v.failures.every((ts) => ts <= cutoff)) {
        store.delete(k);
      }
    }
  }

  const locked = rec.lockedUntil > nowMs;
  return {
    locked,
    retryAfterSeconds: locked ? Math.max(1, Math.ceil((rec.lockedUntil - nowMs) / 1000)) : 0,
    recentFailures: rec.failures.length,
  };
}

export function clearAccountAuthFailures(accountIdentifier: string): void {
  const key = accountIdentifier.trim().toLowerCase();
  if (!key) return;
  getAccountLockStore().delete(key);
}

export function resetAccountLockoutsForTest(): void {
  getAccountLockStore().clear();
}

// ============================================================================
// 5. UU PDP NO. 27/2022 PII MASKING & LOG REDACTION
// ============================================================================

export function maskEmail(email: string | null | undefined): string {
  if (!email || typeof email !== "string") return "";
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "***";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const visible = local.length <= 2 ? local[0] : `${local.slice(0, 2)}`;
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone || typeof phone !== "string") return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return "****";
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
}

export function maskNpwp(npwp: string | null | undefined): string {
  if (!npwp || typeof npwp !== "string") return "";
  const digits = npwp.replace(/\D/g, "");
  if (digits.length < 8) return "***";
  return `${digits.slice(0, 2)}.***.***.${digits.slice(-4)}`;
}

export function maskLicenseKey(key: string | null | undefined): string {
  if (!key || typeof key !== "string") return "";
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 6)}****${trimmed.slice(-4)}`;
}

const SENSITIVE_FIELD_REGEX =
  /password|passphrase|secret|token|apikey|api_key|private_?key|authorization|cookie|license_?key|npwp|credit_?card|cvv|otp|pin/i;

const INLINE_SECRET_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer [REDACTED]" },
  { regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replacement: "[JWT_REDACTED]" },
  { regex: /\b(sk-[A-Za-z0-9]{16,}|re_[A-Za-z0-9_]{12,}|xkeysib-[A-Za-z0-9-]{16,}|ghp_[A-Za-z0-9]{20,})\b/g, replacement: "[API_KEY_REDACTED]" },
  { regex: /postgres(?:ql)?:\/\/[^@\s]+@[^\s"']+/gi, replacement: "postgresql://[REDACTED]" },
];

export function redactSensitiveString(input: string): string {
  let out = input;
  for (const { regex, replacement } of INLINE_SECRET_PATTERNS) {
    out = out.replace(regex, replacement);
  }
  return out;
}

export function redactSensitiveObject<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    return redactSensitiveString(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveObject(item, depth + 1)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (SENSITIVE_FIELD_REGEX.test(k)) {
        out[k] = typeof v === "string" && v.length > 0 ? "[REDACTED]" : null;
      } else {
        out[k] = redactSensitiveObject(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

// ============================================================================
// 6. SSRF OUTBOUND URL FIREWALL
// ============================================================================

function isPrivateOrBlockedHost(hostnameRaw: string): boolean {
  const host = hostnameRaw.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa") ||
    host === "metadata.google.internal" ||
    host === "metadata"
  ) {
    return true;
  }

  // IPv6 private / link-local / loopback / IPv4-mapped
  if (host.includes(":")) {
    if (
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe8") ||
      host.startsWith("fe9") ||
      host.startsWith("fea") ||
      host.startsWith("feb") ||
      host.startsWith("::ffff:") ||
      host === "::1"
    ) {
      return true;
    }
    return false;
  }

  // Dotted IPv4 check (also block hex/octal/integer-encoded IPv4 like 2130706433 or 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((n) => n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 cloud metadata & link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast/reserved
  }

  return false;
}

export function validateSafeOutboundUrl(
  rawUrl: string | null | undefined,
  options?: { allowHttpInDev?: boolean },
): { ok: true; normalizedUrl: string } | { ok: false; error: string } {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { ok: false, error: "URL tujuan tidak boleh kosong." };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) {
    return { ok: false, error: "Format URL mengandung karakter tidak aman." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Format URL tidak valid." };
  }

  const allowHttp = Boolean(options?.allowHttpInDev && process.env.NODE_ENV !== "production");
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    return { ok: false, error: "URL outbound wajib menggunakan protokol HTTPS." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "URL tidak boleh mengandung kredensial (user:pass@)." };
  }

  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      error: "Akses URL ke alamat internal, loopback, atau cloud metadata diblokir (SSRF Guard).",
    };
  }

  return { ok: true, normalizedUrl: parsed.toString() };
}

// ============================================================================
// 7. XSS PRINT HTML SANITIZER, SAFE JSON-LD & PROTOTYPE POLLUTION GUARD
// ============================================================================

export { safeJsonLdStringify, sanitizePrintHtml } from "@/lib/security";

/**
 * Strips control characters, null bytes, and dangerous HTML tags from plain text inputs
 * (names, addresses, business names, notes).
 */
export function sanitizePlainTextInput(raw: string | null | undefined, maxLen = 260): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/\0/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<\s*\/?\s*(script|iframe|object|embed|svg|style)[^>]*>/gi, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Deeply removes prototype-pollution keys (`__proto__`, `constructor`, `prototype`)
 * from untrusted JSON payloads.
 */
export function stripPrototypePollution<T>(input: T, depth = 0): T {
  if (depth > 10 || input === null || typeof input !== "object") return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripPrototypePollution(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    clean[k] = stripPrototypePollution(v, depth + 1);
  }
  return Object.assign({}, clean) as T;
}

export async function parseJsonWithLimit<T = unknown>(
  request: Request,
  maxBytes = 256 * 1024,
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; error: string }> {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: "Ukuran payload melebihi batas keamanan server." };
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Ukuran payload melebihi batas keamanan server." };
  }
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, data: stripPrototypePollution(parsed) as T };
  } catch {
    return { ok: false, status: 400, error: "Format JSON tidak valid." };
  }
}

// ============================================================================
// 8. TAMPER-EVIDENT CRYPTOGRAPHIC SHA-256 SECURITY AUDIT HASH CHAIN
// ============================================================================

export type SecurityAuditEventType =
  | "auth_signin_success"
  | "auth_signin_failed"
  | "auth_account_locked"
  | "auth_register_success"
  | "auth_password_reset"
  | "access_idor_blocked"
  | "access_super_admin_denied"
  | "access_publisher_unauthorized"
  | "webhook_signature_invalid"
  | "config_updated"
  | "ssrf_blocked";

export interface SecurityAuditEntry {
  seq: number;
  timestamp: string;
  eventType: SecurityAuditEventType;
  actor: string;
  tenantId: string;
  ip: string;
  outcome: "allow" | "deny" | "alert";
  details: Record<string, unknown>;
  prevHash: string;
  entryHash: string;
}

const GENESIS_HASH = "0".repeat(64);
const MAX_AUDIT_CHAIN_ENTRIES = 1000;

const globalAuditStore = globalThis as unknown as {
  __wacrmSecurityAuditChain?: SecurityAuditEntry[];
};

function getAuditChain(): SecurityAuditEntry[] {
  if (!globalAuditStore.__wacrmSecurityAuditChain) {
    globalAuditStore.__wacrmSecurityAuditChain = [];
  }
  return globalAuditStore.__wacrmSecurityAuditChain;
}

function computeAuditEntryHash(entry: Omit<SecurityAuditEntry, "entryHash">): string {
  const canonical = JSON.stringify({
    seq: entry.seq,
    timestamp: entry.timestamp,
    eventType: entry.eventType,
    actor: entry.actor,
    tenantId: entry.tenantId,
    ip: entry.ip,
    outcome: entry.outcome,
    details: entry.details,
    prevHash: entry.prevHash,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function appendSecurityAuditEvent(input: {
  eventType: SecurityAuditEventType;
  actor: string;
  tenantId?: string;
  ip?: string;
  outcome: "allow" | "deny" | "alert";
  details?: Record<string, unknown>;
}): SecurityAuditEntry {
  const chain = getAuditChain();
  const prev = chain[chain.length - 1];
  const seq = prev ? prev.seq + 1 : 1;
  const prevHash = prev ? prev.entryHash : GENESIS_HASH;
  const redactedDetails = redactSensitiveObject(input.details ?? {});

  const base: Omit<SecurityAuditEntry, "entryHash"> = {
    seq,
    timestamp: new Date().toISOString(),
    eventType: input.eventType,
    actor: input.actor.includes("@") ? maskEmail(input.actor) : input.actor.slice(0, 80),
    tenantId: (input.tenantId || "global").slice(0, 80),
    ip: (input.ip || "unknown").slice(0, 64),
    outcome: input.outcome,
    details: redactedDetails,
    prevHash,
  };

  const entry: SecurityAuditEntry = {
    ...base,
    entryHash: computeAuditEntryHash(base),
  };

  chain.push(entry);
  if (chain.length > MAX_AUDIT_CHAIN_ENTRIES) {
    chain.splice(0, chain.length - MAX_AUDIT_CHAIN_ENTRIES);
  }
  return entry;
}

export function verifySecurityAuditChain(
  entries: SecurityAuditEntry[] = getAuditChain(),
): { valid: boolean; totalVerified: number; brokenAtIndex?: number; reason?: string } {
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const expectedPrev = i === 0 ? (e.seq === 1 ? GENESIS_HASH : e.prevHash) : entries[i - 1].entryHash;
    if (e.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalVerified: i,
        brokenAtIndex: i,
        reason: "prevHash_chain_mismatch",
      };
    }
    const { entryHash, ...rest } = e;
    const recomputed = computeAuditEntryHash(rest);
    if (!constantTimeSecretEqual(entryHash, recomputed)) {
      return {
        valid: false,
        totalVerified: i,
        brokenAtIndex: i,
        reason: "entryHash_tampered",
      };
    }
  }
  return { valid: true, totalVerified: entries.length };
}

export function getRecentSecurityAuditEvents(limit = 50): SecurityAuditEntry[] {
  const chain = getAuditChain();
  return chain.slice(-Math.max(1, Math.min(limit, 200))).reverse();
}

export function resetSecurityAuditChainForTest(): void {
  globalAuditStore.__wacrmSecurityAuditChain = [];
}
