"use client";

import React, { useState } from "react";
import {
  Bell,
  BellRing,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Coffee,
  Columns2,
  ExternalLink,
  FilePenLine,
  FilePlus2,
  FileSearch,
  FileText,
  IdCard,
  Megaphone,
  Newspaper,
  QrCode,
  Receipt,
  ReceiptText,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserPen,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import { EPU_LINKS } from "@/lib/epu-links";
import {
  ROLE_META,
  type EpuSyncStatus,
  type FreeSlotWindow,
  type PortalSnapshot,
  type PublicUser,
  type ScheduleSlot,
} from "../types";
import OneUniServiceModal, { type OneUniServiceId } from "./OneUniServiceModal";
import ScheduleModal from "./ScheduleModal";

const ONEUNI_TILES: {
  id: OneUniServiceId | "schedule";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  color: string;
  url?: string;
}[] = [
  { id: "grades", label: "Xem điểm", icon: FileText, iconBg: "bg-amber-500/20", color: "text-amber-300", url: EPU_LINKS.grades.url },
  { id: "schedule", label: "Lịch học/ lịch thi", icon: CalendarDays, iconBg: "bg-sky-500/20", color: "text-sky-400", url: EPU_LINKS.weeklySchedule.url },
  { id: "progress_schedule", label: "Lịch tiến độ", icon: CalendarRange, iconBg: "bg-sky-500/20", color: "text-cyan-300", url: EPU_LINKS.progressSchedule.url },
  { id: "attendance", label: "Thống kê điểm danh", icon: ClipboardCheck, iconBg: "bg-blue-500/20", color: "text-blue-400", url: EPU_LINKS.attendance.url },
  { id: "qr_attendance", label: "Điểm danh QR", icon: QrCode, iconBg: "bg-emerald-500/20", color: "text-emerald-300", url: EPU_LINKS.qrAttendance.url },
  { id: "course_reg", label: "ĐK học phần", icon: FilePenLine, iconBg: "bg-indigo-500/20", color: "text-indigo-300", url: EPU_LINKS.courseReg.url },
  { id: "tuition", label: "Thanh toán học phí", icon: Wallet, iconBg: "bg-cyan-500/20", color: "text-cyan-300", url: EPU_LINKS.tuition.url },
  { id: "debt", label: "Công nợ SV", icon: ReceiptText, iconBg: "bg-rose-500/20", color: "text-rose-300", url: EPU_LINKS.debt.url },
  { id: "debt_offset", label: "Khấu trừ dư nợ", icon: Scale, iconBg: "bg-amber-500/20", color: "text-amber-200", url: EPU_LINKS.debtOffset.url },
  { id: "receipt_single", label: "Phiếu thu", icon: Receipt, iconBg: "bg-teal-500/20", color: "text-teal-300", url: EPU_LINKS.receiptSingle.url },
  { id: "receipt", label: "Phiếu thu tổng hợp", icon: Receipt, iconBg: "bg-emerald-500/20", color: "text-emerald-300", url: EPU_LINKS.receipt.url },
  { id: "curriculum", label: "Chương trình khung", icon: BookMarked, iconBg: "bg-orange-500/20", color: "text-orange-400", url: EPU_LINKS.curriculum.url },
  { id: "grade_appeal", label: "Phúc khảo", icon: FileSearch, iconBg: "bg-pink-500/20", color: "text-pink-300", url: EPU_LINKS.gradeAppeal.url },
  { id: "conduct", label: "Rèn luyện", icon: Bell, iconBg: "bg-indigo-500/20", color: "text-indigo-300", url: EPU_LINKS.conduct.url },
  { id: "achievements", label: "HĐ ngoại khóa", icon: Trophy, iconBg: "bg-yellow-500/20", color: "text-yellow-400", url: EPU_LINKS.extraActivities.url },
  { id: "extra_register", label: "ĐK ngoại khóa", icon: Sparkles, iconBg: "bg-yellow-500/20", color: "text-amber-300", url: EPU_LINKS.extraRegister.url },
  { id: "forms", label: "Đề xuất biểu mẫu", icon: FilePlus2, iconBg: "bg-orange-500/20", color: "text-orange-300", url: EPU_LINKS.forms.url },
  { id: "profile_update", label: "Cập nhật thông tin", icon: UserPen, iconBg: "bg-blue-500/20", color: "text-sky-300", url: EPU_LINKS.profileUpdate.url },
  { id: "news", label: "Tin tức", icon: Newspaper, iconBg: "bg-amber-500/20", color: "text-amber-200" },
  { id: "survey", label: "Khảo sát", icon: ClipboardList, iconBg: "bg-sky-500/20", color: "text-sky-300", url: EPU_LINKS.survey.url },
  { id: "reminder", label: "Nhắc nhở SV", icon: BellRing, iconBg: "bg-rose-500/20", color: "text-rose-300", url: EPU_LINKS.reminder.url },
  { id: "card", label: "Thẻ SV", icon: IdCard, iconBg: "bg-blue-500/20", color: "text-blue-300", url: EPU_LINKS.profile.url },
];

const MATCH_MODES = [
  { id: "room", label: "Phòng trống", icon: Building2, iconBg: "bg-indigo-500/20", color: "text-indigo-400" },
  { id: "cafe", label: "Trùng tiết", icon: Coffee, iconBg: "bg-amber-500/20", color: "text-amber-400" },
  { id: "study", label: "Học nhóm", icon: BookOpen, iconBg: "bg-emerald-500/20", color: "text-emerald-400" },
  { id: "double", label: "Hẹn đôi 2v2", icon: Users, iconBg: "bg-rose-500/20", color: "text-rose-400" },
  { id: "sport", label: "Thể thao", icon: Trophy, iconBg: "bg-teal-500/20", color: "text-teal-400" },
  { id: "food", label: "Canteen", icon: Utensils, iconBg: "bg-orange-500/20", color: "text-orange-400" },
  { id: "events", label: "Sự kiện", icon: Megaphone, iconBg: "bg-fuchsia-500/20", color: "text-fuchsia-400" },
];

const DAY_SHORT = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];

interface OneUniTabProps {
  user: PublicUser;
  portal: PortalSnapshot | null;
  slots: ScheduleSlot[];
  todaySlots: ScheduleSlot[];
  todayFreeSlots: FreeSlotWindow[];
  syncStatus: EpuSyncStatus | null;
  activeModes: string[];
  onToggleMode: (id: string) => void;
  onScheduleUpdated: (payload: {
    slots: ScheduleSlot[];
    todaySlots: ScheduleSlot[];
    todayFreeSlots: FreeSlotWindow[];
    syncStatus: EpuSyncStatus | null;
    user?: PublicUser;
  }) => void;
  onRefreshPortal: () => Promise<void>;
  onGoMatch: (mode?: string) => void;
  onGoProfile: () => void;
}

export default function OneUniTab({
  user,
  portal,
  slots,
  todaySlots,
  todayFreeSlots,
  syncStatus,
  activeModes,
  onToggleMode,
  onScheduleUpdated,
  onRefreshPortal,
  onGoMatch,
  onGoProfile,
}: OneUniTabProps) {
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [openService, setOpenService] = useState<OneUniServiceId | null>(null);

  const upcomingSlots = slots.slice(0, 4);
  const pendingFormCount = portal?.forms.filter((f) => f.status === "PENDING").length ?? 0;
  const highReminderCount = portal?.reminders.filter((r) => r.priority === "HIGH").length ?? 0;

  const badgeFor = (id: string): string | null => {
    if (id === "grades" && portal && portal.grades.length > 0) return `${portal.gpa4}`;
    if (id === "forms" && pendingFormCount > 0) return `${pendingFormCount}`;
    if (id === "reminder" && highReminderCount > 0) return `${highReminderCount}`;
    return null;
  };

  return (
    <div className="p-4 space-y-5 bg-[#0b1120] min-h-full">
      {/* Header */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-full bg-gradient-to-br ${user.avatarGradient} flex items-center justify-center font-extrabold text-sm text-white border border-white/20 shadow-md shrink-0`}
          >
            {user.initials}
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold tracking-wide text-white uppercase truncate">
              {user.fullName}
            </h1>
            <span
              className={`inline-flex text-[9px] font-bold px-2 py-0.5 rounded-full border ${ROLE_META[user.role].colorClass}`}
            >
              {ROLE_META[user.role].label} • {user.className}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpenService("reminder")}
          className="relative w-11 h-11 rounded-full bg-[#161e2e] border border-white/10 flex items-center justify-center text-white hover:bg-[#1e293b] transition cursor-pointer shrink-0"
          aria-label="Nhắc nhở sinh viên"
        >
          <Bell className="w-5 h-5" />
          {highReminderCount > 0 && (
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 absolute top-2.5 right-2.5 border border-[#0b1120]" />
          )}
        </button>
      </div>

      {/* Stacked "Lịch hôm nay" card wired to real schedule */}
      <button
        type="button"
        onClick={() => setScheduleOpen(true)}
        className="w-full text-left relative pt-2.5 cursor-pointer group"
      >
        <div className="absolute top-0 left-5 right-5 h-6 rounded-t-2xl bg-[#101828] border border-b-0 border-white/10 opacity-60" />
        <div className="absolute top-1.5 left-2.5 right-2.5 h-6 rounded-t-2xl bg-[#121c2e] border border-b-0 border-white/15 opacity-80" />

        <div className="relative bg-[#131d30] group-hover:bg-[#17243b] transition border border-sky-400/25 rounded-[22px] p-4 flex items-center gap-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center shrink-0">
            <CalendarDays className="w-7 h-7 text-sky-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-400">Lịch hôm nay:</p>
              <span className="text-[10px] font-bold text-sky-300 inline-flex items-center gap-1">
                <RefreshCw className="w-3 h-3" />
                {syncStatus?.connected ? "EPU Live" : "Chưa đồng bộ"}
              </span>
            </div>
            {todaySlots.length > 0 ? (
              <>
                <p className="text-sm font-bold text-white leading-snug mt-0.5 truncate">
                  {todaySlots[0].subject}
                </p>
                <p className="text-[11px] text-emerald-300 mt-0.5 truncate">
                  Tiết {todaySlots[0].startPeriod}–{todaySlots[0].endPeriod} • {todaySlots[0].room}
                  {todaySlots.length > 1 ? ` (+${todaySlots.length - 1} buổi)` : ""}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-white leading-snug mt-0.5">
                  Hôm nay trống lịch học/thi
                </p>
                <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                  {todayFreeSlots[0]?.label ?? "Chạm để kết nối sv.epu.edu.vn / nhập .ics"}
                </p>
              </>
            )}
          </div>
        </div>
      </button>

      {/* OneUni Functions Grid */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-xl font-bold tracking-tight text-white">Chức năng OneUni</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onGoMatch()}
            className="w-9 h-9 rounded-full bg-white/10 border border-white/10 flex items-center justify-center text-zinc-200 hover:bg-white/15 cursor-pointer"
            aria-label="Mở Match"
          >
            <Columns2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoProfile}
            className="px-3.5 py-2 rounded-full bg-white/10 border border-white/10 flex items-center gap-1.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Tuỳ chỉnh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {ONEUNI_TILES.map((item) => {
          const Icon = item.icon;
          const badge = badgeFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === "schedule"
                  ? setScheduleOpen(true)
                  : setOpenService(item.id)
              }
              className="relative aspect-square rounded-[22px] p-2.5 border bg-[#141b2d] border-white/10 hover:bg-[#1c263b] hover:border-sky-400/40 flex flex-col items-center justify-center gap-2 text-center transition cursor-pointer"
            >
              {badge ? (
                <span className="absolute top-2 right-2 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-sky-500/25 text-sky-200 border border-sky-400/30">
                  {badge}
                </span>
              ) : item.url ? (
                <ExternalLink className="w-3 h-3 text-zinc-500 absolute top-2.5 right-2.5" />
              ) : null}
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.iconBg}`}>
                <Icon className={`w-6 h-6 ${item.color}`} />
              </div>
              <span className="text-[11px] font-medium text-zinc-100 leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* EPU Match mode toggles */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Chế độ kết nối EPU Match</h2>
          <button
            type="button"
            onClick={() => onGoMatch(activeModes.find((m) => MATCH_MODES.some((mm) => mm.id === m)))}
            className="text-xs font-semibold text-rose-400 hover:underline cursor-pointer"
          >
            Lọc Match ngay ›
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {MATCH_MODES.map((item) => {
            const Icon = item.icon;
            const enabled = activeModes.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={enabled}
                onClick={() => onToggleMode(item.id)}
                className={`aspect-square rounded-[22px] p-2.5 border flex flex-col items-center justify-center gap-2 text-center transition cursor-pointer ${
                  enabled
                    ? "bg-[#1c263b] border-rose-400/60 shadow-lg"
                    : "bg-[#141b2d] border-white/10 hover:bg-[#1a2338]"
                }`}
              >
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.iconBg}`}>
                  <Icon className={`w-6 h-6 ${item.color}`} />
                </div>
                <span className="text-[11px] font-medium text-zinc-100 leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Upcoming classes */}
      <div className="pt-2 space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base font-bold text-white">Lịch học sắp tới</h2>
          <button
            type="button"
            onClick={() => setScheduleOpen(true)}
            className="text-xs font-semibold text-sky-400 flex items-center gap-0.5 cursor-pointer hover:underline"
          >
            Xem tất cả <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {upcomingSlots.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[#141b2d] border border-white/10 text-center space-y-1">
              <p className="text-xs font-semibold text-zinc-200">Chưa có lịch học thật</p>
              <p className="text-[11px] text-zinc-400">
                Chạm thẻ &quot;Lịch hôm nay&quot; để đăng nhập sv.epu.edu.vn hoặc nhập file .ics.
              </p>
            </div>
          ) : (
            upcomingSlots.map((cls) => (
              <div
                key={cls.id}
                className="p-3.5 rounded-2xl bg-[#141b2d] border border-white/10 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-sky-400">
                    {DAY_SHORT[cls.dayOfWeek]} • Tiết {cls.startPeriod}–{cls.endPeriod} ({cls.startTime}–{cls.endTime})
                  </p>
                  <p className="text-xs font-bold text-white truncate mt-0.5">{cls.subject}</p>
                  <p className="text-[10px] text-zinc-400 mt-0.5 truncate">{cls.room}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onGoMatch("study")}
                  className="text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 cursor-pointer bg-emerald-500/20 text-emerald-300"
                >
                  {cls.type === "EXAM" ? "Ôn thi" : "Tìm bạn"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <ScheduleModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        slots={slots}
        todayFreeSlots={todayFreeSlots}
        syncStatus={syncStatus}
        defaultCampus={user.campus}
        defaultStudentId={user.studentId}
        onUpdated={onScheduleUpdated}
      />

      <OneUniServiceModal
        serviceId={openService}
        onClose={() => setOpenService(null)}
        user={user}
        portal={portal}
        onRefreshPortal={onRefreshPortal}
      />
    </div>
  );
}
