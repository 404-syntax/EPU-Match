"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, RefreshCw, ShieldCheck } from "lucide-react";

interface DkhpLoginCardProps {
  defaultStudentId: string;
  onSuccess: (message: string) => Promise<void>;
}

export default function DkhpLoginCard({
  defaultStudentId,
  onSuccess,
}: DkhpLoginCardProps) {
  const [userName, setUserName] = useState(defaultStudentId);
  const [password, setPassword] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [handshakeId, setHandshakeId] = useState("");
  const [captchaImg, setCaptchaImg] = useState<string | null>(null);
  const [loadingCap, setLoadingCap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadCaptcha = useCallback(async () => {
    setLoadingCap(true);
    setCaptcha("");
    try {
      const res = await fetch("/api/epu/dkhp/captcha", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Không tải được CAPTCHA DKHP.");
        setCaptchaImg(null);
        setHandshakeId("");
        return;
      }
      setHandshakeId(data.handshakeId);
      setCaptchaImg(data.captchaDataUrl);
      setError("");
    } catch {
      setError("Lỗi kết nối dkhp.epu.edu.vn.");
    } finally {
      setLoadingCap(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadCaptcha();
    }, 0);
    return () => clearTimeout(id);
  }, [loadCaptcha]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handshakeId) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/epu/dkhp/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handshakeId, userName, password, captcha }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Đăng nhập dkhp.epu.edu.vn thất bại.");
        void loadCaptcha();
        return;
      }
      setPassword("");
      await onSuccess(data.message ?? "Đã đồng bộ dkhp.epu.edu.vn!");
    } catch {
      setError("Lỗi mạng khi đăng nhập dkhp.epu.edu.vn.");
      void loadCaptcha();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-2xl bg-[#141d31] border border-indigo-400/25 space-y-3 text-xs"
    >
      <div className="space-y-1">
        <p className="font-bold text-white flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-sky-400" />
          Đăng nhập cổng dkhp.epu.edu.vn
        </p>
        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Cổng Đăng ký học phần dùng CAPTCHA riêng. Mật khẩu mã hóa chuẩn PMT-EMS và{" "}
          <b>không lưu</b> lại trên máy chủ.
        </p>
      </div>

      <input
        required
        value={userName}
        onChange={(e) => setUserName(e.target.value)}
        placeholder="MSSV (vd: 24810320309)"
        className="w-full bg-zinc-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
      />

      <div className="relative">
        <Lock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mật khẩu dkhp.epu.edu.vn"
          className="w-full bg-zinc-950 border border-white/15 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          required
          value={captcha}
          onChange={(e) => setCaptcha(e.target.value)}
          placeholder="Mã bảo vệ"
          className="w-28 bg-zinc-950 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-center uppercase font-bold tracking-wider text-white focus:outline-none focus:border-sky-400"
        />
        <div className="flex-1 h-9 rounded-xl bg-white overflow-hidden flex items-center justify-center border border-white/20">
          {captchaImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={captchaImg} alt="CAPTCHA dkhp.epu.edu.vn" className="h-full w-full object-contain" />
          ) : (
            <span className="text-[10px] text-zinc-500">
              {loadingCap ? "Đang tải..." : "—"}
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label="Đổi mã bảo vệ DKHP"
          disabled={loadingCap}
          onClick={() => void loadCaptcha()}
          className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-300 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingCap ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && (
        <p role="alert" className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/25 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !handshakeId}
        className="w-full py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs cursor-pointer disabled:opacity-50"
      >
        {busy ? "Đang đăng nhập & lấy lớp..." : "Đăng nhập & kéo lớp đã đăng ký"}
      </button>
    </form>
  );
}
