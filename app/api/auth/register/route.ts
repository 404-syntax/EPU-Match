import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, checkRateLimit, getClientIp, parseJsonBody } from "@/lib/api-response";
import { attachSessionCookie, recordAudit, toPublicUser } from "@/lib/auth";
import { deriveInitials, extractStudentIdFromEmail, hashPassword } from "@/lib/crypto";
import {
  DEFAULT_USER_DETAILS,
  DEFAULT_USER_SETTINGS,
  ensureUserCollections,
  getDb,
  persistDb,
  type StoredUser,
} from "@/lib/store";
import {
  isRecord,
  validateCampus,
  validateCleanText,
  validateEmail,
  validatePassword,
} from "@/lib/validation";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`auth:register:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Quá nhiều yêu cầu đăng ký. Thử lại sau ${limit.retryAfterSec}s.`
    );
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body)) {
    return apiError(400, "INVALID_JSON", "Dữ liệu yêu cầu không hợp lệ.");
  }

  const email = validateEmail(body.email);
  if (!email.ok) return apiError(422, "VALIDATION_ERROR", email.message);

  const password = validatePassword(body.password);
  if (!password.ok) return apiError(422, "VALIDATION_ERROR", password.message);

  const fullName = validateCleanText(body.fullName, "Họ và tên", 2, 80);
  if (!fullName.ok) return apiError(422, "VALIDATION_ERROR", fullName.message);

  const campus = validateCampus(body.campus ?? "CS1");
  if (!campus.ok) return apiError(422, "VALIDATION_ERROR", campus.message);

  const major = validateCleanText(
    body.major ?? "Công nghệ thông tin",
    "Chuyên ngành",
    2,
    80
  );
  if (!major.ok) return apiError(422, "VALIDATION_ERROR", major.message);

  const db = getDb();
  if (db.users.some((u) => u.email === email.data)) {
    return apiError(409, "EMAIL_EXISTS", "Email sinh viên này đã được đăng ký.");
  }

  // Always assign least-privilege role STUDENT on self-registration.
  const newUser: StoredUser = {
    id: `user-${crypto.randomUUID().slice(0, 10)}`,
    email: email.data,
    passwordHash: hashPassword(password.data),
    studentId: extractStudentIdFromEmail(email.data),
    fullName: fullName.data,
    initials: deriveInitials(fullName.data),
    role: "STUDENT",
    campus: campus.data,
    major: major.data,
    year: "K20",
    className: campus.data === "CS2" ? "D20KT1" : "D20CNPM1",
    avatarGradient: "from-sky-500 via-indigo-500 to-rose-500",
    theme: "dark-rose",
    bio: "Sinh viên EPU mới tham gia EPU Match.",
    tags: ["Học nhóm", "Cà phê"],
    details: { ...DEFAULT_USER_DETAILS },
    settings: { ...DEFAULT_USER_SETTINGS },
    music: { enabled: false, app: "Spotify", title: "", artist: "" },
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  ensureUserCollections(db, newUser);
  persistDb(db);

  recordAudit({
    actorId: newUser.id,
    actorEmail: newUser.email,
    action: "REGISTER_STUDENT",
    outcome: "SUCCESS",
    meta: `Cơ sở ${newUser.campus} • ${newUser.major}`,
  });

  const res = NextResponse.json({ user: toPublicUser(newUser) }, { status: 201 });
  attachSessionCookie(res, newUser);
  return res;
}
