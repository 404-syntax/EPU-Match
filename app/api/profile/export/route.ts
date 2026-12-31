import { NextResponse } from "next/server";
import { requireUser, toPublicUser } from "@/lib/auth";
import { getDb } from "@/lib/store";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const db = getDb();
  const uid = auth.user.id;
  const payload = {
    exportedAt: new Date().toISOString(),
    user: toPublicUser(auth.user),
    schedule: db.schedules[uid] ?? null,
    matches: db.matches[uid] ?? [],
    conversations: db.conversations.filter((c) => c.participantIds.includes(uid)),
    locketPosts: db.locketPosts.filter((p) => p.authorId === uid),
    forms: db.forms.filter((f) => f.userId === uid),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="epu-match-export-${auth.user.studentId}.json"`,
    },
  });
}
