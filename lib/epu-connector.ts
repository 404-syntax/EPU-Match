import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  AchievementItem,
  AttendanceItem,
  CampusCode,
  ConductRecord,
  CurriculumItem,
  GradeItem,
  PortalPageData,
  PortalTableSnapshot,
  ReceiptItem,
  RegisteredCourseItem,
  ReminderItem,
  ScheduleSlot,
  TuitionItem,
} from "../app/types";
import { parseJsonSchedule, periodRangeToTimes } from "./schedule";

const EPU_DEFAULT_BASE = "https://sv.epu.edu.vn";
const EPU_IV_HEX = "e84ad660c4721ae0e84ad660c4721ae0";
const EPU_SALT_UTF8 = "CryptographyPMT-EMS";
const HANDSHAKE_TTL_MS = 5 * 60 * 1000;
const LIVE_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export const EPU_SERVICE_PATHS: Record<string, { path: string; title: string }> = {
  card: { path: "/thong-tin-sinh-vien.html", title: "Thông tin sinh viên" },
  profile_update: { path: "/de-xuat-cap-nhat-thong-tin.html", title: "Đề xuất cập nhật thông tin" },
  conduct: { path: "/ket-qua-ren-luyen.html", title: "Kết quả rèn luyện" },
  attendance: { path: "/thong-tin-diem-danh.html", title: "Thông tin điểm danh" },
  qr_attendance: { path: "/diem-danh-scanner-qr-code.html", title: "Điểm danh QR Code" },
  progress_schedule: { path: "/lich-theo-tien-do.html", title: "Lịch theo tiến độ" },
  schedule: { path: "/lich-theo-tuan.html", title: "Lịch theo tuần" },
  grades: { path: "/ket-qua-hoc-tap.html", title: "Kết quả học tập" },
  grade_appeal: { path: "/dang-ky-phuc-khao.html", title: "Đăng ký phúc khảo" },
  extra_register: { path: "/sinh-vien-dang-ky-hoat-dong-ngoai-khoa.html", title: "Đăng ký HĐ ngoại khóa" },
  achievements: { path: "/hoat-dong-ngoai-khoa.html", title: "Hoạt động ngoại khóa" },
  curriculum: { path: "/chuong-trinh-khung-theo-khoi-kien-thuc.html", title: "Chương trình khung" },
  debt: { path: "/cong-no-sinh-vien.html", title: "Công nợ sinh viên" },
  tuition: { path: "/thanh-toan-truc-tuyen.html", title: "Thanh toán trực tuyến" },
  receipt_single: { path: "/phieu-thu.html", title: "Phiếu thu" },
  receipt: { path: "/phieu-thu-tong-hop.html", title: "Phiếu thu tổng hợp" },
  debt_offset: { path: "/khau-tru-du-no.html", title: "Khấu trừ dư nợ" },
  survey: { path: "/khao-sat/danh-sach-phieu-khao-sat-sinh-vien.html", title: "Khảo sát sinh viên" },
  forms: { path: "/de-xuat-bieu-mau.html", title: "Đề xuất biểu mẫu" },
  reminder: { path: "/ghi-chu-nhac-nho-sinh-vien.html", title: "Ghi chú nhắc nhở SV" },
  news: { path: "/tin-tuc.html", title: "Tin tức trường" },
};

interface HandshakeEntry {
  portalUrl: string;
  cookieMap: Map<string, string>;
  requestVerificationToken: string;
  expiresAt: number;
}

interface LiveSessionEntry {
  portalUrl: string;
  cookieMap: Map<string, string>;
  studentId: string;
  expiresAt: number;
}

export interface EpuStudentProfile {
  fullName?: string;
  studentId?: string;
  className?: string;
  major?: string;
  year?: string;
  dob?: string;
  faculty?: string;
  avatarUrl?: string;
}

export interface EpuLiveDataPayload {
  profile: EpuStudentProfile;
  slots: ScheduleSlot[];
  grades: GradeItem[];
  attendance: AttendanceItem[];
  tuition: TuitionItem[];
  curriculum: CurriculumItem[];
  conduct: ConductRecord[];
  achievements: AchievementItem[];
  receipts: ReceiptItem[];
  registeredCourses: RegisteredCourseItem[];
  reminders: ReminderItem[];
  portalPages: Record<string, PortalPageData>;
  endpointsChecked: { path: string; status: number; parsedCount: number }[];
}

// Keep session maps on globalThis so Next.js Turbopack route chunks & HMR share the same state.
const g = globalThis as unknown as {
  __epuMatchHandshakes?: Map<string, HandshakeEntry>;
  __epuMatchLiveSessions?: Map<string, LiveSessionEntry>;
};
const handshakes = (g.__epuMatchHandshakes ??= new Map<string, HandshakeEntry>());
const liveSessions = (g.__epuMatchLiveSessions ??= new Map<string, LiveSessionEntry>());

const SESSION_ENC_FILE = path.join(process.cwd(), "data", "epu-sessions.enc.json");

function getEncKey(): Buffer {
  const secret = process.env.SESSION_SECRET || `epu-match-dev-secret:${process.cwd()}`;
  return crypto.createHash("sha256").update(`epu-cookie-jar:${secret}`).digest();
}

function persistEncryptedLiveSessions(): void {
  try {
    const dir = path.dirname(SESSION_ENC_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const serializable: Record<
      string,
      { portalUrl: string; studentId: string; expiresAt: number; cookies: [string, string][] }
    > = {};
    for (const [uid, entry] of liveSessions) {
      serializable[uid] = {
        portalUrl: entry.portalUrl,
        studentId: entry.studentId,
        expiresAt: entry.expiresAt,
        cookies: Array.from(entry.cookieMap.entries()),
      };
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", getEncKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(serializable), "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    const tmp = `${SESSION_ENC_FILE}.tmp`;
    fs.writeFileSync(
      tmp,
      JSON.stringify({
        iv: iv.toString("base64"),
        tag: tag.toString("base64"),
        data: ciphertext.toString("base64"),
      }),
      "utf8"
    );
    fs.renameSync(tmp, SESSION_ENC_FILE);
  } catch {
    // Non-fatal: RAM copy still active
  }
}

function hydrateEncryptedLiveSessions(): void {
  if (!fs.existsSync(SESSION_ENC_FILE)) return;
  try {
    const payload = JSON.parse(fs.readFileSync(SESSION_ENC_FILE, "utf8")) as {
      iv: string;
      tag: string;
      data: string;
    };
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncKey(),
      Buffer.from(payload.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(payload.data, "base64")),
      decipher.final(),
    ]).toString("utf8");
    const parsed = JSON.parse(plain) as Record<
      string,
      { portalUrl: string; studentId: string; expiresAt: number; cookies: [string, string][] }
    >;
    const now = Date.now();
    for (const [uid, entry] of Object.entries(parsed)) {
      if (entry.expiresAt > now && !liveSessions.has(uid)) {
        liveSessions.set(uid, {
          portalUrl: entry.portalUrl,
          studentId: entry.studentId,
          expiresAt: entry.expiresAt,
          cookieMap: new Map(entry.cookies),
        });
      }
    }
  } catch {
    // Corrupted or key rotated: ignore and require fresh login
  }
}

function pruneExpired() {
  const now = Date.now();
  for (const [k, v] of handshakes) {
    if (v.expiresAt <= now) handshakes.delete(k);
  }
  let changed = false;
  for (const [k, v] of liveSessions) {
    if (v.expiresAt <= now) {
      liveSessions.delete(k);
      changed = true;
    }
  }
  if (changed) persistEncryptedLiveSessions();
}

export function validateEpuPortalUrl(rawUrl?: string): string | null {
  const candidate = (rawUrl ?? process.env.EPU_PORTAL_BASE_URL ?? EPU_DEFAULT_BASE).trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== "epu.edu.vn" && !host.endsWith(".epu.edu.vn")) return null;
  if (parsed.username || parsed.password) return null;
  return `${parsed.protocol}//${parsed.host}`;
}

export function normalizeEpuUserName(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.includes("@")) {
    const local = cleaned.split("@")[0] ?? "";
    const digits = local.match(/\d{8,12}/);
    return digits ? digits[0] : local;
  }
  return cleaned;
}

export function encryptEpuPassword(password: string, privateKey: string): string {
  const iv = Buffer.from(EPU_IV_HEX, "hex");
  const salt = Buffer.from(EPU_SALT_UTF8, "utf8");
  const key = crypto.pbkdf2Sync(Buffer.from(privateKey.trim(), "utf8"), salt, 1000, 16, "sha1");
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return encrypted.toString("base64");
}

function mergeCookies(map: Map<string, string>, headers: Headers): void {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const list = typeof getSetCookie === "function" ? getSetCookie.call(headers) : [];
  if (list.length > 0) {
    for (const raw of list) {
      const pair = raw.split(";")[0]?.trim();
      if (!pair) continue;
      const eq = pair.indexOf("=");
      if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    return;
  }
  const single = headers.get("set-cookie");
  if (!single) return;
  for (const part of single.split(/,(?=[^;]+=)/)) {
    const pair = part.split(";")[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

function cookieHeaderFromMap(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function extractHiddenToken(html: string): string {
  const m = html.match(
    /id="form-login"[\s\S]{0,600}?name="__RequestVerificationToken"[^>]*value="([^"]+)"/i
  );
  if (m?.[1]) return m[1];
  const fallback = html.match(/name="__RequestVerificationToken"[^>]*value="([^"]+)"/i);
  return fallback?.[1] ?? "";
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function parseVnNumber(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function parseMoneyVnd(raw: string): number {
  const digits = raw.replace(/[^\d-]/g, "");
  const val = Number(digits);
  return Number.isFinite(val) ? val : 0;
}

const LETTER_TO_4: Record<string, number> = {
  A: 4.0,
  "A+": 4.0,
  "A-": 3.7,
  "B+": 3.5,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.5,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.5,
  D: 1.0,
  F: 0.0,
};

export function extractHtmlTables(html: string): PortalTableSnapshot[] {
  const tables: PortalTableSnapshot[] = [];
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];

  for (const tbl of tableMatches.slice(0, 8)) {
    const trMatches = tbl.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
    if (trMatches.length === 0) continue;

    let headers: string[] = [];
    const rows: string[][] = [];

    for (const tr of trMatches) {
      const ths = (tr.match(/<th[^>]*>[\s\S]*?<\/th>/gi) ?? []).map((c) =>
        stripTags(c).slice(0, 120)
      );
      if (ths.length > 0 && headers.length === 0) {
        headers = ths.filter(Boolean);
        continue;
      }
      const tds = (tr.match(/<td[^>]*>[\s\S]*?<\/td>/gi) ?? []).map((c) =>
        stripTags(c).slice(0, 200)
      );
      if (tds.length === 0 || tds.every((c) => !c)) continue;
      if (rows.length < 180) rows.push(tds);
    }

    if (rows.length > 0 || headers.length > 0) {
      if (headers.length === 0 && rows.length > 1) {
        headers = rows[0];
        rows.shift();
      }
      tables.push({ headers, rows });
    }
  }

  return tables;
}

const NOISE_LINE_RE =
  /^(?:copyright|©|đăng xuất|trang chủ|thông tin chung|học tập|tài chính|chức năng|tiện ích|thông tin sinh viên|đề xuất cập nhật thông tin|khảo sát sự kiện|xem lịch|in lịch|tất cả|chọn học kỳ|lịch học|lịch thi|hk\d\s*\(\d{4}-\d{4}\))$/i;

export function extractSummaryLines(html: string): string[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "\n")
    .replace(/<(?:nav|header|footer|aside|select)[\s\S]*?<\/(?:nav|header|footer|aside|select)>/gi, "\n")
    .replace(/<table[\s\S]*?<\/table>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const lines = decodeHtmlEntities(cleaned)
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 6 && l.length <= 180 && !NOISE_LINE_RE.test(l));

  return Array.from(new Set(lines)).slice(0, 15);
}

export function clearEpuLiveSession(userId: string): void {
  liveSessions.delete(userId);
  persistEncryptedLiveSessions();
}

export function hasEpuLiveSession(userId: string): boolean {
  hydrateEncryptedLiveSessions();
  pruneExpired();
  return liveSessions.has(userId);
}

export function saveEpuLiveSession(
  userId: string,
  portalUrl: string,
  studentId: string,
  cookieMap: Map<string, string>
): void {
  liveSessions.set(userId, {
    portalUrl,
    studentId,
    cookieMap,
    expiresAt: Date.now() + LIVE_SESSION_TTL_MS,
  });
  persistEncryptedLiveSessions();
}

export function getEpuLiveSession(userId: string): LiveSessionEntry | null {
  hydrateEncryptedLiveSessions();
  pruneExpired();
  return liveSessions.get(userId) ?? null;
}

export async function initEpuHandshake(portalBaseUrl?: string): Promise<
  | { ok: true; handshakeId: string; captchaDataUrl: string; portalUrl: string }
  | { ok: false; code: string; message: string }
> {
  pruneExpired();
  const portalUrl = validateEpuPortalUrl(portalBaseUrl);
  if (!portalUrl) {
    return {
      ok: false,
      code: "INVALID_PORTAL_URL",
      message: "Chỉ cho phép kết nối HTTPS tới *.epu.edu.vn.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const loginPageRes = await fetch(`${portalUrl}/sinh-vien-dang-nhap.html`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Accept: "text/html",
      },
    });

    if (loginPageRes.status !== 200) {
      return {
        ok: false,
        code: "UPSTREAM_UNREACHABLE",
        message: `Cổng sv.epu.edu.vn trả về HTTP ${loginPageRes.status}.`,
      };
    }

    const cookieMap = new Map<string, string>();
    mergeCookies(cookieMap, loginPageRes.headers);
    const html = await loginPageRes.text();
    const token = extractHiddenToken(html);
    if (!token) {
      return {
        ok: false,
        code: "TOKEN_MISSING",
        message: "Không tìm thấy __RequestVerificationToken trên trang đăng nhập EPU.",
      };
    }

    const capRes = await fetch(`${portalUrl}/WebCommon/GetCaptcha?r=${Math.random()}`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Cookie: cookieHeaderFromMap(cookieMap),
        Referer: `${portalUrl}/sinh-vien-dang-nhap.html`,
      },
    });
    mergeCookies(cookieMap, capRes.headers);

    if (capRes.status !== 200) {
      return {
        ok: false,
        code: "CAPTCHA_FETCH_FAILED",
        message: `Không tải được mã CAPTCHA từ sv.epu.edu.vn (HTTP ${capRes.status}).`,
      };
    }

    const ct = capRes.headers.get("content-type") || "image/jpeg";
    const buf = Buffer.from(await capRes.arrayBuffer());
    const captchaDataUrl = `data:${ct.split(";")[0]};base64,${buf.toString("base64")}`;

    const handshakeId = crypto.randomUUID();
    handshakes.set(handshakeId, {
      portalUrl,
      cookieMap,
      requestVerificationToken: token,
      expiresAt: Date.now() + HANDSHAKE_TTL_MS,
    });

    return { ok: true, handshakeId, captchaDataUrl, portalUrl };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      code: "UPSTREAM_UNREACHABLE",
      message: isAbort
        ? "Quá thời gian chờ khi kết nối sv.epu.edu.vn."
        : "Không kết nối được tới sv.epu.edu.vn từ máy chủ.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function extractEpuLoginErrors(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const json = JSON.parse(trimmed) as Record<string, unknown>;
      if (Array.isArray(json.Errors) && json.Errors.length > 0) {
        return json.Errors.map(String).join("; ");
      }
      if (typeof json.Message === "string" && json.Message.trim()) return json.Message.trim();
      if (typeof json.Error === "string" && json.Error.trim()) return json.Error.trim();
      if (json.IsSuccess === false && typeof json.Data === "string") return json.Data;
    } catch {
      // fall through
    }
  }

  const errMatch = trimmed.match(
    /(?:id="msg-login-fail"|class="[^"]*validation-summary-errors[^"]*")[^>]*>([\s\S]*?)<\/(?:div|ul)>/i
  );
  if (errMatch?.[1]) {
    const text = stripTags(errMatch[1]);
    if (text) return text;
  }

  if (/mã bảo vệ|captcha|mã xác nhận/i.test(trimmed) && /không đúng|sai|không hợp lệ/i.test(trimmed)) {
    return "Mã CAPTCHA không đúng. Vui lòng nhập lại.";
  }
  if (/tên đăng nhập|mật khẩu/i.test(trimmed) && /không đúng|sai|thất bại/i.test(trimmed)) {
    return "MSSV hoặc mật khẩu sv.epu.edu.vn không đúng.";
  }
  if (/form-login/i.test(trimmed) && /name="Password"/i.test(trimmed)) {
    return "Đăng nhập sv.epu.edu.vn không thành công. Kiểm tra lại MSSV, mật khẩu và mã CAPTCHA.";
  }

  return null;
}

export async function loginEpuPortalWithCaptcha(input: {
  handshakeId: string;
  userName: string;
  password: string;
  captcha: string;
  isGraduated?: boolean;
}): Promise<
  | {
      ok: true;
      portalUrl: string;
      studentId: string;
      cookieMap: Map<string, string>;
      data: EpuLiveDataPayload;
    }
  | { ok: false; code: string; message: string }
> {
  pruneExpired();
  const hs = handshakes.get(input.handshakeId);
  if (!hs) {
    return {
      ok: false,
      code: "HANDSHAKE_EXPIRED",
      message: "Phiên CAPTCHA đã hết hạn. Vui lòng tải lại mã CAPTCHA mới.",
    };
  }
  handshakes.delete(input.handshakeId);

  const userName = normalizeEpuUserName(input.userName);
  if (!userName || !input.password || !input.captcha.trim()) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Vui lòng nhập đầy đủ MSSV, mật khẩu và mã CAPTCHA.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const keyRes = await fetch(
      `${hs.portalUrl}/Common/GetPrivateKey?salt=${encodeURIComponent(userName)}`,
      {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
          Cookie: cookieHeaderFromMap(hs.cookieMap),
          Referer: `${hs.portalUrl}/sinh-vien-dang-nhap.html`,
          "X-Requested-With": "XMLHttpRequest",
        },
      }
    );
    mergeCookies(hs.cookieMap, keyRes.headers);
    const privateKey = (await keyRes.text()).trim().replace(/^"|"$/g, "");
    if (!keyRes.ok || !privateKey) {
      return {
        ok: false,
        code: "PRIVATE_KEY_FAILED",
        message: "Không lấy được khóa mã hóa đăng nhập từ sv.epu.edu.vn.",
      };
    }

    const encryptedPassword = encryptEpuPassword(input.password, privateKey);
    const form = new URLSearchParams();
    form.set("__RequestVerificationToken", hs.requestVerificationToken);
    form.set("SSOData", "");
    form.set("UserName", userName);
    form.set("Password", encryptedPassword);
    form.set("IsSinhVienDaTotNghiep", input.isGraduated ? "true" : "false");
    form.set("Captcha", input.captcha.trim());

    const postRes = await fetch(`${hs.portalUrl}/sinh-vien-dang-nhap.html`, {
      method: "POST",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Cookie: cookieHeaderFromMap(hs.cookieMap),
        Origin: hs.portalUrl,
        Referer: `${hs.portalUrl}/sinh-vien-dang-nhap.html`,
        "X-Requested-With": "XMLHttpRequest",
        Accept: "*/*",
      },
      body: form.toString(),
    });
    mergeCookies(hs.cookieMap, postRes.headers);

    const postBody = await postRes.text();
    const isRedirectSuccess =
      postRes.status >= 300 &&
      postRes.status < 400 &&
      !/sinh-vien-dang-nhap/i.test(postRes.headers.get("location") ?? "");

    if (!isRedirectSuccess) {
      const loginErr = extractEpuLoginErrors(postBody);
      if (loginErr) return { ok: false, code: "AUTH_FAILED", message: loginErr };
      if (postRes.status >= 400) {
        return {
          ok: false,
          code: "AUTH_FAILED",
          message: `sv.epu.edu.vn từ chối đăng nhập (HTTP ${postRes.status}).`,
        };
      }
    }

    const data = await fetchEpuLiveData(hs.portalUrl, hs.cookieMap, "CS1");
    if (
      !data.profile.fullName &&
      !data.profile.studentId &&
      data.endpointsChecked.every((e) => e.status === 302 || e.status === 401 || e.status === 0)
    ) {
      return {
        ok: false,
        code: "AUTH_FAILED",
        message: "Đăng nhập sv.epu.edu.vn không tạo được phiên hợp lệ. Vui lòng thử lại với CAPTCHA mới.",
      };
    }

    return {
      ok: true,
      portalUrl: hs.portalUrl,
      studentId: data.profile.studentId || userName,
      cookieMap: hs.cookieMap,
      data,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      code: "UPSTREAM_UNREACHABLE",
      message: isAbort
        ? "Quá thời gian chờ phản hồi từ sv.epu.edu.vn."
        : "Lỗi mạng khi đăng nhập sv.epu.edu.vn.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function cleanStudentName(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .split(/\s+(?:Khóa\s*học|Khóa|MSSV|Mã\s*(?:SV|sinh\s*viên)|Lớp|Ngành|Hệ\s*đào\s*tạo|Khoa|Ngày|Giới\s*tính)\b/i)[0]
    ?.replace(/\s+/g, " ")
    .trim();
  return cleaned && cleaned.length >= 2 && cleaned.length <= 60 ? cleaned : undefined;
}

export function parseEpuStudentProfile(html: string): EpuStudentProfile {
  const text = stripTags(html);
  const rawName =
    text.match(/Họ\s*(?:và\s*)?tên\s*:?\s*([^\n|:•]{3,80})/i)?.[1]?.trim() ||
    html.match(/class="[^"]*(?:user-name|ten-sv|ho-ten)[^"]*"[^>]*>([^<]{3,80})</i)?.[1]?.trim();
  const fullName = cleanStudentName(rawName);
  const studentId =
    text.match(/(?:MSSV|Mã\s*sinh\s*viên|Mã\s*SV)\s*:?\s*(\d{8,12})/i)?.[1]?.trim();
  const className =
    text.match(/Lớp\s*(?:học|hành chính)?\s*:?\s*([A-Z0-9._-]{4,20})/i)?.[1]?.trim();
  const major =
    text.match(/(?:Ngành|Chuyên\s*ngành)\s*:?\s*([^\n|:•]{3,60})/i)?.[1]?.trim();
  const faculty =
    text.match(/Khoa\s*:?\s*([^\n|:•]{3,80})/i)?.[1]?.trim();
  const year =
    text.match(/Khóa\s*(?:học)?\s*:?\s*(\d{4}\s*-\s*\d{4}|K\d{2})/i)?.[1]?.replace(/\s+/g, "")?.trim();
  // Parse DOB from text or <input value="dd/mm/yyyy">
  const dob =
    text.match(/Ngày\s*sinh\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1] ||
    html.match(/name="[^"]*(?:NgaySinh|Birth|Dob)[^"]*"[^>]*value="(\d{2}\/\d{2}\/\d{4})"/i)?.[1] ||
    html.match(/value="(\d{2}\/\d{2}\/\d{4})"/i)?.[1];
  // Only allow HTTPS avatar hosted on *.epu.edu.vn
  const avatarMatch = html.match(/src="(https:\/\/[a-z0-9.-]*\.epu\.edu\.vn\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
  const avatarUrl = avatarMatch?.[1];
  return { fullName, studentId, className, major, year, dob, faculty, avatarUrl };
}

export function parseEpuHtmlSchedule(html: string, defaultCampus: CampusCode = "CS1"): ScheduleSlot[] {
  const slots: ScheduleSlot[] = [];
  const rowMatches = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  for (const row of rowMatches) {
    const cells = row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) ?? [];
    if (cells.length >= 7) {
      cells.forEach((cell, colIdx) => {
        if (colIdx === 0 || colIdx > 7) return;
        const blocks =
          cell.match(/<div[^>]*class="[^"]*(?:content|lich-hoc|item-lich)[^"]*"[^>]*>[\s\S]*?<\/div>/gi) ??
          (cell.includes("Tiết") ? [cell] : []);
        for (const block of blocks) {
          const slot = parseScheduleBlockText(stripTags(block), colIdx, defaultCampus);
          if (slot) slots.push(slot);
        }
      });
    }
  }
  if (slots.length > 0) return slots;

  const blockMatches =
    html.match(/<div[^>]*class="[^"]*(?:content|lich-hoc|item-lich)[^"]*"[^>]*>[\s\S]*?<\/div>/gi) ?? [];
  for (const block of blockMatches) {
    const slot = parseScheduleBlockText(stripTags(block), 1, defaultCampus);
    if (slot) slots.push(slot);
  }
  if (slots.length > 0) return slots;

  for (const tbl of extractHtmlTables(html)) {
    for (const cells of tbl.rows) {
      if (cells.length < 4) continue;
      const joined = cells.join(" ");
      const periodMatch = joined.match(/(\d{1,2})\s*[-–]\s*(\d{1,2})/);
      const thuMatch = joined.match(/Thứ\s*(\d)/i);
      if (!periodMatch) continue;
      const startPeriod = Math.max(1, Math.min(12, Number(periodMatch[1])));
      const endPeriod = Math.max(startPeriod, Math.min(12, Number(periodMatch[2])));
      const dayOfWeek = thuMatch ? Math.min(7, Math.max(1, Number(thuMatch[1]) - 1)) : 1;
      const { startTime, endTime } = periodRangeToTimes(startPeriod, endPeriod);
      slots.push({
        id: `epu-${crypto.randomUUID().slice(0, 8)}`,
        subject: (cells[2] || cells[1] || "Môn học EPU").slice(0, 120),
        courseCode: cells[1]?.slice(0, 24),
        room: (cells.find((c) => /^[A-Z]\d{2,4}|Lab|Hội trường|P\./i.test(c)) ?? "Chưa xếp phòng").slice(0, 60),
        campus: /cs2|phú lương/i.test(joined) ? "CS2" : defaultCampus,
        dayOfWeek,
        startPeriod,
        endPeriod,
        startTime,
        endTime,
        type: /thi|exam/i.test(joined) ? "EXAM" : /thực hành|lab/i.test(joined) ? "LAB" : "CLASS",
        source: "epu_live",
      });
    }
  }
  return slots;
}

function parseScheduleBlockText(
  text: string,
  dayOfWeek: number,
  defaultCampus: CampusCode
): ScheduleSlot | null {
  if (text.length < 8) return null;
  const periodMatch = text.match(/Tiết\s*:?\s*(\d{1,2})\s*[-–]\s*(\d{1,2})/i);
  if (!periodMatch) return null;

  const startPeriod = Math.max(1, Math.min(12, Number(periodMatch[1])));
  const endPeriod = Math.max(startPeriod, Math.min(12, Number(periodMatch[2])));
  const roomMatch = text.match(
    /Phòng\s*:?\s*(.+?)(?=\s+(?:GV|Giảng viên|Tiết|Lớp|CS\d)\b|[|•\n]|$)/i
  );
  const lecturerMatch = text.match(/GV\s*:?\s*([^|•\n]{2,50})/i);
  const subjectRaw = text.split(/Tiết\s*:|Phòng\s*:|GV\s*:/i)[0]?.trim() || "Môn học EPU";
  const isExam = /thi|exam/i.test(text);
  const isLab = /thực hành|lab/i.test(text.slice(0, 180));
  const room = roomMatch ? roomMatch[1].trim() : "Chưa xếp phòng";
  const campus: CampusCode = /cs2|phú lương/i.test(room) ? "CS2" : defaultCampus;
  const { startTime, endTime } = periodRangeToTimes(startPeriod, endPeriod);

  return {
    id: `epu-${crypto.randomUUID().slice(0, 8)}`,
    subject: subjectRaw.slice(0, 120),
    room: room.slice(0, 60),
    campus,
    lecturer: lecturerMatch ? lecturerMatch[1].trim().slice(0, 80) : undefined,
    dayOfWeek,
    startPeriod,
    endPeriod,
    startTime,
    endTime,
    type: isExam ? "EXAM" : isLab ? "LAB" : "CLASS",
    source: "epu_live",
  };
}

// Exact parser matching real sv.epu.edu.vn/ket-qua-hoc-tap.html (16-cell rows + Vietnamese comma decimals).
export function parseEpuHtmlGrades(html: string): GradeItem[] {
  const grades: GradeItem[] = [];
  const rows = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  let currentSemester = "sv.epu.edu.vn";
  let inExemptSection = false;

  for (const row of rows) {
    const cells = (row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) ?? []).map(stripTags);
    if (cells.length === 0) continue;

    const first = cells[0] ?? "";
    if (/môn học được miễn/i.test(first)) {
      currentSemester = "Môn học được miễn";
      inExemptSection = true;
      continue;
    }
    const semMatch = first.match(/(HK\s*\d\s*\(\d{4}-\d{4}\)|HK\s*\d[^|]{0,20}\d{4}\s*-\s*\d{4})/i);
    if (semMatch) {
      currentSemester = semMatch[1].trim();
      inExemptSection = false;
      continue;
    }
    if (/điểm trung bình/i.test(first)) continue;
    if (cells.length < 7) continue;

    const courseCode = cells[1]?.trim() ?? "";
    const courseName = cells[2]?.trim() ?? "";
    const credits = parseVnNumber(cells[3] ?? "");
    if (!courseName || !Number.isFinite(credits) || credits <= 0 || credits > 15) continue;

    if (inExemptSection) {
      grades.push({
        id: `epu-g-${crypto.randomUUID().slice(0, 8)}`,
        semester: currentSemester,
        courseCode: courseCode || "MIEN",
        courseName: courseName.slice(0, 120),
        credits,
        score10: 0,
        score4: 0,
        letter: "M",
        passed: true,
        exempt: true,
      });
      continue;
    }

    // 16-column ASC PMT-EMS schema: [12]=score10, [13]=letter, [14]=note
    const rawLetter = (cells[13] ?? "").trim().toUpperCase();
    const rawScore = (cells[12] ?? "").trim();
    const note = cells[14]?.trim() || undefined;

    let score10 = NaN;
    let letter = "";

    if (cells.length >= 14) {
      if (/^[ABCDF][+-]?$/i.test(rawLetter)) letter = rawLetter;
      if (rawScore) score10 = parseVnNumber(rawScore);
    } else {
      const nums = cells.slice(4).map(parseVnNumber);
      const foundNum = nums.find((n) => Number.isFinite(n) && n >= 0 && n <= 10);
      if (foundNum !== undefined) score10 = foundNum;
      const foundLet = cells.slice(4).find((c) => /^[ABCDF][+-]?$/i.test(c.trim()));
      if (foundLet) letter = foundLet.trim().toUpperCase();
    }

    // Never assign A/B/C/D/F to courses that have no grade yet!
    if (!letter && !Number.isFinite(score10)) {
      grades.push({
        id: `epu-g-${crypto.randomUUID().slice(0, 8)}`,
        semester: currentSemester,
        courseCode: courseCode.slice(0, 24),
        courseName: courseName.slice(0, 120),
        credits,
        score10: 0,
        score4: 0,
        letter: "—",
        passed: false,
        pending: true,
        note,
      });
      continue;
    }

    const finalScore10 = Number.isFinite(score10) ? score10 : 0;
    const finalLetter = letter || "—";
    const score4 = LETTER_TO_4[finalLetter] ?? 0;
    grades.push({
      id: `epu-g-${crypto.randomUUID().slice(0, 8)}`,
      semester: currentSemester,
      courseCode: courseCode.slice(0, 24),
      courseName: courseName.slice(0, 120),
      credits,
      score10: finalScore10,
      score4,
      letter: finalLetter,
      passed: finalLetter !== "F" && finalLetter !== "—",
      pending: finalLetter === "—",
      note,
    });
  }
  return grades;
}

// Exact parser matching real sv.epu.edu.vn/thong-tin-diem-danh.html (6-cell rows + HK divider).
export function parseEpuHtmlAttendance(html: string): AttendanceItem[] {
  const items: AttendanceItem[] = [];
  for (const tbl of extractHtmlTables(html)) {
    let currentSemester = "sv.epu.edu.vn";
    for (const cells of tbl.rows) {
      if (cells.length === 1 && /HK\s*\d/i.test(cells[0])) {
        currentSemester = cells[0].trim();
        continue;
      }
      if (cells.length < 6) continue;
      const courseCode = cells[1]?.trim();
      const courseName = cells[2]?.trim();
      const credits = parseVnNumber(cells[3] ?? "");
      const absentExcused = Number((cells[4] ?? "0").replace(/[^\d]/g, "")) || 0;
      const absentUnexcused = Number((cells[5] ?? "0").replace(/[^\d]/g, "")) || 0;
      if (!courseCode || !courseName) continue;
      items.push({
        id: `epu-a-${crypto.randomUUID().slice(0, 8)}`,
        semester: currentSemester,
        courseCode: courseCode.slice(0, 24),
        courseName: courseName.slice(0, 120),
        credits: Number.isFinite(credits) ? credits : undefined,
        totalSessions: 0,
        presentSessions: 0,
        absentExcused,
        absentUnexcused,
      });
    }
  }
  return items;
}

export function parseEpuHtmlTuition(html: string): TuitionItem[] {
  const items: TuitionItem[] = [];
  for (const tbl of extractHtmlTables(html)) {
    for (const cells of tbl.rows) {
      if (cells.length < 4) continue;
      const desc = cells[2] || cells[1] || "";
      if (!desc || desc.length < 3 || /không có dữ liệu/i.test(desc)) continue;
      const moneyCells = cells.map(parseMoneyVnd).filter((n) => n >= 10_000);
      if (moneyCells.length === 0) continue;
      const amount = moneyCells[0];
      const paid = moneyCells.length >= 2 ? moneyCells[1] : 0;
      const status: TuitionItem["status"] =
        paid >= amount ? "PAID" : paid > 0 ? "PARTIAL" : "UNPAID";
      const dateStr = cells.find((c) => /\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(c)) ?? "";
      items.push({
        id: `epu-t-${crypto.randomUUID().slice(0, 8)}`,
        semester: cells.find((c) => /HK\s*\d|20\d{2}/i.test(c)) ?? "sv.epu.edu.vn",
        description: desc.slice(0, 160),
        amount,
        paid,
        dueDate: dateStr,
        status,
      });
    }
  }
  return items;
}

// Exact parser matching real sv.epu.edu.vn/chuong-trinh-khung-theo-khoi-kien-thuc.html
// Columns: STT | Học kỳ | Tên môn học/Học phần | Mã HP | ... | Số TC [7] | LT [8] | TH [9] | Đạt [10]
export function parseEpuHtmlCurriculum(html: string): CurriculumItem[] {
  const items: CurriculumItem[] = [];
  let category: "REQUIRED" | "ELECTIVE" = "REQUIRED";

  const rows = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  for (const row of rows) {
    const rawCells = row.match(/<td[^>]*>[\s\S]*?<\/td>/gi) ?? [];
    if (rawCells.length === 0) continue;
    const cells = rawCells.map(stripTags);
    const joined = cells.join(" ");

    if (/học phần tự chọn|khối kiến thức tự chọn/i.test(joined)) {
      category = "ELECTIVE";
      continue;
    }
    if (/học phần bắt buộc|khối kiến thức bắt buộc/i.test(joined)) {
      category = "REQUIRED";
      continue;
    }
    if (rawCells.length < 8) continue;

    // 11–12 column real EPU schema: [1]=semester, [2]=name, [3]=code, [7]=credits, [8]=LT, [9]=TH, [10]=Đạt
    if (rawCells.length >= 10) {
      const semNum = Number((cells[1] ?? "").replace(/[^\d]/g, ""));
      const courseName = (cells[2] ?? "").replace(/\*/g, "").trim();
      const courseCode = (cells[3] ?? "").trim();
      const credits = Number((cells[7] ?? "").replace(/[^\d]/g, ""));
      if (courseName && courseCode && semNum >= 1 && semNum <= 14 && credits > 0 && credits <= 15) {
        const theoryHours = Number((cells[8] ?? "0").replace(/[^\d]/g, "")) || 0;
        const labHours = Number((cells[9] ?? "0").replace(/[^\d]/g, "")) || 0;
        const passedCellHtml = rawCells[10] ?? "";
        const isDone = /check|tick|dat|ok|success|green|fa-check|<img|<svg|✓|✔/i.test(passedCellHtml);
        items.push({
          id: `epu-c-${crypto.randomUUID().slice(0, 8)}`,
          semester: semNum,
          courseCode: courseCode.slice(0, 24),
          courseName: courseName.slice(0, 120),
          credits,
          theoryHours,
          labHours,
          category,
          status: isDone ? "DONE" : "PENDING",
        });
        continue;
      }
    }

    // Fallback compact schema: [1]=code, [2]=name, [3]=credits
    const courseCode = cells[1]?.trim();
    const courseName = cells[2]?.trim();
    const credits = Number(cells[3]?.replace(/[^\d]/g, ""));
    if (!courseCode || !courseName || !Number.isFinite(credits) || credits <= 0 || credits > 15) {
      continue;
    }
    items.push({
      id: `epu-c-${crypto.randomUUID().slice(0, 8)}`,
      semester: 1,
      courseCode: courseCode.slice(0, 24),
      courseName: courseName.slice(0, 120),
      credits,
      category,
      status: /đạt|hoàn thành/i.test(joined) ? "DONE" : "PENDING",
    });
  }
  return items;
}

// Exact parser matching dkhp.epu.edu.vn/DangKyHocPhan registered courses table.
// Columns: Thao tác | STT | Mã LHP | Tên môn | Lớp dự kiến | Số TC | Nhóm TH | Học phí | Hạn nộp | Thu | TT ĐK | Ngày ĐK | TT LHP
export function parseDkhpRegisteredCourses(html: string): RegisteredCourseItem[] {
  const items: RegisteredCourseItem[] = [];
  for (const tbl of extractHtmlTables(html)) {
    const h = tbl.headers.join(" ").toLowerCase();
    if (!h.includes("mã lhp") && !h.includes("lớp học dự kiến")) continue;
    for (const cells of tbl.rows) {
      if (cells.length < 10) continue;
      const offset = /^\d+$/.test((cells[0] ?? "").trim()) ? 0 : 1;
      const classCode = (cells[offset + 1] ?? "").trim();
      const courseName = (cells[offset + 2] ?? "").trim();
      if (!classCode || !courseName) continue;
      const expectedClass = (cells[offset + 3] ?? "").trim();
      const credits = Number((cells[offset + 4] ?? "0").replace(/[^\d]/g, "")) || 0;
      const labGroup = (cells[offset + 5] ?? "").trim() || undefined;
      const fee = parseMoneyVnd(cells[offset + 6] ?? "");
      const paidCell = (cells[offset + 8] ?? "").trim();
      const regStatus = (cells[offset + 9] ?? "Đăng ký mới").trim();
      const regDate = (cells[offset + 10] ?? "").trim();
      const classStatus = (cells[offset + 11] ?? "Mở lớp").trim();
      items.push({
        id: `dkhp-${crypto.randomUUID().slice(0, 8)}`,
        classCode: classCode.slice(0, 32),
        courseName: courseName.slice(0, 120),
        expectedClass: expectedClass.slice(0, 32),
        credits,
        labGroup,
        fee,
        paid: !/chưa|không/i.test(paidCell),
        regStatus: regStatus.slice(0, 40),
        regDate: regDate.slice(0, 24),
        classStatus: classStatus.slice(0, 40),
      });
    }
  }
  return items;
}

// Exact parser matching real sv.epu.edu.vn/ket-qua-ren-luyen.html (HK header row + Điểm rèn luyện + Xếp loại).
export function parseEpuHtmlConduct(html: string): ConductRecord[] {
  const items: ConductRecord[] = [];
  for (const tbl of extractHtmlTables(html)) {
    const allRows =
      tbl.headers.length > 0 && /^HK\s*\d/i.test(tbl.headers[0])
        ? [tbl.headers, ...tbl.rows]
        : tbl.rows;
    let current: ConductRecord | null = null;
    for (const cells of allRows) {
      const first = (cells[0] ?? "").trim();
      const second = (cells[1] ?? "").trim();

      if (/^HK\s*\d/i.test(first)) {
        if (current) items.push(current);
        current = {
          id: `epu-r-${crypto.randomUUID().slice(0, 8)}`,
          semester: first,
          score: 0,
          rank: "—",
          highlights: [],
        };
        continue;
      }
      if (/điểm rèn luyện/i.test(first) && current) {
        const s = parseVnNumber(second);
        if (Number.isFinite(s)) current.score = s;
        continue;
      }
      if (/xếp loại/i.test(first) && current) {
        current.rank = second || "—";
        continue;
      }
      // Fallback row style: [HK, score, rank]
      if (/HK\s*\d/i.test(cells.join(" ")) && cells.length >= 3) {
        const scoreCell = cells.find((c) => /^\d{1,3}(?:[.,]\d+)?$/.test(c.trim()));
        if (scoreCell) {
          items.push({
            id: `epu-r-${crypto.randomUUID().slice(0, 8)}`,
            semester: first || "sv.epu.edu.vn",
            score: parseVnNumber(scoreCell) || 0,
            rank: cells.find((c) => /xuất sắc|tốt|khá|trung bình|yếu/i.test(c)) ?? "—",
            highlights: [],
          });
        }
      }
    }
    if (current) items.push(current);
  }
  return items.filter((r) => r.score > 0 || r.rank !== "—");
}

export function parseEpuHtmlActivities(html: string): AchievementItem[] {
  const items: AchievementItem[] = [];
  for (const tbl of extractHtmlTables(html)) {
    for (const cells of tbl.rows) {
      if (cells.length < 4) continue;
      const title = cells[1]?.trim() || "";
      if (
        !title ||
        title.length < 4 ||
        /không có dữ liệu|^-+$|cộng\s*hòa\s*xã\s*hội|độc\s*lập\s*-\s*tự\s*do|mã\s*sinh\s*viên|hệ\s*đào\s*tạo|khoa\s*:|lớp\s*học\s*:|ngày\s*in\s*phiếu|họ\s*tên\s*:/i.test(
          cells.join(" ")
        )
      ) {
        continue;
      }
      const date = cells.find((c) => /\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(c)) ?? "";
      items.push({
        id: `epu-ac-${crypto.randomUUID().slice(0, 8)}`,
        title: title.slice(0, 140),
        date,
        level: "sv.epu.edu.vn",
        description: cells.slice(2).filter(Boolean).join(" • ").slice(0, 200),
      });
    }
  }
  return items;
}

// Exact parser for both real sv.epu.edu.vn receipt tables:
// - /phieu-thu-tong-hop.html: STT | Số phiếu | Mã hóa đơn | Ngày thu | Số tiền | Đơn vị thu | Loại HĐĐT
// - /phieu-thu.html: STT | Mã đơn | Nội dung thu | Số tiền | Ngày thanh toán | ... | Trạng thái giao dịch
export function parseEpuHtmlReceipts(html: string): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  for (const tbl of extractHtmlTables(html)) {
    const headerStr = tbl.headers.join(" ").toLowerCase();
    const isTransactionTable = headerStr.includes("mã đơn") || headerStr.includes("trạng thái giao dịch");
    const isSummaryTable = headerStr.includes("số phiếu") || headerStr.includes("đơn vị thu");

    for (const cells of tbl.rows) {
      if (cells.length < 4) continue;
      if (/không có dữ liệu/i.test(cells.join(" "))) continue;

      if (isTransactionTable) {
        const amount = parseMoneyVnd(cells[3] ?? "");
        if (amount <= 0) continue;
        const rawStatus = (cells[7] ?? cells[cells.length - 1] ?? "").trim();
        items.push({
          id: `epu-tx-${crypto.randomUUID().slice(0, 8)}`,
          code: (cells[1] ?? "").slice(0, 64),
          description: (cells[2] || "Thanh toán học phí").slice(0, 200),
          amount,
          date: (cells[4] ?? "").slice(0, 32),
          method: "Thanh toán trực tuyến",
          status: /hủy/i.test(rawStatus) ? "Đã hủy" : rawStatus || "Thành công",
          kind: "transaction",
        });
      } else if (isSummaryTable) {
        const amount = parseMoneyVnd(cells[4] ?? "");
        if (amount <= 0) continue;
        items.push({
          id: `epu-rc-${crypto.randomUUID().slice(0, 8)}`,
          code: (cells[1] ?? "").slice(0, 40),
          invoiceCode: (cells[2] ?? "").trim() || undefined,
          date: (cells[3] ?? "").slice(0, 32),
          description: `Phiếu thu #${cells[1] ?? ""}`,
          amount,
          method: (cells[5] || "sv.epu.edu.vn").slice(0, 60),
          invoiceType: (cells[6] ?? "").trim() || undefined,
          kind: "summary",
        });
      } else {
        const amount = cells.map(parseMoneyVnd).find((n) => n >= 1_000) ?? 0;
        if (amount <= 0) continue;
        const date = cells.find((c) => /\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(c)) ?? "";
        items.push({
          id: `epu-rc-${crypto.randomUUID().slice(0, 8)}`,
          code: (cells[1] || `PT-${items.length + 1}`).slice(0, 40),
          date,
          description: (cells[3] || cells[2] || "Phiếu thu EPU").slice(0, 160),
          amount,
          method: "sv.epu.edu.vn",
          kind: "summary",
        });
      }
    }
  }
  return items;
}

export function parseEpuHtmlReminders(html: string): ReminderItem[] {
  const items: ReminderItem[] = [];
  const now = new Date().toISOString();
  for (const tbl of extractHtmlTables(html)) {
    for (const cells of tbl.rows) {
      if (cells.length < 2) continue;
      const title = cells[1] || cells[0];
      if (!title || title.length < 4 || /không có dữ liệu/i.test(title)) continue;
      const date = cells.find((c) => /\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2}/.test(c)) ?? now.slice(0, 10);
      items.push({
        id: `epu-rm-${crypto.randomUUID().slice(0, 8)}`,
        title: title.slice(0, 120),
        content: cells.join(" • ").slice(0, 300),
        dueAt: date,
        targetClass: "sv.epu.edu.vn",
        authorName: "Cổng sv.epu.edu.vn",
        authorRole: "ADMIN",
        priority: /gấp|hạn|quan trọng|thi|nợ/i.test(title) ? "HIGH" : "NORMAL",
        createdAt: now,
      });
    }
  }
  return items;
}

async function fetchPortalPath(
  portalUrl: string,
  cookieMap: Map<string, string>,
  reqPath: string,
  init?: { method?: "GET" | "POST"; body?: string; contentType?: string }
): Promise<{ status: number; body: string; contentType: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`${portalUrl}${reqPath}`, {
      method: init?.method ?? "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Cookie: cookieHeaderFromMap(cookieMap),
        Accept: "text/html,application/json",
        Referer: `${portalUrl}/dashboard.html`,
        ...(init?.contentType ? { "Content-Type": init.contentType } : {}),
        ...(init?.method === "POST" ? { "X-Requested-With": "XMLHttpRequest" } : {}),
      },
      ...(init?.body ? { body: init.body } : {}),
    });
    mergeCookies(cookieMap, res.headers);
    return {
      status: res.status,
      body: await res.text(),
      contentType: res.headers.get("content-type") ?? "",
    };
  } catch {
    return { status: 0, body: "", contentType: "" };
  } finally {
    clearTimeout(timeout);
  }
}

// Auto-discover & invoke ASC PMT-EMS AJAX timetable endpoints from the page HTML itself.
async function tryFetchAjaxSchedule(
  portalUrl: string,
  cookieMap: Map<string, string>,
  pageHtml: string,
  defaultCampus: CampusCode
): Promise<{ slots: ScheduleSlot[]; ajaxBody?: string }> {
  const urlMatches = new Set<string>();
  for (const m of pageHtml.matchAll(/["'](\/(?:SinhVien|SinhVienTraCuu|LichTheoTuan|LichTheoTienDo)\/[A-Za-z0-9_]+)["']/g)) {
    urlMatches.add(m[1]);
  }
  const latestSemMatch = pageHtml.match(/<option[^>]*value="([^"]+)"[^>]*>[^<]*2026-2027[^<]*<\/option>/i);
  const selectedMatch = pageHtml.match(/<option[^>]*selected[^>]*value="([^"]+)"/i);
  const semValue = latestSemMatch?.[1] ?? selectedMatch?.[1] ?? "";

  for (const ajaxPath of urlMatches) {
    if (!/lich|tkb|thoikhoabieu|schedule/i.test(ajaxPath)) continue;
    const body = new URLSearchParams();
    if (semValue) {
      body.set("pIDDot", semValue);
      body.set("IDDot", semValue);
    }
    const r = await fetchPortalPath(portalUrl, cookieMap, ajaxPath, {
      method: "POST",
      contentType: "application/x-www-form-urlencoded; charset=UTF-8",
      body: body.toString(),
    });
    if (r.status === 200 && r.body.length > 50) {
      const parsed = r.contentType.includes("application/json")
        ? (() => {
            try {
              return parseJsonSchedule(JSON.parse(r.body), "epu_live", defaultCampus);
            } catch {
              return [];
            }
          })()
        : parseEpuHtmlSchedule(r.body, defaultCampus);
      if (parsed.length > 0) return { slots: parsed, ajaxBody: r.body };
    }
  }
  return { slots: [] };
}

export function buildPageSnapshot(
  serviceId: string,
  reqPath: string,
  status: number,
  body: string
): PortalPageData {
  return {
    serviceId,
    sourcePath: reqPath,
    fetchedAt: new Date().toISOString(),
    status,
    title: EPU_SERVICE_PATHS[serviceId]?.title ?? serviceId,
    tables: status === 200 ? extractHtmlTables(body) : [],
    summaryLines: status === 200 ? extractSummaryLines(body) : [],
  };
}

export async function fetchSingleEpuService(
  portalUrl: string,
  cookieMap: Map<string, string>,
  serviceId: string,
  defaultCampus: CampusCode = "CS1"
): Promise<{
  ok: boolean;
  page: PortalPageData | null;
  slots?: ScheduleSlot[];
  grades?: GradeItem[];
  attendance?: AttendanceItem[];
  tuition?: TuitionItem[];
  curriculum?: CurriculumItem[];
  conduct?: ConductRecord[];
  achievements?: AchievementItem[];
  receipts?: ReceiptItem[];
  reminders?: ReminderItem[];
  message: string;
}> {
  const meta = EPU_SERVICE_PATHS[serviceId];
  if (!meta) {
    return {
      ok: false,
      page: null,
      message: "Chức năng này nằm trên tên miền riêng (dkhp.epu.edu.vn).",
    };
  }

  const r = await fetchPortalPath(portalUrl, cookieMap, meta.path);
  if (r.status === 302 || r.status === 401 || r.status === 403) {
    return {
      ok: false,
      page: null,
      message: `Phiên sv.epu.edu.vn đã hết hạn (HTTP ${r.status}). Vui lòng đăng nhập lại.`,
    };
  }
  if (r.status !== 200) {
    return {
      ok: false,
      page: buildPageSnapshot(serviceId, meta.path, r.status, ""),
      message: `sv.epu.edu.vn trả về HTTP ${r.status} cho ${meta.path}.`,
    };
  }

  let effectiveBody = r.body;
  let slots: ScheduleSlot[] | undefined;

  if (serviceId === "schedule" || serviceId === "progress_schedule") {
    slots = r.contentType.includes("application/json")
      ? parseJsonSchedule(JSON.parse(r.body), "epu_live", defaultCampus)
      : parseEpuHtmlSchedule(r.body, defaultCampus);

    if (slots.length === 0 && !r.contentType.includes("application/json")) {
      const ajax = await tryFetchAjaxSchedule(portalUrl, cookieMap, r.body, defaultCampus);
      if (ajax.slots.length > 0) {
        slots = ajax.slots;
        if (ajax.ajaxBody) effectiveBody = ajax.ajaxBody;
      }
    }
  }

  // Auto-discover & invoke AJAX endpoints for curriculum (`chuong-trinh-khung`)
  let curriculum: CurriculumItem[] | undefined;
  if (serviceId === "curriculum") {
    curriculum = parseEpuHtmlCurriculum(r.body);
    if (curriculum.length === 0) {
      const urls = new Set<string>();
      for (const m of r.body.matchAll(/["'](\/(?:SinhVien|SinhVienTraCuu|ChuongTrinhKhung)\/[A-Za-z0-9_]+)["']/g)) {
        urls.add(m[1]);
      }
      for (const u of urls) {
        if (!/chuong|khung|ctk|hocphan/i.test(u)) continue;
        const ax = await fetchPortalPath(portalUrl, cookieMap, u, {
          method: "POST",
          contentType: "application/x-www-form-urlencoded; charset=UTF-8",
          body: "",
        });
        if (ax.status === 200 && ax.body.length > 50) {
          const parsed = parseEpuHtmlCurriculum(ax.body);
          if (parsed.length > 0) {
            curriculum = parsed;
            effectiveBody = ax.body;
            break;
          }
        }
      }
    }
  }

  const page = buildPageSnapshot(serviceId, meta.path, r.status, effectiveBody);
  const out: {
    ok: boolean;
    page: PortalPageData;
    slots?: ScheduleSlot[];
    grades?: GradeItem[];
    attendance?: AttendanceItem[];
    tuition?: TuitionItem[];
    curriculum?: CurriculumItem[];
    conduct?: ConductRecord[];
    achievements?: AchievementItem[];
    receipts?: ReceiptItem[];
    reminders?: ReminderItem[];
    message: string;
  } = {
    ok: true,
    page,
    slots,
    curriculum,
    message: `Đã đồng bộ ${meta.title} từ sv.epu.edu.vn.`,
  };

  if (serviceId === "grades") out.grades = parseEpuHtmlGrades(r.body);
  else if (serviceId === "attendance") out.attendance = parseEpuHtmlAttendance(r.body);
  else if (serviceId === "tuition" || serviceId === "debt") out.tuition = parseEpuHtmlTuition(r.body);
  else if (serviceId === "conduct") out.conduct = parseEpuHtmlConduct(r.body);
  else if (serviceId === "achievements" || serviceId === "extra_register") {
    out.achievements = parseEpuHtmlActivities(r.body);
  } else if (serviceId === "receipt" || serviceId === "receipt_single") {
    out.receipts = parseEpuHtmlReceipts(r.body);
  } else if (serviceId === "reminder") out.reminders = parseEpuHtmlReminders(r.body);

  return out;
}

export async function fetchEpuLiveData(
  portalUrl: string,
  cookieMap: Map<string, string>,
  defaultCampus: CampusCode = "CS1"
): Promise<EpuLiveDataPayload> {
  const result: EpuLiveDataPayload = {
    profile: {},
    slots: [],
    grades: [],
    attendance: [],
    tuition: [],
    curriculum: [],
    conduct: [],
    achievements: [],
    receipts: [],
    registeredCourses: [],
    reminders: [],
    portalPages: {},
    endpointsChecked: [],
  };

  for (const [serviceId, reqPath] of [
    ["dashboard", "/dashboard.html"],
    ["card", "/thong-tin-sinh-vien.html"],
    ["profile_update", "/de-xuat-cap-nhat-thong-tin.html"],
  ] as const) {
    const r = await fetchPortalPath(portalUrl, cookieMap, reqPath);
    const prof = r.status === 200 ? parseEpuStudentProfile(r.body) : {};
    result.profile = {
      fullName: result.profile.fullName || prof.fullName,
      studentId: result.profile.studentId || prof.studentId,
      className: result.profile.className || prof.className,
      major: result.profile.major || prof.major,
      year: result.profile.year || prof.year,
      dob: result.profile.dob || prof.dob,
      faculty: result.profile.faculty || prof.faculty,
      avatarUrl: result.profile.avatarUrl || prof.avatarUrl,
    };
    if (serviceId === "card" && r.status === 200) {
      result.portalPages.card = buildPageSnapshot("card", reqPath, r.status, r.body);
    }
    result.endpointsChecked.push({
      path: reqPath,
      status: r.status,
      parsedCount: prof.fullName || prof.studentId ? 1 : 0,
    });
    // Try SSO jump to dkhp.epu.edu.vn/DangKyHocPhan if dashboard exposes a *.epu.edu.vn SSO link
    if (serviceId === "dashboard" && r.status === 200 && result.registeredCourses.length === 0) {
      const dkhpLink =
        r.body.match(/href="(https:\/\/dkhp\.epu\.edu\.vn\/[^"]+)"/i)?.[1] ||
        "https://dkhp.epu.edu.vn/DangKyHocPhan/ThongTinPortal";
      const safeDkhp = validateEpuPortalUrl(dkhpLink);
      if (safeDkhp) {
        try {
          const dkhpRes = await fetch(dkhpLink, {
            method: "GET",
            redirect: "follow",
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
              Cookie: cookieHeaderFromMap(cookieMap),
              Referer: `${portalUrl}/dashboard.html`,
            },
          });
          if (dkhpRes.ok && dkhpRes.url.startsWith("https://dkhp.epu.edu.vn")) {
            const dkhpHtml = await dkhpRes.text();
            const parsedCourses = parseDkhpRegisteredCourses(dkhpHtml);
            if (parsedCourses.length > 0) {
              result.registeredCourses.push(...parsedCourses);
            }
          }
        } catch {
          // DKHP requires separate login/CAPTCHA — ignore gracefully
        }
      }
    }
  }

  const pullOrder = [
    "schedule",
    "progress_schedule",
    "grades",
    "attendance",
    "tuition",
    "debt",
    "curriculum",
    "conduct",
    "achievements",
    "receipt",
    "receipt_single",
    "reminder",
    "forms",
    "survey",
    "news",
  ];

  for (const serviceId of pullOrder) {
    const res = await fetchSingleEpuService(portalUrl, cookieMap, serviceId, defaultCampus);
    if (res.page) result.portalPages[serviceId] = res.page;
    let parsedCount = res.page?.tables.reduce((s, t) => s + t.rows.length, 0) ?? 0;
    if (res.slots?.length) {
      result.slots.push(...res.slots);
      parsedCount = res.slots.length;
    }
    if (res.grades?.length) {
      result.grades.push(...res.grades);
      parsedCount = res.grades.length;
    }
    if (res.attendance?.length) result.attendance.push(...res.attendance);
    if (res.tuition?.length) result.tuition.push(...res.tuition);
    if (res.curriculum?.length) result.curriculum.push(...res.curriculum);
    if (res.conduct?.length) result.conduct.push(...res.conduct);
    if (res.achievements?.length) result.achievements.push(...res.achievements);
    if (res.receipts?.length) result.receipts.push(...res.receipts);
    if (res.reminders?.length) result.reminders.push(...res.reminders);

    result.endpointsChecked.push({
      path: EPU_SERVICE_PATHS[serviceId].path,
      status: res.page?.status ?? 0,
      parsedCount,
    });
  }

  persistEncryptedLiveSessions();
  return result;
}

export async function syncUsingCookieOrToken(input: {
  portalBaseUrl?: string;
  sessionCredential: string;
  campus: CampusCode;
}): Promise<
  | { ok: true; portalUrl: string; data: EpuLiveDataPayload }
  | { ok: false; code: string; message: string }
> {
  const portalUrl = validateEpuPortalUrl(input.portalBaseUrl);
  if (!portalUrl) {
    return {
      ok: false,
      code: "INVALID_PORTAL_URL",
      message: "Chỉ cho phép HTTPS trên tên miền *.epu.edu.vn.",
    };
  }
  const cred = input.sessionCredential.trim();
  if (!cred) {
    return {
      ok: false,
      code: "AUTH_FAILED",
      message: "Thiếu Cookie từ phiên đăng nhập sv.epu.edu.vn.",
    };
  }
  const cookieMap = new Map<string, string>();
  for (const part of cred.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq > 0) cookieMap.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
  }
  const data = await fetchEpuLiveData(portalUrl, cookieMap, input.campus);
  if (data.endpointsChecked.every((e) => e.status === 302 || e.status === 401 || e.status === 0)) {
    return {
      ok: false,
      code: "AUTH_FAILED",
      message: "Cookie sv.epu.edu.vn đã hết hạn hoặc không hợp lệ.",
    };
  }
  return { ok: true, portalUrl, data };
}
