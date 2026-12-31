"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FilePlus2,
  RefreshCw,
  X,
} from "lucide-react";
import { SERVICE_PORTAL_LINKS } from "@/lib/epu-links";
import type { PortalPageData, PortalSnapshot, PublicUser } from "../types";
import DkhpLoginCard from "./DkhpLoginCard";
import EpuidCard from "./EpuidCard";

export type OneUniServiceId =
  | "grades"
  | "progress_schedule"
  | "attendance"
  | "qr_attendance"
  | "course_reg"
  | "tuition"
  | "debt"
  | "debt_offset"
  | "receipt_single"
  | "curriculum"
  | "grade_appeal"
  | "conduct"
  | "achievements"
  | "extra_register"
  | "receipt"
  | "forms"
  | "profile_update"
  | "news"
  | "survey"
  | "reminder"
  | "card";

const TITLES: Record<OneUniServiceId, string> = {
  grades: "Xem điểm học tập",
  progress_schedule: "Lịch theo tiến độ",
  attendance: "Thống kê điểm danh",
  qr_attendance: "Điểm danh QR Code",
  course_reg: "Đăng ký học phần",
  tuition: "Thanh toán học phí",
  debt: "Công nợ sinh viên",
  debt_offset: "Khấu trừ dư nợ",
  receipt_single: "Phiếu thu",
  curriculum: "Chương trình khung",
  grade_appeal: "Đăng ký phúc khảo",
  conduct: "Điểm rèn luyện",
  achievements: "Hoạt động ngoại khóa",
  extra_register: "Đăng ký HĐ ngoại khóa",
  receipt: "Phiếu thu tổng hợp",
  forms: "Đề xuất biểu mẫu SV",
  profile_update: "Đề xuất cập nhật thông tin",
  news: "Tin tức & sự kiện EPU",
  survey: "Khảo sát sinh viên",
  reminder: "Nhắc nhở lớp học",
  card: "Thẻ sinh viên điện tử",
};

// Services that have a server-side sv.epu.edu.vn path for live pull
const PULLABLE_SERVICES = new Set<string>([
  "card",
  "profile_update",
  "conduct",
  "attendance",
  "qr_attendance",
  "progress_schedule",
  "grades",
  "grade_appeal",
  "extra_register",
  "achievements",
  "curriculum",
  "debt",
  "tuition",
  "receipt_single",
  "receipt",
  "debt_offset",
  "survey",
  "forms",
  "reminder",
]);

interface OneUniServiceModalProps {
  serviceId: OneUniServiceId | null;
  onClose: () => void;
  user: PublicUser;
  portal: PortalSnapshot | null;
  onRefreshPortal: () => Promise<void>;
}

const fmtVnd = (n: number) => `${n.toLocaleString("vi-VN")} đ`;

function PortalPageViewer({ page }: { page?: PortalPageData }) {
  if (!page) return null;
  const meaningfulTables = page.tables.filter(
    (t) =>
      t.rows.length > 0 &&
      !(t.rows.length === 1 && /không có dữ liệu|^-+$/i.test(t.rows[0].join(" ")))
  );
  if (meaningfulTables.length === 0) return null;

  return (
    <div className="space-y-3">
      {meaningfulTables.map((tbl, ti) => (
        <div
          key={ti}
          className="rounded-2xl border border-white/10 bg-[#121a2d] overflow-x-auto"
        >
          <table className="w-full text-left border-collapse text-[10px]">
            {tbl.headers.length > 0 && (
              <thead>
                <tr className="bg-white/5 border-b border-white/10">
                  {tbl.headers.map((h, hi) => (
                    <th key={hi} className="px-2.5 py-2 font-bold text-sky-200 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-white/5">
              {tbl.rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-white/5">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-2 text-zinc-200 align-top">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function EmptyPortalNotice({
  label,
  page,
  epuActive,
}: {
  label: string;
  page?: PortalPageData;
  epuActive?: boolean;
}) {
  const hasRealTable = page?.tables.some(
    (t) =>
      t.rows.length > 0 &&
      !(t.rows.length === 1 && /không có dữ liệu/i.test(t.rows[0].join(" ")))
  );
  if (hasRealTable) {
    return <PortalPageViewer page={page} />;
  }
  return (
    <div className="p-5 rounded-2xl bg-[#141d31] border border-white/10 text-center space-y-1.5">
      <p className="text-xs font-bold text-zinc-200">Hiện chưa có {label}</p>
      <p className="text-[11px] text-zinc-400 leading-relaxed">
        {epuActive
          ? "Dữ liệu đang tự đồng bộ định kỳ từ sv.epu.edu.vn."
          : "Đăng nhập lại 1 lần ở màn hình Login để kích hoạt đồng bộ tự động từ sv.epu.edu.vn."}
      </p>
    </div>
  );
}

export default function OneUniServiceModal({
  serviceId,
  onClose,
  user,
  portal,
  onRefreshPortal,
}: OneUniServiceModalProps) {
  const [formType, setFormType] = useState("Giấy xác nhận sinh viên");
  const [formReason, setFormReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [cardFace, setCardFace] = useState<"front" | "back">("front");
  const [gradeSem, setGradeSem] = useState<string>("ALL");
  const [remFilter, setRemFilter] = useState<"ALL" | "UNREAD" | "EXPIRED">("ALL");
  const [extraTab, setExtraTab] = useState<"OPEN" | "REGISTERED">("OPEN");
  const [showDkhpLogin, setShowDkhpLogin] = useState(false);

  const canPull = Boolean(serviceId && PULLABLE_SERVICES.has(serviceId));
  const pageData = serviceId ? portal?.portalPages?.[serviceId] : undefined;

  // Reset transient banner whenever user opens a different service modal
  useEffect(() => {
    const id = setTimeout(() => {
      setMsg(null);
      setGradeSem("ALL");
      setShowDkhpLogin(false);
    }, 0);
    return () => clearTimeout(id);
  }, [serviceId]);

  const pullLive = useCallback(
    async (id: OneUniServiceId) => {
      setPulling(true);
      setMsg(null);
      try {
        const res = await fetch("/api/epu/pull", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serviceId: id }),
        });
        const data = await res.json();
        if (!res.ok) {
          setMsg({
            ok: false,
            text: data?.error?.message ?? "Không kéo được dữ liệu từ sv.epu.edu.vn.",
          });
          return;
        }
        await onRefreshPortal();
        setMsg({ ok: true, text: data.message ?? "Đã cập nhật từ sv.epu.edu.vn." });
      } catch {
        setMsg({ ok: false, text: "Lỗi kết nối máy chủ." });
      } finally {
        setPulling(false);
      }
    },
    [onRefreshPortal]
  );

  // Auto-pull live page from active sv.epu.edu.vn session if not cached yet
  useEffect(() => {
    if (!serviceId || !canPull || !portal?.epuSessionActive || pageData) return;
    const id = setTimeout(() => {
      void pullLive(serviceId);
    }, 0);
    return () => clearTimeout(id);
  }, [serviceId, canPull, portal?.epuSessionActive, pageData, pullLive]);

  if (!serviceId) return null;

  const canReviewForms = user.permissions.includes("forms:review");

  const runPost = async (url: string, body: Record<string, unknown>, okMsg: string, method = "POST") => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data?.error?.message ?? "Thao tác thất bại." });
        return false;
      }
      await onRefreshPortal();
      setMsg({ ok: true, text: okMsg });
      return true;
    } catch {
      setMsg({ ok: false, text: "Lỗi kết nối máy chủ." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TITLES[serviceId]}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
    >
      <div className="bg-[#0e1526] border border-white/15 rounded-t-[32px] sm:rounded-[32px] w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white truncate">{TITLES[serviceId]}</h2>
            <p className="text-[10px] text-zinc-400 truncate">
              {user.fullName} • {user.studentId}
              {pageData?.fetchedAt
                ? ` • Đồng bộ ${new Date(pageData.fetchedAt).toLocaleTimeString("vi-VN")}`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {canPull && portal?.epuSessionActive && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[9px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            )}
            {canPull && portal?.epuSessionActive && (
              <button
                type="button"
                aria-label="Làm mới dữ liệu"
                disabled={pulling}
                onClick={() => void pullLive(serviceId)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-sky-300 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${pulling ? "animate-spin" : ""}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {msg && (
          <div
            role="status"
            className={`mx-4 mt-3 px-3 py-2 rounded-xl text-[11px] border ${
              msg.ok
                ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                : "bg-rose-500/15 border-rose-400/30 text-rose-200"
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
          {!portal && serviceId !== "card" ? (
            <p className="text-center text-zinc-400 py-8">Đang tải dữ liệu OneUni...</p>
          ) : serviceId === "grades" && portal ? (
            portal.grades.length === 0 ? (
              <EmptyPortalNotice label="dữ liệu điểm học tập" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (() => {
              const sems = Array.from(new Set(portal.grades.map((g) => g.semester)));
              const visibleSems = gradeSem === "ALL" ? sems : sems.filter((s) => s === gradeSem);
              return (
                <>
                  {/* Cumulative summary */}
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Tổng hợp tích lũy tất cả các kỳ
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-center">
                        <p className="text-[10px] text-amber-200">GPA (4.0)</p>
                        <p className="text-lg font-black text-white">{portal.gpa4.toFixed(2)}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-sky-500/15 border border-sky-400/25 text-center">
                        <p className="text-[10px] text-sky-200">GPA (10)</p>
                        <p className="text-lg font-black text-white">{portal.gpa10.toFixed(2)}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 text-center">
                        <p className="text-[10px] text-emerald-200">TC đạt</p>
                        <p className="text-lg font-black text-white">{portal.totalCreditsEarned}</p>
                      </div>
                    </div>
                  </div>

                  {/* Semester filter pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {["ALL", ...sems].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setGradeSem(s)}
                        className={`px-2.5 py-1 rounded-full border text-[10px] font-bold cursor-pointer transition ${
                          gradeSem === s
                            ? "bg-sky-500/25 border-sky-400/50 text-sky-200"
                            : "bg-black/30 border-white/10 text-zinc-400"
                        }`}
                      >
                        {s === "ALL" ? "Tất cả kỳ" : s}
                      </button>
                    ))}
                  </div>

                  {/* Grouped by semester with per-semester GPA 4/10 & credits */}
                  <div className="space-y-4">
                    {visibleSems.map((sem) => {
                      const semItems = portal.grades.filter((g) => g.semester === sem);
                      const graded = semItems.filter((g) => !g.pending && !g.exempt && g.letter !== "—");
                      const totalCr = semItems.reduce((s, g) => s + g.credits, 0);
                      const earnedCr = semItems.filter((g) => g.passed && !g.pending).reduce((s, g) => s + g.credits, 0);
                      const gCr = graded.reduce((s, g) => s + g.credits, 0);
                      const gpa4 = gCr > 0 ? graded.reduce((s, g) => s + g.score4 * g.credits, 0) / gCr : null;
                      const gpa10 = gCr > 0 ? graded.reduce((s, g) => s + g.score10 * g.credits, 0) / gCr : null;

                      return (
                        <section key={sem} className="space-y-2">
                          <div className="p-2.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-extrabold text-sky-200 truncate">{sem}</p>
                              <p className="text-[10px] text-zinc-300">
                                TC: <b>{earnedCr}/{totalCr}</b>
                              </p>
                            </div>
                            {gpa4 !== null && gpa10 !== null ? (
                              <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold">
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200">
                                  Hệ 4: {gpa4.toFixed(2)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200">
                                  Hệ 10: {gpa10.toFixed(2)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-zinc-400 font-semibold shrink-0">
                                {semItems.every((g) => g.exempt) ? "Miễn học" : "Chưa có điểm"}
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {semItems.map((g) => (
                              <div
                                key={g.id}
                                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                                  g.letter === "F"
                                    ? "bg-rose-950/30 border-rose-500/30"
                                    : g.pending
                                      ? "bg-[#121a2d] border-white/10"
                                      : "bg-[#162038] border-white/10"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-white truncate">{g.courseName}</p>
                                  <p className="text-[10px] text-zinc-400">
                                    {g.credits} TC{g.note ? ` • ${g.note}` : ""}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <p
                                    className={`text-sm font-black ${
                                      g.letter === "F"
                                        ? "text-rose-400"
                                        : g.exempt
                                          ? "text-sky-300"
                                          : g.pending
                                            ? "text-zinc-400 text-[10px] font-semibold"
                                            : "text-amber-300"
                                    }`}
                                  >
                                    {g.exempt ? "Miễn" : g.pending ? "Chưa có điểm" : g.letter}
                                  </p>
                                  {!g.exempt && !g.pending && (
                                    <p className="text-[10px] text-zinc-300">
                                      {g.score10.toFixed(2)} • {g.score4.toFixed(1)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </>
              );
            })()
          ) : serviceId === "attendance" && portal ? (
            portal.attendance.length === 0 ? (
              <EmptyPortalNotice label="dữ liệu điểm danh" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (
              <div className="space-y-2.5">
                {portal.attendance.map((a) => {
                  const hasAbsence = a.absentExcused > 0 || a.absentUnexcused > 0;
                  const warn = a.absentUnexcused >= 1;
                  return (
                    <div
                      key={a.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                        warn
                          ? "bg-rose-950/30 border-rose-500/30"
                          : "bg-[#162038] border-white/10"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{a.courseName}</p>
                        <p className="text-[10px] text-zinc-400">
                          {a.semester ? `${a.semester} • ` : ""}
                          {a.credits ? `${a.credits} TC • ` : ""}
                          {a.courseCode}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            warn
                              ? "bg-rose-500/25 text-rose-200"
                              : hasAbsence
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {a.absentUnexcused > 0
                            ? `KP: ${a.absentUnexcused} tiết`
                            : a.absentExcused > 0
                              ? `CP: ${a.absentExcused} tiết`
                              : "Đủ tiết"}
                        </span>
                        {(a.absentExcused > 0 && a.absentUnexcused > 0) && (
                          <p className="text-[9px] text-zinc-400 mt-0.5">
                            Phép: {a.absentExcused} tiết
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (serviceId === "tuition" || serviceId === "debt") && portal ? (
            portal.tuition.length === 0 ? (
              <EmptyPortalNotice label="dữ liệu học phí / công nợ" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (() => {
              const sems = Array.from(new Set(portal.tuition.map((t) => t.semester)));
              const filtered = gradeSem === "ALL" ? portal.tuition : portal.tuition.filter((t) => t.semester === gradeSem);
              const totalDue = filtered.reduce((s, t) => s + Math.max(0, t.amount - t.paid), 0);
              const totalPaid = filtered.reduce((s, t) => s + t.paid, 0);
              return (
                <>
                  <div className="p-3.5 rounded-2xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] text-cyan-200">
                        {gradeSem === "ALL" ? "Công nợ tất cả các kỳ" : `Công nợ ${gradeSem}`}
                      </p>
                      <p className="text-lg font-black text-white">{fmtVnd(totalDue)}</p>
                      <p className="text-[10px] text-emerald-300">Đã nộp: {fmtVnd(totalPaid)}</p>
                    </div>
                    <CreditCard className="w-7 h-7 text-cyan-300 shrink-0" />
                  </div>
                  {totalDue > 0 && (
                    <div className="p-3.5 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 space-y-1.5">
                      <p className="text-[11px] font-bold text-indigo-200">
                        Chuyển khoản học phí / học lại / cải thiện
                      </p>
                      <p className="text-[10px] text-zinc-300">
                        Nội dung CK: <code className="text-sky-200">{user.studentId} {user.fullName} HOC PHI</code>
                      </p>
                      <p className="text-[10px] text-zinc-300">
                        Số tiền cần thanh toán: <b className="text-amber-300">{fmtVnd(totalDue)}</b>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(`${user.studentId} ${user.fullName} HOC PHI`);
                          setMsg({ ok: true, text: "Đã sao chép nội dung chuyển khoản." });
                        }}
                        className="px-3 py-1 rounded-full bg-indigo-400 text-black font-bold text-[10px] cursor-pointer"
                      >
                        Sao chép nội dung CK
                      </button>
                    </div>
                  )}
                  {sems.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {["ALL", ...sems].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setGradeSem(s)}
                          className={`px-2.5 py-1 rounded-full border text-[10px] font-bold cursor-pointer ${
                            gradeSem === s
                              ? "bg-cyan-500/25 border-cyan-400/50 text-cyan-200"
                              : "bg-black/30 border-white/10 text-zinc-400"
                          }`}
                        >
                          {s === "ALL" ? "Tất cả kỳ" : s}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="space-y-2">
                    {filtered.map((t) => (
                      <div key={t.id} className="p-3 rounded-2xl bg-[#162038] border border-white/10 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-white leading-snug">{t.description}</p>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              t.status === "PAID"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {t.status === "PAID" ? "Đã nộp" : "Chưa nộp"}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400">
                          {t.semester}{t.dueDate ? ` • ${t.dueDate}` : ""}
                        </p>
                        <p className="text-xs font-semibold text-cyan-300">{fmtVnd(t.amount)}</p>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()
          ) : serviceId === "curriculum" && portal ? (
            portal.curriculum.length === 0 ? (
              <EmptyPortalNotice label="dữ liệu chương trình khung" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (
              <div className="space-y-3">
                {Array.from(new Set(portal.curriculum.map((c) => c.semester)))
                  .sort((a, b) => a - b)
                  .map((sem) => {
                    const semCourses = portal.curriculum.filter((c) => c.semester === sem);
                    const totalCr = semCourses.reduce((s, c) => s + c.credits, 0);
                    return (
                      <section key={sem} className="space-y-1.5">
                        <div className="flex items-center justify-between px-2 py-1 rounded-xl bg-orange-500/10 border border-orange-400/20 text-[10px] font-bold text-orange-200">
                          <span>Học kỳ {sem}</span>
                          <span>{totalCr} TC</span>
                        </div>
                        {semCourses.map((c) => (
                          <div key={c.id} className="p-3 rounded-2xl bg-[#162038] border border-white/10 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">{c.courseName}</p>
                              <p className="text-[10px] text-zinc-400">
                                {c.courseCode} • {c.credits} TC
                                {c.theoryHours !== undefined ? ` • LT ${c.theoryHours} / TH ${c.labHours ?? 0}` : ""}
                              </p>
                            </div>
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                c.status === "DONE"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-white/10 text-zinc-400"
                              }`}
                            >
                              {c.status === "DONE" ? "Đạt" : "Chưa đạt"}
                            </span>
                          </div>
                        ))}
                      </section>
                    );
                  })}
              </div>
            )
          ) : serviceId === "conduct" && portal ? (
            portal.conduct.length === 0 ? (
              <EmptyPortalNotice label="dữ liệu điểm rèn luyện" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (
              <div className="space-y-2.5">
                {portal.conduct.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-2xl bg-[#162038] border border-white/10 space-y-2">
                    <div className="flex justify-between items-center">
                      <p className="font-bold text-white">{r.semester}</p>
                      <span className="text-xs font-black text-indigo-300">
                        {r.score}đ • {r.rank}
                      </span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-zinc-300 list-disc list-inside">
                      {r.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )
          ) : serviceId === "achievements" && portal ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-white/10 bg-[#121a2d] overflow-x-auto">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-sky-500/15 border-b border-white/10 text-sky-200">
                      <th className="px-2 py-2 whitespace-nowrap">STT</th>
                      <th className="px-2 py-2 whitespace-nowrap">Tên hoạt động</th>
                      <th className="px-2 py-2 whitespace-nowrap">Số buổi</th>
                      <th className="px-2 py-2 whitespace-nowrap">Điểm danh</th>
                      <th className="px-2 py-2 whitespace-nowrap">Điểm KT</th>
                      <th className="px-2 py-2 whitespace-nowrap">Xếp loại</th>
                      <th className="px-2 py-2 whitespace-nowrap">Khảo sát</th>
                      <th className="px-2 py-2 whitespace-nowrap">Kết quả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {portal.achievements.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-3 py-6 text-center text-zinc-400 font-semibold">
                          Không có dữ liệu hiển thị
                        </td>
                      </tr>
                    ) : (
                      portal.achievements.map((ac, idx) => (
                        <tr key={ac.id} className="border-t border-white/5 text-zinc-200">
                          <td className="px-2 py-2">{idx + 1}</td>
                          <td className="px-2 py-2 font-semibold text-white">{ac.title}</td>
                          <td className="px-2 py-2" colSpan={6}>
                            {ac.description}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-3 text-[10px] text-zinc-400 px-1">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Đạt / Đã khảo sát
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" /> Không đạt / Chưa khảo sát
                </span>
              </div>
            </div>
          ) : serviceId === "extra_register" && portal ? (() => {
            const list = (portal.extraActivities ?? []).filter((a) => a.status === extraTab);
            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/40 border border-white/10 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setExtraTab("OPEN")}
                    className={`py-2 rounded-xl cursor-pointer transition ${
                      extraTab === "OPEN" ? "bg-amber-500/25 text-amber-200" : "text-zinc-400"
                    }`}
                  >
                    Chờ đăng ký ({(portal.extraActivities ?? []).filter((a) => a.status === "OPEN").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtraTab("REGISTERED")}
                    className={`py-2 rounded-xl cursor-pointer transition ${
                      extraTab === "REGISTERED" ? "bg-emerald-500/25 text-emerald-200" : "text-zinc-400"
                    }`}
                  >
                    Đã đăng ký ({(portal.extraActivities ?? []).filter((a) => a.status === "REGISTERED").length})
                  </button>
                </div>

                {list.length === 0 ? (
                  <EmptyPortalNotice
                    label={extraTab === "OPEN" ? "hoạt động ngoại khóa chờ đăng ký" : "hoạt động ngoại khóa đã đăng ký"}
                    page={pageData}
                    epuActive={portal.epuSessionActive}
                  />
                ) : (
                  <div className="space-y-2.5">
                    {list.map((act) => {
                      const pct = act.capacity > 0 ? Math.min(100, Math.round((act.registered / act.capacity) * 100)) : 0;
                      return (
                        <div key={act.id} className="p-3.5 rounded-2xl bg-[#162038] border border-white/10 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-white leading-snug">{act.name}</p>
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                act.status === "REGISTERED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : act.full
                                    ? "bg-rose-500/20 text-rose-300"
                                    : "bg-sky-500/20 text-sky-300"
                              }`}
                            >
                              {act.status === "REGISTERED" ? "Đã ĐK" : act.full ? "Đã đầy" : "Đang mở"}
                            </span>
                          </div>
                          {(act.startDate || act.endDate) && (
                            <p className="text-[10px] text-zinc-400">
                              Đăng ký: {act.startDate} → {act.endDate}
                            </p>
                          )}
                          {act.capacity > 0 && (
                            <div className="space-y-1">
                              <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${act.full ? "bg-rose-500" : "bg-amber-400"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <p className="text-[10px] text-zinc-300">
                                Số lượng: <b>{act.registered}/{act.capacity}</b>
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })() : serviceId === "receipt" && portal ? (
            portal.receipts.length === 0 ? (
              <EmptyPortalNotice label="phiếu thu tổng hợp" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (
              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] text-emerald-200 font-semibold">Tổng cộng ({portal.receipts.length} phiếu thu)</p>
                    <p className="text-lg font-black text-white">
                      {fmtVnd(portal.receipts.reduce((acc, rc) => acc + rc.amount, 0))}
                    </p>
                  </div>
                  <CreditCard className="w-6 h-6 text-emerald-300" />
                </div>
                {portal.receipts.map((rc) => (
                  <div key={rc.id} className="p-3.5 rounded-2xl bg-[#162038] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">Phiếu #{rc.code}</span>
                      <span className="text-xs font-black text-emerald-300 shrink-0">{fmtVnd(rc.amount)}</span>
                    </div>
                    <p className="text-[10px] text-zinc-300">
                      {rc.method}{rc.invoiceType ? ` • ${rc.invoiceType}` : ""}{rc.invoiceCode ? ` • HĐ: ${rc.invoiceCode}` : ""}
                    </p>
                    <p className="text-[10px] text-zinc-500">{rc.date}</p>
                  </div>
                ))}
              </div>
            )
          ) : serviceId === "receipt_single" && portal ? (
            portal.receiptsSingle.length === 0 ? (
              <EmptyPortalNotice label="phiếu thu / lịch sử thanh toán" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (() => {
              const successList = portal.receiptsSingle.filter((rc) => rc.status !== "Đã hủy");
              const successTotal = successList.reduce((acc, rc) => acc + rc.amount, 0);
              return (
                <div className="space-y-2.5">
                  <div className="p-3.5 rounded-2xl bg-teal-500/15 border border-teal-400/25 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-teal-200 font-semibold">
                        Đã thanh toán thành công ({successList.length}/{portal.receiptsSingle.length} giao dịch)
                      </p>
                      <p className="text-lg font-black text-white">{fmtVnd(successTotal)}</p>
                    </div>
                    <CreditCard className="w-6 h-6 text-teal-300" />
                  </div>
                  {portal.receiptsSingle.map((rc) => {
                    const cancelled = rc.status === "Đã hủy";
                    return (
                      <div
                        key={rc.id}
                        className={`p-3.5 rounded-2xl border space-y-1.5 ${
                          cancelled
                            ? "bg-rose-950/25 border-rose-500/25"
                            : "bg-[#162038] border-white/10"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-white leading-snug">{rc.description}</p>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              cancelled
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {rc.status || "Thành công"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="text-zinc-400">{rc.date}</span>
                          <span className={`font-black text-xs ${cancelled ? "text-zinc-400 line-through" : "text-teal-300"}`}>
                            {fmtVnd(rc.amount)}
                          </span>
                        </div>
                        {rc.code && (
                          <p className="text-[9px] font-mono text-zinc-500 truncate">Mã đơn: {rc.code}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : serviceId === "forms" && portal ? (
            <>
              <PortalPageViewer page={pageData} />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await runPost(
                    "/api/portal/forms",
                    { type: formType, reason: formReason },
                    "Đã gửi đề xuất biểu mẫu."
                  );
                  if (ok) setFormReason("");
                }}
                className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-2"
              >
                <p className="font-bold text-white flex items-center gap-1.5">
                  <FilePlus2 className="w-4 h-4 text-orange-300" /> Tạo yêu cầu mới
                </p>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value)}
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option>Giấy xác nhận sinh viên</option>
                  <option>Bảng điểm học tập có dấu</option>
                  <option>Đăng ký phòng tự học nhóm</option>
                  <option>Đề nghị phúc khảo điểm thi</option>
                </select>
                <textarea
                  required
                  rows={2}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  placeholder="Lý do / ghi chú chi tiết..."
                  className="w-full bg-zinc-950 border border-white/15 rounded-xl p-2.5 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 rounded-full bg-orange-400 text-black font-bold text-xs cursor-pointer"
                >
                  Gửi đề xuất
                </button>
              </form>
              <div className="space-y-2">
                {portal.forms.map((f) => (
                  <div key={f.id} className="p-3 rounded-2xl bg-[#162038] border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-white">{f.type}</p>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          f.status === "APPROVED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : f.status === "REJECTED"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {f.status === "APPROVED" ? "Đã duyệt" : f.status === "REJECTED" ? "Từ chối" : "Chờ duyệt"}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-200">{f.reason}</p>
                    {canReviewForms && f.status === "PENDING" && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runPost("/api/portal/forms", { id: f.id, status: "APPROVED" }, "Đã duyệt.", "PATCH")
                          }
                          className="flex-1 py-1.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 font-bold text-[10px] cursor-pointer"
                        >
                          Duyệt
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runPost("/api/portal/forms", { id: f.id, status: "REJECTED" }, "Đã từ chối.", "PATCH")
                          }
                          className="flex-1 py-1.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/40 font-bold text-[10px] cursor-pointer"
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : serviceId === "news" && portal ? (
            portal.news.length === 0 ? (
              <EmptyPortalNotice label="tin tức từ sv.epu.edu.vn" page={pageData} epuActive={portal.epuSessionActive} />
            ) : (
              portal.news.map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl bg-[#162038] border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200">
                      {n.category}
                    </span>
                    <span className="text-[10px] text-zinc-400">{n.publishedAt}</span>
                  </div>
                  <p className="font-bold text-white leading-snug">{n.title}</p>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">{n.summary}</p>
                </div>
              ))
            )
          ) : serviceId === "survey" && portal ? (
            <>
              <PortalPageViewer page={pageData} />
              {portal.surveys.length > 0 ? (
                <div className="space-y-3">
                  {portal.surveys.map((sv) => {
                    const picked = sv.completedBy[user.id];
                    return (
                      <div key={sv.id} className="p-3.5 rounded-2xl bg-[#162038] border border-white/10 space-y-2">
                        <p className="font-bold text-white">{sv.title}</p>
                        <div className="flex flex-col gap-1.5 pt-1">
                          {sv.options.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runPost("/api/portal/surveys", { surveyId: sv.id, option: opt }, `Đã chọn "${opt}".`)
                              }
                              className={`py-2 px-3 rounded-xl border text-left text-[11px] font-semibold flex items-center justify-between cursor-pointer ${
                                picked === opt
                                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                                  : "bg-black/30 border-white/10 text-zinc-200"
                              }`}
                            >
                              <span>{opt}</span>
                              {picked === opt && <CheckCircle2 className="w-3.5 h-3.5" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : !pageData?.tables.some((t) => t.rows.length > 0) ? (
                <EmptyPortalNotice label="phiếu khảo sát" page={pageData} epuActive={portal.epuSessionActive} />
              ) : null}
            </>
          ) : serviceId === "reminder" && portal ? (() => {
            const list =
              remFilter === "ALL"
                ? portal.reminders
                : portal.reminders.filter((r) => r.filterGroup === remFilter);
            return (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/40 border border-white/10 text-[10px] font-bold">
                  {(
                    [
                      { id: "ALL", label: `Tất cả (${portal.reminders.length})` },
                      { id: "UNREAD", label: "Mới & chưa xem" },
                      { id: "EXPIRED", label: "Hết hạn" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRemFilter(tab.id)}
                      className={`py-2 rounded-xl cursor-pointer ${
                        remFilter === tab.id ? "bg-sky-500/25 text-sky-200" : "text-zinc-400"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {list.length === 0 ? (
                  <EmptyPortalNotice label="ghi chú nhắc nhở" page={pageData} epuActive={portal.epuSessionActive} />
                ) : (
                  list.map((r) => (
                    <div
                      key={r.id}
                      className={`p-3.5 rounded-2xl border space-y-1 ${
                        r.priority === "HIGH"
                          ? "bg-rose-950/35 border-rose-400/40"
                          : "bg-[#162038] border-white/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            r.priority === "HIGH"
                              ? "bg-rose-500/25 text-rose-200"
                              : "bg-white/10 text-zinc-200"
                          }`}
                        >
                          {r.targetClass}
                        </span>
                        <span className="text-[10px] text-rose-300 font-semibold">{r.dueAt}</span>
                      </div>
                      <p className="font-bold text-white leading-snug">{r.title}</p>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">{r.content}</p>
                    </div>
                  ))
                )}
              </div>
            );
          })() : serviceId === "profile_update" && portal ? (
            <div className="space-y-3">
              {(["academic", "personal"] as const).map((section) => {
                const fields = portal.studentDetails.filter((field) => field.section === section);
                return <section key={section} className="rounded-2xl border border-white/10 bg-[#121a2d] p-3.5"><h3 className="mb-3 text-sm font-black text-sky-200">{section === "academic" ? "Thông tin học vấn" : "Thông tin cá nhân"}</h3>{fields.length === 0 ? <p className="text-xs text-zinc-400">Chưa có dữ liệu từ sv.epu.edu.vn.</p> : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{fields.map((field) => <div key={`${field.label}-${field.value}`} className="rounded-xl bg-white/[0.03] px-3 py-2"><p className="text-[10px] text-zinc-500">{field.label}</p><p className="text-xs font-semibold text-zinc-100">{field.value}</p></div>)}</div>}</section>;
              })}
            </div>
          ) : serviceId === "card" ? (
            <EpuidCard
              user={user}
              face={cardFace}
              onChangeFace={setCardFace}
              onShare={() => {
                void navigator.clipboard?.writeText(
                  `${user.fullName} • MSSV: ${user.studentId} • Lớp: ${user.className} • ĐH Điện lực`
                );
                setMsg({ ok: true, text: "Đã sao chép thông tin thẻ sinh viên." });
              }}
              onDownload={() =>
                setMsg({ ok: true, text: "Dùng chụp màn hình hoặc xuất dữ liệu cá nhân trong Cài đặt." })
              }
              onInfo={() => setCardFace((f) => (f === "front" ? "back" : "front"))}
            />
          ) : serviceId === "course_reg" && portal ? (
            portal.registeredCourses && portal.registeredCourses.length > 0 && !showDkhpLogin ? (
              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-indigo-200 font-semibold">
                      Đã đăng ký ({portal.registeredCourses.length} học phần)
                    </p>
                    <p className="text-base font-black text-white">
                      {portal.registeredCourses.reduce((s, c) => s + c.credits, 0)} TC •{" "}
                      {fmtVnd(portal.registeredCourses.reduce((s, c) => s + c.fee, 0))}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDkhpLogin(true)}
                    className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold text-sky-200 cursor-pointer shrink-0"
                  >
                    Cập nhật
                  </button>
                </div>
                {portal.registeredCourses.map((c) => (
                  <div key={c.id} className="p-3 rounded-2xl bg-[#162038] border border-white/10 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-white leading-snug">{c.courseName}</p>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
                        {c.classStatus}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400">
                      {c.classCode} • {c.expectedClass} • {c.credits} TC
                      {c.labGroup ? ` • Nhóm TH ${c.labGroup}` : ""}
                    </p>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-zinc-400">
                        {c.regStatus} • {c.regDate}
                      </span>
                      <span className="font-bold text-cyan-300">{fmtVnd(c.fee)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <DkhpLoginCard
                defaultStudentId={user.studentId}
                onSuccess={async (okText) => {
                  await onRefreshPortal();
                  setShowDkhpLogin(false);
                  setMsg({ ok: true, text: okText });
                }}
              />
            )
          ) : (
            <EmptyPortalNotice
              label={TITLES[serviceId].toLowerCase()}
              page={pageData}
              epuActive={portal?.epuSessionActive}
            />
          )}

          {SERVICE_PORTAL_LINKS[serviceId]?.[0] && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
              {SERVICE_PORTAL_LINKS[serviceId].map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-zinc-400 hover:text-sky-300 transition"
                >
                  <ExternalLink className="w-3 h-3" /> {link.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
