// Department Daily Sheet CSV — উপরে কোম্পানি/রিপোর্ট/প্রিন্টকারীর তথ্য, তারপর কর্মী-তালিকা
export const STATUS_LABEL = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
  LEAVE: "Leave",
  INCOMPLETE: "Single Punch",
  WEEKLY_OFF: "Weekly Off",
  HOLIDAY: "Holiday",
  UPCOMING: "Upcoming",
  NO_RECORD: "Not Calculated",
};
export const statusLabel = (s) => STATUS_LABEL[s] || s || "";

export const DEPT_CSV_HEADERS = [
  "Department",
  "Section",
  "Employee ID",
  "Name",
  "Shift",
  "IN",
  "OUT",
  "Status",
  "Late (min)",
  "Early Leave (min)",
  "OT (min)",
];

const esc = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// departments: API-র departments[].sections[].records[]; keep(row) দিয়ে ফিল্টার
// Late / Early Leave / OT কলামে মিনিট সংখ্যা লেখা হয় (০ হলে ফাঁকা; OT ০ হলেও ০)
export const buildDepartmentCsvRows = (departments = [], keep = () => true) => {
  const rows = [];
  for (const dept of departments) {
    for (const sec of dept.sections) {
      for (const r of sec.records) {
        if (!keep(r)) continue;
        rows.push([
          dept.name,
          sec.name,
          r.employeeId,
          r.name,
          r.shift || "",
          r.inTime || "--",
          r.outTime || "--",
          statusLabel(r.status),
          r.lateMinutes > 0 ? r.lateMinutes : "",
          r.earlyLeaveMinutes > 0 ? r.earlyLeaveMinutes : "",
          r.overtimeMinutes || 0,
        ]);
      }
    }
  }
  return rows;
};

// meta: { company, title, printedBy, printedAt }
export const downloadDepartmentCsv = (filename, rows, meta = {}) => {
  const top = [
    [meta.company || ""],
    [meta.title || ""],
    [`Printed by: ${meta.printedBy || "-"}`, "", "", `Printed on: ${meta.printedAt || ""}`],
    [],
  ];
  const text = [...top, DEPT_CSV_HEADERS, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
