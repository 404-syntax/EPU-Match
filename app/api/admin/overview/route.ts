import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-response";
import { requireUser, toPublicUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getDb } from "@/lib/store";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const canUsers = hasPermission(auth.user.role, "users:manage");
  const canAudit = hasPermission(auth.user.role, "audit:read");
  const canForms = hasPermission(auth.user.role, "forms:review");

  if (!canUsers && !canAudit && !canForms) {
    return apiError(
      403,
      "FORBIDDEN",
      "Khu vực này yêu cầu quyền Quản trị viên (ADMIN)."
    );
  }

  const db = getDb();
  return NextResponse.json({
    users: canUsers ? db.users.map(toPublicUser) : [],
    auditLogs: canAudit ? db.auditLogs.slice(0, 80) : [],
    pendingForms: canForms ? db.forms.filter((f) => f.status === "PENDING") : [],
    stats: {
      totalUsers: db.users.length,
      totalLocketPosts: db.locketPosts.length,
      totalForms: db.forms.length,
      totalNews: db.news.length,
      totalReminders: db.reminders.length,
    },
  });
}
