const ExcelJS = require("exceljs");
const Employee = require("../models/Employee");
const DailyAttendance = require("../models/DailyAttendance");

const NO_SECTION = "(No Section)";

const parseDay = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return null;
  const [y, m, d] = date.split("-").map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, d)),
    next: new Date(Date.UTC(y, m - 1, d + 1)),
  };
};

const sectionSort = (a, b) => {
  if (a === NO_SECTION) return 1;
  if (b === NO_SECTION) return -1;
  return a.localeCompare(b, "bn");
};

const fmtTime = (d) =>
  d
    ? new Date(d).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Dhaka",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";

/**
 * একদিনের সেকশন-ওয়াইজ রিপোর্ট:
 *  - প্রতি সেকশনে মোট জনবল, উপস্থিত, লেট, অনুপস্থিত, ছুটি, বন্ধ (সাপ্তাহিক/সরকারি), অসম্পূর্ণ
 *  - নিচে Absent ও Late কর্মীর তালিকা (সেকশন অনুযায়ী সাজানো)
 * জনবল = সেই তারিখে চাকরিতে থাকা কর্মী (যোগদান হয়ে গেছে, রিটায়ারমেন্টের ইফেক্টিভ ডেট পার হয়নি)
 */
const buildSectionReport = async (companyId, date, { department } = {}) => {
  const day = parseDay(date);
  if (!day) {
    const err = new Error("date required (YYYY-MM-DD)");
    err.status = 400;
    throw err;
  }

  const empFilter = {
    company: companyId,
    isDeleted: { $ne: true },
    joiningDate: { $lt: day.next },
    $or: [
      { employmentStatus: "Active" },
      { employmentStatus: "Retired", "retirement.effectiveDate": { $gte: day.start } },
    ],
  };
  if (department) empFilter.department = department;

  let employees = await Employee.find(empFilter)
    .select("employeeId name section department designation employmentStatus retirement")
    .populate("department", "name")
    .populate("designation", "name")
    .lean();

  // রিটায়ারমেন্ট নির্ধারিত, ইফেক্টিভ ডেট এই তারিখের আগেই পার — জনবলে ধরা হবে না
  employees = employees.filter((e) => {
    const r = e.retirement;
    if (r && ["SCHEDULED", "COMPLETED"].includes(r.status) && r.effectiveDate) {
      return new Date(r.effectiveDate).getTime() >= day.start.getTime();
    }
    return true;
  });

  const records = await DailyAttendance.find({
    company: companyId,
    attendanceDate: { $gte: day.start, $lt: day.next },
    employee: { $in: employees.map((e) => e._id) },
  })
    .select("employee status firstIn lastOut lateMinutes shiftCode shiftStart shift")
    .populate("shift", "name code")
    .lean();
  const now = Date.now();
  const recMap = new Map(records.map((r) => [String(r.employee), r]));

  const sectionMap = new Map();
  const absentList = [];
  const lateList = [];

  const blank = (section) => ({
    section,
    total: 0,
    present: 0, // PRESENT + LATE + INCOMPLETE (এক পাঞ্চ = এখন কাজে আছে)
    late: 0, // present-এর অংশ
    upcoming: {}, // শিফট এখনো শুরু হয়নি: { "Night": 10 } — Absent গণনায় আসে না
    absent: 0,
    leave: 0,
    off: 0, // WEEKLY_OFF + HOLIDAY
    incomplete: 0,
    noRecord: 0, // Daily Calculate চালানো হয়নি
  });

  for (const emp of employees) {
    const section = String(emp.section || "").trim() || NO_SECTION;
    if (!sectionMap.has(section)) sectionMap.set(section, blank(section));
    const row = sectionMap.get(section);
    row.total++;

    const rec = recMap.get(String(emp._id));
    const status = rec?.status || "NO_RECORD";

    const shiftName = rec?.shift?.name || rec?.shiftCode || "";
    const notStarted =
      status === "ABSENT" && rec?.shiftStart && new Date(rec.shiftStart).getTime() > now;

    if (notStarted) {
      const key = shiftName || "Next shift";
      row.upcoming[key] = (row.upcoming[key] || 0) + 1;
    } else if (status === "PRESENT") row.present++;
    else if (status === "LATE") {
      row.present++;
      row.late++;
    } else if (status === "ABSENT") row.absent++;
    else if (status === "LEAVE") row.leave++;
    else if (status === "WEEKLY_OFF" || status === "HOLIDAY") row.off++;
    else if (status === "INCOMPLETE") {
      row.present++;
      row.incomplete++;
    } else row.noRecord++;

    const base = {
      section,
      employeeId: emp.employeeId,
      name: emp.name,
      department: emp.department?.name || "",
      designation: emp.designation?.name || "",
      shift: shiftName,
    };
    if (status === "ABSENT" && !notStarted) absentList.push(base);
    if (status === "LATE")
      lateList.push({
        ...base,
        inTime: fmtTime(rec.firstIn),
        lateMinutes: rec.lateMinutes || 0,
      });
  }

  const sections = [...sectionMap.values()].sort((a, b) => sectionSort(a.section, b.section));
  const totals = sections.reduce(
    (t, s) => {
      for (const k of ["total", "present", "late", "absent", "leave", "off", "incomplete", "noRecord"]) t[k] += s[k];
      for (const [k, v] of Object.entries(s.upcoming)) t.upcoming[k] = (t.upcoming[k] || 0) + v;
      return t;
    },
    blank("TOTAL"),
  );
  // রিপোর্টে যে শিফটগুলোর কলাম দেখাতে হবে (যাদের এখনো শুরু হয়নি)
  const upcomingShifts = Object.keys(totals.upcoming).sort();

  const byList = (a, b) =>
    sectionSort(a.section, b.section) || String(a.employeeId).localeCompare(String(b.employeeId), undefined, { numeric: true });
  absentList.sort(byList);
  lateList.sort(byList);

  return { date, upcomingShifts, sections, totals, absentList, lateList };
};

const buildSectionWorkbook = async (report, companyName = "") => {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gazaria HRMS";
  const head = { bold: true, color: { argb: "FFFFFFFF" } };
  const fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } };
  const border = {
    top: { style: "thin" },
    left: { style: "thin" },
    bottom: { style: "thin" },
    right: { style: "thin" },
  };

  const title = (ws, text, cols) => {
    ws.mergeCells(1, 1, 1, cols);
    ws.getCell(1, 1).value = companyName || "Gazaria HRMS";
    ws.getCell(1, 1).font = { bold: true, size: 14 };
    ws.getCell(1, 1).alignment = { horizontal: "center" };
    ws.mergeCells(2, 1, 2, cols);
    ws.getCell(2, 1).value = `${text} — ${report.date}`;
    ws.getCell(2, 1).font = { bold: true, size: 12 };
    ws.getCell(2, 1).alignment = { horizontal: "center" };
  };
  const headerRow = (ws, rowNo, labels) => {
    const r = ws.getRow(rowNo);
    labels.forEach((l, i) => {
      const c = r.getCell(i + 1);
      c.value = l;
      c.font = head;
      c.fill = fill;
      c.border = border;
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
  };

  // ---- Sheet 1: Section summary ----
  const ws = wb.addWorksheet("Section Summary");
  const shifts = report.upcomingShifts || [];
  const labels = [
    "Section",
    "Total",
    "Present",
    "Late",
    "Absent",
    ...shifts.map((n) => `${n} (not started)`),
    "Leave",
    "Off/Holiday",
    "Not calculated",
  ];
  title(ws, "Section-wise Daily Attendance", labels.length);
  headerRow(ws, 4, labels);
  let rowNo = 5;
  const put = (s, bold) => {
    const r = ws.getRow(rowNo++);
    [
      s.section,
      s.total,
      s.present,
      s.late,
      s.absent,
      ...shifts.map((n) => (s.upcoming || {})[n] || 0),
      s.leave,
      s.off,
      s.noRecord,
    ].forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.border = border;
      if (i > 0) c.alignment = { horizontal: "center" };
      if (bold) c.font = { bold: true };
    });
  };
  report.sections.forEach((s) => put(s, false));
  put({ ...report.totals, section: "TOTAL" }, true);
  ws.columns = [{ width: 28 }, ...Array(labels.length - 1).fill({ width: 16 })];

  // ---- Sheet 2/3: তালিকা ----
  const listSheet = (name, heading, rows, withLate) => {
    const sh = wb.addWorksheet(name);
    const cols = withLate
      ? ["Section", "ID", "Name", "Department", "Designation", "Shift", "In Time", "Late (min)"]
      : ["Section", "ID", "Name", "Department", "Designation", "Shift"];
    title(sh, heading, cols.length);
    headerRow(sh, 4, cols);
    let n = 5;
    for (const r of rows) {
      const vals = withLate
        ? [r.section, r.employeeId, r.name, r.department, r.designation, r.shift, r.inTime, r.lateMinutes]
        : [r.section, r.employeeId, r.name, r.department, r.designation, r.shift];
      const row = sh.getRow(n++);
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1);
        c.value = v;
        c.border = border;
      });
    }
    if (!rows.length) sh.getRow(5).getCell(1).value = "None";
    sh.columns = [{ width: 26 }, { width: 12 }, { width: 28 }, { width: 22 }, { width: 22 }, { width: 10 }, ...(withLate ? [{ width: 10 }, { width: 12 }] : [])];
  };
  listSheet("Absent List", `Absent List (${report.absentList.length})`, report.absentList, false);
  listSheet("Late List", `Late List (${report.lateList.length})`, report.lateList, true);

  return wb;
};

module.exports = { buildSectionReport, buildSectionWorkbook };
