// A4 Landscape প্রিন্ট / PDF লেআউট — Department → Section → Employee
const STATUS_LABEL = {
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
const STATUS_COLOR = {
  LATE: "#c2410c",
  ABSENT: "#b91c1c",
  LEAVE: "#4338ca",
  INCOMPLETE: "#7e22ce",
  UPCOMING: "#a16207",
  NO_RECORD: "#6b7280",
};

const otText = (min) => {
  const m = Math.round(min || 0);
  return m > 0 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : "";
};

const th = "border border-slate-400 bg-slate-100 px-1.5 py-1 text-center text-[10px] font-bold uppercase text-slate-700";
const td = "border border-slate-300 px-1.5 py-[3px] text-[11px]";

const Stat = ({ label, value, color }) => (
  <div className="flex-1 border-r border-slate-300 px-2 py-1 text-center last:border-r-0">
    <div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
    <div className="text-sm font-bold" style={{ color }}>{value}</div>
  </div>
);

const Counts = ({ s }) => (
  <span className="text-[10px] font-medium">
    Total {s.total} · Present {s.present} · Late {s.late} · Absent {s.absent} · Early Leave {s.earlyLeave}
    {s.leave ? ` · Leave ${s.leave}` : ""}
    {s.off ? ` · Off ${s.off}` : ""}
    {s.attendancePct !== null && s.attendancePct !== undefined ? ` · ${s.attendancePct}%` : ""}
  </span>
);

const DepartmentSheetPrint = ({ company, title, dateText, printedBy, printedByRole, printedAt, summary, departments, newPagePerDepartment = true, filterNote = "" }) => (
  <div className="bg-white p-2 text-slate-900" style={{ fontFamily: "Arial, 'Noto Sans Bengali', sans-serif" }}>
    {/* Header */}
    <div className="flex items-start justify-between border-b-2 border-emerald-700 pb-2">
      <div>
        <div className="text-xl font-extrabold uppercase tracking-wide text-emerald-800">{company || "Company"}</div>
        <div className="text-sm font-semibold text-slate-700">{title}</div>
        <div className="text-xs text-slate-600">{dateText}</div>
        {filterNote && <div className="mt-0.5 text-[10px] italic text-slate-500">{filterNote}</div>}
      </div>
      <div className="text-right text-[11px] leading-5 text-slate-700">
        <div>
          <span className="text-slate-500">Printed by:</span> <strong>{printedBy || "-"}</strong>
          {printedByRole ? ` (${printedByRole})` : ""}
        </div>
        <div>
          <span className="text-slate-500">Printed on:</span> <strong>{printedAt}</strong>
        </div>
      </div>
    </div>

    {/* Summary */}
    {summary && (
      <div className="mt-2 flex border border-slate-300">
        <Stat label="Total" value={summary.total} />
        <Stat label="Present" value={summary.present} color="#15803d" />
        <Stat label="Late" value={summary.late} color="#c2410c" />
        <Stat label="Absent" value={summary.absent} color="#b91c1c" />
        <Stat label="Early Leave" value={summary.earlyLeave} color="#7e22ce" />
        <Stat label="Leave" value={summary.leave} color="#4338ca" />
        <Stat label="Off / Holiday" value={summary.off} />
        <Stat label="Attendance" value={summary.attendancePct === null || summary.attendancePct === undefined ? "-" : `${summary.attendancePct}%`} color="#047857" />
      </div>
    )}

    {/* Department → Section → Employees */}
    {departments.map((d, di) => (
      <div key={d.name} style={{ breakBefore: newPagePerDepartment && di > 0 ? "page" : "auto" }} className="mt-3">
        <div className="flex items-center justify-between bg-emerald-700 px-2 py-1 text-white" style={{ breakAfter: "avoid" }}>
          <span className="text-xs font-bold uppercase">Department: {d.name}</span>
          <Counts s={d.summary} />
        </div>

        {d.sections.map((s) => (
          <div key={s.name} className="mt-1.5">
            <div className="flex items-center justify-between border border-slate-300 bg-slate-200 px-2 py-0.5" style={{ breakAfter: "avoid" }}>
              <span className="text-[11px] font-bold">Section: {s.name}</span>
              <Counts s={s.summary} />
            </div>
            <table className="w-full border-collapse">
              <thead style={{ display: "table-header-group" }}>
                <tr>
                  <th className={th} style={{ width: 28 }}>SL</th>
                  <th className={th} style={{ width: 70 }}>Emp ID</th>
                  <th className={th}>Name</th>
                  <th className={th} style={{ width: 70 }}>Shift</th>
                  <th className={th} style={{ width: 52 }}>IN</th>
                  <th className={th} style={{ width: 52 }}>OUT</th>
                  <th className={th} style={{ width: 86 }}>Status</th>
                  <th className={th} style={{ width: 50 }}>Late</th>
                  <th className={th} style={{ width: 76 }}>Early Leave</th>
                  <th className={th} style={{ width: 48 }}>OT</th>
                </tr>
              </thead>
              <tbody>
                {s.shown.map((r, i) => (
                  <tr key={r.employeeId} style={{ breakInside: "avoid" }}>
                    <td className={`${td} text-center text-slate-500`}>{i + 1}</td>
                    <td className={`${td} font-semibold`}>{r.employeeId}</td>
                    <td className={td}>{r.name}</td>
                    <td className={`${td} text-center`}>{r.shift || "-"}</td>
                    <td className={`${td} text-center`}>{r.inTime || "--"}</td>
                    <td className={`${td} text-center`}>{r.outTime || "--"}</td>
                    <td className={`${td} text-center font-semibold`} style={{ color: STATUS_COLOR[r.status] }}>
                      {STATUS_LABEL[r.status] || r.status}
                    </td>
                    <td className={`${td} text-center font-bold`} style={{ color: "#c2410c" }}>{r.lateMinutes > 0 ? "Late" : ""}</td>
                    <td className={`${td} text-center font-bold`} style={{ color: "#7e22ce" }}>{r.earlyLeaveMinutes > 0 ? "Early Leave" : ""}</td>
                    <td className={`${td} text-center`}>{otText(r.overtimeMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    ))}

    {!departments.length && <p className="mt-6 text-center text-sm text-slate-500">No employees to show.</p>}

    {/* Signatures */}
    <div className="mt-8 flex justify-between gap-10 text-[11px]" style={{ breakInside: "avoid" }}>
      {["Prepared by", "Checked by (HR)", "Approved by"].map((label) => (
        <div key={label} className="flex-1 border-t border-slate-500 pt-1 text-center text-slate-600">{label}</div>
      ))}
    </div>
    <div className="mt-2 text-center text-[9px] text-slate-400">
      System generated report · {company} · {printedAt}
    </div>
  </div>
);

export default DepartmentSheetPrint;
