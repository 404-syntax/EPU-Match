import { NextResponse } from "next/server";
import { apiError, checkRateLimit } from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import { initDkhpHandshake } from "@/lib/dkhp-connector";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const limit = checkRateLimit(`dkhp:captcha:${auth.user.id}`, 30, 5 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", `Thử lại sau ${limit.retryAfterSec}s.`);
  }

  const res = await initDkhpHandshake();
  if (!res.ok) return apiError(502, res.code, res.message);

  return NextResponse.json(
    { handshakeId: res.handshakeId, captchaDataUrl: res.captchaDataUrl },
    { headers: { "Cache-Control": "no-store" } }
  );
}
