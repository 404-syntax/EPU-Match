import type { CampusCode, ScheduleSlot, SyncSource, ThemeId } from "../app/types";

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; details?: Record<string, string> };

const EPU_EMAIL_RE = /^[a-z0-9._%+-]+@epu\.edu\.vn$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_THEMES: ThemeId[] = ["dark-rose", "cyber", "pastel", "minimal"];
const ALLOWED_CAMPUSES: CampusCode[] = ["CS1", "CS2"];
const ALLOWED_SOURCES: SyncSource[] = [
  "epu_live",
  "ics_import",
  "json_import",
  "manual",
  "demo",
];

export function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

export function validateEmail(raw: unknown): ValidationResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, message: "Email không hợp lệ" };
  }
  const email = raw.trim().toLowerCase();
  if (email.length < 12 || email.length > 120 || !EPU_EMAIL_RE.test(email)) {
    return {
      ok: false,
      message: "Chỉ chấp nhận email sinh viên EPU (@epu.edu.vn)",
    };
  }
  return { ok: true, data: email };
}

export function validatePassword(raw: unknown): ValidationResult<string> {
  if (typeof raw !== "string" || raw.length < 8 || raw.length > 128) {
    return {
      ok: false,
      message: "Mật khẩu phải từ 8 đến 128 ký tự",
    };
  }
  return { ok: true, data: raw };
}

export function validateCleanText(
  raw: unknown,
  fieldLabel: string,
  minLen: number,
  maxLen: number
): ValidationResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, message: `${fieldLabel} không hợp lệ` };
  }
  const cleaned = raw.trim().replace(/\u0000/g, "");
  if (cleaned.length < minLen || cleaned.length > maxLen) {
    return {
      ok: false,
      message: `${fieldLabel} cần từ ${minLen} đến ${maxLen} ký tự`,
    };
  }
  return { ok: true, data: cleaned };
}

export function validateCampus(raw: unknown): ValidationResult<CampusCode> {
  if (typeof raw === "string" && ALLOWED_CAMPUSES.includes(raw as CampusCode)) {
    return { ok: true, data: raw as CampusCode };
  }
  return { ok: false, message: "Cơ sở phải là CS1 hoặc CS2" };
}

export function validateTheme(raw: unknown): ValidationResult<ThemeId> {
  if (typeof raw === "string" && ALLOWED_THEMES.includes(raw as ThemeId)) {
    return { ok: true, data: raw as ThemeId };
  }
  return { ok: false, message: "Giao diện không hợp lệ" };
}

export function validateImageDataUrl(raw: unknown): ValidationResult<string | undefined> {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, data: undefined };
  }
  if (typeof raw !== "string") {
    return { ok: false, message: "Ảnh không hợp lệ" };
  }
  // Allow only safe raster data URLs and cap size (~2.5 MB encoded)
  const okPrefix =
    raw.startsWith("data:image/jpeg;base64,") ||
    raw.startsWith("data:image/png;base64,") ||
    raw.startsWith("data:image/webp;base64,");
  if (!okPrefix) {
    return { ok: false, message: "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP" };
  }
  if (raw.length > 3_500_000) {
    return { ok: false, message: "Ảnh quá lớn (tối đa ~2.5 MB)" };
  }
  return { ok: true, data: raw };
}

export function validateScheduleSlotInput(
  raw: unknown,
  fallbackSource: SyncSource = "manual"
): ValidationResult<Omit<ScheduleSlot, "id">> {
  if (!isRecord(raw)) {
    return { ok: false, message: "Dữ liệu lịch học không hợp lệ" };
  }
  const subject = validateCleanText(raw.subject, "Tên môn học", 2, 120);
  if (!subject.ok) return subject;

  const room = validateCleanText(raw.room, "Phòng học", 1, 60);
  if (!room.ok) return room;

  const campusRaw = raw.campus === "CS2" ? "CS2" : "CS1";
  const dayOfWeek = Number(raw.dayOfWeek);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
    return { ok: false, message: "Thứ phải từ 1 (Thứ 2) đến 7 (Chủ nhật)" };
  }

  const startPeriod = Number(raw.startPeriod);
  const endPeriod = Number(raw.endPeriod);
  if (
    !Number.isInteger(startPeriod) ||
    !Number.isInteger(endPeriod) ||
    startPeriod < 1 ||
    endPeriod > 15 ||
    endPeriod < startPeriod
  ) {
    return { ok: false, message: "Tiết học không hợp lệ (1–15)" };
  }

  const startTime = typeof raw.startTime === "string" && TIME_RE.test(raw.startTime)
    ? raw.startTime
    : "07:00";
  const endTime = typeof raw.endTime === "string" && TIME_RE.test(raw.endTime)
    ? raw.endTime
    : "09:30";

  const type =
    raw.type === "LAB" || raw.type === "EXAM" || raw.type === "FREE"
      ? raw.type
      : "CLASS";

  const source =
    typeof raw.source === "string" && ALLOWED_SOURCES.includes(raw.source as SyncSource)
      ? (raw.source as SyncSource)
      : fallbackSource;

  const date =
    typeof raw.date === "string" && DATE_RE.test(raw.date) ? raw.date : undefined;

  return {
    ok: true,
    data: {
      subject: subject.data,
      courseCode:
        typeof raw.courseCode === "string"
          ? raw.courseCode.trim().slice(0, 32)
          : undefined,
      room: room.data,
      building:
        typeof raw.building === "string"
          ? raw.building.trim().slice(0, 40)
          : undefined,
      campus: campusRaw,
      lecturer:
        typeof raw.lecturer === "string"
          ? raw.lecturer.trim().slice(0, 80)
          : undefined,
      dayOfWeek,
      date,
      startPeriod,
      endPeriod,
      startTime,
      endTime,
      type,
      source,
      note:
        typeof raw.note === "string" ? raw.note.trim().slice(0, 200) : undefined,
    },
  };
}
