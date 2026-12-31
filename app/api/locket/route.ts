import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { recordAudit, requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getDb, persistDb } from "@/lib/store";
import { isRecord, validateCleanText, validateImageDataUrl } from "@/lib/validation";

const GRADIENTS = [
  "from-sky-500 to-indigo-600",
  "from-rose-500 via-orange-500 to-amber-500",
  "from-emerald-500 to-teal-600",
  "from-fuchsia-500 to-pink-500",
];

export async function GET() {
  const auth = await requirePermission("social:use", "LOCKET_READ");
  if (auth.error) return auth.error;

  const db = getDb();
  const canModerate = hasPermission(auth.user.role, "locket:moderate");

  return NextResponse.json({
    posts: db.locketPosts.map((p) => ({
      ...p,
      likedByMe: p.likes.includes(auth.user.id),
      likeCount: p.likes.length,
      canDelete: p.authorId === auth.user.id || canModerate,
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requirePermission("social:use", "LOCKET_CREATE");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body)) return apiError(400, "INVALID_JSON", "Dữ liệu không hợp lệ.");

  const captionCheck = validateCleanText(
    body.caption || "Khoảnh khắc mới tại EPU",
    "Chú thích",
    1,
    180
  );
  if (!captionCheck.ok) return apiError(422, "VALIDATION_ERROR", captionCheck.message);

  const imgCheck = validateImageDataUrl(body.imageUrl);
  if (!imgCheck.ok) return apiError(422, "VALIDATION_ERROR", imgCheck.message);

  const db = getDb();
  const post = {
    id: `lk-${crypto.randomUUID().slice(0, 8)}`,
    authorId: auth.user.id,
    sender: `${auth.user.fullName} (Bạn)`,
    initials: auth.user.initials,
    time: `Vừa xong • ${auth.user.campus}`,
    location: auth.user.campus,
    caption: captionCheck.data,
    imageUrl: imgCheck.data,
    gradient: GRADIENTS[db.locketPosts.length % GRADIENTS.length],
    likes: [],
    createdAt: new Date().toISOString(),
  };
  db.locketPosts.unshift(post);
  persistDb(db);

  return NextResponse.json(
    { post: { ...post, likedByMe: false, likeCount: 0, canDelete: true } },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const auth = await requirePermission("social:use", "LOCKET_LIKE");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  if (!isRecord(body) || typeof body.id !== "string") {
    return apiError(400, "INVALID_REQUEST", "Thiếu mã bài đăng.");
  }

  const db = getDb();
  const post = db.locketPosts.find((p) => p.id === body.id);
  if (!post) return apiError(404, "NOT_FOUND", "Không tìm thấy bài Locket.");

  const idx = post.likes.indexOf(auth.user.id);
  if (idx >= 0) post.likes.splice(idx, 1);
  else post.likes.push(auth.user.id);

  persistDb(db);
  return NextResponse.json({
    id: post.id,
    likedByMe: post.likes.includes(auth.user.id),
    likeCount: post.likes.length,
  });
}

export async function DELETE(req: Request) {
  const auth = await requirePermission("social:use", "LOCKET_DELETE");
  if (auth.error) return auth.error;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return apiError(400, "MISSING_ID", "Thiếu mã bài Locket.");

  const db = getDb();
  const post = db.locketPosts.find((p) => p.id === id);
  if (!post) return apiError(404, "NOT_FOUND", "Không tìm thấy bài Locket.");

  const isOwner = post.authorId === auth.user.id;
  const canModerate = hasPermission(auth.user.role, "locket:moderate");
  if (!isOwner && !canModerate) {
    recordAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "LOCKET_DELETE",
      target: id,
      outcome: "DENIED",
      meta: "Không phải chủ bài và không có quyền kiểm duyệt",
    });
    return apiError(403, "FORBIDDEN", "Bạn không có quyền xóa bài Locket này.");
  }

  db.locketPosts = db.locketPosts.filter((p) => p.id !== id);
  persistDb(db);

  if (!isOwner && canModerate) {
    recordAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: "LOCKET_MODERATE_REMOVE",
      target: id,
      outcome: "SUCCESS",
      meta: `Gỡ bài của ${post.sender}`,
    });
  }

  return NextResponse.json({ ok: true });
}
