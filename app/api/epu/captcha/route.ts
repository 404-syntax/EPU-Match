import { NextResponse } from "next/server";
import { apiError, checkRateLimit, getClientIp } from "@/lib/api-response";
import { initEpuHandshake } from "@/lib/epu-connector";

export async function GET(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`epu:captcha:${ip}`, 30, 5 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", `Thử lại sau ${limit.retryAfterSec}s.`);
  }

  const url = new URL(req.url);
  const portalBaseUrl = url.searchParams.get("portalBaseUrl") ?? undefined;
  const result = await initEpuHandshake(portalBaseUrl);
  if (!result.ok) {
    return apiError(
      result.code === "INVALID_PORTAL_URL" ? 422 : 502,
      result.code,
      result.message
    );
  }

  return NextResponse.json(
    {
      handshakeId: result.handshakeId,
      captchaDataUrl: result.captchaDataUrl,
      portalUrl: result.portalUrl,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
