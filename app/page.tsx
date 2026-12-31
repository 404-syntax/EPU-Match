"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Flame,
  LayoutGrid,
  MapPin,
  MessageCircle,
  User,
} from "lucide-react";
import {
  THEMES,
  type Conversation,
  type EpuSyncStatus,
  type FreeSlotWindow,
  type MatchProfile,
  type MusicStatus,
  type PortalSnapshot,
  type PublicUser,
  type ScheduleSlot,
  type ThemeId,
  type UserSettings,
} from "./types";
import ChatTab from "./components/ChatTab";
import LocketTab, { type LocketFeedPost } from "./components/LocketTab";
import LoginScreen from "./components/LoginScreen";
import MapTab from "./components/MapTab";
import MatchTab from "./components/MatchTab";
import OneUniTab from "./components/OneUniTab";
import ProfileTab from "./components/ProfileTab";

type AppTab = "match" | "locket" | "map" | "modes" | "chat" | "profile";

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "match", label: "Match", icon: Flame },
  { id: "locket", label: "Locket", icon: Camera },
  { id: "map", label: "Bản đồ", icon: MapPin },
  { id: "modes", label: "OneUni", icon: LayoutGrid },
  { id: "chat", label: "Chat", icon: MessageCircle },
  { id: "profile", label: "Tôi", icon: User },
];

export default function HomePage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>("modes");
  const [toast, setToast] = useState<string | null>(null);

  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [todaySlots, setTodaySlots] = useState<ScheduleSlot[]>([]);
  const [todayFreeSlots, setTodayFreeSlots] = useState<FreeSlotWindow[]>([]);
  const [syncStatus, setSyncStatus] = useState<EpuSyncStatus | null>(null);
  const [portal, setPortal] = useState<PortalSnapshot | null>(null);

  const [allPeers, setAllPeers] = useState<MatchProfile[]>([]);
  const [remainingPeers, setRemainingPeers] = useState<MatchProfile[]>([]);
  const [modeFilter, setModeFilter] = useState<string | null>(null);

  const [locketPosts, setLocketPosts] = useState<LocketFeedPost[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [adminMetrics, setAdminMetrics] = useState<{ onlineCount: number; totalVisits: number } | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshPortal = useCallback(async () => {
    const res = await fetch("/api/portal");
    if (res.ok) {
      setPortal(await res.json());
    }
  }, []);

  const loadWorkspaceData = useCallback(async (mode?: string | null) => {
    const matchQuery = mode ? `?mode=${encodeURIComponent(mode)}` : "";
    const [schedRes, portalRes, matchRes, locketRes, chatRes] = await Promise.all([
      fetch("/api/epu/schedule"),
      fetch("/api/portal"),
      fetch(`/api/matches${matchQuery}`),
      fetch("/api/locket"),
      fetch("/api/chat"),
    ]);

    if (schedRes.ok) {
      const s = await schedRes.json();
      setSlots(s.slots ?? []);
      setTodaySlots(s.todaySlots ?? []);
      setTodayFreeSlots(s.todayFreeSlots ?? []);
      setSyncStatus(s.syncStatus ?? null);
    }
    if (portalRes.ok) setPortal(await portalRes.json());
    if (matchRes.ok) {
      const m = await matchRes.json();
      const list = m.profiles ?? [];
      setAllPeers(list);
      setRemainingPeers(list);
    }
    if (locketRes.ok) {
      const l = await locketRes.json();
      setLocketPosts(l.posts ?? []);
    }
    if (chatRes.ok) {
      const c = await chatRes.json();
      setConversations(c.conversations ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        if (data.user) {
          setUser(data.user);
          await loadWorkspaceData();
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  // Heartbeat ping + ADMIN-only metrics (online users & total visits)
  useEffect(() => {
    if (!user) return;
    const isAdmin = user.role === "ADMIN";
    const ping = async (isNewVisit: boolean) => {
      try {
        await fetch("/api/metrics/ping", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isNewVisit }),
        });
        if (isAdmin) {
          const r = await fetch("/api/admin/metrics");
          if (r.ok) setAdminMetrics(await r.json());
        }
      } catch {
        // silent
      }
    };
    void ping(true);
    const id = setInterval(() => void ping(false), 60_000);
    return () => clearInterval(id);
  }, [user]);

  // Automatic background refresh from sv.epu.edu.vn every 60s when logged in & tab is visible
  useEffect(() => {
    if (!user || !portal?.epuSessionActive) return;
    const syncOnce = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/epu/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "epu_live_session" }),
        });
        if (!res.ok) return;
        const data = await res.json();
        setSlots(data.slots ?? []);
        setTodaySlots(data.todaySlots ?? []);
        setTodayFreeSlots(data.todayFreeSlots ?? []);
        setSyncStatus(data.syncStatus ?? null);
        await refreshPortal();
      } catch {
        // silent background refresh
      }
    };
    const timer = setInterval(() => void syncOnce(), 60_000);
    return () => clearInterval(timer);
  }, [user, portal?.epuSessionActive, refreshPortal]);

  const handleAuthenticated = async (
    loggedUser: PublicUser,
    epuData?: {
      slots: ScheduleSlot[];
      todaySlots: ScheduleSlot[];
      todayFreeSlots: FreeSlotWindow[];
      syncStatus: EpuSyncStatus | null;
    }
  ) => {
    setUser(loggedUser);
    setSelectedChatId(null);
    if (epuData) {
      setSlots(epuData.slots);
      setTodaySlots(epuData.todaySlots);
      setTodayFreeSlots(epuData.todayFreeSlots);
      setSyncStatus(epuData.syncStatus);
    }
    await loadWorkspaceData();
  };

  const handleUpdateProfile = async (patch: {
    theme?: ThemeId;
    details?: Record<string, string>;
    settings?: Partial<UserSettings>;
    music?: Partial<MusicStatus>;
  }) => {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
    }
  };

  const handleToggleMode = (id: string) => {
    if (!user) return;
    const cur = user.settings.activeModes;
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    void handleUpdateProfile({ settings: { activeModes: next } });
  };

  const handleSwipe = async (peerId: string, dir: "left" | "right" | "super") => {
    setRemainingPeers((prev) => prev.filter((p) => p.id !== peerId));
    const res = await fetch("/api/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peerId, direction: dir }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.matched) {
        showToast(`Đã Match với ${data.peerName}! Mở Chat để nhắn tin.`);
        const chatRes = await fetch("/api/chat");
        if (chatRes.ok) {
          const c = await chatRes.json();
          setConversations(c.conversations ?? []);
        }
      }
    }
  };

  const handleCreateLocket = async (caption: string, imageUrl?: string) => {
    const res = await fetch("/api/locket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption, imageUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message ?? "Không đăng được Locket.");
      return;
    }
    setLocketPosts((prev) => [data.post, ...prev]);
    showToast("Đã đăng Locket mới.");
  };

  const handleToggleLocketLike = async (id: string) => {
    const res = await fetch("/api/locket", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      const data = await res.json();
      setLocketPosts((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, likedByMe: data.likedByMe, likeCount: data.likeCount } : p
        )
      );
    }
  };

  const handleDeleteLocket = async (id: string) => {
    const res = await fetch(`/api/locket?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setLocketPosts((prev) => prev.filter((p) => p.id !== id));
      showToast("Đã xóa bài Locket.");
    } else {
      const data = await res.json();
      showToast(data?.error?.message ?? "Không có quyền xóa.");
    }
  };

  const handleSendChatMessage = async (conversationId: string, text: string) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId, text }),
    });
    if (res.ok) {
      const data = await res.json();
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? data.conversation : c))
      );
    }
  };

  const handleMessagePeer = async (peerId: string, text: string) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peerId, text }),
    });
    if (res.ok) {
      const data = await res.json();
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === data.conversation.id);
        return exists
          ? prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
          : [data.conversation, ...prev];
      });
      setSelectedChatId(data.conversation.id);
      setActiveTab("chat");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setPortal(null);
    setSlots([]);
    setConversations([]);
    setLocketPosts([]);
  };

  const handleDeleteAccount = async () => {
    const res = await fetch("/api/profile", { method: "DELETE" });
    if (res.ok) {
      setUser(null);
      setPortal(null);
      setSlots([]);
      setConversations([]);
      setLocketPosts([]);
    }
  };

  const handleGoMatchWithMode = async (mode?: string) => {
    const next = mode ?? null;
    setModeFilter(next);
    setActiveTab("match");
    const matchRes = await fetch(next ? `/api/matches?mode=${encodeURIComponent(next)}` : "/api/matches");
    if (matchRes.ok) {
      const m = await matchRes.json();
      setRemainingPeers(m.profiles ?? []);
    }
  };

  if (authLoading) {
    return (
      <main className="min-h-screen w-full bg-zinc-950 text-white flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-2 border-rose-500 border-t-transparent animate-spin" />
      </main>
    );
  }

  if (!user) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeTheme = THEMES.find((t) => t.id === user.theme) || THEMES[0];

  return (
    <main className={`min-h-screen w-full ${activeTheme.bg} text-white flex justify-center`}>
      <div className="w-full max-w-md min-h-screen flex flex-col relative overflow-hidden">
        {user.role === "ADMIN" && adminMetrics && (
          <div
            aria-label="Thống kê truy cập dành riêng cho Admin"
            className="fixed top-2.5 right-2.5 z-40 px-2.5 py-1 rounded-full bg-zinc-950/90 border border-emerald-400/35 backdrop-blur-md text-[10px] font-bold text-zinc-200 flex items-center gap-2 shadow-lg pointer-events-none"
          >
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {adminMetrics.onlineCount} online
            </span>
            <span className="text-zinc-600">•</span>
            <span className="text-sky-300">{adminMetrics.totalVisits} lượt</span>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50 bg-zinc-950/95 border border-emerald-400/40 text-emerald-200 text-xs font-semibold px-4 py-2 rounded-full shadow-2xl"
          >
            {toast}
          </div>
        )}

        <div className="flex-1 flex flex-col pb-24 overflow-y-auto">
          {activeTab === "match" && (
            <MatchTab
              profiles={remainingPeers}
              activeModeFilter={modeFilter}
              onClearModeFilter={() => void handleGoMatchWithMode(undefined)}
              onSwipe={(peerId, dir) => void handleSwipe(peerId, dir)}
              onReset={() => setRemainingPeers(allPeers)}
              onOpenLocket={() => setActiveTab("locket")}
              onOpenProfile={() => setActiveTab("profile")}
            />
          )}

          {activeTab === "locket" && (
            <LocketTab
              posts={locketPosts}
              onCreatePost={handleCreateLocket}
              onToggleLike={handleToggleLocketLike}
              onDeletePost={handleDeleteLocket}
              onReplyToPeer={handleMessagePeer}
            />
          )}

          {activeTab === "map" && (
            <MapTab user={user} peers={allPeers} onInvitePeer={handleMessagePeer} />
          )}

          {activeTab === "modes" && (
            <OneUniTab
              user={user}
              portal={portal}
              slots={slots}
              todaySlots={todaySlots}
              todayFreeSlots={todayFreeSlots}
              syncStatus={syncStatus}
              activeModes={user.settings.activeModes}
              onToggleMode={handleToggleMode}
              onScheduleUpdated={async (payload) => {
                if (payload.user) setUser(payload.user);
                setSlots(payload.slots);
                setTodaySlots(payload.todaySlots);
                setTodayFreeSlots(payload.todayFreeSlots);
                setSyncStatus(payload.syncStatus);
                await refreshPortal();
                const res = await fetch("/api/matches");
                if (res.ok) {
                  const m = await res.json();
                  setAllPeers(m.profiles ?? []);
                  setRemainingPeers(m.profiles ?? []);
                }
              }}
              onRefreshPortal={refreshPortal}
              onGoMatch={(m) => void handleGoMatchWithMode(m)}
              onGoProfile={() => setActiveTab("profile")}
            />
          )}

          {activeTab === "chat" && (
            <ChatTab
              currentUserId={user.id}
              conversations={conversations}
              selectedChatId={selectedChatId}
              onSelectChat={setSelectedChatId}
              onSendMessage={handleSendChatMessage}
            />
          )}

          {activeTab === "profile" && (
            <ProfileTab
              user={user}
              theme={user.theme}
              onUpdateProfile={handleUpdateProfile}
              onUserUpdated={setUser}
              onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
            />
          )}
        </div>

        <nav
          aria-label="Điều hướng chính"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[420px] bg-zinc-950/90 backdrop-blur-xl border border-white/10 rounded-full px-2 py-2 flex items-center justify-around shadow-2xl z-40"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-full transition cursor-pointer ${
                  isActive ? "text-rose-400" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </main>
  );
}
