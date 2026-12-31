"use client";

import React, { useState } from "react";
import {
  Bell,
  Download,
  EyeOff,
  HelpCircle,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Settings,
  Shield,
  Trash2,
  UserX,
} from "lucide-react";
import type { UserSettings } from "../types";

type ProfileSettingsModalProps = {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onSaveSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
};

export default function ProfileSettingsModal({
  open,
  onClose,
  settings,
  onSaveSettings,
  onLogout,
  onDeleteAccount,
}: ProfileSettingsModalProps) {
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!open) return null;

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const toggle = (key: keyof UserSettings, value: boolean) => {
    void onSaveSettings({ [key]: value });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt EPU Match"
      className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
    >
      <div className="bg-zinc-900 border border-white/15 rounded-[28px] p-5 w-full max-w-sm max-h-[85vh] flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between shrink-0">
          <h3 className="text-base font-bold flex items-center gap-2 text-white">
            <Settings className="w-4 h-4 text-sky-400" /> Cài đặt & Quyền riêng tư
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-zinc-400 hover:text-white cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {toast && (
          <div
            role="status"
            className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium px-3 py-2 rounded-xl text-center shrink-0"
          >
            {toast}
          </div>
        )}

        <div className="overflow-y-auto space-y-4 pr-1 text-xs">
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-1">
              Bản đồ & Quyền riêng tư
            </p>
            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Chia sẻ vị trí Live GPS</p>
                  <p className="text-[10px] text-zinc-400">Chỉ bạn bè / Match mới thấy</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.shareLocation}
                onChange={(e) => toggle("shareLocation", e.target.checked)}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <EyeOff className="w-4 h-4 text-purple-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Chế độ Bóng ma (Ghost Mode)</p>
                  <p className="text-[10px] text-zinc-400">Ẩn vị trí của bạn trên bản đồ</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.ghostMode}
                onChange={(e) => toggle("ghostMode", e.target.checked)}
                className="w-4 h-4 accent-purple-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-indigo-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Chỉ gợi ý cùng cơ sở</p>
                  <p className="text-[10px] text-zinc-400">Ưu tiên CS1 hoặc CS2 của bạn</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.onlySameCampus}
                onChange={(e) => toggle("onlySameCampus", e.target.checked)}
                className="w-4 h-4 accent-indigo-500 cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-1">
              Thông báo & Trò chuyện
            </p>
            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Thông báo Match & Locket</p>
                  <p className="text-[10px] text-zinc-400">Báo khi có tin nhắn hoặc ảnh mới</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.pushNoti}
                onChange={(e) => toggle("pushNoti", e.target.checked)}
                className="w-4 h-4 accent-amber-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Moon className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Hiện trạng thái Online</p>
                  <p className="text-[10px] text-zinc-400">Hiển thị chấm xanh khi mở app</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showOnlineStatus}
                onChange={(e) => toggle("showOnlineStatus", e.target.checked)}
                className="w-4 h-4 accent-sky-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-pink-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white">Thông báo đã xem tin nhắn</p>
                  <p className="text-[10px] text-zinc-400">Hiển thị &quot;Đã xem&quot; khi chat</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.readReceipts}
                onChange={(e) => toggle("readReceipts", e.target.checked)}
                className="w-4 h-4 accent-pink-500 cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-1">
              Dữ liệu cá nhân & Tài khoản
            </p>
            <a
              href="/api/profile/export"
              className="w-full flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 hover:bg-zinc-800/70 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-semibold text-white">
                <Download className="w-4 h-4 text-sky-400" /> Xuất dữ liệu cá nhân (JSON)
              </span>
              <span className="text-zinc-500">Tải ›</span>
            </a>

            <button
              type="button"
              onClick={() => notify("Danh sách chặn đang trống (0 người)")}
              className="w-full flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 hover:bg-zinc-800/70 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-semibold text-white">
                <UserX className="w-4 h-4 text-zinc-400" /> Danh sách đã chặn
              </span>
              <span className="text-zinc-500">0 ›</span>
            </button>

            <button
              type="button"
              onClick={() => notify("EPU Match v2.0 • OneUni Sync & RBAC")}
              className="w-full flex items-center justify-between bg-zinc-950/70 p-3 rounded-2xl border border-white/5 hover:bg-zinc-800/70 transition cursor-pointer"
            >
              <span className="flex items-center gap-2.5 font-semibold text-white">
                <HelpCircle className="w-4 h-4 text-zinc-400" /> Phiên bản & Hỗ trợ
              </span>
              <span className="text-zinc-500">v2.0 ›</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full flex items-center justify-between bg-rose-950/30 p-3 rounded-2xl border border-rose-500/20 hover:bg-rose-950/50 transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-rose-300">
                  <Trash2 className="w-4 h-4" /> Xóa tài khoản & toàn bộ dữ liệu
                </span>
                <span className="text-rose-400">›</span>
              </button>
            ) : (
              <div className="p-3 rounded-2xl bg-rose-950/50 border border-rose-500/40 space-y-2">
                <p className="text-[11px] text-rose-200">
                  Hành động này sẽ xóa vĩnh viễn tài khoản, lịch học và tin nhắn của bạn.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-1.5 rounded-full bg-white/10 text-zinc-200 font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteAccount}
                    className="flex-1 py-1.5 rounded-full bg-rose-500 text-white font-bold cursor-pointer"
                  >
                    Xác nhận xóa
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2 shrink-0 pt-1">
          <button
            type="button"
            onClick={() => {
              notify("Đã lưu cấu hình.");
              onClose();
            }}
            className="w-full py-2.5 bg-white text-black rounded-full text-xs font-bold cursor-pointer hover:bg-zinc-200 transition"
          >
            Hoàn tất
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 bg-rose-500/15 text-rose-400 border border-rose-500/30 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-rose-500/25 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );
}
