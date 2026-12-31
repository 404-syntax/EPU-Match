import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deriveInitials,
  extractStudentIdFromEmail,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../lib/crypto";
import {
  buildPageSnapshot,
  cleanStudentName,
  encryptEpuPassword,
  extractEpuLoginErrors,
  extractHtmlTables,
  normalizeEpuUserName,
  parseDkhpRegisteredCourses,
  parseEpuExtraRegister,
  parseEpuHtmlAttendance,
  parseEpuHtmlConduct,
  parseEpuHtmlCurriculum,
  parseEpuHtmlGrades,
  parseEpuHtmlReceipts,
  parseEpuHtmlSchedule,
  parseEpuHtmlTuition,
  parseEpuStudentProfile,
  validateEpuPortalUrl,
} from "../lib/epu-connector";
import { hasPermission, isValidRole } from "../lib/rbac";
import {
  computeFreeSlotsForDay,
  findCommonFreeLabel,
  parseIcsSchedule,
  parseJsonSchedule,
} from "../lib/schedule";
import {
  validateEmail,
  validateImageDataUrl,
  validatePassword,
  validateScheduleSlotInput,
} from "../lib/validation";

describe("RBAC matrix", () => {
  it("enforces least privilege for STUDENT", () => {
    assert.equal(hasPermission("STUDENT", "schedule:self"), true);
    assert.equal(hasPermission("STUDENT", "portal:read"), true);
    assert.equal(hasPermission("STUDENT", "reminder:publish"), false);
    assert.equal(hasPermission("STUDENT", "locket:moderate"), false);
    assert.equal(hasPermission("STUDENT", "forms:review"), false);
    assert.equal(hasPermission("STUDENT", "users:manage"), false);
  });

  it("grants scoped elevated rights to CLASS_MONITOR, CLUB_ADMIN, ADMIN", () => {
    assert.equal(hasPermission("CLASS_MONITOR", "reminder:publish"), true);
    assert.equal(hasPermission("CLASS_MONITOR", "locket:moderate"), false);
    assert.equal(hasPermission("CLUB_ADMIN", "locket:moderate"), true);
    assert.equal(hasPermission("CLUB_ADMIN", "news:publish"), true);
    assert.equal(hasPermission("CLUB_ADMIN", "users:manage"), false);
    assert.equal(hasPermission("ADMIN", "users:manage"), true);
    assert.equal(hasPermission("ADMIN", "audit:read"), true);
    assert.equal(hasPermission("ADMIN", "forms:review"), true);
    assert.equal(isValidRole("SUPERUSER"), false);
  });
});

describe("Crypto & session tokens", () => {
  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("StrongPass@123");
    assert.equal(hash.startsWith("scrypt:"), true);
    assert.equal(verifyPassword("StrongPass@123", hash), true);
    assert.equal(verifyPassword("WrongPass@123", hash), false);
  });

  it("signs, verifies, and rejects tampered session tokens", () => {
    const token = signSessionToken({ sub: "user-1", role: "STUDENT" }, 60_000);
    const verified = verifySessionToken(token);
    assert.equal(verified?.sub, "user-1");
    assert.equal(verified?.role, "STUDENT");
    assert.equal(verifySessionToken(`${token}x`), null);
    assert.equal(
      verifySessionToken(signSessionToken({ sub: "u", role: "STUDENT" }, -1)),
      null
    );
  });

  it("extracts initials and MSSV", () => {
    assert.equal(deriveInitials("Phạm Gia Bảo"), "PB");
    assert.equal(extractStudentIdFromEmail("baopg.24810320309@epu.edu.vn"), "24810320309");
  });
});

describe("Validation boundaries", () => {
  it("accepts only @epu.edu.vn emails", () => {
    assert.equal(validateEmail("sv.24810320309@epu.edu.vn").ok, true);
    assert.equal(validateEmail("user@gmail.com").ok, false);
    assert.equal(validatePassword("short").ok, false);
    assert.equal(validatePassword("validPass8").ok, true);
  });

  it("validates image data URLs and schedule slots", () => {
    assert.equal(validateImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=").ok, false);
    assert.equal(validateImageDataUrl("data:image/jpeg;base64,AAAA").ok, true);
    assert.equal(
      validateScheduleSlotInput({
        subject: "An toàn mạng",
        room: "C302",
        dayOfWeek: 1,
        startPeriod: 1,
        endPeriod: 3,
      }).ok,
      true
    );
    assert.equal(
      validateScheduleSlotInput({
        subject: "Lỗi tiết",
        room: "C302",
        dayOfWeek: 1,
        startPeriod: 5,
        endPeriod: 2,
      }).ok,
      false
    );
  });
});

describe("Schedule engine & EPU connector", () => {
  it("parses ICS timetable events", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:An toan mang may tinh",
      "LOCATION:C302 - CS1",
      "DTSTART:20270104T070000",
      "DTEND:20270104T093000",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const slots = parseIcsSchedule(ics, "CS1");
    assert.equal(slots.length, 1);
    assert.equal(slots[0].subject, "An toan mang may tinh");
    assert.equal(slots[0].startPeriod, 1);
    assert.equal(slots[0].type, "CLASS");
  });

  it("parses Vietnamese ASC/OneUni JSON aliases", () => {
    const slots = parseJsonSchedule([
      {
        tenMonHoc: "Kỹ thuật vi xử lý",
        phongHoc: "C301 • CS1",
        thu: 2,
        tietBatDau: 1,
        tietKetThuc: 3,
      },
      {
        tenMonHoc: "Thi cuối kỳ Vi xử lý",
        phongHoc: "A201",
        thu: 6,
        tietBatDau: 1,
        tietKetThuc: 2,
        loaiLich: "Thi",
      },
    ]);
    assert.equal(slots.length, 2);
    assert.equal(slots[1].type, "EXAM");
  });

  it("computes free slots and common overlap label", () => {
    const slots = parseJsonSchedule([
      { subject: "Môn A", room: "C101", dayOfWeek: 1, startPeriod: 1, endPeriod: 3 },
    ]);
    const free = computeFreeSlotsForDay(slots, 1, 2);
    assert.equal(free[0].startPeriod, 4);
    assert.equal(free[0].endPeriod, 12);
    const label = findCommonFreeLabel(slots, [
      { dayOfWeek: 1, startPeriod: 4, endPeriod: 5 },
    ]);
    assert.ok(label?.includes("Tiết 4–5"));
  });

  it("guards SSRF on EPU portal URLs and parses HTML timetable blocks", () => {
    assert.equal(validateEpuPortalUrl("https://sv.epu.edu.vn"), "https://sv.epu.edu.vn");
    assert.equal(validateEpuPortalUrl("https://id.epu.edu.vn"), "https://id.epu.edu.vn");
    assert.equal(validateEpuPortalUrl("http://sv.epu.edu.vn"), null);
    assert.equal(validateEpuPortalUrl("https://evil.com/sv.epu.edu.vn"), null);
    assert.equal(validateEpuPortalUrl("http://169.254.169.254/latest/meta-data"), null);

    const html = `<div class="content">An toàn mạng máy tính Tiết: 1-3 Phòng: C302 GV: TS. Minh</div>`;
    const parsed = parseEpuHtmlSchedule(html, "CS1");
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].room, "C302");
  });

  it("matches ASC PMT-EMS password encryption & login helpers", () => {
    assert.equal(normalizeEpuUserName("baopg.24810320309@epu.edu.vn"), "24810320309");
    assert.equal(normalizeEpuUserName("24810320309"), "24810320309");
    const cipher1 = encryptEpuPassword("secret123", "f4e3059aa449e0735e86dc89876f493d");
    const cipher2 = encryptEpuPassword("secret123", "f4e3059aa449e0735e86dc89876f493d");
    assert.equal(cipher1, cipher2);
    assert.notEqual(cipher1, "secret123");
    assert.equal(
      extractEpuLoginErrors('{"Errors":["Mã bảo vệ không đúng"]}'),
      "Mã bảo vệ không đúng"
    );
    const prof = parseEpuStudentProfile(
      "<div>Họ tên: PHẠM GIA BẢO Khóa học | MSSV: 24810320309 | Lớp: D19QTANM1</div>"
    );
    assert.equal(prof.fullName, "PHẠM GIA BẢO");
    assert.equal(cleanStudentName("PHẠM GIA BẢO Khóa học"), "PHẠM GIA BẢO");
    assert.equal(prof.studentId, "24810320309");
    assert.equal(prof.className, "D19QTANM1");

    const realGradeHtml =
      "<table><tr><td>HK1 (2024-2025)</td></tr><tr><td>13</td><td>010100365744</td><td>Xác suất thống kê</td><td>2</td><td>8,00</td><td>6,00</td><td></td><td></td><td>7,00</td><td></td><td>1,00</td><td></td><td>2,80</td><td>F</td><td>Học lại</td><td></td></tr><tr><td>14</td><td>010100999999</td><td>Môn chưa học</td><td>3</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></table>";
    const grades = parseEpuHtmlGrades(realGradeHtml);
    assert.equal(grades.length, 2);
    assert.equal(grades[0].letter, "F");
    assert.equal(grades[0].score10, 2.8);
    assert.equal(grades[0].score4, 0);
    assert.equal(grades[0].note, "Học lại");
    assert.equal(grades[0].semester, "HK1 (2024-2025)");
    assert.equal(grades[1].pending, true);
    assert.equal(grades[1].letter, "—");

    const attHtml =
      "<table><tr><th>STT</th><th>Ma</th><th>Mon</th><th>TC</th><th>CP</th><th>KP</th></tr><tr><td>HK1 (2025-2026)</td></tr><tr><td>4</td><td>010100164007</td><td>Mạng máy tính</td><td>2</td><td>0</td><td>1</td></tr></table>";
    assert.equal(extractHtmlTables(attHtml)[0].rows.length, 2);
    const att = parseEpuHtmlAttendance(attHtml);
    assert.equal(att[0].absentUnexcused, 1);
    assert.equal(att[0].semester, "HK1 (2025-2026)");

    assert.equal(
      parseEpuHtmlTuition("<table><tr><td>1</td><td>HK1</td><td>Hoc phi</td><td>9,900,000</td><td>9,900,000</td></tr></table>")[0].status,
      "PAID"
    );
    const cond = parseEpuHtmlConduct(
      "<table><tr><td>HK1 (2024-2025)</td><td></td><td></td></tr><tr><td>Điểm rèn luyện</td><td>66,00</td><td></td><td></td></tr><tr><td>Xếp loại</td><td>Khá</td><td></td><td></td></tr></table>"
    );
    assert.equal(cond.length, 1);
    assert.equal(cond[0].score, 66);
    assert.equal(cond[0].rank, "Khá");
    const summaryRc = parseEpuHtmlReceipts(
      "<table><tr><th>STT</th><th>Số phiếu</th><th>Mã hóa đơn</th><th>Ngày thu</th><th>Số tiền</th><th>Đơn vị thu</th><th>Loại HĐĐT</th></tr><tr><td>1</td><td>372777</td><td></td><td>21/12/2026 19:49</td><td>14.155.000</td><td>NH PVCOMBANK</td><td>Cá nhân</td></tr></table>"
    );
    assert.equal(summaryRc[0].amount, 14155000);
    assert.equal(summaryRc[0].method, "NH PVCOMBANK");
    const txRc = parseEpuHtmlReceipts(
      "<table><tr><th>STT</th><th>Mã đơn</th><th>Nội dung thu</th><th>Số tiền (VNĐ)</th><th>Ngày thanh toán</th><th>Đã TT</th><th>Cập nhật</th><th>Trạng thái giao dịch</th></tr><tr><td>5</td><td>89f77a</td><td>Thu học phí</td><td>15.215.000</td><td>26/06/2026</td><td></td><td></td><td>Giao dịch đã hủy</td></tr></table>"
    );
    assert.equal(txRc[0].status, "Đã hủy");
    assert.equal(txRc[0].kind, "transaction");
    const snap = buildPageSnapshot("debt", "/cong-no-sinh-vien.html", 200, attHtml);
    assert.equal(snap.tables[0].rows.length, 2);

    const ctkHtml =
      "<table><tr><td>1</td><td>1</td><td>Pháp luật đại cương</td><td>0101002018</td><td></td><td></td><td></td><td>2</td><td>30</td><td>0</td><td><span class='fa-check'></span></td><td>Xem</td></tr></table>";
    const ctk = parseEpuHtmlCurriculum(ctkHtml);
    assert.equal(ctk.length, 1);
    assert.equal(ctk[0].courseCode, "0101002018");
    assert.equal(ctk[0].credits, 2);
    assert.equal(ctk[0].status, "DONE");

    const dkhpHtml =
      "<table><tr><th>Thao tác</th><th>STT</th><th>Mã LHP</th><th>Tên môn học</th><th>Lớp học dự kiến</th><th>Số TC</th><th>Nhóm TH</th><th>Học phí</th><th>Hạn nộp</th><th>Thu</th><th>Trạng thái ĐK</th><th>Ngày ĐK</th><th>Trạng thái LHP</th></tr><tr><td>...</td><td>1</td><td>010100475009</td><td>Học máy cơ bản</td><td>D19QTANM1</td><td>3</td><td></td><td>2,235,000</td><td></td><td>ok</td><td>Đăng ký mới</td><td>23/11/2026</td><td>Mở lớp</td></tr></table>";
    const dkhp = parseDkhpRegisteredCourses(dkhpHtml);
    assert.equal(dkhp.length, 1);
    assert.equal(dkhp[0].courseName, "Học máy cơ bản");
    assert.equal(dkhp[0].fee, 2235000);

    const extHtml =
      "<table><tr><th></th><th>STT</th><th>Tên hoạt động ngoại khóa</th><th>Ngày bắt đầu ĐK</th><th>Ngày kết thúc ĐK</th><th>Số lượng đã đăng ký</th><th>File đính kèm</th></tr><tr><td>▸</td><td>1</td><td>EPU Uniform Show</td><td>29/06/2026</td><td>08/07/2026</td><td>140/210</td><td></td></tr><tr><td>▸</td><td>5</td><td>Giải Bóng rổ</td><td>05/08/2026</td><td>06/08/2026</td><td>40/40</td><td></td></tr></table>";
    const ext = parseEpuExtraRegister(extHtml);
    assert.equal(ext.length, 2);
    assert.equal(ext[0].registered, 140);
    assert.equal(ext[0].capacity, 210);
    assert.equal(ext[0].full, false);
    assert.equal(ext[1].full, true);
  });
});
