import { NextResponse } from "next/server";
import type { ApiErrorBody } from "../app/types";

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

// In-memory sliding-window limiter. Note: for multi-instance/serverless production,
// back this with a shared store (e.g. Redis) so limits don't multiply per instance.
const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - windowMs;
  const existing = (buckets.get(key) ?? []).filter((ts) => ts > windowStart);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  buckets.set(key, existing);
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "local";
  return req.headers.get("x-real-ip") ?? "local";
}

export async function parseJsonBody(req: Request): Promise<unknown | null> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
