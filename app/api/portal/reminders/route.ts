import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission } from "@/lib/auth";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCleanText } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requirePermission("reminder:publish", "REMINDER_PUBLISH");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const title = validateCleanText(body.title, "Tiêu đề nhắc nhở", 3, 120);
  if (!title.ok) return apiError(422, "VALIDATION_ERROR", title.message);

  const content = validateCleanText(body.content, "Nội dung", 3, 400);
  if (!content.ok) return apiError(422, "VALIDATION_ERROR", content.message);

  const dueAt =
    typeof body.dueAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueAt)
      ? body.dueAt
      : new Date().toISOString().slice(0, 10);

  const targetClass =
    typeof body.targetClass === "string" && body.targetClass.trim()
      ? body.targetClass.trim().slice(0, 40)
      : auth.user.className;

  const db = getDb();
  const reminder = {
    id: `rm-${crypto.randomUUID().slice(0, 8)}`,
    title: title.data,
    content: content.data,
    dueAt,
    targetClass,
    authorName: auth.user.fullName,
    authorRole: auth.user.role,
    priority: (body.priority === "HIGH" ? "HIGH" : "NORMAL") as "HIGH" | "NORMAL",
    createdAt: new Date().toISOString(),
  };
  db.reminders.unshift(reminder);
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "REMINDER_PUBLISH",
    target: reminder.id,
    outcome: "SUCCESS",
    meta: reminder.title,
  });

  return NextResponse.json({ reminder }, { status: 201 });
}
