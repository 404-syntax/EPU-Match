import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser, recordAudit } from "@/lib/auth";
import { clearEpuLiveSession } from "@/lib/epu-connector";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    clearEpuLiveSession(user.id);
    recordAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGOUT",
      outcome: "SUCCESS",
    });
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
