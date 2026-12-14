const Employee = require("../models/Employee");
const DailyAttendance = require("../models/DailyAttendance");

const NO_SECTION = "(No Section)";
const NO_DEPT = "(No Department)";

const parseDay = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return null;
  const [y, m, d] = date.split("-").map(Number);
  return { start: new Date(Date.UTC(y, m - 1, d)), next: new Date(Date.UTC(y, m - 1, d + 1)) };
};

const natural = (a, b) => String(a).localeCompare(String(b), "en", { numeric: true });
const nameSort = (none) => (a, b) => (a === none ? 1 : b === none ? -1 : a.localeCompare(b, "bn"));

const fmtTime = (d) =>
  d
    ? new Date(d).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hour12: false })
    : "";

const blank = () => ({
  total: 0,
  present: 0, // PRESENT + LATE + INCOMPLETE
  late: 0, // present-এর অংশ
  absent: 0,
  leave: 0,
  off: 0, // WEEKLY_OFF + HOLIDAY
  incomplete: 0, // এক পাঞ্চ — IN বা OUT নেই (present-এর অংশ)
  earlyLeave: 0,
  upcoming: 0, // শিফট এখনো শুরু হয়নি — Absent নয়
  noRecord: 0, // Daily Calculate চালানো হয়নি
  lateMinutes: 0,
  earlyLeaveMinutes: 0,
  overtimeMinutes: 0,
  workedMinutes: 0,
});

const add = (b, row) => {
  b.total++;
  switch (row.status) {
    case "PRESENT": b.present++; break;
    case "LATE": b.present++; b.late++; break;
    case "INCOMPLETE": b.present++; b.incomplete++; break;
    case "ABSENT": b.absent++; break;
    case "LEAVE": b.leave++; break;
    case "WEEKLY_OFF":
    case "HOLIDAY": b.off++; break;
    case "UPCOMING": b.upcoming++; break;
    default: b.noRecord++;
  }
  if (row.earlyLeaveMinutes > 0) b.earlyLeave++;
  b.lateMinutes += row.lateMinutes || 0;
  b.earlyLeaveMinutes += row.earlyLeaveMinutes || 0;
  b.overtimeMinutes += row.overtimeMinutes || 0;
  b.workedMinutes += row.netWorkedMinutes || 0;
};

const finish = (b) => {
  // উপস্থিতির হার = উপস্থিত ÷ (যাদের আজ কাজে থাকার কথা: মোট − বন্ধ − শুরু হয়নি − হিসাব হয়নি)
  const expected = b.total - b.off - b.upcoming - b.noRecord;
  b.attendancePct = expected > 0 ? Math.round((b.present / expected) * 1000) / 10 : null;
  return b;
};

/**
 * একদিনের Department → Section → Employee দৈনিক শিট।
 * জনবল = সেই তারিখে চাকরিতে থাকা সব কর্মী (Calculate না হলেও তালিকায় আসে, status = NO_RECORD)।
 */
const buildDepartmentSheet = async (companyId, date, { department, section } = {}) => {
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
  if (section) empFilter.section = section === NO_SECTION || section === "__NONE__" ? { $in: ["", null] } : section;

  let employees = await Employee.find(empFilter)
    .select("employeeId name section department designation retirement")
    .populate("department", "name")
    .populate("designation", "name")
    .lean();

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
    .select("employee status firstIn lastOut punchCount lateMinutes earlyLeaveMinutes overtimeMinutes netWorkedMinutes shiftCode shiftStart shiftEnd shift remarks isManuallyEdited")
    .populate("shift", "name code startTime endTime")
    .lean();
  const recMap = new Map(records.map((r) => [String(r.employee), r]));
  const now = Date.now();

  const deptMap = new Map();
  const overall = blank();

  for (const emp of employees) {
    const rec = recMap.get(String(emp._id));
    const notStarted = rec?.status === "ABSENT" && rec?.shiftStart && new Date(rec.shiftStart).getTime() > now;
    const status = notStarted ? "UPCOMING" : rec?.status || "NO_RECORD";
    const singlePunch = rec?.status === "INCOMPLETE" || (rec?.firstIn && (!rec?.lastOut || +new Date(rec.lastOut) === +new Date(rec.firstIn)));

    const row = {
      employeeId: emp.employeeId,
      name: emp.name,
      designation: emp.designation?.name || "",
      shift: rec?.shift?.name || rec?.shiftCode || "",
      shiftTime: rec?.shift?.startTime && rec?.shift?.endTime ? `${rec.shift.startTime}-${rec.shift.endTime}` : "",
      inTime: fmtTime(rec?.firstIn),
      outTime: singlePunch && rec?.firstIn && (!rec?.lastOut || +new Date(rec.lastOut) === +new Date(rec.firstIn)) ? "" : fmtTime(rec?.lastOut),
      status,
      lateMinutes: rec?.lateMinutes || 0,
      earlyLeaveMinutes: rec?.earlyLeaveMinutes || 0,
      overtimeMinutes: rec?.overtimeMinutes || 0,
      netWorkedMinutes: rec?.netWorkedMinutes || 0,
      punchCount: rec?.punchCount || 0,
      missingOut: Boolean(rec?.firstIn) && status !== "UPCOMING" && singlePunch,
      missingIn: !rec?.firstIn && Boolean(rec?.lastOut),
      manual: Boolean(rec?.isManuallyEdited),
      remarks: rec?.remarks || "",
    };

    const deptName = emp.department?.name || NO_DEPT;
    const secName = String(emp.section || "").trim() || NO_SECTION;
    if (!deptMap.has(deptName)) deptMap.set(deptName, { name: deptName, sections: new Map(), summary: blank() });
    const dept = deptMap.get(deptName);
    if (!dept.sections.has(secName)) dept.sections.set(secName, { name: secName, records: [], summary: blank() });
    const sec = dept.sections.get(secName);

    sec.records.push(row);
    add(sec.summary, row);
    add(dept.summary, row);
    add(overall, row);
  }

  const departments = [...deptMap.values()]
    .sort((a, b) => nameSort(NO_DEPT)(a.name, b.name))
    .map((d) => ({
      name: d.name,
      summary: finish(d.summary),
      sections: [...d.sections.values()]
        .sort((a, b) => nameSort(NO_SECTION)(a.name, b.name))
        .map((s) => ({
          name: s.name,
          summary: finish(s.summary),
          records: s.records.sort((a, b) => natural(a.employeeId, b.employeeId)),
        })),
    }));

  return {
    date,
    summary: finish(overall),
    departments,
  };
};

module.exports = { buildDepartmentSheet };
