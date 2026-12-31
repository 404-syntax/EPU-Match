import crypto from "crypto";

const SCRYPT_KEYLEN = 64;
const DEV_FALLBACK_SECRET = crypto
  .createHash("sha256")
  .update(`epu-match-dev-secret:${process.cwd()}`)
  .digest("hex");

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET;
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET must be set to at least 32 characters in production."
    );
  }
  return DEV_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hexHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface SessionTokenPayload {
  sub: string;
  role: string;
  exp: number; // unix ms
  iat: number; // unix ms
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(normalized, "base64").toString("utf8");
}

export function signSessionToken(
  payload: Omit<SessionTokenPayload, "iat" | "exp">,
  ttlMs = 1000 * 60 * 60 * 24 * 7
): string {
  const now = Date.now();
  const fullPayload: SessionTokenPayload = {
    sub: payload.sub,
    role: payload.role,
    iat: now,
    exp: now + ttlMs,
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest();
  return `${body}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sigEncoded] = parts;
  if (!body || !sigEncoded) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(body)
      .digest();
    const pad =
      sigEncoded.length % 4 === 0
        ? ""
        : "=".repeat(4 - (sigEncoded.length % 4));
    const receivedSig = Buffer.from(
      sigEncoded.replace(/-/g, "+").replace(/_/g, "/") + pad,
      "base64"
    );
    if (expectedSig.length !== receivedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, receivedSig)) return null;

    const decoded = JSON.parse(base64UrlDecode(body)) as SessionTokenPayload;
    if (
      typeof decoded.sub !== "string" ||
      typeof decoded.role !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }
    if (decoded.exp <= Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function deriveInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "SV";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function extractStudentIdFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const digits = local.match(/\d{8,12}/);
  return digits ? digits[0] : local.toUpperCase().slice(0, 11) || "EPU000000";
}
