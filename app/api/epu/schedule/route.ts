import crypto from "crypto";
import { NextResponse } from "next/server";
import { apiError, parseJsonBody } from "@/lib/api-response";
import { requirePermission } from "@/lib/auth";
import { computeFreeSlotsForDay, getTodaySchedule, jsDayToIsoDay } from "@/lib/schedule";
import { ensureUserCollections, getDb, persistDb } from "@/lib/store";
import { validateScheduleSlotInput } from "@/lib/validation";

function buildScheduleResponse(userId: string) {
  const db = getDb();
  const state = db.schedules[userId];
  const slots = state?.slots ?? [];
  const todayIso = jsDayToIsoDay(new Date().getDay());
  const todaySlots = getTodaySchedule(slots);
  const freeSlots = computeFreeSlotsForDay(slots, todayIso, 1);

  return {
    slots,
    todaySlots,
    todayFreeSlots: freeSlots,
    syncStatus: state?.syncStatus ?? null,
  };
}

export async function GET() {
  const auth = await requirePermission("schedule:self", "SCHEDULE_READ");
  if (auth.error) return auth.error;

  const db = getDb();
  ensureUserCollections(db, auth.user);
  return NextResponse.json(buildScheduleResponse(auth.user.id));
}

export async function POST(req: Request) {
  const auth = await requirePermission("schedule:self", "SCHEDULE_ADD");
  if (auth.error) return auth.error;

  const body = await parseJsonBody(req);
  const validated = validateScheduleSlotInput(body, "manual");
  if (!validated.ok) {
    return apiError(422, "VALIDATION_ERROR", validated.message);
  }

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const state = db.schedules[auth.user.id];
  const newSlot = {
    id: `manual-${crypto.randomUUID().slice(0, 8)}`,
    ...validated.data,
  };
  state.slots.push(newSlot);
  state.syncStatus = {
    ...state.syncStatus,
    slotCount: state.slots.length,
    lastSyncedAt: new Date().toISOString(),
  };
  persistDb(db);

  return NextResponse.json(
    { slot: newSlot, ...buildScheduleResponse(auth.user.id) },
    { status: 201 }
  );
}

export async function DELETE(req: Request) {
  const auth = await requirePermission("schedule:self", "SCHEDULE_DELETE");
  if (auth.error) return auth.error;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return apiError(400, "MISSING_ID", "Thiếu mã lịch học cần xóa.");
  }

  const db = getDb();
  ensureUserCollections(db, auth.user);
  const state = db.schedules[auth.user.id];
  state.slots = state.slots.filter((s) => s.id !== id);
  state.syncStatus = {
    ...state.syncStatus,
    slotCount: state.slots.length,
  };
  persistDb(db);

  return NextResponse.json(buildScheduleResponse(auth.user.id));
}
