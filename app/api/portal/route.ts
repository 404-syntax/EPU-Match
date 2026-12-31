import { NextResponse } from "next/server";
import type { PortalTableSnapshot, ReceiptItem } from "@/app/types";
import { requirePermission } from "@/lib/auth";
import { hasDkhpSession } from "@/lib/dkhp-connector";
import { hasEpuLiveSession } from "@/lib/epu-connector";
import { hasPermission } from "@/lib/rbac";
import { ensureUserCollections, getDb } from "@/lib/store";

function parseVnd(raw: string): number {
  const n = Number((raw ?? "").replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function receiptsFromTables(tables: PortalTableSnapshot[] | undefined, kind: "summary" | "transaction"): ReceiptItem[] {
  if (!tables) return [];
  const out: ReceiptItem[] = [];
  for (const tbl of tables) {
    for (const c of tbl.rows) {
      if (c.length < 4 || /không có dữ liệu/i.test(c.join(" "))) continue;
      if (kind === "transaction") {
        const amount = parseVnd(c[3] ?? "");
        if (amount <= 0) continue;
        const st = (c[7] ?? "").trim();
        out.push({
          id: `tx-${out.length}`,
          code: (c[1] ?? "").slice(0, 64),
          description: (c[2] || "Thanh toán học phí").slice(0, 200),
          amount,
          date: (c[4] ?? "").slice(0, 32),
          method: "Thanh toán trực tuyến",
          status: /hủy/i.test(st) ? "Đã hủy" : st || "Thành công",
          kind: "transaction",
        });
      } else {
        const amount = parseVnd(c[4] ?? "");
        if (amount <= 0) continue;
        out.push({
          id: `rc-${out.length}`,
          code: (c[1] ?? "").slice(0, 40),
          invoiceCode: (c[2] ?? "").trim() || undefined,
          date: (c[3] ?? "").slice(0, 32),
          description: `Phiếu thu #${c[1] ?? ""}`,
          amount,
          method: (c[5] || "sv.epu.edu.vn").slice(0, 60),
          invoiceType: (c[6] ?? "").trim() || undefined,
          kind: "summary",
        });
      }
    }
  }
  return out;
}

export async function GET() {
  const auth = await requirePermission("portal:read", "PORTAL_READ");
  if (auth.error) return auth.error;

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const uid = auth.user.id;
  const grades = db.gradesByUser[uid] ?? [];
  const graded = grades.filter((g) => !g.pending && !g.exempt && g.letter !== "—");
  const totalCreditsEarned = grades
    .filter((g) => g.passed && !g.pending)
    .reduce((sum, g) => sum + g.credits, 0);
  const weighted4 = graded.reduce((sum, g) => sum + g.score4 * g.credits, 0);
  const weighted10 = graded.reduce((sum, g) => sum + g.score10 * g.credits, 0);
  const totalCredits = graded.reduce((sum, g) => sum + g.credits, 0);

  const canReviewForms = hasPermission(auth.user.role, "forms:review");
  const pages = db.portalPagesByUser[uid] ?? {};
  const receipts = receiptsFromTables(pages.receipt?.tables, "summary");
  const receiptsSingle = receiptsFromTables(pages.receipt_single?.tables, "transaction");

  return NextResponse.json({
    grades,
    gpa4: totalCredits > 0 ? Number((weighted4 / totalCredits).toFixed(2)) : 0,
    gpa10: totalCredits > 0 ? Number((weighted10 / totalCredits).toFixed(2)) : 0,
    totalCreditsEarned,
    attendance: db.attendanceByUser[uid] ?? [],
    tuition: db.tuitionByUser[uid] ?? [],
    curriculum: db.curriculumByUser[uid] ?? [],
    conduct: db.conductByUser[uid] ?? [],
    achievements: db.achievementsByUser[uid] ?? [],
    receipts: receipts.length > 0 ? receipts : db.receiptsByUser[uid] ?? [],
    receiptsSingle,
    registeredCourses: db.registeredCoursesByUser?.[uid] ?? [],
    extraActivities: db.extraActivitiesByUser?.[uid] ?? [],
    studentDetails: db.studentDetailsByUser?.[uid] ?? [],
    forms: canReviewForms
      ? db.forms
      : db.forms.filter((f) => f.userId === uid),
    news: db.news,
    surveys: db.surveys,
    reminders: db.reminders,
    portalPages: pages,
    epuSessionActive: hasEpuLiveSession(uid),
    dkhpSessionActive: hasDkhpSession(uid),
  });
}
