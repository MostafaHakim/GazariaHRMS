import { statusLabel } from "./departmentSheetCsv";

// Department Daily Sheet — ফরম্যাট করা Excel (.xlsx)
// Sheet 1 "Daily Sheet": ডিপার্টমেন্ট → সেকশন অনুযায়ী সাজানো, প্রিন্টের জন্য প্রস্তুত (A4 landscape, হেডার প্রতি পাতায়)
// Sheet 2 "Data": একই কর্মী-তালিকা সমতল টেবিলে (ফিল্টার/পিভটের জন্য)
// Late / Early Leave / OT ঘরে মিনিট সংখ্যা (যেমন "12 min"); ঘরের মান সংখ্যাই, তাই যোগ-ফিল্টার করা যায়।

const GREEN = "FF173C38";
const GREEN_LIGHT = "FFEAF2EF";
const LINE = "FFCBD5E1";
const MIN_FMT = '0" min";-0" min";'; // ০ হলে ঘর ফাঁকা দেখায়

const STATUS_STYLE = {
  PRESENT: ["FFDCFCE7", "FF166534"],
  LATE: ["FFFFEDD5", "FF9A3412"],
  ABSENT: ["FFFEE2E2", "FFB91C1C"],
  LEAVE: ["FFE0E7FF", "FF3730A3"],
  INCOMPLETE: ["FFF3E8FF", "FF6B21A8"],
  WEEKLY_OFF: ["FFE2E8F0", "FF334155"],
  HOLIDAY: ["FFE2E8F0", "FF334155"],
  UPCOMING: ["FFFEF9C3", "FF854D0E"],
  NO_RECORD: ["FFF3F4F6", "FF6B7280"],
};

const COLS = [
  { header: "SL", width: 6, align: "center" },
  { header: "Emp ID", width: 12, align: "center" },
  { header: "Name", width: 30, align: "left" },
  { header: "Shift", width: 16, align: "center" },
  { header: "IN", width: 11, align: "center" },
  { header: "OUT", width: 11, align: "center" },
  { header: "Status", width: 15, align: "center" },
  { header: "Late", width: 12, align: "center" },
  { header: "Early Leave", width: 14, align: "center" },
  { header: "OT", width: 11, align: "center" },
];
const N = COLS.length;

const border = { style: "thin", color: { argb: LINE } };
const allBorders = { top: border, left: border, bottom: border, right: border };
const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

const sum = (rows, k) => rows.reduce((n, r) => n + (Number(r[k]) || 0), 0);
const count = (rows) => ({
  total: rows.length,
  present: rows.filter((r) => ["PRESENT", "LATE", "INCOMPLETE"].includes(r.status)).length,
  late: rows.filter((r) => r.status === "LATE").length,
  absent: rows.filter((r) => r.status === "ABSENT").length,
  earlyLeave: rows.filter((r) => r.earlyLeaveMinutes > 0).length,
  single: rows.filter((r) => r.status === "INCOMPLETE").length,
  leave: rows.filter((r) => r.status === "LEAVE").length,
  off: rows.filter((r) => ["WEEKLY_OFF", "HOLIDAY"].includes(r.status)).length,
});

// departments: API-র departments[].sections[].records[]; keep(row) দিয়ে ফিল্টার
// meta: { company, title, printedBy, printedAt, filterNote }
export const downloadDepartmentXlsx = async (filename, departments = [], keep = () => true, meta = {}) => {
  const mod = await import("exceljs");
  const ExcelJS = mod.default || mod;

  // ফিল্টার প্রয়োগ করে খালি সেকশন/ডিপার্টমেন্ট বাদ
  const tree = departments
    .map((d) => ({
      name: d.name,
      sections: d.sections
        .map((s) => ({ name: s.name, records: s.records.filter(keep) }))
        .filter((s) => s.records.length),
    }))
    .filter((d) => d.sections.length);
  const all = tree.flatMap((d) => d.sections.flatMap((s) => s.records));

  const wb = new ExcelJS.Workbook();
  wb.creator = "Gazaria HRMS";
  wb.created = new Date();

  // ================= Sheet 1: Daily Sheet =================
  const ws = wb.addWorksheet("Daily Sheet", {
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: "&L&8Gazaria HRMS&R&8Page &P of &N" },
    views: [{ showGridLines: false }],
  });
  COLS.forEach((c, i) => { ws.getColumn(i + 1).width = c.width; });

  const merged = (r, c1, c2, value, style = {}) => {
    ws.mergeCells(r, c1, r, c2);
    const cell = ws.getCell(r, c1);
    cell.value = value;
    Object.assign(cell, style);
    return cell;
  };

  // --- শিরোনাম ---
  let r = 1;
  merged(r, 1, N, meta.company || "", { font: { name: "Calibri", size: 18, bold: true, color: { argb: GREEN } }, alignment: { horizontal: "center", vertical: "middle" } });
  ws.getRow(r).height = 28;
  r += 1;
  merged(r, 1, N, meta.title || "Department Daily Attendance Sheet", { font: { name: "Calibri", size: 12, bold: true, color: { argb: "FF334155" } }, alignment: { horizontal: "center", vertical: "middle" } });
  ws.getRow(r).height = 20;
  r += 1;
  const bottomLine = { bottom: { style: "medium", color: { argb: GREEN } } };
  merged(r, 1, 5, `Printed by: ${meta.printedBy || "-"}`, { font: { size: 9, color: { argb: "FF64748B" } }, alignment: { horizontal: "left" }, border: bottomLine });
  merged(r, 6, N, `Printed on: ${meta.printedAt || ""}`, { font: { size: 9, color: { argb: "FF64748B" } }, alignment: { horizontal: "right" }, border: bottomLine });
  r += 1;
  if (meta.filterNote) {
    merged(r, 1, N, meta.filterNote, { font: { size: 9, italic: true, color: { argb: "FF64748B" } }, alignment: { horizontal: "left" } });
    r += 1;
  }
  r += 1; // ফাঁকা লাইন

  // --- সারসংক্ষেপ (এক্সপোর্টে যাওয়া কর্মীদের হিসাব) ---
  const c = count(all);
  const tiles = [
    [1, 2, "TOTAL", c.total, "FF1E293B"],
    [3, 3, "PRESENT", c.present, "FF166534"],
    [4, 4, "LATE", c.late, "FF9A3412"],
    [5, 5, "ABSENT", c.absent, "FFB91C1C"],
    [6, 6, "EARLY LEAVE", c.earlyLeave, "FF6D28D9"],
    [7, 7, "SINGLE PUNCH", c.single, "FF6B21A8"],
    [8, 8, "LEAVE", c.leave, "FF3730A3"],
    [9, 9, "OFF / HOLIDAY", c.off, "FF475569"],
    [10, 10, "TOTAL OT", sum(all, "overtimeMinutes"), "FF15803D"],
  ];
  tiles.forEach(([c1, c2, label, val, color]) => {
    merged(r, c1, c2, label, { font: { size: 8, bold: true, color: { argb: "FF64748B" } }, alignment: { horizontal: "center" }, fill: fill("FFF8FAFC"), border: { top: border, left: border, right: border } });
    merged(r + 1, c1, c2, val, { font: { size: 14, bold: true, color: { argb: color } }, alignment: { horizontal: "center", vertical: "middle" }, fill: fill("FFF8FAFC"), border: { bottom: border, left: border, right: border }, numFmt: label === "TOTAL OT" ? '0" min"' : "0" });
  });
  ws.getRow(r + 1).height = 24;
  r += 3;

  // --- কলামের হেডার (ফ্রিজ + প্রতি পাতায় প্রিন্টে পুনরাবৃত্তি) ---
  const headerRow = r;
  COLS.forEach((col, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = fill(GREEN);
    cell.alignment = { horizontal: col.align, vertical: "middle" };
    cell.border = allBorders;
  });
  ws.getRow(r).height = 22;
  ws.views = [{ state: "frozen", ySplit: headerRow, showGridLines: false }];
  ws.pageSetup.printTitlesRow = `${headerRow}:${headerRow}`;
  r += 1;

  // --- ডিপার্টমেন্ট → সেকশন → কর্মী ---
  tree.forEach((dept) => {
    const dRows = dept.sections.flatMap((s) => s.records);
    const dc = count(dRows);
    merged(r, 1, N, `DEPARTMENT: ${dept.name}    |    Total ${dc.total}  ·  Present ${dc.present}  ·  Late ${dc.late}  ·  Absent ${dc.absent}  ·  Leave ${dc.leave}`, {
      font: { bold: true, size: 11, color: { argb: "FFFFFFFF" } },
      fill: fill("FF2F6F5E"),
      alignment: { horizontal: "left", vertical: "middle", indent: 1 },
      border: allBorders,
    });
    ws.getRow(r).height = 22;
    r += 1;

    dept.sections.forEach((sec) => {
      merged(r, 1, N, `Section: ${sec.name}  (${sec.records.length})`, {
        font: { bold: true, size: 10, color: { argb: GREEN } },
        fill: fill(GREEN_LIGHT),
        alignment: { horizontal: "left", vertical: "middle", indent: 1 },
        border: allBorders,
      });
      ws.getRow(r).height = 18;
      r += 1;

      sec.records.forEach((rec, idx) => {
        const vals = [
          idx + 1,
          rec.employeeId,
          rec.name,
          rec.shift || "",
          rec.inTime || "--",
          rec.outTime || "--",
          statusLabel(rec.status),
          rec.lateMinutes > 0 ? rec.lateMinutes : 0,
          rec.earlyLeaveMinutes > 0 ? rec.earlyLeaveMinutes : 0,
          rec.overtimeMinutes > 0 ? rec.overtimeMinutes : 0,
        ];
        const zebra = idx % 2 === 1 ? fill("FFF8FAFC") : undefined;
        vals.forEach((v, i) => {
          const cell = ws.getCell(r, i + 1);
          cell.value = v;
          cell.font = { size: 10 };
          cell.alignment = { horizontal: COLS[i].align, vertical: "middle", indent: i === 2 ? 1 : 0 };
          cell.border = allBorders;
          if (zebra) cell.fill = zebra;
        });
        // স্ট্যাটাসের রঙ
        const st = STATUS_STYLE[rec.status];
        if (st) {
          const sc = ws.getCell(r, 7);
          sc.fill = fill(st[0]);
          sc.font = { size: 10, bold: true, color: { argb: st[1] } };
        }
        // মিনিটের ঘর
        [[8, rec.lateMinutes, "FFC2410C"], [9, rec.earlyLeaveMinutes, "FF6D28D9"], [10, rec.overtimeMinutes, "FF15803D"]].forEach(([col, m, color]) => {
          const mc = ws.getCell(r, col);
          mc.numFmt = MIN_FMT;
          if (m > 0) mc.font = { size: 10, bold: true, color: { argb: color } };
        });
        ws.getRow(r).height = 17;
        r += 1;
      });
    });

    // ডিপার্টমেন্ট মোট
    merged(r, 1, 7, `${dept.name} — total (${dc.total} employees)`, {
      font: { bold: true, size: 10, color: { argb: GREEN } },
      fill: fill(GREEN_LIGHT),
      alignment: { horizontal: "right", vertical: "middle", indent: 1 },
      border: allBorders,
    });
    [[8, "lateMinutes"], [9, "earlyLeaveMinutes"], [10, "overtimeMinutes"]].forEach(([col, key]) => {
      const cell = ws.getCell(r, col);
      cell.value = sum(dRows, key);
      cell.numFmt = MIN_FMT;
      cell.font = { bold: true, size: 10, color: { argb: GREEN } };
      cell.fill = fill(GREEN_LIGHT);
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = allBorders;
    });
    ws.getRow(r).height = 19;
    r += 2; // ডিপার্টমেন্টের মাঝে ফাঁকা লাইন
  });

  if (tree.length > 1) {
    merged(r, 1, 7, `GRAND TOTAL (${all.length} employees)`, {
      font: { bold: true, size: 11, color: { argb: "FFFFFFFF" } },
      fill: fill(GREEN),
      alignment: { horizontal: "right", vertical: "middle", indent: 1 },
      border: allBorders,
    });
    [[8, "lateMinutes"], [9, "earlyLeaveMinutes"], [10, "overtimeMinutes"]].forEach(([col, key]) => {
      const cell = ws.getCell(r, col);
      cell.value = sum(all, key);
      cell.numFmt = MIN_FMT;
      cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = fill(GREEN);
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.border = allBorders;
    });
    ws.getRow(r).height = 22;
  }

  // ================= Sheet 2: Data (ফিল্টার/পিভটের জন্য) =================
  const wd = wb.addWorksheet("Data", { views: [{ state: "frozen", ySplit: 1 }] });
  const dataCols = [
    ["Department", 22], ["Section", 20], ["Emp ID", 12], ["Name", 30], ["Shift", 16],
    ["IN", 11], ["OUT", 11], ["Status", 15], ["Late (min)", 11], ["Early Leave (min)", 16], ["OT (min)", 10],
  ];
  dataCols.forEach(([h, w], i) => {
    wd.getColumn(i + 1).width = w;
    const cell = wd.getCell(1, i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = fill(GREEN);
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = allBorders;
  });
  wd.getRow(1).height = 20;
  let dr = 2;
  tree.forEach((d) => d.sections.forEach((s) => s.records.forEach((rec) => {
    [d.name, s.name, rec.employeeId, rec.name, rec.shift || "", rec.inTime || "", rec.outTime || "", statusLabel(rec.status), rec.lateMinutes || 0, rec.earlyLeaveMinutes || 0, rec.overtimeMinutes || 0]
      .forEach((v, i) => {
        const cell = wd.getCell(dr, i + 1);
        cell.value = v;
        cell.border = allBorders;
        cell.alignment = { horizontal: i === 3 || i === 0 || i === 1 ? "left" : "center" };
      });
    dr += 1;
  })));
  wd.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: dataCols.length } };

  // ================= ডাউনলোড =================
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
