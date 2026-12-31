import { NextResponse } from "next/server";
import { apiError, checkRateLimit, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission } from "@/lib/auth";
import {
  fetchEpuLiveData,
  getEpuLiveSession,
  syncUsingCookieOrToken,
} from "@/lib/epu-connector";
import {
  computeFreeSlotsForDay,
  getTodaySchedule,
  jsDayToIsoDay,
  parseIcsSchedule,
  parseJsonSchedule,
} from "@/lib/schedule";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requirePermission("schedule:self", "EPU_SYNC");
  if (auth.error) return auth.error;

  const limit = checkRateLimit(`epu:sync:${auth.user.id}`, 12, 10 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Bạn đồng bộ quá nhanh. Thử lại sau ${limit.retryAfterSec}s.`
    );
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.mode !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu chế độ đồng bộ lịch học.");
  }

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const state = db.schedules[auth.user.id];
  const nowIso = new Date().toISOString();
  const todayIso = jsDayToIsoDay(new Date().getDay());

  if (body.mode === "epu_live_session") {
    const live = getEpuLiveSession(auth.user.id);
    if (!live) {
      return apiError(
        401,
        "EPU_SESSION_EXPIRED",
        "Phiên sv.epu.edu.vn đã hết hạn hoặc chưa đăng nhập. Hãy đăng nhập lại bằng mã CAPTCHA."
      );
    }

    const data = await fetchEpuLiveData(live.portalUrl, live.cookieMap, auth.user.campus);
    const uid = auth.user.id;
    if (data.slots.length > 0) state.slots = data.slots;
    if (data.grades.length > 0) db.gradesByUser[uid] = data.grades;
    if (data.attendance.length > 0) db.attendanceByUser[uid] = data.attendance;
    if (data.tuition.length > 0) db.tuitionByUser[uid] = data.tuition;
    if (data.curriculum.length > 0) db.curriculumByUser[uid] = data.curriculum;
    if (data.conduct.length > 0) db.conductByUser[uid] = data.conduct;
    if (data.achievements.length > 0) db.achievementsByUser[uid] = data.achievements;
    if (data.receipts.length > 0) db.receiptsByUser[uid] = data.receipts;
    db.portalPagesByUser[uid] = { ...(db.portalPagesByUser[uid] ?? {}), ...data.portalPages };
    state.syncStatus = {
      source: "epu_live",
      lastSyncedAt: nowIso,
      portalUrl: live.portalUrl,
      connected: true,
      term: "Trực tiếp từ sv.epu.edu.vn",
      slotCount: state.slots.length,
      message: `Đã đồng bộ lại từ sv.epu.edu.vn (${data.slots.length} lịch, ${data.grades.length} điểm, ${Object.keys(data.portalPages).length} trang).`,
    };
    persistDb(db);
    return NextResponse.json({
      slots: state.slots,
      todaySlots: getTodaySchedule(state.slots),
      todayFreeSlots: computeFreeSlotsForDay(state.slots, todayIso, 1),
      syncStatus: state.syncStatus,
      endpointsChecked: data.endpointsChecked,
      message: state.syncStatus.message,
    });
  }

  if (body.mode === "epu_cookie") {
    const result = await syncUsingCookieOrToken({
      portalBaseUrl: typeof body.portalBaseUrl === "string" ? body.portalBaseUrl : undefined,
      sessionCredential: typeof body.sessionCredential === "string" ? body.sessionCredential : "",
      campus: auth.user.campus,
    });
    if (!result.ok) {
      return apiError(
        result.code === "INVALID_PORTAL_URL" ? 422 : 502,
        result.code,
        result.message
      );
    }
    const uid = auth.user.id;
    if (result.data.slots.length > 0) state.slots = result.data.slots;
    if (result.data.grades.length > 0) db.gradesByUser[uid] = result.data.grades;
    if (result.data.attendance.length > 0) db.attendanceByUser[uid] = result.data.attendance;
    if (result.data.tuition.length > 0) db.tuitionByUser[uid] = result.data.tuition;
    if (result.data.curriculum.length > 0) db.curriculumByUser[uid] = result.data.curriculum;
    if (result.data.conduct.length > 0) db.conductByUser[uid] = result.data.conduct;
    if (result.data.achievements.length > 0) db.achievementsByUser[uid] = result.data.achievements;
    if (result.data.receipts.length > 0) db.receiptsByUser[uid] = result.data.receipts;
    db.portalPagesByUser[uid] = {
      ...(db.portalPagesByUser[uid] ?? {}),
      ...result.data.portalPages,
    };
    state.syncStatus = {
      source: "epu_live",
      lastSyncedAt: nowIso,
      portalUrl: result.portalUrl,
      connected: true,
      term: "Trực tiếp từ sv.epu.edu.vn (Cookie)",
      slotCount: state.slots.length,
      message: `Đã kết nối sv.epu.edu.vn (${result.data.slots.length} lịch, ${result.data.grades.length} điểm, ${Object.keys(result.data.portalPages).length} trang).`,
    };
    persistDb(db);
    recordAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "EPU_SYNC_COOKIE",
      outcome: "SUCCESS",
      meta: `${result.data.slots.length} slots, ${result.data.grades.length} grades`,
    });
    return NextResponse.json({
      slots: state.slots,
      todaySlots: getTodaySchedule(state.slots),
      todayFreeSlots: computeFreeSlotsForDay(state.slots, todayIso, 1),
      syncStatus: state.syncStatus,
      endpointsChecked: result.data.endpointsChecked,
      message: state.syncStatus.message,
    });
  }

  if (body.mode === "ics_import") {
    const rawIcs = typeof body.icsText === "string" ? body.icsText : "";
    if (!rawIcs.trim() || rawIcs.length > 500_000) {
      return apiError(422, "VALIDATION_ERROR", "Nội dung file .ics trống hoặc quá lớn (>500KB).");
    }
    const parsed = parseIcsSchedule(rawIcs, auth.user.campus);
    if (parsed.length === 0) {
      return apiError(422, "PARSE_EMPTY", "Không tìm thấy sự kiện VEVENT hợp lệ trong file .ics.");
    }
    state.slots = parsed;
    state.syncStatus = {
      source: "ics_import",
      lastSyncedAt: nowIso,
      portalUrl: "https://sv.epu.edu.vn",
      connected: true,
      term: "Nhập từ file .ics",
      slotCount: parsed.length,
      message: `Đã nhập thành công ${parsed.length} buổi học/thi từ file .ics.`,
    };
    persistDb(db);
    return NextResponse.json({
      slots: state.slots,
      todaySlots: getTodaySchedule(state.slots),
      todayFreeSlots: computeFreeSlotsForDay(state.slots, todayIso, 1),
      syncStatus: state.syncStatus,
      message: state.syncStatus.message,
    });
  }

  if (body.mode === "json_import") {
    let rawPayload: unknown = body.jsonData;
    if (typeof body.jsonText === "string") {
      if (body.jsonText.length > 500_000) {
        return apiError(422, "VALIDATION_ERROR", "Nội dung JSON quá lớn (>500KB).");
      }
      try {
        rawPayload = JSON.parse(body.jsonText);
      } catch {
        return apiError(422, "INVALID_JSON", "JSON thời khóa biểu không đúng định dạng.");
      }
    }
    const parsed = parseJsonSchedule(rawPayload, "json_import", auth.user.campus);
    if (parsed.length === 0) {
      return apiError(
        422,
        "PARSE_EMPTY",
        "Không đọc được môn học nào trong JSON."
      );
    }
    state.slots = parsed;
    state.syncStatus = {
      source: "json_import",
      lastSyncedAt: nowIso,
      portalUrl: "https://sv.epu.edu.vn",
      connected: true,
      term: "Nhập từ JSON OneUni",
      slotCount: parsed.length,
      message: `Đã nhập thành công ${parsed.length} buổi học/thi từ JSON.`,
    };
    persistDb(db);
    return NextResponse.json({
      slots: state.slots,
      todaySlots: getTodaySchedule(state.slots),
      todayFreeSlots: computeFreeSlotsForDay(state.slots, todayIso, 1),
      syncStatus: state.syncStatus,
      message: state.syncStatus.message,
    });
  }

  return apiError(422, "VALIDATION_ERROR", `Chế độ đồng bộ '${body.mode}' không được hỗ trợ.`);
}
