import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { requirePermission } from "@/lib/auth";
import { getDb, persistDb } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requirePermission("portal:read", "SURVEY_ANSWER");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.surveyId !== "string" || typeof body.option !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu surveyId hoặc lựa chọn khảo sát.");
  }

  const db = getDb();
  const survey = db.surveys.find((s) => s.id === body.surveyId);
  if (!survey) return apiError(404, "NOT_FOUND", "Không tìm thấy khảo sát.");
  if (!survey.options.includes(body.option)) {
    return apiError(422, "VALIDATION_ERROR", "Lựa chọn không thuộc khảo sát này.");
  }

  survey.completedBy[auth.user.id] = body.option;
  persistDb(db);

  return NextResponse.json({ survey });
}
