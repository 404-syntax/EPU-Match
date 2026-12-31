import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { isRecord, parseJsonBody } from "./_helpers";

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  const isNewVisit = isRecord(body) && body.isNewVisit === true;

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const now = Date.now();
  db.metrics.activeUsers[auth.user.id] = now;
  if (isNewVisit) {
    db.metrics.totalVisits = (db.metrics.totalVisits || 0) + 1;
  }
  // Prune stale heartbeats
  for (const [uid, ts] of Object.entries(db.metrics.activeUsers)) {
    if (now - ts > ONLINE_WINDOW_MS) {
      delete db.metrics.activeUsers[uid];
    }
  }
  persistDb(db);

  return NextResponse.json({ ok: true });
}
