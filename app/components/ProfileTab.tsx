"use client";

import React, { useState } from "react";
import { Settings, ShieldCheck } from "lucide-react";
import { ROLE_META, THEMES, type MusicStatus, type PublicUser, type ThemeId, type UserSettings } from "../types";
import ProfileSettingsModal from "./ProfileSettingsModal";
import RbacPanelModal from "./RbacPanelModal";

const MUSIC_APPS = [
  { id: "Spotify", color: "bg-emerald-500 text-black", hint: "Đổi bài" },
  { id: "Apple Music", color: "bg-rose-500 text-white", hint: "Đổi bài" },
  { id: "YouTube Music", color: "bg-red-600 text-white", hint: "Đổi bài" },
  { id: "SoundCloud", color: "bg-orange-500 text-black", hint: "Đổi bài" },
  { id: "Zing MP3", color: "bg-purple-500 text-white", hint: "Đổi bài" },
];

interface ProfileTabProps {
  user: PublicUser;
  theme: ThemeId;
  onUpdateProfile: (patch: {
    theme?: ThemeId;
    details?: Record<string, string>;
    settings?: Partial<UserSettings>;
    music?: Partial<MusicStatus>;
  }) => Promise<void>;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export default function ProfileTab({
  user,
  theme,
  onUpdateProfile,
  onUserUpdated,
  onLogout,
  onDeleteAccount,
}: ProfileTabProps) {
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [songTitle, setSongTitle] = useState(user.music.title);
  const [songArtist, setSongArtist] = useState(user.music.artist);
  const [selectedDetail, setSelectedDetail] = useState<string | null>(null);
  const [detailInput, setDetailInput] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [showRbac, setShowRbac] = useState(false);

  const activeTheme = THEMES.find((t) => t.id === theme) || THEMES[0];
  const currentMusicApp = MUSIC_APPS.find((m) => m.id === user.music.app) || MUSIC_APPS[0];

  const handleSaveDetail = async () => {
    if (!selectedDetail) return;
    await onUpdateProfile({
      details: { [selectedDetail]: detailInput.trim() || "Chưa chọn" },
    });
    setDetailInput("");
    setSelectedDetail(null);
  };

  return (
    <div className="p-5 space-y-6 pb-28">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-bold text-xl tracking-tight">Hồ sơ EPU</h1>
          <p className="text-[11px] text-zinc-400 truncate">
            {user.fullName} • {user.studentId} • {user.campus}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRbac(true)}
            className={`px-2.5 py-1.5 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${ROLE_META[user.role].colorClass}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> {ROLE_META[user.role].short}
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="p-2 rounded-full bg-white/10 border border-white/10 text-zinc-200 hover:bg-white/20 transition cursor-pointer"
            aria-label="Cài đặt"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* RBAC Quick Entry */}
      <button
        type="button"
        onClick={() => setShowRbac(true)}
        className="w-full p-4 rounded-3xl bg-gradient-to-r from-emerald-500/15 via-sky-500/10 to-indigo-500/15 border border-emerald-400/30 flex items-center justify-between gap-3 text-left cursor-pointer hover:brightness-110 transition"
      >
        <div>
          <p className="text-xs font-bold text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Phân quyền RBAC ({ROLE_META[user.role].label})
          </p>
          <p className="text-[11px] text-zinc-300 mt-0.5">
            {user.permissions.includes("users:manage")
              ? "Quản lý vai trò người dùng, duyệt biểu mẫu & Audit Log."
              : "Xem ma trận phân quyền tài khoản của bạn."}
          </p>
        </div>
        <span className="text-xs font-bold text-emerald-300 shrink-0">Mở ›</span>
      </button>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Giao diện tùy chọn</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void onUpdateProfile({ theme: t.id })}
              className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition ${
                theme === t.id ? "border-white/50 bg-white/10" : "border-white/10 bg-white/5"
              }`}
            >
              <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${t.preview} shrink-0`} />
              <span className="text-xs font-semibold">{t.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Thông tin chi tiết</h2>
        <div className={`${activeTheme.card} border border-white/10 rounded-3xl divide-y divide-white/5 overflow-hidden`}>
          {Object.entries(user.details).map(([label, val]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setDetailInput(val === "Chưa chọn" ? "" : val);
                setSelectedDetail(label);
              }}
              className="w-full px-4 py-3.5 flex items-center justify-between text-sm hover:bg-white/5 transition cursor-pointer"
            >
              <span className="text-zinc-200">{label}</span>
              <span className={`text-xs font-medium ${val === "Chưa chọn" ? "text-zinc-500" : activeTheme.accent}`}>
                {val === "Chưa chọn" ? "Chọn ›" : `${val} ›`}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Khám phá</h2>
        <div className={`${activeTheme.card} border border-white/10 rounded-3xl divide-y divide-white/5 overflow-hidden`}>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span>Địa điểm</span>
            <span className="text-xs text-zinc-400">Hà Nội • {user.campus}</span>
          </div>
          <div className="px-4 py-3.5 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span>Khoảng cách tối đa</span>
              <span className={`text-xs font-bold ${activeTheme.accent}`}>
                {user.settings.distanceKm} km
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={50}
              value={user.settings.distanceKm}
              onChange={(e) =>
                void onUpdateProfile({ settings: { distanceKm: Number(e.target.value) } })
              }
              className="w-full accent-rose-500"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              void onUpdateProfile({
                settings: {
                  gpsMode: user.settings.gpsMode === "Tự động" ? "Thủ công" : "Tự động",
                },
              })
            }
            className="w-full px-4 py-3.5 flex items-center justify-between text-sm cursor-pointer"
          >
            <span>Cập nhật tọa độ GPS</span>
            <span className={`text-xs font-bold ${activeTheme.accent}`}>
              {user.settings.gpsMode} ›
            </span>
          </button>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Chế độ</h2>
        <div className={`${activeTheme.card} border border-white/10 rounded-3xl divide-y divide-white/5 overflow-hidden`}>
          <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-semibold">Hẹn Hò Đôi</p>
              <p className="text-[11px] text-zinc-400">Rủ thêm bạn thân ghép đôi 2v2</p>
            </div>
            <input
              type="checkbox"
              checked={user.settings.doubleDate}
              onChange={(e) =>
                void onUpdateProfile({ settings: { doubleDate: e.target.checked } })
              }
              className="w-5 h-5 accent-rose-500"
            />
          </label>

          <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-semibold">Lập Hội Kết Nối</p>
              <p className="text-[11px] text-zinc-400">Ghép nhóm đi cafe / học nhóm</p>
            </div>
            <input
              type="checkbox"
              checked={user.settings.groupHangout}
              onChange={(e) =>
                void onUpdateProfile({ settings: { groupHangout: e.target.checked } })
              }
              className="w-5 h-5 accent-rose-500"
            />
          </label>

          <div className="px-4 py-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Bật Nhạc</p>
                <p className="text-[11px] text-zinc-400">
                  {user.music.title || "Chưa chọn bài"} - {user.music.artist || "—"}
                </p>
              </div>
              <input
                type="checkbox"
                checked={user.music.enabled}
                onChange={(e) =>
                  void onUpdateProfile({ music: { enabled: e.target.checked } })
                }
                className="w-5 h-5 accent-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between bg-black/30 rounded-2xl p-2.5 border border-white/10">
              <div>
                <p className="text-xs font-bold">{user.music.title || "Chọn bài hát"}</p>
                <p className="text-[10px] text-zinc-400">
                  {user.music.artist || "Chưa cập nhật"} • {user.music.app}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSongTitle(user.music.title);
                  setSongArtist(user.music.artist);
                  setShowMusicModal(true);
                }}
                className={`text-[11px] font-bold px-3 py-1 rounded-full cursor-pointer ${currentMusicApp.color}`}
              >
                {currentMusicApp.hint}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MUSIC_APPS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => void onUpdateProfile({ music: { app: app.id } })}
                  className={`text-[10px] px-2.5 py-1 rounded-full border cursor-pointer transition ${
                    user.music.app === app.id
                      ? "bg-white/15 border-white/40 text-white font-semibold"
                      : "bg-transparent border-white/10 text-zinc-400 hover:text-white"
                  }`}
                >
                  {app.id}
                </button>
              ))}
            </div>
          </div>

          <label className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-sm font-semibold">Chế độ Chiêm tinh</p>
              <p className="text-[11px] text-zinc-400">Hiển thị độ hợp Cung Hoàng Đạo</p>
            </div>
            <input
              type="checkbox"
              checked={user.settings.astrology}
              onChange={(e) =>
                void onUpdateProfile({ settings: { astrology: e.target.checked } })
              }
              className="w-5 h-5 accent-rose-500"
            />
          </label>
        </div>
      </section>

      {showMusicModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-white/10 rounded-3xl p-5 w-full max-w-xs space-y-3">
            <h3 className="font-bold text-sm">Đổi bài hát ({user.music.app})</h3>
            <input
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              placeholder="Tên bài hát..."
              className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
            />
            <input
              value={songArtist}
              onChange={(e) => setSongArtist(e.target.value)}
              placeholder="Tên ca sĩ..."
              className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={async () => {
                await onUpdateProfile({ music: { title: songTitle, artist: songArtist } });
                setShowMusicModal(false);
              }}
              className="w-full py-2.5 bg-white text-black rounded-full text-xs font-semibold cursor-pointer"
            >
              Lưu & Đóng
            </button>
          </div>
        </div>
      )}

      {selectedDetail && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-white/10 rounded-3xl p-5 w-full max-w-xs space-y-3">
            <h3 className="font-bold text-sm">{selectedDetail}</h3>
            <input
              value={detailInput}
              onChange={(e) => setDetailInput(e.target.value)}
              placeholder={`Nhập ${selectedDetail.toLowerCase()}...`}
              className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-rose-500"
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveDetail();
              }}
            />
            <button
              type="button"
              onClick={handleSaveDetail}
              className="w-full py-2.5 bg-white text-black rounded-full text-xs font-semibold cursor-pointer"
            >
              Lưu & Đóng
            </button>
          </div>
        </div>
      )}

      <ProfileSettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        settings={user.settings}
        onSaveSettings={(patch) => onUpdateProfile({ settings: patch })}
        onLogout={onLogout}
        onDeleteAccount={onDeleteAccount}
      />

      <RbacPanelModal
        open={showRbac}
        onClose={() => setShowRbac(false)}
        currentUser={user}
        onUserUpdated={onUserUpdated}
      />
    </div>
  );
}
