export interface EpuPortalLink {
  id: string;
  label: string;
  url: string;
  host: "sv.epu.edu.vn" | "dkhp.epu.edu.vn";
}

// Official HTTPS EPU portal routes (session/query tokens intentionally excluded).
export const EPU_LINKS = {
  profile: {
    id: "card",
    label: "Thông tin sinh viên",
    url: "https://sv.epu.edu.vn/thong-tin-sinh-vien.html",
    host: "sv.epu.edu.vn",
  },
  profileUpdate: {
    id: "profile_update",
    label: "Đề xuất cập nhật thông tin",
    url: "https://sv.epu.edu.vn/de-xuat-cap-nhat-thong-tin.html",
    host: "sv.epu.edu.vn",
  },
  conduct: {
    id: "conduct",
    label: "Kết quả rèn luyện",
    url: "https://sv.epu.edu.vn/ket-qua-ren-luyen.html",
    host: "sv.epu.edu.vn",
  },
  attendance: {
    id: "attendance",
    label: "Thông tin điểm danh",
    url: "https://sv.epu.edu.vn/thong-tin-diem-danh.html",
    host: "sv.epu.edu.vn",
  },
  qrAttendance: {
    id: "qr_attendance",
    label: "Điểm danh QR Code",
    url: "https://sv.epu.edu.vn/diem-danh-scanner-qr-code.html",
    host: "sv.epu.edu.vn",
  },
  progressSchedule: {
    id: "progress_schedule",
    label: "Lịch theo tiến độ",
    url: "https://sv.epu.edu.vn/lich-theo-tien-do.html",
    host: "sv.epu.edu.vn",
  },
  weeklySchedule: {
    id: "schedule",
    label: "Lịch theo tuần",
    url: "https://sv.epu.edu.vn/lich-theo-tuan.html",
    host: "sv.epu.edu.vn",
  },
  grades: {
    id: "grades",
    label: "Kết quả học tập",
    url: "https://sv.epu.edu.vn/ket-qua-hoc-tap.html",
    host: "sv.epu.edu.vn",
  },
  gradeAppeal: {
    id: "grade_appeal",
    label: "Đăng ký phúc khảo",
    url: "https://sv.epu.edu.vn/dang-ky-phuc-khao.html",
    host: "sv.epu.edu.vn",
  },
  extraRegister: {
    id: "extra_register",
    label: "Đăng ký HĐ ngoại khóa",
    url: "https://sv.epu.edu.vn/sinh-vien-dang-ky-hoat-dong-ngoai-khoa.html",
    host: "sv.epu.edu.vn",
  },
  extraActivities: {
    id: "achievements",
    label: "Hoạt động ngoại khóa",
    url: "https://sv.epu.edu.vn/hoat-dong-ngoai-khoa.html",
    host: "sv.epu.edu.vn",
  },
  curriculum: {
    id: "curriculum",
    label: "Chương trình khung",
    url: "https://sv.epu.edu.vn/chuong-trinh-khung-theo-khoi-kien-thuc.html",
    host: "sv.epu.edu.vn",
  },
  courseReg: {
    id: "course_reg",
    label: "Đăng ký học phần",
    url: "https://dkhp.epu.edu.vn/Account/Login",
    host: "dkhp.epu.edu.vn",
  },
  debt: {
    id: "debt",
    label: "Công nợ sinh viên",
    url: "https://sv.epu.edu.vn/cong-no-sinh-vien.html",
    host: "sv.epu.edu.vn",
  },
  tuition: {
    id: "tuition",
    label: "Thanh toán trực tuyến",
    url: "https://sv.epu.edu.vn/thanh-toan-truc-tuyen.html",
    host: "sv.epu.edu.vn",
  },
  receiptSingle: {
    id: "receipt_single",
    label: "Phiếu thu",
    url: "https://sv.epu.edu.vn/phieu-thu.html",
    host: "sv.epu.edu.vn",
  },
  receipt: {
    id: "receipt",
    label: "Phiếu thu tổng hợp",
    url: "https://sv.epu.edu.vn/phieu-thu-tong-hop.html",
    host: "sv.epu.edu.vn",
  },
  debtOffset: {
    id: "debt_offset",
    label: "Khấu trừ dư nợ",
    url: "https://sv.epu.edu.vn/khau-tru-du-no.html",
    host: "sv.epu.edu.vn",
  },
  survey: {
    id: "survey",
    label: "Khảo sát sinh viên",
    url: "https://sv.epu.edu.vn/khao-sat/danh-sach-phieu-khao-sat-sinh-vien.html",
    host: "sv.epu.edu.vn",
  },
  forms: {
    id: "forms",
    label: "Đề xuất biểu mẫu",
    url: "https://sv.epu.edu.vn/de-xuat-bieu-mau.html",
    host: "sv.epu.edu.vn",
  },
  reminder: {
    id: "reminder",
    label: "Ghi chú nhắc nhở SV",
    url: "https://sv.epu.edu.vn/ghi-chu-nhac-nho-sinh-vien.html",
    host: "sv.epu.edu.vn",
  },
} as const satisfies Record<string, EpuPortalLink>;

export type EpuServiceKey = keyof typeof EPU_LINKS;

export const SERVICE_PORTAL_LINKS: Record<string, EpuPortalLink[]> = {
  grades: [EPU_LINKS.grades, EPU_LINKS.gradeAppeal],
  schedule: [EPU_LINKS.weeklySchedule, EPU_LINKS.progressSchedule, EPU_LINKS.courseReg],
  progress_schedule: [EPU_LINKS.progressSchedule, EPU_LINKS.weeklySchedule],
  attendance: [EPU_LINKS.attendance, EPU_LINKS.qrAttendance],
  qr_attendance: [EPU_LINKS.qrAttendance, EPU_LINKS.attendance],
  tuition: [EPU_LINKS.tuition, EPU_LINKS.debt, EPU_LINKS.debtOffset],
  debt: [EPU_LINKS.debt, EPU_LINKS.tuition, EPU_LINKS.debtOffset],
  debt_offset: [EPU_LINKS.debtOffset, EPU_LINKS.debt],
  curriculum: [EPU_LINKS.curriculum, EPU_LINKS.courseReg],
  course_reg: [EPU_LINKS.courseReg, EPU_LINKS.curriculum],
  conduct: [EPU_LINKS.conduct, EPU_LINKS.extraActivities],
  achievements: [EPU_LINKS.extraActivities, EPU_LINKS.extraRegister],
  extra_register: [EPU_LINKS.extraRegister, EPU_LINKS.extraActivities],
  receipt: [EPU_LINKS.receipt, EPU_LINKS.receiptSingle],
  receipt_single: [EPU_LINKS.receiptSingle, EPU_LINKS.receipt],
  forms: [EPU_LINKS.forms, EPU_LINKS.profileUpdate],
  profile_update: [EPU_LINKS.profileUpdate, EPU_LINKS.profile],
  grade_appeal: [EPU_LINKS.gradeAppeal, EPU_LINKS.grades],
  survey: [EPU_LINKS.survey],
  reminder: [EPU_LINKS.reminder],
  card: [EPU_LINKS.profile, EPU_LINKS.profileUpdate],
};
