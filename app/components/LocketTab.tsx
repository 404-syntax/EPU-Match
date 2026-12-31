"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Heart,
  ImagePlus,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

export interface LocketFeedPost {
  id: string;
  authorId: string;
  sender: string;
  initials: string;
  time: string;
  location: string;
  caption: string;
  imageUrl?: string;
  gradient: string;
  likedByMe: boolean;
  likeCount: number;
  canDelete: boolean;
}

interface LocketTabProps {
  posts: LocketFeedPost[];
  onCreatePost: (caption: string, imageUrl?: string) => Promise<void>;
  onToggleLike: (id: string) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onReplyToPeer: (peerId: string, message: string) => Promise<void>;
}

export default function LocketTab({
  posts,
  onCreatePost,
  onToggleLike,
  onDeletePost,
  onReplyToPeer,
}: LocketTabProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [capturedImg, setCapturedImg] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [camError, setCamError] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!cameraOpen || capturedImg) {
        stopCamera();
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) {
          setCamError("Trình duyệt không hỗ trợ mở camera trực tiếp. Bạn có thể chọn ảnh từ máy!");
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCamError(null);
      } catch {
        if (active) {
          setCamError("Không mở được camera (thiếu quyền hoặc webcam). Bấm nút Tải ảnh lên nhé!");
        }
      }
    };
    void init();
    return () => {
      active = false;
      stopCamera();
    };
  }, [cameraOpen, facingMode, capturedImg]);

  const takePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sx = ((video.videoWidth || size) - size) / 2;
    const sy = ((video.videoHeight || size) - size) / 2;
    if (facingMode === "user") {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
    setCapturedImg(canvas.toDataURL("image/jpeg", 0.85));
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCapturedImg(reader.result);
        setCameraOpen(true);
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePost = async () => {
    if (!capturedImg && !caption.trim()) return;
    setBusy(true);
    try {
      await onCreatePost(caption.trim() || "Khoảnh khắc mới tại EPU", capturedImg ?? undefined);
      setCapturedImg(null);
      setCaption("");
      setCameraOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 flex-1 flex flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-1.5">
            <Sparkles className="w-5 h-5 text-amber-400" /> EPU Locket
          </h1>
          <p className="text-[11px] text-zinc-400">Chỉ bạn bè & Match mới xem được</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCamError(null);
            setCameraOpen((v) => !v);
          }}
          className="px-4 py-2 rounded-full bg-amber-400 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer hover:bg-amber-300 transition"
        >
          {cameraOpen ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          {cameraOpen ? "Đóng cam" : "Đăng Locket"}
        </button>
      </div>

      {cameraOpen && (
        <div className="bg-zinc-900/90 border border-white/15 rounded-[32px] p-4 flex flex-col items-center gap-3 shadow-2xl">
          <div className="relative w-full aspect-square max-w-[320px] rounded-[28px] overflow-hidden bg-black border-2 border-amber-400/50 flex items-center justify-center">
            {capturedImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={capturedImg} alt="Ảnh Locket đã chụp" className="w-full h-full object-cover" />
            ) : camError ? (
              <p className="text-xs text-zinc-300 text-center px-5 leading-relaxed">{camError}</p>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""}`}
              />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {!capturedImg && (
            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Chọn ảnh từ máy"
                className="w-11 h-11 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-zinc-200 cursor-pointer"
              >
                <ImagePlus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={takePhoto}
                aria-label="Chụp ảnh"
                className="w-16 h-16 rounded-full border-4 border-amber-400 p-1 flex items-center justify-center cursor-pointer active:scale-95 transition"
              >
                <span className="w-full h-full rounded-full bg-white block" />
              </button>
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === "user" ? "environment" : "user"))}
                aria-label="Đổi camera"
                className="w-11 h-11 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-zinc-200 cursor-pointer"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
          )}

          <div className="w-full flex flex-col gap-2.5">
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Thêm lời nhắn cho bạn bè (có thể đăng chỉ text)..."
              className="w-full bg-zinc-950 border border-white/15 rounded-full px-4 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
            <div className="flex items-center gap-2">
              {capturedImg && (
                <button
                  type="button"
                  onClick={() => setCapturedImg(null)}
                  className="flex-1 py-2.5 rounded-full bg-zinc-800 text-xs font-semibold cursor-pointer"
                >
                  Chụp lại
                </button>
              )}
              <button
                type="button"
                disabled={busy || (!capturedImg && !caption.trim())}
                onClick={handlePost}
                className="flex-1 py-2.5 rounded-full bg-amber-400 text-black text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> {busy ? "Đang gửi..." : "Gửi Locket"}
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>
      )}

      <div className="flex flex-col gap-4 pb-4">
        {posts.map((post) => (
          <div
            key={post.id}
            className="bg-zinc-900/80 border border-white/10 rounded-[32px] p-3.5 flex flex-col gap-3 shadow-xl"
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-rose-500 text-black font-extrabold text-xs flex items-center justify-center">
                  {post.initials}
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{post.sender}</p>
                  <p className="text-[10px] text-zinc-400">{post.time}</p>
                </div>
              </div>
              {post.canDelete && (
                <button
                  type="button"
                  aria-label={`Xóa bài ${post.caption}`}
                  onClick={() => onDeletePost(post.id)}
                  className="p-1.5 rounded-full bg-white/5 text-zinc-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="relative w-full aspect-square rounded-[26px] overflow-hidden">
              {post.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.imageUrl} alt={post.caption} className="w-full h-full object-cover" />
              ) : (
                <div
                  className={`w-full h-full bg-gradient-to-br ${post.gradient} flex items-center justify-center p-6 text-center`}
                >
                  <p className="text-lg font-bold text-white drop-shadow">{post.caption}</p>
                </div>
              )}

              {post.imageUrl && (
                <div className="absolute bottom-3 left-3 right-3 bg-black/65 backdrop-blur-md text-white text-xs font-medium px-3.5 py-2 rounded-2xl text-center">
                  {post.caption}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => onToggleLike(post.id)}
                className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-rose-400 cursor-pointer"
              >
                <Heart className={`w-4 h-4 ${post.likedByMe ? "fill-rose-500 text-rose-500" : ""}`} />
                {post.likeCount > 0 ? `${post.likeCount} tim` : "Thả tim"}
              </button>
              {post.authorId.startsWith("peer-") && (
                <button
                  type="button"
                  onClick={() =>
                    setReplyingId((cur) => (cur === post.id ? null : post.id))
                  }
                  className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" /> Trả lời nhanh
                </button>
              )}
            </div>

            {replyingId === post.id && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!replyText.trim()) return;
                  await onReplyToPeer(post.authorId, `Trả lời Locket "${post.caption}": ${replyText.trim()}`);
                  setReplyText("");
                  setReplyingId(null);
                }}
                className="flex gap-2 px-1"
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Nhắn trả lời vào Chat..."
                  className="flex-1 bg-zinc-950 border border-white/15 rounded-full px-3.5 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-full bg-amber-400 text-black text-xs font-bold cursor-pointer"
                >
                  Gửi
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
