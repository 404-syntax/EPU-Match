import crypto from "crypto";
import type { RegisteredCourseItem } from "../app/types";
import {
  encryptEpuPassword,
  extractEpuLoginErrors,
  normalizeEpuUserName,
  parseDkhpRegisteredCourses,
} from "./epu-connector";

const DKHP_BASE = "https://dkhp.epu.edu.vn";
const HANDSHAKE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;

interface DkhpHandshake {
  cookieMap: Map<string, string>;
  token: string;
  expiresAt: number;
}

interface DkhpSession {
  cookieMap: Map<string, string>;
  studentId: string;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __dkhpHandshakes?: Map<string, DkhpHandshake>;
  __dkhpSessions?: Map<string, DkhpSession>;
};
const handshakes = (g.__dkhpHandshakes ??= new Map<string, DkhpHandshake>());
const sessions = (g.__dkhpSessions ??= new Map<string, DkhpSession>());

function mergeCookies(map: Map<string, string>, headers: Headers): void {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const list = typeof getSetCookie === "function" ? getSetCookie.call(headers) : [];
  for (const raw of list) {
    const pair = raw.split(";")[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  if (list.length === 0) {
    const single = headers.get("set-cookie");
    if (!single) return;
    for (const part of single.split(/,(?=[^;]+=)/)) {
      const pair = part.split(";")[0]?.trim();
      if (!pair) continue;
      const eq = pair.indexOf("=");
      if (eq > 0) map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
}

function cookieHeader(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function prune() {
  const now = Date.now();
  for (const [k, v] of handshakes) if (v.expiresAt <= now) handshakes.delete(k);
  for (const [k, v] of sessions) if (v.expiresAt <= now) sessions.delete(k);
}

export function hasDkhpSession(userId: string): boolean {
  prune();
  return sessions.has(userId);
}

export function clearDkhpSession(userId: string): void {
  sessions.delete(userId);
}

export async function initDkhpHandshake(): Promise<
  | { ok: true; handshakeId: string; captchaDataUrl: string }
  | { ok: false; code: string; message: string }
> {
  prune();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${DKHP_BASE}/Account/Login`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Accept: "text/html",
      },
    });
    if (res.status !== 200) {
      return { ok: false, code: "UPSTREAM_ERROR", message: `dkhp.epu.edu.vn trả HTTP ${res.status}.` };
    }
    const cookieMap = new Map<string, string>();
    mergeCookies(cookieMap, res.headers);
    const html = await res.text();
    const token = html.match(/name="__RequestVerificationToken"[^>]*value="([^"]+)"/i)?.[1] ?? "";
    if (!token) {
      return { ok: false, code: "TOKEN_MISSING", message: "Không tìm thấy token bảo mật trên dkhp.epu.edu.vn." };
    }

    const capRes = await fetch(`${DKHP_BASE}/WebCommon/GetCaptcha?r=${Math.random()}`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Cookie: cookieHeader(cookieMap),
        Referer: `${DKHP_BASE}/Account/Login`,
      },
    });
    mergeCookies(cookieMap, capRes.headers);
    if (capRes.status !== 200) {
      return { ok: false, code: "CAPTCHA_FAILED", message: "Không tải được CAPTCHA từ dkhp.epu.edu.vn." };
    }
    const ct = capRes.headers.get("content-type") || "image/jpeg";
    const buf = Buffer.from(await capRes.arrayBuffer());
    const handshakeId = crypto.randomUUID();
    handshakes.set(handshakeId, {
      cookieMap,
      token,
      expiresAt: Date.now() + HANDSHAKE_TTL_MS,
    });
    return {
      ok: true,
      handshakeId,
      captchaDataUrl: `data:${ct.split(";")[0]};base64,${buf.toString("base64")}`,
    };
  } catch {
    return { ok: false, code: "UPSTREAM_UNREACHABLE", message: "Không kết nối được dkhp.epu.edu.vn." };
  } finally {
    clearTimeout(timeout);
  }
}

export async function loginDkhpWithCaptcha(input: {
  userId: string;
  handshakeId: string;
  userName: string;
  password: string;
  captcha: string;
}): Promise<
  | { ok: true; courses: RegisteredCourseItem[]; message: string }
  | { ok: false; code: string; message: string }
> {
  prune();
  const hs = handshakes.get(input.handshakeId);
  if (!hs) {
    return { ok: false, code: "HANDSHAKE_EXPIRED", message: "Mã CAPTCHA DKHP đã hết hạn. Vui lòng tải lại." };
  }
  handshakes.delete(input.handshakeId);

  const userName = normalizeEpuUserName(input.userName);
  if (!userName || !input.password || !input.captcha.trim()) {
    return { ok: false, code: "VALIDATION_ERROR", message: "Cần nhập MSSV, mật khẩu và mã CAPTCHA DKHP." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const keyRes = await fetch(
      `${DKHP_BASE}/Common/GetPrivateKey?salt=${encodeURIComponent(userName)}`,
      {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
          Cookie: cookieHeader(hs.cookieMap),
          Referer: `${DKHP_BASE}/Account/Login`,
          "X-Requested-With": "XMLHttpRequest",
        },
      }
    );
    mergeCookies(hs.cookieMap, keyRes.headers);
    const privateKey = (await keyRes.text()).trim().replace(/^"|"$/g, "");
    if (!keyRes.ok || !privateKey) {
      return { ok: false, code: "PRIVATE_KEY_FAILED", message: "Không lấy được khóa mã hóa từ dkhp.epu.edu.vn." };
    }

    const encrypted = encryptEpuPassword(input.password, privateKey);
    const form = new URLSearchParams();
    form.set("__RequestVerificationToken", hs.token);
    form.set("ReturnUrl", "");
    form.set("UserName", userName);
    form.set("Password", encrypted);
    form.set("Captcha", input.captcha.trim().toUpperCase());

    const postRes = await fetch(`${DKHP_BASE}/Account/Login`, {
      method: "POST",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Cookie: cookieHeader(hs.cookieMap),
        Origin: DKHP_BASE,
        Referer: `${DKHP_BASE}/Account/Login`,
        "X-Requested-With": "XMLHttpRequest",
        Accept: "*/*",
      },
      body: form.toString(),
    });
    mergeCookies(hs.cookieMap, postRes.headers);
    const postBody = await postRes.text();
    const isRedirectOk =
      postRes.status >= 300 &&
      postRes.status < 400 &&
      !/Account\/Login/i.test(postRes.headers.get("location") ?? "");

    if (!isRedirectOk) {
      const errMsg = extractEpuLoginErrors(postBody);
      if (errMsg) return { ok: false, code: "AUTH_FAILED", message: errMsg };
    }

    const pageRes = await fetch(`${DKHP_BASE}/DangKyHocPhan`, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Cookie: cookieHeader(hs.cookieMap),
        Accept: "text/html",
      },
    });
    mergeCookies(hs.cookieMap, pageRes.headers);
    if (pageRes.status === 302 || pageRes.status === 401) {
      return { ok: false, code: "AUTH_FAILED", message: "Đăng nhập dkhp.epu.edu.vn thất bại. Kiểm tra MSSV, mật khẩu hoặc CAPTCHA." };
    }
    const html = await pageRes.text();
    const courses = parseDkhpRegisteredCourses(html);
    sessions.set(input.userId, {
      cookieMap: hs.cookieMap,
      studentId: userName,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
    return {
      ok: true,
      courses,
      message:
        courses.length > 0
          ? `Đã đồng bộ ${courses.length} lớp học phần đã đăng ký từ dkhp.epu.edu.vn.`
          : "Đã đăng nhập dkhp.epu.edu.vn thành công (chưa có lớp nào trong bảng HTML).",
    };
  } catch {
    return { ok: false, code: "UPSTREAM_UNREACHABLE", message: "Lỗi mạng khi kết nối dkhp.epu.edu.vn." };
  } finally {
    clearTimeout(timeout);
  }
}

export async function refreshDkhpCourses(userId: string): Promise<
  | { ok: true; courses: RegisteredCourseItem[] }
  | { ok: false; message: string }
> {
  prune();
  const sess = sessions.get(userId);
  if (!sess) return { ok: false, message: "Phiên dkhp.epu.edu.vn đã hết hạn." };
  try {
    const res = await fetch(`${DKHP_BASE}/DangKyHocPhan`, {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EPU-Match/2.0)",
        Cookie: cookieHeader(sess.cookieMap),
        Accept: "text/html",
      },
    });
    if (res.status !== 200) return { ok: false, message: "Phiên DKHP hết hạn." };
    return { ok: true, courses: parseDkhpRegisteredCourses(await res.text()) };
  } catch {
    return { ok: false, message: "Không tải được dkhp.epu.edu.vn." };
  }
}
