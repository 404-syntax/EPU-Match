"use client";

import React, { useState } from "react";
import { CalendarDays, Clock, Search, X } from "lucide-react";
import type {
  CampusCode,
  EpuSyncStatus,
  FreeSlotWindow,
  PublicUser,
  ScheduleSlot,
} from "../types";

const DAY_NAMES = ["", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "CN"];

interface ScheduleModalProps {
  open: boolean;
  onClose: () => void;
  slots: ScheduleSlot[];
  todayFreeSlots: FreeSlotWindow[];
  syncStatus: EpuSyncStatus | null;
  defaultCampus: CampusCode;
  defaultStudentId: string;
  onUpdated: (payload: {
    slots: ScheduleSlot[];
    todaySlots: ScheduleSlot[];
    todayFreeSlots: FreeSlotWindow[];
    syncStatus: EpuSyncStatus | null;
    user?: PublicUser;
  }) => void;
}

export default function ScheduleModal({
  open,
  onClose,
  slots,
  todayFreeSlots,
  syncStatus,
}: ScheduleModalProps) {
  const [subTab, setSubTab] = useState<"classes" | "exams">("classes");
  const [query, setQuery] = useState("");

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const match = (s: ScheduleSlot) =>
    !q ||
    s.subject.toLowerCase().includes(q) ||
    s.room.toLowerCase().includes(q) ||
    (s.courseCode ?? "").toLowerCase().includes(q);

  const classSlots = slots
    .filter((s) => s.type !== "EXAM" && match(s))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startPeriod - b.startPeriod);
  const examSlots = slots
    .filter((s) => s.type === "EXAM" && match(s))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lịch học và lịch thi OneUni"
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
    >
      <div className="bg-[#0e1526] border border-white/15 rounded-t-[32px] sm:rounded-[32px] w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-4 pb-3 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/20 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">Lịch học & Lịch thi</h2>
              <p className="text-[10px] text-emerald-400 truncate flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {syncStatus?.connected
                  ? "Tự động đồng bộ từ sv.epu.edu.vn"
                  : "Chưa có dữ liệu lịch"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/40 border border-white/10 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setSubTab("classes")}
              className={`py-2 rounded-xl transition cursor-pointer ${
                subTab === "classes" ? "bg-sky-500/25 text-sky-200" : "text-zinc-400"
              }`}
            >
              Lịch học ({classSlots.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("exams")}
              className={`py-2 rounded-xl transition cursor-pointer ${
                subTab === "exams" ? "bg-rose-500/25 text-rose-200" : "text-zinc-400"
              }`}
            >
              Lịch thi ({examSlots.length})
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm môn học, phòng, mã HP..."
              className="w-full bg-black/40 border border-white/10 rounded-full pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
          {subTab === "classes" && (
            <>
              {classSlots.length > 0 && todayFreeSlots.length > 0 && !q && (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 space-y-1">
                  <p className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Giờ rảnh hôm nay
                  </p>
                  <p className="text-[11px] text-emerald-100 leading-relaxed">
                    {todayFreeSlots.slice(0, 2).map((w) => w.label).join(" • ")}
                  </p>
                </div>
              )}

              {classSlots.length === 0 ? (
                <div className="text-center py-10 space-y-1">
                  <p className="text-xs font-semibold text-zinc-300">Chưa có buổi học phù hợp.</p>
                  <p className="text-[11px] text-zinc-500">
                    App tự đồng bộ lịch từ sv.epu.edu.vn sau khi đăng nhập.
                  </p>
                </div>
              ) : (
                classSlots.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-2xl bg-[#162038] border border-white/10 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-sky-400">
                        {DAY_NAMES[s.dayOfWeek] || "Lịch"} • Tiết {s.startPeriod}–{s.endPeriod} ({s.startTime}–{s.endTime})
                      </p>
                      <p className="text-xs font-bold text-white mt-0.5">{s.subject}</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {s.room} {s.lecturer ? `• ${s.lecturer}` : ""}
                      </p>
                    </div>
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        s.type === "LAB"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-sky-500/20 text-sky-300"
                      }`}
                    >
                      {s.type === "LAB" ? "TH" : "LT"}
                    </span>
                  </div>
                ))
              )}
            </>
          )}

          {subTab === "exams" && (
            examSlots.length === 0 ? (
              <p className="text-center text-xs text-zinc-400 py-10">
                Hiện chưa có lịch thi.
              </p>
            ) : (
              examSlots.map((ex) => (
                <div
                  key={ex.id}
                  className="p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/25 space-y-1"
                >
                  <p className="text-[10px] font-bold text-rose-300">
                    {ex.date ?? DAY_NAMES[ex.dayOfWeek]} • Tiết {ex.startPeriod}–{ex.endPeriod} ({ex.startTime}–{ex.endTime})
                  </p>
                  <p className="text-xs font-bold text-white">{ex.subject}</p>
                  <p className="text-[11px] text-zinc-300">{ex.room}</p>
                </div>
              ))
            )
          )}
        </div>
      </div>
    </div>
  );
}
