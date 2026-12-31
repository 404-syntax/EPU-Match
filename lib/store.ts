import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  AchievementItem,
  AttendanceItem,
  AuditLogEntry,
  CampusCode,
  ConductRecord,
  Conversation,
  CurriculumItem,
  EpuSyncStatus,
  ExtraActivityItem,
  FormRequest,
  GradeItem,
  LocketPost,
  MatchProfile,
  MusicStatus,
  NewsItem,
  PortalPageData,
  ReceiptItem,
  RegisteredCourseItem,
  ReminderItem,
  Role,
  ScheduleSlot,
  StudentDetailField,
  SurveyItem,
  ThemeId,
  TuitionItem,
  UserSettings,
} from "../app/types";
import { hashPassword } from "./crypto";

export const OWNER_STUDENT_ID = "24810320309";
export const OWNER_EMAIL = "baopg.24810320309@epu.edu.vn";

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  studentId: string;
  fullName: string;
  initials: string;
  role: Role;
  suspended?: boolean;
  isHidden?: boolean;
  campus: CampusCode;
  major: string;
  year: string;
  className: string;
  dob?: string;
  faculty?: string;
  avatarUrl?: string;
  avatarGradient: string;
  theme: ThemeId;
  bio: string;
  tags: string[];
  details: Record<string, string>;
  settings: UserSettings;
  music: MusicStatus;
  createdAt: string;
}

export interface UserScheduleState {
  slots: ScheduleSlot[];
  syncStatus: EpuSyncStatus;
}

export interface DatabaseSchema {
  version: number;
  users: StoredUser[];
  schedules: Record<string, UserScheduleState>;
  matches: Record<string, string[]>;
  conversations: Conversation[];
  locketPosts: LocketPost[];
  gradesByUser: Record<string, GradeItem[]>;
  attendanceByUser: Record<string, AttendanceItem[]>;
  tuitionByUser: Record<string, TuitionItem[]>;
  curriculumByUser: Record<string, CurriculumItem[]>;
  conductByUser: Record<string, ConductRecord[]>;
  achievementsByUser: Record<string, AchievementItem[]>;
  receiptsByUser: Record<string, ReceiptItem[]>;
  registeredCoursesByUser: Record<string, RegisteredCourseItem[]>;
  extraActivitiesByUser: Record<string, ExtraActivityItem[]>;
  studentDetailsByUser: Record<string, StudentDetailField[]>;
  portalPagesByUser: Record<string, Record<string, PortalPageData>>;
  metrics: {
    totalVisits: number;
    activeUsers: Record<string, number>; // userId -> lastSeenMs
  };
  forms: FormRequest[];
  news: NewsItem[];
  surveys: SurveyItem[];
  reminders: ReminderItem[];
  auditLogs: AuditLogEntry[];
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  shareLocation: true,
  ghostMode: false,
  pushNoti: true,
  onlySameCampus: false,
  readReceipts: true,
  autoDark: true,
  showOnlineStatus: true,
  doubleDate: true,
  groupHangout: false,
  astrology: false,
  gpsMode: "Tự động",
  distanceKm: 20,
  activeModes: ["schedule", "cafe", "study"],
};

export const DEFAULT_USER_DETAILS: Record<string, string> = {
  "Sở thích": "Chưa chọn",
  "Đang tìm kiếm": "Chưa chọn",
  "Thêm ngôn ngữ": "Chưa chọn",
  "Cung Hoàng Đạo": "Chưa chọn",
  "Giáo dục": "ĐH Điện lực (EPU)",
  "Gia đình tương lai": "Chưa chọn",
  "Phong cách giao tiếp": "Chưa chọn",
  "Ngôn ngữ tình yêu": "Chưa chọn",
  "Thú cưng": "Chưa chọn",
  "Về việc uống bia rượu": "Chưa chọn",
  "Bạn có hay hút thuốc không?": "Chưa chọn",
  "Tập luyện": "Chưa chọn",
  "Truyền thông xã hội": "Chưa chọn",
};

export function emptyScheduleForUser(): UserScheduleState {
  return {
    slots: [],
    syncStatus: {
      source: "none",
      lastSyncedAt: null,
      portalUrl: "https://sv.epu.edu.vn",
      connected: false,
      term: "Chưa đồng bộ",
      slotCount: 0,
      message: "Chưa đồng bộ dữ liệu thật từ sv.epu.edu.vn.",
    },
  };
}

export function emptyPortalForUser(): {
  grades: GradeItem[];
  attendance: AttendanceItem[];
  tuition: TuitionItem[];
  curriculum: CurriculumItem[];
  conduct: ConductRecord[];
  achievements: AchievementItem[];
  receipts: ReceiptItem[];
} {
  return {
    grades: [],
    attendance: [],
    tuition: [],
    curriculum: [],
    conduct: [],
    achievements: [],
    receipts: [],
  };
}

export function userToMatchProfile(u: StoredUser): MatchProfile {
  return {
    id: u.id,
    name: u.fullName,
    initials: u.initials,
    age: 20,
    major: u.major,
    year: u.year,
    campus: u.campus,
    campusLabel: u.campus === "CS2" ? "CS2 • Phú Lương" : "CS1 • Hoàng Quốc Việt",
    building: u.className || u.campus,
    location: u.campus === "CS2" ? "EPU CS2" : "EPU CS1",
    distance: "Cùng trường",
    freeSlot: "Theo lịch sv.epu.edu.vn",
    freeWindows: [],
    bio: u.bio || `Sinh viên ${u.major} • ${u.className}`,
    tags: u.tags.length > 0 ? u.tags : [u.campus, u.major],
    color: u.avatarGradient,
    modes: u.settings.activeModes,
    lat: u.campus === "CS2" ? 20.9428 : 21.0469,
    lng: u.campus === "CS2" ? 105.7561 : 105.7851,
    online: u.settings.showOnlineStatus,
    status: `${u.campus} • ${u.major}`,
  };
}

function createSeedDb(): DatabaseSchema {
  const now = new Date().toISOString();
  const initialPassword = process.env.ADMIN_SEED_PASSWORD || crypto.randomBytes(16).toString("hex");
  const owner: StoredUser = {
    id: "user-owner-bao",
    email: OWNER_EMAIL,
    passwordHash: hashPassword(initialPassword),
    studentId: OWNER_STUDENT_ID,
    fullName: "Phạm Gia Bảo",
    initials: "PB",
    role: "ADMIN",
    campus: "CS1",
    major: "Công nghệ thông tin",
    year: "K19",
    className: "D19CNPM3",
    avatarGradient: "from-rose-500 via-orange-400 to-amber-400",
    theme: "dark-rose",
    bio: "Quản trị viên hệ thống EPU Match.",
    tags: ["EPU", "OneUni"],
    details: { ...DEFAULT_USER_DETAILS },
    settings: { ...DEFAULT_USER_SETTINGS },
    music: { enabled: false, app: "Spotify", title: "", artist: "" },
    createdAt: now,
  };

  return {
    version: 2,
    users: [owner],
    schedules: {
      [owner.id]: emptyScheduleForUser(),
    },
    matches: {
      [owner.id]: [],
    },
    conversations: [],
    locketPosts: [],
    gradesByUser: { [owner.id]: [] },
    attendanceByUser: { [owner.id]: [] },
    tuitionByUser: { [owner.id]: [] },
    curriculumByUser: { [owner.id]: [] },
    conductByUser: { [owner.id]: [] },
    achievementsByUser: { [owner.id]: [] },
    receiptsByUser: { [owner.id]: [] },
    registeredCoursesByUser: { [owner.id]: [] },
    extraActivitiesByUser: { [owner.id]: [] },
    studentDetailsByUser: { [owner.id]: [] },
    portalPagesByUser: { [owner.id]: {} },
    metrics: {
      totalVisits: 1,
      activeUsers: {},
    },
    forms: [],
    news: [],
    surveys: [],
    reminders: [],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        actorId: owner.id,
        actorEmail: owner.email,
        action: "SYSTEM_INIT",
        outcome: "SUCCESS",
        meta: "Khởi tạo kho dữ liệu sạch (không dữ liệu ảo). Quản trị viên: Phạm Gia Bảo.",
        createdAt: now,
      },
    ],
  };
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "epu-store.json");

let cachedDb: DatabaseSchema | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseSchema {
  if (cachedDb && cachedDb.version === 2) return cachedDb;
  ensureDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.users)) {
        cachedDb = parsed;
        return cachedDb;
      }
    } catch {
      // Corrupted or old v1 file: re-initialize cleanly
    }
  }
  const seeded = createSeedDb();
  cachedDb = seeded;
  persistDb(seeded);
  return seeded;
}

export function persistDb(db: DatabaseSchema): void {
  ensureDir();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpFile, DATA_FILE);
  cachedDb = db;
}

export function ensureUserCollections(db: DatabaseSchema, user: StoredUser): void {
  if (!db.schedules[user.id]) {
    db.schedules[user.id] = emptyScheduleForUser();
  }
  if (!db.matches[user.id]) {
    db.matches[user.id] = [];
  }
  const defaults = emptyPortalForUser();
  if (!db.gradesByUser[user.id]) db.gradesByUser[user.id] = defaults.grades;
  if (!db.attendanceByUser[user.id]) db.attendanceByUser[user.id] = defaults.attendance;
  if (!db.tuitionByUser[user.id]) db.tuitionByUser[user.id] = defaults.tuition;
  if (!db.curriculumByUser[user.id]) db.curriculumByUser[user.id] = defaults.curriculum;
  if (!db.conductByUser[user.id]) db.conductByUser[user.id] = defaults.conduct;
  if (!db.achievementsByUser[user.id]) db.achievementsByUser[user.id] = defaults.achievements;
  if (!db.receiptsByUser[user.id]) db.receiptsByUser[user.id] = defaults.receipts;
  if (!db.registeredCoursesByUser) db.registeredCoursesByUser = {};
  if (!db.registeredCoursesByUser[user.id]) db.registeredCoursesByUser[user.id] = [];
  if (!db.extraActivitiesByUser) db.extraActivitiesByUser = {};
  if (!db.extraActivitiesByUser[user.id]) db.extraActivitiesByUser[user.id] = [];
  if (!db.studentDetailsByUser) db.studentDetailsByUser = {};
  if (!db.studentDetailsByUser[user.id]) db.studentDetailsByUser[user.id] = [];
  if (!db.portalPagesByUser) db.portalPagesByUser = {};
  if (!db.portalPagesByUser[user.id]) db.portalPagesByUser[user.id] = {};
  if (!db.metrics) db.metrics = { totalVisits: 0, activeUsers: {} };
}
