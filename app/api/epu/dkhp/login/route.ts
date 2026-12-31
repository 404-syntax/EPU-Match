import { NextResponse } from "next/server";
import { apiError, checkRateLimit, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requireUser } from "@/lib/auth";
import { loginDkhpWithCaptcha } from "@/lib/dkhp-connector";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const limit = checkRateLimit(`dkhp:login:${auth.user.id}`, 15, 10 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", `Thử lại sau ${limit.retryAfterSec}s.`);
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const res = await loginDkhpWithCaptcha({
    userId: auth.user.id,
    handshakeId: typeof body.handshakeId === "string" ? body.handshakeId : "",
    userName: typeof body.userName === "string" ? body.userName : auth.user.studentId,
    password: typeof body.password === "string" ? body.password : "",
    captcha: typeof body.captcha === "string" ? body.captcha : "",
  });

  if (!res.ok) {
    recordAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "DKHP_LOGIN",
      outcome: "FAILURE",
      meta: res.code,
    });
    return apiError(res.code === "VALIDATION_ERROR" ? 422 : 401, res.code, res.message);
  }

  const db = getDb();
  ensureUserCollections(db, auth.user);
  db.registeredCoursesByUser[auth.user.id] = res.courses;
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "DKHP_LOGIN",
    outcome: "SUCCESS",
    meta: `${res.courses.length} lớp học phần`,
  });

  return NextResponse.json({
    ok: true,
    courses: res.courses,
    message: res.message,
  });
}
