import { NextResponse } from "next/server";
import { apiError, checkRateLimit, getClientIp, parseJsonBody } from "@/lib/api-response";
import { attachSessionCookie, recordAudit, toPublicUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { isRecord, validateEmail } from "@/lib/validation";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`auth:login:${ip}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau ${limit.retryAfterSec}s.`
    );
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body)) {
    return apiError(400, "INVALID_JSON", "Dữ liệu yêu cầu không hợp lệ.");
  }

  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) {
    return apiError(422, "VALIDATION_ERROR", emailCheck.message);
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) {
    return apiError(422, "VALIDATION_ERROR", "Vui lòng nhập mật khẩu.");
  }

  const db = getDb();
  const user = db.users.find((u) => u.email === emailCheck.data);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    recordAudit({
      actorId: user?.id ?? null,
      actorEmail: emailCheck.data,
      action: "LOGIN_PASSWORD",
      outcome: "FAILURE",
      meta: "Sai email hoặc mật khẩu nội bộ",
    });
    return apiError(
      401,
      "INVALID_CREDENTIALS",
      "Email hoặc mật khẩu không đúng. Hãy đăng nhập trực tiếp bằng tài khoản sv.epu.edu.vn."
    );
  }
  if (user.suspended) {
    return apiError(403, "ACCOUNT_SUSPENDED", "Tài khoản này đã bị Quản trị viên tạm khóa.");
  }

  ensureUserCollections(db, user);
  persistDb(db);
  recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "LOGIN_PASSWORD",
    outcome: "SUCCESS",
  });

  const res = NextResponse.json({ user: toPublicUser(user) });
  attachSessionCookie(res, user);
  return res;
}
