"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, ShieldCheck, X } from "lucide-react";
import { ALL_ROLES, PERMISSION_LABELS, ROLE_PERMISSIONS } from "@/lib/rbac";
import { ROLE_META, type AuditLogEntry, type PublicUser, type Role } from "../types";

interface RbacPanelModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
}

export default function RbacPanelModal({
  open,
  onClose,
  currentUser,
  onUserUpdated,
}: RbacPanelModalProps) {
  const canManageUsers = currentUser.permissions.includes("users:manage");
  const canReadAudit = currentUser.permissions.includes("audit:read");
  const isAdminView = canManageUsers || canReadAudit;

  const [tab, setTab] = useState<"matrix" | "users" | "audit">(
    isAdminView ? "users" : "matrix"
  );
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadOverview = useCallback(async () => {
    if (!isAdminView) return;
    try {
      const res = await fetch("/api/admin/overview");
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users ?? []);
      setLogs(data.auditLogs ?? []);
      setStats(data.stats ?? null);
    } catch {
      // ignore transient error
    }
  }, [isAdminView]);

  useEffect(() => {
    if (!open || !isAdminView) return;
    const id = setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => clearTimeout(id);
  }, [open, isAdminView, loadOverview]);

  if (!open) return null;

  const updateUserFlag = async (
    userId: string,
    patch: { role?: Role; suspended?: boolean; isHidden?: boolean; revokeSession?: boolean },
    okMsg: string
  ) => {
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: data?.error?.message ?? "Cập nhật thất bại." });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
      if (userId === currentUser.id) onUserUpdated(data.user);
      setFeedback({ ok: true, text: okMsg });
      void loadOverview();
    } catch {
      setFeedback({ ok: false, text: "Lỗi kết nối." });
    }
  };

  const handleRoleChange = (userId: string, role: Role) =>
    updateUserFlag(userId, { role }, `Đã cập nhật vai trò → ${role}.`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Phân quyền RBAC và Quản trị"
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50"
    >
      <div className="bg-[#0e1526] border border-white/15 rounded-t-[32px] sm:rounded-[32px] w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Phân quyền RBAC & Quản trị</h2>
              <p className="text-[10px] text-zinc-400">
                Vai trò hiện tại: {ROLE_META[currentUser.role].label} ({currentUser.permissions.length} quyền)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/40 border border-white/10 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setTab("matrix")}
              className={`py-2 rounded-xl cursor-pointer ${
                tab === "matrix" ? "bg-emerald-500/20 text-emerald-200" : "text-zinc-400"
              }`}
            >
              Ma trận quyền
            </button>
            <button
              type="button"
              disabled={!canManageUsers}
              onClick={() => setTab("users")}
              className={`py-2 rounded-xl cursor-pointer disabled:opacity-40 ${
                tab === "users" ? "bg-sky-500/20 text-sky-200" : "text-zinc-400"
              }`}
            >
              Người dùng
            </button>
            <button
              type="button"
              disabled={!canReadAudit}
              onClick={() => setTab("audit")}
              className={`py-2 rounded-xl cursor-pointer disabled:opacity-40 ${
                tab === "audit" ? "bg-rose-500/20 text-rose-200" : "text-zinc-400"
              }`}
            >
              Audit Log
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mx-4 mt-3 px-3 py-2 rounded-xl text-[11px] border ${
              feedback.ok
                ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                : "bg-rose-500/15 border-rose-400/30 text-rose-200"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
          {tab === "matrix" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {ALL_ROLES.map((r) => (
                  <div
                    key={r}
                    className={`p-2.5 rounded-2xl border ${ROLE_META[r].colorClass}`}
                  >
                    <p className="font-bold text-[11px]">{ROLE_META[r].label}</p>
                    <p className="text-[10px] opacity-85 mt-0.5 leading-snug">
                      {ROLE_META[r].desc}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {Object.entries(PERMISSION_LABELS).map(([perm, label]) => (
                  <div
                    key={perm}
                    className="p-2.5 rounded-xl bg-[#162038] border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white text-[11px]">{label}</span>
                      <code className="text-[9px] text-zinc-400">{perm}</code>
                    </div>
                    <div className="flex gap-1.5">
                      {ALL_ROLES.map((role) => {
                        const granted = ROLE_PERMISSIONS[role].includes(
                          perm as keyof typeof PERMISSION_LABELS
                        );
                        return (
                          <span
                            key={role}
                            className={`text-[9px] px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 font-bold ${
                              granted
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-white/5 text-zinc-600"
                            }`}
                          >
                            {granted && <Check className="w-2.5 h-2.5" />}
                            {ROLE_META[role].short}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "users" && canManageUsers && (
            <div className="space-y-3">
              {stats && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-2xl bg-sky-500/15 border border-sky-400/25">
                    <p className="text-base font-black text-white">{stats.totalUsers}</p>
                    <p className="text-[9px] text-sky-200">Tài khoản</p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-400/25">
                    <p className="text-base font-black text-white">{stats.totalForms}</p>
                    <p className="text-[9px] text-amber-200">Biểu mẫu</p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/25">
                    <p className="text-base font-black text-white">{stats.totalReminders}</p>
                    <p className="text-[9px] text-emerald-200">Nhắc nhở</p>
                  </div>
                </div>
              )}

              {users.map((u) => (
                <div
                  key={u.id}
                  className="p-3 rounded-2xl bg-[#162038] border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{u.fullName}</p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {u.email} • {u.campus}
                      </p>
                    </div>
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${ROLE_META[u.role].colorClass}`}
                    >
                      {ROLE_META[u.role].short}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor={`role-${u.id}`} className="text-[10px] text-zinc-400">
                      Vai trò:
                    </label>
                    <select
                      id={`role-${u.id}`}
                      value={u.role}
                      onChange={(e) => void handleRoleChange(u.id, e.target.value as Role)}
                      className="flex-1 bg-zinc-950 border border-white/15 rounded-xl px-2.5 py-1.5 text-[11px] text-white"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label} ({r})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateUserFlag(
                            u.id,
                            { suspended: !u.suspended },
                            u.suspended ? `Đã mở khóa ${u.fullName}.` : `Đã khóa ${u.fullName}.`
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                          u.suspended
                            ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                            : "bg-rose-500/20 border-rose-400/40 text-rose-200"
                        }`}
                      >
                        {u.suspended ? "Mở khóa TK" : "Khóa TK"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void updateUserFlag(
                          u.id,
                          { isHidden: !u.isHidden },
                          u.isHidden ? `Đã hiện ${u.fullName} trên Match.` : `Đã ẩn danh ${u.fullName} khỏi Match/tìm kiếm.`
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                        u.isHidden
                          ? "bg-purple-500/25 border-purple-400/40 text-purple-200"
                          : "bg-white/5 border-white/15 text-zinc-300"
                      }`}
                    >
                      {u.isHidden ? "Đang ẩn danh" : "Ẩn danh"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateUserFlag(
                          u.id,
                          { revokeSession: true },
                          `Đã thu hồi phiên EPU của ${u.fullName}.`
                        )
                      }
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-amber-500/15 border-amber-400/30 text-amber-200 cursor-pointer"
                    >
                      Thu hồi phiên
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "audit" && canReadAudit && (
            <div className="space-y-2">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-xl bg-[#162038] border border-white/10 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[10px] font-bold text-sky-300">{entry.action}</code>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        entry.outcome === "SUCCESS"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : entry.outcome === "DENIED"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {entry.outcome}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-300">{entry.actorEmail}</p>
                  {entry.meta && <p className="text-[10px] text-zinc-400">{entry.meta}</p>}
                  <p className="text-[9px] text-zinc-500">
                    {new Date(entry.createdAt).toLocaleString("vi-VN")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
