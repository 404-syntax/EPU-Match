import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission } from "@/lib/auth";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCleanText } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requirePermission("forms:submit", "FORM_SUBMIT");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const type = validateCleanText(body.type, "Loại biểu mẫu", 3, 100);
  if (!type.ok) return apiError(422, "VALIDATION_ERROR", type.message);

  const reason = validateCleanText(body.reason, "Lý do / ghi chú", 5, 400);
  if (!reason.ok) return apiError(422, "VALIDATION_ERROR", reason.message);

  const now = new Date().toISOString();
  const db = getDb();
  const form = {
    id: `fm-${crypto.randomUUID().slice(0, 8)}`,
    userId: auth.user.id,
    studentId: auth.user.studentId,
    fullName: auth.user.fullName,
    type: type.data,
    reason: reason.data,
    status: "PENDING" as const,
    createdAt: now,
    updatedAt: now,
  };
  db.forms.unshift(form);
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "FORM_SUBMIT",
    target: form.id,
    outcome: "SUCCESS",
    meta: form.type,
  });

  return NextResponse.json({ form }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requirePermission("forms:review", "FORM_REVIEW");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.id !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu mã biểu mẫu.");
  }

  const nextStatus = body.status;
  if (nextStatus !== "APPROVED" && nextStatus !== "REJECTED") {
    return apiError(422, "VALIDATION_ERROR", "Trạng thái duyệt phải là APPROVED hoặc REJECTED.");
  }

  const db = getDb();
  const form = db.forms.find((f) => f.id === body.id);
  if (!form) return apiError(404, "NOT_FOUND", "Không tìm thấy biểu mẫu.");

  form.status = nextStatus;
  form.reviewerNote =
    typeof body.reviewerNote === "string"
      ? body.reviewerNote.trim().slice(0, 300)
      : nextStatus === "APPROVED"
        ? "Đã duyệt."
        : "Bị từ chối.";
  form.updatedAt = new Date().toISOString();
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "FORM_REVIEW",
    target: form.id,
    outcome: "SUCCESS",
    meta: `${nextStatus} (${form.studentId})`,
  });

  return NextResponse.json({ form });
}
