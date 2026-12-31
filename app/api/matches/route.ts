import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { requirePermission } from "@/lib/auth";
import { computeFreeSlotsForDay, findCommonFreeLabel } from "@/lib/schedule";
import { ensureUserCollections, getDb, persistDb, userToMatchProfile } from "@/lib/store";
import { isRecord } from "@/lib/validation";

export async function GET(req: Request) {
  const auth = await requirePermission("social:use", "MATCH_LIST");
  if (auth.error) return auth.error;

  const url = new URL(req.url);
  const modeFilter = url.searchParams.get("mode");
  const campusOnly =
    url.searchParams.get("campusOnly") === "true" || auth.user.settings.onlySameCampus;

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const userSlots = db.schedules[auth.user.id]?.slots ?? [];
  const matchedIds = db.matches[auth.user.id] ?? [];

  // Real users only — exclude self, suspended, and stealth/hidden accounts
  let candidates = db.users
    .filter((u) => u.id !== auth.user.id && !u.suspended && !u.isHidden)
    .map((u) => {
      const profile = userToMatchProfile(u);
      const peerSlots = db.schedules[u.id]?.slots ?? [];
      const peerWindows = [1, 2, 3, 4, 5].flatMap((d) =>
        computeFreeSlotsForDay(peerSlots, d, 2).map((w) => ({
          dayOfWeek: w.dayOfWeek,
          startPeriod: w.startPeriod,
          endPeriod: w.endPeriod,
        }))
      );
      return {
        ...profile,
        freeWindows: peerWindows,
        commonFreeLabel:
          userSlots.length > 0 && peerWindows.length > 0
            ? findCommonFreeLabel(userSlots, peerWindows)
            : undefined,
      };
    });

  if (campusOnly) {
    candidates = candidates.filter((p) => p.campus === auth.user.campus);
  }
  if (modeFilter) {
    const filtered = candidates.filter((p) => p.modes.includes(modeFilter));
    if (filtered.length > 0) candidates = filtered;
  }

  return NextResponse.json({
    profiles: candidates,
    matchedIds,
  });
}

export async function POST(req: Request) {
  const auth = await requirePermission("social:use", "MATCH_SWIPE");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (
    !isRecord(body) ||
    typeof body.peerId !== "string" ||
    !["left", "right", "super"].includes(String(body.direction))
  ) {
    return apiError(400, "INVALID_REQUEST", "Thiếu peerId hoặc hướng vuốt hợp lệ.");
  }

  const db = getDb();
  const peer = db.users.find((u) => u.id === body.peerId && u.id !== auth.user.id);
  if (!peer) {
    return apiError(404, "NOT_FOUND", "Không tìm thấy sinh viên.");
  }

  ensureUserCollections(db, auth.user);
  let matched = false;
  let conversationId: string | null = null;

  if (body.direction === "right" || body.direction === "super") {
    const list = db.matches[auth.user.id] ?? [];
    if (!list.includes(peer.id)) {
      list.push(peer.id);
      db.matches[auth.user.id] = list;
    }
    matched = true;

    let conv = db.conversations.find(
      (c) => c.participantIds.includes(auth.user.id) && c.peerId === peer.id
    );
    if (!conv) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      conv = {
        id: `conv-${auth.user.id}-${peer.id}`,
        participantIds: [auth.user.id, peer.id],
        peerId: peer.id,
        name: peer.fullName,
        initials: peer.initials,
        gradient: peer.avatarGradient,
        online: peer.settings.showOnlineStatus,
        campus: `${peer.campus} • ${peer.major}`,
        messages: [
          {
            id: `m-${crypto.randomUUID().slice(0, 8)}`,
            senderId: peer.id,
            senderName: peer.fullName,
            text:
              body.direction === "super"
                ? `Bạn đã Siêu thích ${peer.fullName}!`
                : `Đã kết nối với ${peer.fullName}.`,
            time: timeStr,
            createdAt: now.toISOString(),
          },
        ],
      };
      db.conversations.unshift(conv);
    }
    conversationId = conv.id;
    persistDb(db);
  }

  return NextResponse.json({
    matched,
    peerName: peer.fullName,
    conversationId,
    matchedIds: db.matches[auth.user.id] ?? [],
  });
}
