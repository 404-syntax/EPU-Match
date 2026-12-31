import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission, toPublicUser } from "@/lib/auth";
import { isValidRole } from "@/lib/rbac";
import { getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function PATCH(req: Request) {
  const auth = await requirePermission("users:manage", "ROLE_UPDATE");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.userId !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu userId cần cập nhật.");
  }

  if (!isValidRole(body.role)) {
    return apiError(422, "VALIDATION_ERROR", "Vai trò RBAC không hợp lệ.");
  }

  const db = getDb();
  const target = db.users.find((u) => u.id === body.userId);
  if (!target) {
    return apiError(404, "NOT_FOUND", "Không tìm thấy người dùng.");
  }

  if (target.id === auth.user.id && body.role !== "ADMIN") {
    return apiError(
      409,
      "SELF_DEMOTION_BLOCKED",
      "Không thể tự hạ quyền ADMIN của chính bạn để tránh khóa hệ thống."
    );
  }

  const oldRole = target.role;
  target.role = body.role;
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "ROLE_UPDATE",
    target: target.email,
    outcome: "SUCCESS",
    meta: `${oldRole} -> ${body.role}`,
  });

  return NextResponse.json({ user: toPublicUser(target) });
}
