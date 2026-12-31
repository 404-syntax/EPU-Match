import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, checkRateLimit, getClientIp, parseJsonBody } from "@/lib/api-response";
import { attachSessionCookie, recordAudit, toPublicUser } from "@/lib/auth";
import { deriveInitials, hashPassword } from "@/lib/crypto";
import {
  loginEpuPortalWithCaptcha,
  normalizeEpuUserName,
  saveEpuLiveSession,
} from "@/lib/epu-connector";
import {
  computeFreeSlotsForDay,
  getTodaySchedule,
  jsDayToIsoDay,
} from "@/lib/schedule";
import {
  DEFAULT_USER_DETAILS,
  DEFAULT_USER_SETTINGS,
  ensureUserCollections,
  getDb,
  OWNER_EMAIL,
  OWNER_STUDENT_ID,
  persistDb,
} from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`epu:login:${ip}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Quá nhiều lần đăng nhập sv.epu.edu.vn. Thử lại sau ${limit.retryAfterSec}s.`
    );
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body)) {
    return apiError(400, "INVALID_JSON", "Dữ liệu yêu cầu không hợp lệ.");
  }

  const handshakeId = typeof body.handshakeId === "string" ? body.handshakeId.trim() : "";
  const rawUserName = typeof body.userName === "string" ? body.userName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const captcha = typeof body.captcha === "string" ? body.captcha.trim() : "";
  const isGraduated = Boolean(body.isGraduated);

  if (!handshakeId || !rawUserName || !password || !captcha) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Vui lòng nhập đầy đủ MSSV/email EPU, mật khẩu và mã CAPTCHA."
    );
  }

  const result = await loginEpuPortalWithCaptcha({
    handshakeId,
    userName: rawUserName,
    password,
    captcha,
    isGraduated,
  });

  if (!result.ok) {
    recordAudit({
      actorId: null,
      actorEmail: rawUserName,
      action: "EPU_LIVE_LOGIN",
      outcome: "FAILURE",
      meta: result.code,
    });
    return apiError(
      result.code === "VALIDATION_ERROR" ? 422 : 401,
      result.code,
      result.message
    );
  }

  const db = getDb();
  const normalizedId = normalizeEpuUserName(result.studentId || rawUserName);
  const isOwner =
    normalizedId === OWNER_STUDENT_ID ||
    rawUserName.toLowerCase() === OWNER_EMAIL;

  let user = db.users.find(
    (u) =>
      u.studentId === normalizedId ||
      u.email.toLowerCase() === rawUserName.toLowerCase()
  );

  const realName = result.data.profile.fullName;
  const email = rawUserName.toLowerCase().endsWith("@epu.edu.vn")
    ? rawUserName.toLowerCase()
    : `${normalizedId}@epu.edu.vn`;

  if (!user) {
    const fallbackName = realName || `Sinh viên ${normalizedId}`;
    user = {
      id: `user-${crypto.randomUUID().slice(0, 10)}`,
      email,
      // Random unguessable local password hash — real auth came from sv.epu.edu.vn
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      studentId: normalizedId,
      fullName: fallbackName,
      initials: deriveInitials(fallbackName),
      role: isOwner ? "ADMIN" : "STUDENT",
      campus: "CS1",
      major: result.data.profile.major || "Chưa cập nhật từ EPU",
      year: result.data.profile.year || "SV",
      className: result.data.profile.className || "",
      avatarGradient: "from-sky-500 via-blue-600 to-indigo-600",
      theme: "dark-rose",
      bio: "Tài khoản xác thực trực tiếp qua sv.epu.edu.vn.",
      tags: ["EPU Verified"],
      details: { ...DEFAULT_USER_DETAILS },
      settings: { ...DEFAULT_USER_SETTINGS },
      music: { enabled: false, app: "Spotify", title: "", artist: "" },
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
  } else {
    if (user.suspended) {
      return apiError(403, "ACCOUNT_SUSPENDED", "Tài khoản này đã bị Quản trị viên tạm khóa.");
    }
    // Sync only fields actually returned by sv.epu.edu.vn
    if (realName) {
      user.fullName = realName;
      user.initials = deriveInitials(realName);
    }
    if (result.data.profile.className) user.className = result.data.profile.className;
    if (result.data.profile.major) user.major = result.data.profile.major;
    if (result.data.profile.year) user.year = result.data.profile.year;
    if (result.data.profile.dob) user.dob = result.data.profile.dob;
    if (result.data.profile.faculty) user.faculty = result.data.profile.faculty;
    if (result.data.profile.avatarUrl) user.avatarUrl = result.data.profile.avatarUrl;
    if (isOwner) user.role = "ADMIN";
  }

  ensureUserCollections(db, user);
  const nowIso = new Date().toISOString();

  // Save real live cookie jar ONLY in server RAM (never persisted to disk!)
  saveEpuLiveSession(user.id, result.portalUrl, normalizedId, result.cookieMap);

  // Store only real data returned by sv.epu.edu.vn
  const state = db.schedules[user.id];
  if (result.data.slots.length > 0) {
    state.slots = result.data.slots;
  }
  state.syncStatus = {
    source: "epu_live",
    lastSyncedAt: nowIso,
    portalUrl: result.portalUrl,
    connected: true,
    term: "Trực tiếp từ sv.epu.edu.vn",
    slotCount: state.slots.length,
    message:
      result.data.slots.length > 0
        ? `Đã xác thực sv.epu.edu.vn và kéo ${result.data.slots.length} lịch học/thi thật.`
        : `Đã xác thực tài khoản chính chủ sv.epu.edu.vn thành công (kỳ hiện tại chưa có lịch đọc được trên HTML).`,
  };

  if (result.data.grades.length > 0) db.gradesByUser[user.id] = result.data.grades;
  if (result.data.attendance.length > 0) db.attendanceByUser[user.id] = result.data.attendance;
  if (result.data.studentDetails.length > 0) db.studentDetailsByUser[user.id] = result.data.studentDetails;
  if (result.data.tuition.length > 0) db.tuitionByUser[user.id] = result.data.tuition;
  if (result.data.curriculum.length > 0) db.curriculumByUser[user.id] = result.data.curriculum;
  if (result.data.conduct.length > 0) db.conductByUser[user.id] = result.data.conduct;
  if (result.data.achievements.length > 0) db.achievementsByUser[user.id] = result.data.achievements;
  if (result.data.extraActivities.length > 0) {
    db.extraActivitiesByUser[user.id] = result.data.extraActivities;
  }
  if (result.data.receipts.length > 0) db.receiptsByUser[user.id] = result.data.receipts;
  if (result.data.registeredCourses.length > 0) {
    db.registeredCoursesByUser[user.id] = result.data.registeredCourses;
  }
  if (result.data.reminders.length > 0) {
    db.reminders = result.data.reminders;
  }
  db.portalPagesByUser[user.id] = {
    ...(db.portalPagesByUser[user.id] ?? {}),
    ...result.data.portalPages,
  };

  persistDb(db);
  recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "EPU_LIVE_LOGIN",
    outcome: "SUCCESS",
    meta: `MSSV ${normalizedId} • ${result.data.slots.length} lịch, ${result.data.grades.length} điểm`,
  });

  const todayIso = jsDayToIsoDay(new Date().getDay());
  const res = NextResponse.json({
    user: toPublicUser(user),
    slots: state.slots,
    todaySlots: getTodaySchedule(state.slots),
    todayFreeSlots: computeFreeSlotsForDay(state.slots, todayIso, 1),
    syncStatus: state.syncStatus,
    endpointsChecked: result.data.endpointsChecked,
  });
  attachSessionCookie(res, user);
  return res;
}
