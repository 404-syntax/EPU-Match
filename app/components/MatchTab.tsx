"use client";

import React, { useState } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform } from "framer-motion";
import {
  Camera,
  Check,
  Clock,
  Flame,
  GraduationCap,
  Heart,
  Info,
  MapPin,
  RotateCcw,
  Sparkles,
  Star,
  User,
  X,
} from "lucide-react";
import type { MatchProfile } from "../types";

function SwipeCard({
  profile,
  onSwipe,
  onShowInfo,
}: {
  profile: MatchProfile;
  onSwipe: (dir: "left" | "right" | "super") => void;
  onShowInfo: () => void;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-16, 16]);
  const likeOpacity = useTransform(x, [30, 120], [0, 1]);
  const nopeOpacity = useTransform(x, [-120, -30], [1, 0]);

  return (
    <motion.div
      style={{ x, rotate }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 110) onSwipe("right");
        else if (info.offset.x < -110) onSwipe("left");
      }}
      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.2 } }}
      className="absolute inset-0 cursor-grab active:cursor-grabbing rounded-[32px] overflow-hidden shadow-2xl border border-white/15"
    >
      <div className={`w-full h-full bg-gradient-to-br ${profile.color} p-6 flex flex-col justify-between relative`}>
        <motion.div
          style={{ opacity: likeOpacity }}
          className="absolute top-7 left-6 border-2 border-emerald-300 text-emerald-200 font-bold text-xl px-3.5 py-1 rounded-full -rotate-12 bg-black/30 backdrop-blur-md"
        >
          THÍCH
        </motion.div>
        <motion.div
          style={{ opacity: nopeOpacity }}
          className="absolute top-7 right-6 border-2 border-rose-300 text-rose-200 font-bold text-xl px-3.5 py-1 rounded-full rotate-12 bg-black/30 backdrop-blur-md"
        >
          BỎ QUA
        </motion.div>

        <div className="flex flex-col gap-2 z-10 items-start">
          <div className="w-full flex justify-between items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-black/35 backdrop-blur-xl text-white text-[11px] font-medium px-3 py-1.5 rounded-full border border-white/15 truncate">
              <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" /> {profile.freeSlot}
            </span>
            <span className="bg-black/35 backdrop-blur-xl text-white text-xs font-semibold px-3 py-1.5 rounded-full border border-white/15 shrink-0">
              {profile.year}
            </span>
          </div>
          {profile.commonFreeLabel && (
            <span className="inline-flex items-center gap-1 bg-emerald-500/90 text-black text-[10px] font-extrabold px-3 py-1 rounded-full shadow">
              <Sparkles className="w-3 h-3" /> {profile.commonFreeLabel}
            </span>
          )}
        </div>

        <div className="bg-gradient-to-t from-black/90 via-black/55 to-transparent -mx-6 -mb-6 p-6 pt-24 text-white relative">
          <button
            type="button"
            aria-label={`Xem chi tiết ${profile.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onShowInfo();
            }}
            className="absolute right-5 bottom-8 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 border border-white/40 backdrop-blur-md flex items-center justify-center cursor-pointer transition"
          >
            <Info className="w-4 h-4 text-white" />
          </button>

          <h2 className="text-3xl font-bold tracking-tight flex items-center gap-2 pr-10">
            <span>{profile.name}</span>
            <span className="text-2xl font-light opacity-85">{profile.age}</span>
            <span className="inline-flex items-center gap-0.5 bg-sky-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
              <Check className="w-3 h-3" /> EPU
            </span>
          </h2>
          <p className="text-sm text-white/90 mt-1 font-medium flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4 text-white/80" /> {profile.major}
          </p>
          <p className="text-xs text-white/75 flex items-center gap-1 mt-1">
            <MapPin className="w-3.5 h-3.5" /> {profile.campusLabel} • {profile.building} ({profile.distance})
          </p>
          <p className="text-sm text-white/90 mt-3 leading-relaxed pr-8 line-clamp-2">{profile.bio}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            {profile.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs bg-white/15 backdrop-blur-md border border-white/15 px-3 py-1 rounded-full"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function MatchTab({
  profiles,
  activeModeFilter,
  onClearModeFilter,
  onSwipe,
  onReset,
  onOpenLocket,
  onOpenProfile,
}: {
  profiles: MatchProfile[];
  activeModeFilter?: string | null;
  onClearModeFilter?: () => void;
  onSwipe: (peerId: string, dir: "left" | "right" | "super") => void;
  onReset: () => void;
  onOpenLocket: () => void;
  onOpenProfile: () => void;
}) {
  const [history, setHistory] = useState<MatchProfile[]>([]);
  const [restored, setRestored] = useState<MatchProfile | null>(null);
  const [showInfo, setShowInfo] = useState<MatchProfile | null>(null);

  const activeProfile = restored || profiles[0];

  const handleAction = (dir: "left" | "right" | "super") => {
    if (!activeProfile) return;
    setHistory((prev) => [activeProfile, ...prev].slice(0, 10));
    const targetId = activeProfile.id;
    if (restored) {
      setRestored(null);
    }
    onSwipe(targetId, dir);
  };

  const handleRewind = () => {
    if (history.length === 0) return;
    const [last, ...rest] = history;
    setHistory(rest);
    setRestored(last);
  };

  return (
    <div className="p-5 flex-1 flex flex-col">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-6 h-6 text-rose-500 shrink-0" />
          <h1 className="font-bold text-xl tracking-tight truncate">EPU Match</h1>
          {activeModeFilter && (
            <button
              type="button"
              onClick={onClearModeFilter}
              className="text-[10px] bg-rose-500/20 border border-rose-400/40 text-rose-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1 cursor-pointer"
            >
              {activeModeFilter} <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLocket}
            className="text-[11px] bg-white/10 border border-white/10 px-3 py-1.5 rounded-full flex items-center gap-1 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-amber-300" /> Locket
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            className="w-8 h-8 rounded-full bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer"
            aria-label="Hồ sơ"
          >
            <User className="w-4 h-4 text-zinc-200" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-[450px]">
        <AnimatePresence>
          {activeProfile ? (
            <SwipeCard
              key={activeProfile.id}
              profile={activeProfile}
              onSwipe={handleAction}
              onShowInfo={() => setShowInfo(activeProfile)}
            />
          ) : (
            <div className="absolute inset-0 rounded-[32px] bg-zinc-900/70 border border-white/10 flex flex-col items-center justify-center p-6 text-center">
              <Sparkles className="w-10 h-10 text-amber-400 mb-3" />
              <h3 className="font-bold text-lg">Bạn đã xem hết hồ sơ hôm nay!</h3>
              <button
                type="button"
                onClick={onReset}
                className="mt-4 px-5 py-2.5 bg-gradient-to-r from-rose-500 to-orange-500 rounded-full text-xs font-semibold cursor-pointer"
              >
                Tải lại danh sách
              </button>
            </div>
          )}
        </AnimatePresence>
      </div>

      {activeProfile && (
        <div className="flex items-center justify-center gap-4 pt-5">
          <button
            type="button"
            onClick={handleRewind}
            disabled={history.length === 0}
            aria-label="Quay lại thẻ trước"
            className="w-12 h-12 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-amber-400 hover:bg-zinc-800 disabled:opacity-40 transition shadow-xl cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleAction("left")}
            aria-label="Bỏ qua"
            className="w-14 h-14 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-rose-500 hover:bg-zinc-800 transition shadow-xl cursor-pointer"
          >
            <X className="w-7 h-7" />
          </button>

          <button
            type="button"
            onClick={() => handleAction("super")}
            aria-label="Siêu thích"
            className="w-12 h-12 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-sky-400 hover:bg-zinc-800 transition shadow-xl cursor-pointer"
          >
            <Star className="w-5 h-5 fill-sky-400" />
          </button>

          <button
            type="button"
            onClick={() => handleAction("right")}
            aria-label="Thích"
            className="w-14 h-14 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-emerald-400 hover:bg-zinc-800 transition shadow-xl cursor-pointer"
          >
            <Heart className="w-7 h-7 fill-emerald-400" />
          </button>
        </div>
      )}

      {showInfo && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
        >
          <div className="bg-zinc-900 border border-white/15 rounded-[28px] p-5 w-full max-w-xs space-y-3 shadow-2xl">
            <h3 className="text-lg font-bold flex items-center gap-2">
              {showInfo.name}, {showInfo.age}
              <span className="text-[10px] bg-sky-500 text-white px-2 py-0.5 rounded-full">EPU</span>
            </h3>
            <p className="text-xs text-zinc-300">
              {showInfo.major} • {showInfo.year} • {showInfo.campusLabel}
            </p>
            <p className="text-xs text-emerald-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {showInfo.commonFreeLabel ?? showInfo.freeSlot}
            </p>
            <p className="text-xs text-zinc-200 leading-relaxed bg-zinc-950/60 p-3 rounded-2xl border border-white/5">
              {showInfo.bio}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {showInfo.tags.map((t) => (
                <span key={t} className="text-[10px] bg-white/10 px-2.5 py-1 rounded-full">
                  {t}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(null)}
              className="w-full py-2.5 bg-white text-black rounded-full text-xs font-semibold cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
