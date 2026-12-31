import { NextResponse } from "next/server";
import { apiError, checkRateLimit, parseJsonBody } from "@/lib/api-response";
import { requirePermission } from "@/lib/auth";
import { EPU_SERVICE_PATHS, fetchSingleEpuService, getEpuLiveSession } from "@/lib/epu-connector";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requirePermission("portal:read", "EPU_PULL_SERVICE");
  if (auth.error) return auth.error;

  const limit = checkRateLimit(`epu:pull:${auth.user.id}`, 40, 5 * 60 * 1000);
  if (!limit.allowed) {
    return apiError(429, "RATE_LIMITED", `Thử lại sau ${limit.retryAfterSec}s.`);
  }

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.serviceId !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu serviceId cần tải dữ liệu.");
  }

  const serviceId = body.serviceId.trim();
  if (!EPU_SERVICE_PATHS[serviceId]) {
    return apiError(
      422,
      "UNSUPPORTED_SERVICE",
      "Chức năng này nằm ở tên miền riêng hoặc không có đường dẫn dữ liệu trên sv.epu.edu.vn."
    );
  }

  const live = getEpuLiveSession(auth.user.id);
  if (!live) {
    return apiError(
      401,
      "EPU_SESSION_EXPIRED",
      "Chưa có phiên sv.epu.edu.vn đang hoạt động. Hãy đăng nhập lại ở mục Kết nối EPU."
    );
  }

  const res = await fetchSingleEpuService(
    live.portalUrl,
    live.cookieMap,
    serviceId,
    auth.user.campus
  );

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const uid = auth.user.id;

  if (res.page) {
    db.portalPagesByUser[uid][serviceId] = res.page;
  }
  if (res.slots?.length) {
    db.schedules[uid].slots = res.slots;
    db.schedules[uid].syncStatus.slotCount = res.slots.length;
    db.schedules[uid].syncStatus.lastSyncedAt = new Date().toISOString();
  }
  if (res.grades?.length) db.gradesByUser[uid] = res.grades;
  if (res.attendance?.length) db.attendanceByUser[uid] = res.attendance;
  if (res.studentDetails?.length) db.studentDetailsByUser[uid] = res.studentDetails;
  if (res.tuition?.length) db.tuitionByUser[uid] = res.tuition;
  if (res.curriculum?.length) db.curriculumByUser[uid] = res.curriculum;
  if (res.conduct?.length) db.conductByUser[uid] = res.conduct;
  if (res.achievements?.length) db.achievementsByUser[uid] = res.achievements;
  if (res.extraActivities?.length) db.extraActivitiesByUser[uid] = res.extraActivities;
  if (res.receipts?.length) db.receiptsByUser[uid] = res.receipts;
  if (res.reminders?.length) {
    db.reminders = res.reminders;
  }
  persistDb(db);

  if (!res.ok) {
    return apiError(502, "EPU_PULL_FAILED", res.message, { page: res.page });
  }

  return NextResponse.json({
    ok: true,
    serviceId,
    page: res.page,
    message: res.message,
  });
}
