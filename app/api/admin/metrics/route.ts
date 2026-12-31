import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/store";

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  // Strictly ADMIN only — no one else sees online count / total visits.
  if (auth.user.role !== "ADMIN") {
    return apiError(403, "FORBIDDEN", "Chỉ Quản trị viên (ADMIN) mới xem được thống kê truy cập.");
  }

  const db = getDb();
  const metrics = db.metrics ?? { totalVisits: 0, activeUsers: {} };
  const now = Date.now();
  const onlineCount = Object.values(metrics.activeUsers).filter(
    (ts) => now - ts <= ONLINE_WINDOW_MS
  ).length;

  return NextResponse.json({
    onlineCount: Math.max(1, onlineCount),
    totalVisits: metrics.totalVisits || 0,
  });
}
