export type TabId = "match" | "locket" | "map" | "modes" | "chat" | "profile";

export type ThemeId = "dark-rose" | "cyber" | "pastel" | "minimal";

export type CampusCode = "CS1" | "CS2";

export type Role = "STUDENT" | "CLASS_MONITOR" | "CLUB_ADMIN" | "ADMIN";

export type Permission =
  | "profile:self"
  | "schedule:self"
  | "portal:read"
  | "forms:submit"
  | "social:use"
  | "reminder:publish"
  | "events:publish"
  | "locket:moderate"
  | "forms:review"
  | "news:publish"
  | "portal:manage"
  | "users:manage"
  | "audit:read";

export type SyncSource = "none" | "epu_live" | "ics_import" | "json_import" | "manual" | "demo";

export interface PublicUser {
  id: string;
  email: string;
  studentId: string;
  fullName: string;
  initials: string;
  role: Role;
  permissions: Permission[];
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

export interface UserSettings {
  shareLocation: boolean;
  ghostMode: boolean;
  pushNoti: boolean;
  onlySameCampus: boolean;
  readReceipts: boolean;
  autoDark: boolean;
  showOnlineStatus: boolean;
  doubleDate: boolean;
  groupHangout: boolean;
  astrology: boolean;
  gpsMode: "Tự động" | "Thủ công";
  distanceKm: number;
  activeModes: string[];
}

export interface MusicStatus {
  enabled: boolean;
  app: string;
  title: string;
  artist: string;
}

export interface ScheduleSlot {
  id: string;
  subject: string;
  courseCode?: string;
  room: string;
  building?: string;
  campus: CampusCode;
  lecturer?: string;
  dayOfWeek: number; // 1 = Monday ... 7 = Sunday
  date?: string; // ISO YYYY-MM-DD when specific occurrence is known
  startPeriod: number;
  endPeriod: number;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  type: "CLASS" | "LAB" | "EXAM" | "FREE";
  source: SyncSource;
  note?: string;
}

export interface FreeSlotWindow {
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  startTime: string;
  endTime: string;
  label: string;
}

export interface EpuSyncStatus {
  source: SyncSource;
  lastSyncedAt: string | null;
  portalUrl: string;
  connected: boolean;
  term: string;
  slotCount: number;
  message?: string;
}

export interface MatchProfile {
  id: string;
  name: string;
  initials: string;
  age: number;
  major: string;
  year: string;
  campus: CampusCode;
  campusLabel: string;
  building: string;
  location: string;
  distance: string;
  freeSlot: string;
  freeWindows: { dayOfWeek: number; startPeriod: number; endPeriod: number }[];
  commonFreeLabel?: string;
  bio: string;
  tags: string[];
  color: string;
  modes: string[];
  lat: number;
  lng: number;
  online: boolean;
  status: string;
}

export interface LocketPost {
  id: string;
  authorId: string;
  sender: string;
  initials: string;
  time: string;
  location: string;
  caption: string;
  imageUrl?: string;
  gradient: string;
  likes: string[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  time: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  peerId: string;
  name: string;
  initials: string;
  gradient: string;
  online: boolean;
  campus: string;
  messages: ChatMessage[];
}

export interface GradeItem {
  id: string;
  semester: string;
  courseCode: string;
  courseName: string;
  credits: number;
  score10: number;
  score4: number;
  letter: string;
  passed: boolean;
  exempt?: boolean;
  pending?: boolean;
  note?: string;
}

export interface AttendanceItem {
  id: string;
  semester?: string;
  courseCode: string;
  courseName: string;
  credits?: number;
  totalSessions: number;
  presentSessions: number;
  absentExcused: number;
  absentUnexcused: number;
}

export interface TuitionItem {
  id: string;
  semester: string;
  description: string;
  amount: number;
  paid: number;
  dueDate: string;
  status: "PAID" | "PARTIAL" | "UNPAID";
}

export interface CurriculumItem {
  id: string;
  semester: number;
  courseCode: string;
  courseName: string;
  credits: number;
  theoryHours?: number;
  labHours?: number;
  category: "REQUIRED" | "ELECTIVE";
  status: "DONE" | "IN_PROGRESS" | "PENDING";
}

export interface RegisteredCourseItem {
  id: string;
  classCode: string;
  courseName: string;
  expectedClass: string;
  credits: number;
  labGroup?: string;
  fee: number;
  paid: boolean;
  regStatus: string;
  regDate: string;
  classStatus: string;
}

export interface ExtraActivityItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  registered: number;
  capacity: number;
  role?: string;
  semester?: string;
  status: "OPEN" | "REGISTERED";
  full?: boolean;
}

export interface ConductRecord {
  id: string;
  semester: string;
  score: number;
  rank: string;
  highlights: string[];
}

export interface AchievementItem {
  id: string;
  title: string;
  date: string;
  level: string;
  description: string;
}

export interface ReceiptItem {
  id: string;
  semester?: string;
  code: string;
  invoiceCode?: string;
  date: string;
  description: string;
  amount: number;
  method: string;
  invoiceType?: string;
  status?: string;
  kind?: "summary" | "transaction";
}

export interface FormRequest {
  id: string;
  userId: string;
  studentId: string;
  fullName: string;
  type: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewsItem {
  id: string;
  title: string;
  category: "Học vụ" | "Sự kiện" | "Học bổng" | "CLB";
  summary: string;
  authorName: string;
  publishedAt: string;
  pinned?: boolean;
}

export interface SurveyItem {
  id: string;
  title: string;
  description: string;
  deadline: string;
  options: string[];
  completedBy: Record<string, string>;
}

export interface ReminderItem {
  id: string;
  title: string;
  content: string;
  dueAt: string;
  targetClass: string;
  authorName: string;
  authorRole: Role;
  priority: "HIGH" | "NORMAL";
  filterGroup?: "UNREAD" | "EXPIRED";
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  target?: string;
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  meta?: string;
  createdAt: string;
}

export interface PortalTableSnapshot {
  headers: string[];
  rows: string[][];
}

export interface PortalPageData {
  serviceId: string;
  sourcePath: string;
  fetchedAt: string;
  status: number;
  title?: string;
  tables: PortalTableSnapshot[];
  summaryLines: string[];
}

export interface StudentDetailField {
  label: string;
  value: string;
  section: "academic" | "personal";
}

export interface PortalSnapshot {
  grades: GradeItem[];
  gpa4: number;
  gpa10: number;
  totalCreditsEarned: number;
  attendance: AttendanceItem[];
  tuition: TuitionItem[];
  curriculum: CurriculumItem[];
  conduct: ConductRecord[];
  achievements: AchievementItem[];
  receipts: ReceiptItem[];
  receiptsSingle: ReceiptItem[];
  registeredCourses: RegisteredCourseItem[];
  extraActivities: ExtraActivityItem[];
  studentDetails: StudentDetailField[];
  forms: FormRequest[];
  news: NewsItem[];
  surveys: SurveyItem[];
  reminders: ReminderItem[];
  portalPages: Record<string, PortalPageData>;
  epuSessionActive: boolean;
  dkhpSessionActive?: boolean;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export const THEMES: {
  id: ThemeId;
  name: string;
  preview: string;
  bg: string;
  card: string;
  accent: string;
}[] = [
  { id: "dark-rose", name: "Tối & Hồng", preview: "from-rose-500 to-orange-400", bg: "bg-[#09090b]", card: "bg-zinc-900/70", accent: "text-rose-400" },
  { id: "cyber", name: "Cyber Tím", preview: "from-violet-600 to-cyan-400", bg: "bg-[#070712]", card: "bg-indigo-950/50", accent: "text-cyan-400" },
  { id: "pastel", name: "Hồng Pastel", preview: "from-pink-400 to-rose-300", bg: "bg-[#1a1016]", card: "bg-rose-950/40", accent: "text-pink-300" },
  { id: "minimal", name: "Tối Giản", preview: "from-zinc-400 to-zinc-600", bg: "bg-neutral-950", card: "bg-neutral-900", accent: "text-white" },
];

export const PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: "07:00", end: "07:50" },
  2: { start: "07:50", end: "08:40" },
  3: { start: "08:40", end: "09:30" },
  4: { start: "09:40", end: "10:30" },
  5: { start: "10:30", end: "11:20" },
  6: { start: "11:20", end: "12:10" },
  7: { start: "13:00", end: "13:50" },
  8: { start: "13:50", end: "14:40" },
  9: { start: "14:40", end: "15:30" },
  10: { start: "15:40", end: "16:30" },
  11: { start: "16:30", end: "17:20" },
  12: { start: "17:20", end: "18:10" },
};

export const ROLE_META: Record<
  Role,
  { label: string; short: string; colorClass: string; desc: string }
> = {
  STUDENT: {
    label: "Sinh viên",
    short: "SV",
    colorClass: "bg-sky-500/20 text-sky-300 border-sky-400/30",
    desc: "Xem dữ liệu OneUni cá nhân, đồng bộ lịch EPU, Match, Locket, Chat.",
  },
  CLASS_MONITOR: {
    label: "Lớp trưởng / BCS",
    short: "LT",
    colorClass: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
    desc: "Kế thừa Sinh viên + đăng nhắc nhở học tập và lịch deadline cho lớp.",
  },
  CLUB_ADMIN: {
    label: "Chủ nhiệm CLB",
    short: "CLB",
    colorClass: "bg-amber-500/20 text-amber-300 border-amber-400/30",
    desc: "Kế thừa Sinh viên + đăng sự kiện CLB và kiểm duyệt Locket.",
  },
  ADMIN: {
    label: "Quản trị viên",
    short: "ADM",
    colorClass: "bg-rose-500/20 text-rose-300 border-rose-400/30",
    desc: "Toàn quyền quản lý vai trò người dùng, duyệt biểu mẫu, tin tức và nhật ký kiểm toán.",
  },
};
