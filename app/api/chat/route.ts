import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { requirePermission } from "@/lib/auth";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCleanText } from "@/lib/validation";

export async function GET() {
  const auth = await requirePermission("social:use", "CHAT_READ");
  if (auth.error) return auth.error;

  const db = getDb();
  const conversations = db.conversations.filter((c) =>
    c.participantIds.includes(auth.user.id)
  );
  return NextResponse.json({ conversations });
}

export async function POST(req: Request) {
  const auth = await requirePermission("social:use", "CHAT_SEND");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const textCheck = validateCleanText(body.text, "Tin nhắn", 1, 1000);
  if (!textCheck.ok) return apiError(422, "VALIDATION_ERROR", textCheck.message);

  const db = getDb();
  let conv =
    typeof body.conversationId === "string"
      ? db.conversations.find(
          (c) =>
            c.id === body.conversationId && c.participantIds.includes(auth.user.id)
        )
      : undefined;

  if (!conv && typeof body.peerId === "string") {
    const peer = db.users.find((u) => u.id === body.peerId && u.id !== auth.user.id);
    if (!peer) {
      return apiError(404, "NOT_FOUND", "Không tìm thấy người nhận.");
    }
    conv = db.conversations.find(
      (c) => c.participantIds.includes(auth.user.id) && c.peerId === peer.id
    );
    if (!conv) {
      conv = {
        id: `conv-${auth.user.id}-${peer.id}`,
        participantIds: [auth.user.id, peer.id],
        peerId: peer.id,
        name: peer.fullName,
        initials: peer.initials,
        gradient: peer.avatarGradient,
        online: peer.settings.showOnlineStatus,
        campus: `${peer.campus} • ${peer.major}`,
        messages: [],
      };
      db.conversations.unshift(conv);
    }
  }

  if (!conv) {
    return apiError(
      404,
      "NOT_FOUND",
      "Không tìm thấy cuộc trò chuyện hoặc bạn không có quyền truy cập."
    );
  }

  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
  const msg = {
    id: `m-${crypto.randomUUID().slice(0, 8)}`,
    senderId: auth.user.id,
    senderName: auth.user.fullName,
    text: textCheck.data,
    time,
    createdAt: now.toISOString(),
  };

  conv.messages.push(msg);
  persistDb(db);

  return NextResponse.json({ conversation: conv, message: msg }, { status: 201 });
}
