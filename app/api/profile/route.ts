import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { clearSessionCookie, recordAudit, requireUser, toPublicUser } from "@/lib/auth";
import { deriveInitials } from "@/lib/crypto";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCampus, validateCleanText, validateTheme } from "@/lib/validation";

export async function PATCH(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) {
    return apiError(400, "INVALID_JSON", "Dữ liệu cập nhật không hợp lệ.");
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === auth.user.id);
  if (!user) return apiError(404, "NOT_FOUND", "Không tìm thấy người dùng.");

  if (body.fullName !== undefined) {
    const res = validateCleanText(body.fullName, "Họ tên", 2, 80);
    if (!res.ok) return apiError(422, "VALIDATION_ERROR", res.message);
    user.fullName = res.data;
    user.initials = deriveInitials(res.data);
  }
  if (body.campus !== undefined) {
    const res = validateCampus(body.campus);
    if (!res.ok) return apiError(422, "VALIDATION_ERROR", res.message);
    user.campus = res.data;
  }
  if (body.major !== undefined) {
    const res = validateCleanText(body.major, "Chuyên ngành", 2, 80);
    if (!res.ok) return apiError(422, "VALIDATION_ERROR", res.message);
    user.major = res.data;
  }
  if (body.bio !== undefined) {
    const res = validateCleanText(body.bio, "Giới thiệu", 0, 300);
    if (!res.ok) return apiError(422, "VALIDATION_ERROR", res.message);
    user.bio = res.data;
  }
  if (body.theme !== undefined) {
    const res = validateTheme(body.theme);
    if (!res.ok) return apiError(422, "VALIDATION_ERROR", res.message);
    user.theme = res.data;
  }
  if (isRecord(body.details)) {
    const sanitized: Record<string, string> = { ...user.details };
    for (const [k, v] of Object.entries(body.details)) {
      if (typeof v === "string" && k.length <= 60 && v.length <= 160) {
        sanitized[k] = v.trim() || "Chưa chọn";
      }
    }
    user.details = sanitized;
  }
  if (isRecord(body.settings)) {
    const s = body.settings;
    user.settings = {
      ...user.settings,
      ...(typeof s.shareLocation === "boolean" ? { shareLocation: s.shareLocation } : {}),
      ...(typeof s.ghostMode === "boolean" ? { ghostMode: s.ghostMode } : {}),
      ...(typeof s.pushNoti === "boolean" ? { pushNoti: s.pushNoti } : {}),
      ...(typeof s.onlySameCampus === "boolean" ? { onlySameCampus: s.onlySameCampus } : {}),
      ...(typeof s.readReceipts === "boolean" ? { readReceipts: s.readReceipts } : {}),
      ...(typeof s.autoDark === "boolean" ? { autoDark: s.autoDark } : {}),
      ...(typeof s.showOnlineStatus === "boolean" ? { showOnlineStatus: s.showOnlineStatus } : {}),
      ...(typeof s.doubleDate === "boolean" ? { doubleDate: s.doubleDate } : {}),
      ...(typeof s.groupHangout === "boolean" ? { groupHangout: s.groupHangout } : {}),
      ...(typeof s.astrology === "boolean" ? { astrology: s.astrology } : {}),
      ...(s.gpsMode === "Tự động" || s.gpsMode === "Thủ công" ? { gpsMode: s.gpsMode } : {}),
      ...(typeof s.distanceKm === "number" && Number.isFinite(s.distanceKm)
        ? { distanceKm: Math.min(50, Math.max(1, Math.round(s.distanceKm))) }
        : {}),
      ...(Array.isArray(s.activeModes)
        ? {
            activeModes: s.activeModes
              .filter((m): m is string => typeof m === "string" && m.length <= 30)
              .slice(0, 25),
          }
        : {}),
    };
  }
  if (isRecord(body.music)) {
    const m = body.music;
    user.music = {
      enabled: typeof m.enabled === "boolean" ? m.enabled : user.music.enabled,
      app: typeof m.app === "string" ? m.app.slice(0, 32) : user.music.app,
      title: typeof m.title === "string" ? m.title.slice(0, 100) : user.music.title,
      artist: typeof m.artist === "string" ? m.artist.slice(0, 100) : user.music.artist,
    };
  }

  persistDb(db);
  return NextResponse.json({ user: toPublicUser(user) });
}

export async function DELETE() {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const db = getDb();
  const targetId = auth.user.id;
  const targetEmail = auth.user.email;

  db.users = db.users.filter((u) => u.id !== targetId);
  delete db.schedules[targetId];
  delete db.matches[targetId];
  delete db.gradesByUser[targetId];
  delete db.attendanceByUser[targetId];
  delete db.tuitionByUser[targetId];
  delete db.curriculumByUser[targetId];
  delete db.conductByUser[targetId];
  delete db.achievementsByUser[targetId];
  delete db.receiptsByUser[targetId];
  db.conversations = db.conversations.filter((c) => !c.participantIds.includes(targetId));
  db.locketPosts = db.locketPosts.filter((p) => p.authorId !== targetId);
  db.forms = db.forms.filter((f) => f.userId !== targetId);
  persistDb(db);

  recordAudit({
    actorId: null,
    actorEmail: targetEmail,
    action: "ACCOUNT_DELETE",
    outcome: "SUCCESS",
    meta: "Người dùng tự xóa tài khoản và dữ liệu cá nhân",
  });

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
