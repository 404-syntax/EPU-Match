"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Flame,
  Lock,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import type {
  EpuSyncStatus,
  FreeSlotWindow,
  PublicUser,
  ScheduleSlot,
} from "../types";

interface LoginScreenProps {
  onAuthenticated: (
    user: PublicUser,
    epuData?: {
      slots: ScheduleSlot[];
      todaySlots: ScheduleSlot[];
      todayFreeSlots: FreeSlotWindow[];
      syncStatus: EpuSyncStatus | null;
    }
  ) => void;
}

export default function LoginScreen({ onAuthenticated }: LoginScreenProps) {
  const [epuUser, setEpuUser] = useState("24810320309");
  const [epuPass, setEpuPass] = useState("");
  const [epuCaptcha, setEpuCaptcha] = useState("");
  const [handshakeId, setHandshakeId] = useState("");
  const [captchaImg, setCaptchaImg] = useState<string | null>(null);
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setEpuCaptcha("");
    try {
      const res = await fetch("/api/epu/captcha", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Không tải được mã CAPTCHA từ sv.epu.edu.vn.");
        setCaptchaImg(null);
        setHandshakeId("");
        return;
      }
      setHandshakeId(data.handshakeId);
      setCaptchaImg(data.captchaDataUrl);
      setError("");
    } catch {
      setError("Không kết nối được tới máy chủ để lấy CAPTCHA sv.epu.edu.vn.");
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (captchaImg) return;
    const id = setTimeout(() => {
      void loadCaptcha();
    }, 0);
    return () => clearTimeout(id);
  }, [captchaImg, loadCaptcha]);

  const handleEpuLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handshakeId) {
      setError("Chưa tải xong mã CAPTCHA từ sv.epu.edu.vn.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/epu/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handshakeId,
          userName: epuUser,
          password: epuPass,
          captcha: epuCaptcha,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Đăng nhập sv.epu.edu.vn thất bại.");
        void loadCaptcha();
        return;
      }
      setEpuPass("");
      onAuthenticated(data.user, {
        slots: data.slots ?? [],
        todaySlots: data.todaySlots ?? [],
        todayFreeSlots: data.todayFreeSlots ?? [],
        syncStatus: data.syncStatus ?? null,
      });
    } catch {
      setError("Lỗi mạng khi xác thực với sv.epu.edu.vn.");
      void loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full flex items-center justify-center p-4 overflow-hidden bg-zinc-950 text-white">
      <div
        className="absolute inset-0 bg-cover bg-center scale-105"
        style={{
          backgroundImage: `linear-gradient(135deg, #09090b 0%, #1e1b4b 50%, #4c0519 100%)`,
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/40" />

      <div className="relative z-10 w-full max-w-sm bg-zinc-950/85 backdrop-blur-2xl border border-white/15 rounded-[36px] p-6 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.7)]">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-orange-400 flex items-center justify-center shadow-lg shadow-rose-500/30">
            <Flame className="w-8 h-8 text-white" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
            <ShieldCheck className="w-3 h-3" /> Cổng sinh viên sv.epu.edu.vn
          </div>
          <h1 className="text-2xl font-black tracking-tight">EPU Match</h1>
          <p className="text-xs text-zinc-300 max-w-[275px] leading-relaxed">
            Đăng nhập trực tiếp bằng tài khoản sinh viên trường Đại học Điện lực.
          </p>
        </div>

        <form onSubmit={handleEpuLogin} className="space-y-3">
          <div className="relative flex items-center">
            <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              required
              aria-label="MSSV hoặc email @epu.edu.vn"
              value={epuUser}
              onChange={(e) => setEpuUser(e.target.value)}
              placeholder="MSSV (vd: 24810320309) hoặc email @epu.edu.vn"
              className="w-full bg-black/55 border border-white/15 rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="relative flex items-center">
            <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
            <input
              type={showPass ? "text" : "password"}
              required
              aria-label="Mật khẩu sv.epu.edu.vn"
              value={epuPass}
              onChange={(e) => setEpuPass(e.target.value)}
              placeholder="Mật khẩu cổng sv.epu.edu.vn"
              className="w-full bg-black/55 border border-white/15 rounded-2xl pl-10 pr-10 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              aria-label={showPass ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-3.5 text-zinc-400 hover:text-white cursor-pointer"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                aria-label="Mã CAPTCHA từ sv.epu.edu.vn"
                value={epuCaptcha}
                onChange={(e) => setEpuCaptcha(e.target.value)}
                placeholder="Nhập mã CAPTCHA"
                className="w-32 bg-black/55 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-center tracking-widest font-bold text-white focus:outline-none focus:border-sky-400"
              />
              <div className="flex-1 h-10 rounded-xl bg-white overflow-hidden flex items-center justify-center border border-white/20">
                {captchaImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={captchaImg}
                    alt="Mã CAPTCHA từ sv.epu.edu.vn"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] text-zinc-500">
                    {captchaLoading ? "Đang tải..." : "Lỗi CAPTCHA"}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="Tải lại mã CAPTCHA"
                disabled={captchaLoading}
                onClick={() => void loadCaptcha()}
                className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 hover:bg-white/20 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${captchaLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
            <p className="text-[10px] text-zinc-400 leading-relaxed">
              Mật khẩu mã hóa chuẩn PMT-EMS và gửi thẳng tới{" "}
              <a
                href="https://sv.epu.edu.vn/sinh-vien-dang-nhap.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-300 underline"
              >
                sv.epu.edu.vn
              </a>
              , không lưu lại trên máy chủ.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/25 rounded-xl px-3 py-2 font-medium"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !handshakeId}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition shadow-lg disabled:opacity-60"
          >
            {loading ? "Đang xác thực với sv.epu.edu.vn..." : "Đăng nhập cổng sinh viên"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </main>
  );
}
