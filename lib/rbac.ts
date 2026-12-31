import type { Permission, Role } from "../app/types";

export const ALL_ROLES: Role[] = [
  "STUDENT",
  "CLASS_MONITOR",
  "CLUB_ADMIN",
  "ADMIN",
];

const STUDENT_PERMISSIONS: Permission[] = [
  "profile:self",
  "schedule:self",
  "portal:read",
  "forms:submit",
  "social:use",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  STUDENT: STUDENT_PERMISSIONS,
  CLASS_MONITOR: [...STUDENT_PERMISSIONS, "reminder:publish"],
  CLUB_ADMIN: [
    ...STUDENT_PERMISSIONS,
    "events:publish",
    "locket:moderate",
    "news:publish",
  ],
  ADMIN: [
    ...STUDENT_PERMISSIONS,
    "reminder:publish",
    "events:publish",
    "locket:moderate",
    "forms:review",
    "news:publish",
    "portal:manage",
    "users:manage",
    "audit:read",
  ],
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  "profile:self": "Quản lý hồ sơ & quyền riêng tư cá nhân",
  "schedule:self": "Xem/đồng bộ/nhập lịch học cá nhân",
  "portal:read": "Xem dữ liệu OneUni cá nhân",
  "forms:submit": "Gửi đề xuất biểu mẫu sinh viên",
  "social:use": "Match, Locket, Bản đồ, Chat",
  "reminder:publish": "Đăng nhắc nhở học tập cho lớp",
  "events:publish": "Đăng sự kiện CLB / chiến dịch",
  "locket:moderate": "Xóa/kiểm duyệt bài Locket vi phạm",
  "forms:review": "Duyệt hoặc từ chối biểu mẫu SV",
  "news:publish": "Đăng tin tức & thông báo trường",
  "portal:manage": "Quản trị khảo sát & cấu hình cổng",
  "users:manage": "Quản lý tài khoản & phân quyền vai trò",
  "audit:read": "Xem nhật ký kiểm toán bảo mật",
};

export function getPermissionsForRole(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isValidRole(value: unknown): value is Role {
  return typeof value === "string" && ALL_ROLES.includes(value as Role);
}
