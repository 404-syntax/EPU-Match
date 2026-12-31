import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { AuditLogEntry, Permission, PublicUser } from "../app/types";
import { apiError } from "./api-response";
import { signSessionToken, verifySessionToken } from "./crypto";
import { getPermissionsForRole, hasPermission } from "./rbac";
import { getDb, persistDb, type StoredUser } from "./store";

export const SESSION_COOKIE_NAME = "epu_session";

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    studentId: user.studentId,
    fullName: user.fullName,
    initials: user.initials,
    role: user.role,
    permissions: getPermissionsForRole(user.role),
    suspended: Boolean(user.suspended),
    isHidden: Boolean(user.isHidden),
    campus: user.campus,
    major: user.major,
    year: user.year,
    className: user.className,
    dob: user.dob,
    faculty: user.faculty,
    avatarUrl: user.avatarUrl,
    avatarGradient: user.avatarGradient,
    theme: user.theme,
    bio: user.bio,
    tags: user.tags,
    details: user.details,
    settings: user.settings,
    music: user.music,
    createdAt: user.createdAt,
  };
}

export function attachSessionCookie(res: NextResponse, user: StoredUser): void {
  const token = signSessionToken({ sub: user.id, role: user.role });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<StoredUser | null> {
  const store = await cookies();
  const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const payload = verifySessionToken(rawToken);
  if (!payload) return null;

  const db = getDb();
  const user = db.users.find((u) => u.id === payload.sub);
  return user ?? null;
}

export async function requireUser(): Promise<
  { user: StoredUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: apiError(401, "UNAUTHORIZED", "Bạn cần đăng nhập để thực hiện thao tác này."),
    };
  }
  if (user.suspended) {
    return {
      user: null,
      error: apiError(403, "ACCOUNT_SUSPENDED", "Tài khoản này đã bị Quản trị viên tạm khóa."),
    };
  }
  return { user, error: null };
}

export async function requirePermission(
  permission: Permission,
  actionName: string
): Promise<{ user: StoredUser; error: null } | { user: null; error: NextResponse }> {
  const auth = await requireUser();
  if (auth.error) return auth;

  if (!hasPermission(auth.user.role, permission)) {
    recordAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      action: actionName,
      outcome: "DENIED",
      meta: `Thiếu quyền ${permission} (vai trò: ${auth.user.role})`,
    });
    return {
      user: null,
      error: apiError(
        403,
        "FORBIDDEN",
        `Tài khoản (${auth.user.role}) không có quyền '${permission}'.`
      ),
    };
  }

  return auth;
}

export function recordAudit(entry: Omit<AuditLogEntry, "id" | "createdAt">): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
  persistDb(db);
}

export function isDemoLoginEnabled(): boolean {
  if (process.env.ALLOW_DEMO_LOGIN === "false") return false;
  if (process.env.ALLOW_DEMO_LOGIN === "true") return true;
  return process.env.NODE_ENV !== "production";
}
