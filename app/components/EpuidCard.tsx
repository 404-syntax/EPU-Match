"use client";

import React, { useMemo } from "react";
import { Download, GraduationCap, Info, Share2 } from "lucide-react";
import type { PublicUser } from "../types";

// Deterministic QR-style matrix SVG derived from MSSV (zero external packages).
function StudentQrSvg({ value }: { value: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => false)
    );
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const edge = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = edge || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinder =
          (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
        if (inFinder) continue;
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (Math.abs(hash) % 3) !== 0;
      }
    }
    return grid;
  }, [value]);

  return (
    <svg viewBox="0 0 21 21" className="w-16 h-16 bg-white p-1 rounded-lg shrink-0" aria-label={`QR ${value}`}>
      {cells.map((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111827" /> : null))
      )}
    </svg>
  );
}

interface EpuidCardProps {
  user: PublicUser;
  face: "front" | "back";
  onChangeFace: (f: "front" | "back") => void;
  onShare: () => void;
  onDownload: () => void;
  onInfo: () => void;
}

export default function EpuidCard({
  user,
  face,
  onChangeFace,
  onShare,
  onDownload,
  onInfo,
}: EpuidCardProps) {
  const validUntil = user.year.includes("-")
    ? `30/06/${user.year.split("-")[1]}`
    : "—";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-white">
        {face === "front" ? (
          <>
            {/* Top white university banner */}
            <div className="bg-white px-4 py-2.5 flex items-center justify-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#243b7a] flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <div className="text-left leading-tight">
                <p className="text-[13px] font-black tracking-tight text-[#1e336e]">
                  ĐẠI HỌC ĐIỆN LỰC
                </p>
                <p className="text-[9px] font-semibold tracking-wider text-[#243b7a]/80">
                  ELECTRIC POWER UNIVERSITY
                </p>
              </div>
            </div>

            {/* Blue/indigo ID body */}
            <div className="bg-gradient-to-br from-[#555ea8] via-[#4a549c] to-[#394180] px-4 py-3 text-white space-y-2.5">
              <p className="text-center text-sm font-semibold tracking-[0.14em]">
                THẺ SINH VIÊN
              </p>

              <div className="flex items-start gap-3">
                <div className="w-[74px] h-[94px] rounded-md overflow-hidden border-2 border-white/80 bg-[#2d3469] shrink-0 flex items-center justify-center">
                  {user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-black text-white/90">{user.initials}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0 text-[10px] space-y-0.5 leading-snug">
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">Họ và tên</span>
                    <span className="font-bold uppercase truncate">{user.fullName}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">Ngày sinh</span>
                    <span className="font-bold">{user.dob || "Chưa đồng bộ"}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">Lớp</span>
                    <span className="font-bold truncate">{user.className || "—"}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">Ngành</span>
                    <span className="font-bold truncate">{user.major}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">Khóa</span>
                    <span className="font-bold">{user.year}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="text-white/75 w-14 shrink-0">MSSV</span>
                    <span className="font-bold font-mono">{user.studentId}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-end justify-between gap-2 pt-0.5">
                <div className="text-[10px]">
                  <span className="text-white/75">Có giá trị đến </span>
                  <span className="font-bold">{validUntil}</span>
                </div>
                <StudentQrSvg value={`EPU:${user.studentId}`} />
              </div>
            </div>
          </>
        ) : (
          <div className="bg-gradient-to-br from-[#394180] via-[#2b3366] to-[#1e244a] p-5 text-white space-y-3 min-h-[212px] flex flex-col justify-between">
            <div className="space-y-1.5 text-[11px] leading-relaxed">
              <p className="font-bold text-sky-200 uppercase tracking-wider text-center">
                Lưu ý sử dụng thẻ
              </p>
              <p className="text-white/85">• Xuất trình thẻ sinh viên khi vào phòng thi, thư viện và làm thủ tục hành chính.</p>
              <p className="text-white/85">• Khoa: {user.faculty || "Trường Đại học Điện lực"}</p>
              <p className="text-white/85">• Địa chỉ: 235 Hoàng Quốc Việt, Cổ Nhuế 1, Bắc Từ Liêm, Hà Nội.</p>
            </div>
            <p className="text-[10px] text-center text-sky-200/80 font-mono">
              {user.email}
            </p>
          </div>
        )}
      </div>

      {/* Front / Back toggle */}
      <div className="grid grid-cols-2 p-1 rounded-full bg-[#131d35] border border-white/10 max-w-[240px] mx-auto text-xs font-bold">
        <button
          type="button"
          onClick={() => onChangeFace("front")}
          className={`py-1.5 rounded-full transition cursor-pointer ${
            face === "front" ? "bg-white text-[#1e336e]" : "text-zinc-300"
          }`}
        >
          Mặt trước
        </button>
        <button
          type="button"
          onClick={() => onChangeFace("back")}
          className={`py-1.5 rounded-full transition cursor-pointer ${
            face === "back" ? "bg-white text-[#1e336e]" : "text-zinc-300"
          }`}
        >
          Mặt sau
        </button>
      </div>

      {/* Action buttons row */}
      <div className="rounded-2xl bg-[#11192c] border border-white/10 p-3 grid grid-cols-3 gap-2 text-center">
        <button
          type="button"
          onClick={onShare}
          className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-white/5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-full bg-white text-[#1e336e] flex items-center justify-center">
            <Share2 className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-medium text-zinc-200">Chia sẻ</span>
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-white/5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-full bg-white text-[#1e336e] flex items-center justify-center">
            <Download className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-medium text-zinc-200">Tải xuống</span>
        </button>
        <button
          type="button"
          onClick={onInfo}
          className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-white/5 cursor-pointer"
        >
          <span className="w-10 h-10 rounded-full bg-white text-[#1e336e] flex items-center justify-center">
            <Info className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-medium text-zinc-200">Thông tin</span>
        </button>
      </div>
    </div>
  );
}
