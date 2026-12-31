import crypto from "crypto";
import { PERIOD_TIMES, type CampusCode, type FreeSlotWindow, type ScheduleSlot, type SyncSource } from "../app/types";
import { isRecord, validateScheduleSlotInput } from "./validation";

export const DAY_LABELS: Record<number, string> = {
  1: "Thứ 2",
  2: "Thứ 3",
  3: "Thứ 4",
  4: "Thứ 5",
  5: "Thứ 6",
  6: "Thứ 7",
  7: "Chủ nhật",
};

export function jsDayToIsoDay(jsDay: number): number {
  // JS: 0=Sun..6=Sat -> ISO: 1=Mon..7=Sun
  return jsDay === 0 ? 7 : jsDay;
}

export function timeToPeriod(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const mins = Number(hStr) * 60 + Number(mStr);
  if (!Number.isFinite(mins)) return 1;
  if (mins < 470) return 1;
  if (mins < 520) return 2;
  if (mins < 580) return 3;
  if (mins < 630) return 4;
  if (mins < 680) return 5;
  if (mins < 780) return 6;
  if (mins < 830) return 7;
  if (mins < 880) return 8;
  if (mins < 940) return 9;
  if (mins < 990) return 10;
  if (mins < 1040) return 11;
  return 12;
}

export function periodRangeToTimes(startPeriod: number, endPeriod: number): { startTime: string; endTime: string } {
  const start = PERIOD_TIMES[startPeriod]?.start ?? "07:00";
  const end = PERIOD_TIMES[endPeriod]?.end ?? "11:20";
  return { startTime: start, endTime: end };
}

export function getTodaySchedule(slots: ScheduleSlot[], now = new Date()): ScheduleSlot[] {
  const isoDay = jsDayToIsoDay(now.getDay());
  const dateStr = now.toISOString().slice(0, 10);
  return slots
    .filter((s) => (s.date ? s.date === dateStr : s.dayOfWeek === isoDay))
    .sort((a, b) => a.startPeriod - b.startPeriod);
}

export function computeFreeSlotsForDay(
  slots: ScheduleSlot[],
  dayOfWeek: number,
  minLengthPeriods = 2
): FreeSlotWindow[] {
  const busy = new Set<number>();
  for (const s of slots) {
    if (s.dayOfWeek === dayOfWeek && s.type !== "FREE") {
      for (let p = s.startPeriod; p <= s.endPeriod; p++) {
        busy.add(p);
      }
    }
  }

  const windows: FreeSlotWindow[] = [];
  let start: number | null = null;
  for (let p = 1; p <= 12; p++) {
    if (!busy.has(p)) {
      if (start === null) start = p;
    } else if (start !== null) {
      const end = p - 1;
      if (end - start + 1 >= minLengthPeriods) {
        const { startTime, endTime } = periodRangeToTimes(start, end);
        windows.push({
          dayOfWeek,
          startPeriod: start,
          endPeriod: end,
          startTime,
          endTime,
          label: `${DAY_LABELS[dayOfWeek]} • Tiết ${start}–${end} (${startTime}–${endTime})`,
        });
      }
      start = null;
    }
  }
  if (start !== null && 12 - start + 1 >= minLengthPeriods) {
    const { startTime, endTime } = periodRangeToTimes(start, 12);
    windows.push({
      dayOfWeek,
      startPeriod: start,
      endPeriod: 12,
      startTime,
      endTime,
      label: `${DAY_LABELS[dayOfWeek]} • Tiết ${start}–12 (${startTime}–${endTime})`,
    });
  }
  return windows;
}

export function findCommonFreeLabel(
  userSlots: ScheduleSlot[],
  peerWindows: { dayOfWeek: number; startPeriod: number; endPeriod: number }[]
): string | undefined {
  for (const peer of peerWindows) {
    const userFree = computeFreeSlotsForDay(userSlots, peer.dayOfWeek, 1);
    for (const u of userFree) {
      const overlapStart = Math.max(u.startPeriod, peer.startPeriod);
      const overlapEnd = Math.min(u.endPeriod, peer.endPeriod);
      if (overlapEnd >= overlapStart) {
        return `Trùng tiết rảnh ${DAY_LABELS[peer.dayOfWeek]} (Tiết ${overlapStart}–${overlapEnd})`;
      }
    }
  }
  return undefined;
}

function parseIcsDateTime(raw: string): { date: string; dayOfWeek: number; time: string } | null {
  const cleaned = raw.trim().replace(/^TZID=[^:]+:/i, "");
  const match = cleaned.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!match) return null;
  const [, y, m, d, hh = "07", mm = "00"] = match;
  const dt = new Date(`${y}-${m}-${d}T${hh}:${mm}:00`);
  if (Number.isNaN(dt.getTime())) return null;
  return {
    date: `${y}-${m}-${d}`,
    dayOfWeek: jsDayToIsoDay(dt.getDay()),
    time: `${hh}:${mm}`,
  };
}

function unescapeIcsText(val: string): string {
  return val
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

export function parseIcsSchedule(icsText: string, defaultCampus: CampusCode = "CS1"): ScheduleSlot[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const results: ScheduleSlot[] = [];

  for (const block of blocks) {
    const endIdx = block.search(/END:VEVENT/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    let summary = "";
    let location = "Phòng học EPU";
    let description = "";
    let dtStartRaw = "";
    let dtEndRaw = "";

    for (const line of lines) {
      const idx = line.indexOf(":");
      if (idx === -1) continue;
      const key = line.slice(0, idx).toUpperCase().split(";")[0];
      const val = line.slice(idx + 1).trim();
      if (key === "SUMMARY") summary = unescapeIcsText(val);
      else if (key === "LOCATION") location = unescapeIcsText(val);
      else if (key === "DESCRIPTION") description = unescapeIcsText(val);
      else if (key === "DTSTART") dtStartRaw = line.slice(idx + 1).trim();
      else if (key === "DTEND") dtEndRaw = line.slice(idx + 1).trim();
    }

    const start = parseIcsDateTime(dtStartRaw);
    if (!summary || !start) continue;
    const end = parseIcsDateTime(dtEndRaw);
    const startPeriod = timeToPeriod(start.time);
    const endPeriod = Math.max(startPeriod, end ? timeToPeriod(end.time) - 1 : startPeriod + 2);
    const isExam = /thi|exam|kiểm tra cuối kỳ/i.test(`${summary} ${description}`);
    const isLab = /thực hành|lab|thí nghiệm/i.test(summary);
    const campus: CampusCode = /cs2|phú lương/i.test(location) ? "CS2" : defaultCampus;

    results.push({
      id: `ics-${crypto.randomUUID().slice(0, 8)}`,
      subject: summary.slice(0, 120),
      room: location.slice(0, 60) || "Chưa cập nhật",
      campus,
      dayOfWeek: start.dayOfWeek,
      date: start.date,
      startPeriod,
      endPeriod: Math.min(12, endPeriod),
      startTime: start.time,
      endTime: end?.time ?? periodRangeToTimes(startPeriod, Math.min(12, endPeriod)).endTime,
      type: isExam ? "EXAM" : isLab ? "LAB" : "CLASS",
      source: "ics_import",
      note: description.slice(0, 180) || undefined,
    });
  }

  return results;
}

export function parseJsonSchedule(
  payload: unknown,
  source: SyncSource = "json_import",
  defaultCampus: CampusCode = "CS1"
): ScheduleSlot[] {
  const list: unknown[] = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.slots)
      ? payload.slots
      : isRecord(payload) && Array.isArray(payload.data)
        ? payload.data
        : [];

  const parsed: ScheduleSlot[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    // Support both EPU Match canonical keys and common ASC/OneUni Vietnamese/English aliases
    const normalized = {
      subject: item.subject ?? item.tenMonHoc ?? item.TenMonHoc ?? item.courseName,
      courseCode: item.courseCode ?? item.maMonHoc ?? item.MaMonHoc,
      room: item.room ?? item.phongHoc ?? item.TenPhong ?? item.PhongHoc ?? "Chưa xếp phòng",
      building: item.building ?? item.nha ?? item.DayNha,
      campus:
        item.campus === "CS2" || /cs2|phú lương/i.test(String(item.coSo ?? item.room ?? ""))
          ? "CS2"
          : defaultCampus,
      lecturer: item.lecturer ?? item.giangVien ?? item.HoTenGV,
      dayOfWeek: Number(item.dayOfWeek ?? item.thu ?? item.Thu ?? 1),
      date: item.date ?? item.ngayHoc ?? item.NgayHoc,
      startPeriod: Number(item.startPeriod ?? item.tietBatDau ?? item.TuTiet ?? 1),
      endPeriod: Number(item.endPeriod ?? item.tietKetThuc ?? item.DenTiet ?? 3),
      startTime: item.startTime ?? item.gioBatDau ?? "07:00",
      endTime: item.endTime ?? item.gioKetThuc ?? "09:30",
      type:
        item.type === "EXAM" || item.isExam === true || /thi/i.test(String(item.loaiLich ?? ""))
          ? "EXAM"
          : item.type === "LAB" || /thực hành|lab/i.test(String(item.loaiLich ?? item.subject ?? ""))
            ? "LAB"
            : "CLASS",
      source,
      note: item.note ?? item.ghiChu,
    };

    const valid = validateScheduleSlotInput(normalized, source);
    if (valid.ok) {
      parsed.push({
        id: `${source}-${crypto.randomUUID().slice(0, 8)}`,
        ...valid.data,
      });
    }
  }
  return parsed;
}
