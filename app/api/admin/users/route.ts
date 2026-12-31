import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission, toPublicUser } from "@/lib/auth";
import { clearEpuLiveSession } from "@/lib/epu-connector";
import { isValidRole } from "@/lib/rbac";
import { getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function PATCH(req: Request) {
  const auth = await requirePermission("users:manage", "ADMIN_USER_UPDATE");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.userId !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu userId cần cập nhật.");
  }

  const db = getDb();
  const target = db.users.find((u) => u.id === body.userId);
  if (!target) {
    return apiError(404, "NOT_FOUND", "Không tìm thấy người dùng.");
  }

  const changes: string[] = [];

  if (body.role !== undefined) {
    if (!isValidRole(body.role)) {
      return apiError(422, "VALIDATION_ERROR", "Vai trò RBAC không hợp lệ.");
    }
    if (target.id === auth.user.id && body.role !== "ADMIN") {
      return apiError(409, "SELF_DEMOTION_BLOCKED", "Không thể tự hạ quyền ADMIN của chính bạn.");
    }
    if (target.role !== body.role) {
      changes.push(`role:${target.role}->${body.role}`);
      target.role = body.role;
    }
  }

  if (typeof body.suspended === "boolean") {
    if (target.id === auth.user.id && body.suspended) {
      return apiError(409, "SELF_LOCK_BLOCKED", "Không thể tự khóa tài khoản ADMIN của chính bạn.");
    }
    target.suspended = body.suspended;
    if (body.suspended) clearEpuLiveSession(target.id);
    changes.push(body.suspended ? "LOCKED" : "UNLOCKED");
  }

  if (typeof body.isHidden === "boolean") {
    target.isHidden = body.isHidden;
    changes.push(body.isHidden ? "STEALTH_ON" : "STEALTH_OFF");
  }

  if (body.revokeSession === true) {
    clearEpuLiveSession(target.id);
    changes.push("SESSION_REVOKED");
  }

  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "ADMIN_USER_UPDATE",
    target: target.email,
    outcome: "SUCCESS",
    meta: changes.join(", ") || "no-op",
  });

  return NextResponse.json({ user: toPublicUser(target) });
}
