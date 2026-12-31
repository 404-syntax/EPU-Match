import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission } from "@/lib/auth";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCleanText } from "@/lib/validation";

const VALID_CATEGORIES = ["Học vụ", "Sự kiện", "Học bổng", "CLB"] as const;

export async function POST(req: Request) {
  const auth = await requirePermission("news:publish", "NEWS_PUBLISH");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const title = validateCleanText(body.title, "Tiêu đề tin tức", 5, 160);
  if (!title.ok) return apiError(422, "VALIDATION_ERROR", title.message);

  const summary = validateCleanText(body.summary, "Tóm tắt", 5, 500);
  if (!summary.ok) return apiError(422, "VALIDATION_ERROR", summary.message);

  const category = VALID_CATEGORIES.includes(
    body.category as (typeof VALID_CATEGORIES)[number]
  )
    ? (body.category as (typeof VALID_CATEGORIES)[number])
    : "Sự kiện";

  const db = getDb();
  const item = {
    id: `nw-${crypto.randomUUID().slice(0, 8)}`,
    title: title.data,
    category,
    summary: summary.data,
    authorName: auth.user.fullName,
    publishedAt: new Date().toISOString().slice(0, 10),
    pinned: auth.user.role === "ADMIN" && Boolean(body.pinned),
  };
  db.news.unshift(item);
  persistDb(db);

  recordAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    action: "NEWS_PUBLISH",
    target: item.id,
    outcome: "SUCCESS",
    meta: item.title,
  });

  return NextResponse.json({ item }, { status: 201 });
}
