import { useEffect, useMemo, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import {
  Search,
  Download,
  Printer,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  fetchDepartmentSheet,
  fetchEmployeeSections,
} from "../../features/reports/reportSlice";
import {
  buildDepartmentCsvRows,
  downloadDepartmentCsv,
} from "../../utils/departmentSheetCsv";
import { downloadDepartmentXlsx } from "../../utils/departmentSheetXlsx";
import DepartmentSheetPrint from "./DepartmentSheetPrint";

const getToday = () =>
  new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

const hm = (min) => {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
const PAGE_STYLE = `
  @page { size: A4 landscape; margin: 10mm 10mm 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 9px; color: #64748b; } }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; }
`;

const stampNow = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date());

const STATUS = {
  PRESENT: { label: "Present", cls: "bg-green-100 text-green-800" },
  LATE: { label: "Late", cls: "bg-orange-100 text-orange-800" },
  ABSENT: { label: "Absent", cls: "bg-red-100 text-red-700" },
  LEAVE: { label: "Leave", cls: "bg-indigo-100 text-indigo-800" },
  INCOMPLETE: { label: "Single Punch", cls: "bg-purple-100 text-purple-800" },
  WEEKLY_OFF: { label: "Weekly Off", cls: "bg-slate-200 text-slate-700" },
  HOLIDAY: { label: "Holiday", cls: "bg-slate-200 text-slate-700" },
  UPCOMING: { label: "Upcoming", cls: "bg-yellow-100 text-yellow-800" },
  NO_RECORD: { label: "Not Calculated", cls: "bg-gray-100 text-gray-500" },
};

// স্ট্যাটাস ফিল্টার: key → (row) => boolean
const FILTERS = [
  { key: "all", label: "All", test: () => true, count: (s) => s.total },
  {
    key: "present",
    label: "Present",
    test: (r) => ["PRESENT", "LATE", "INCOMPLETE"].includes(r.status),
    count: (s) => s.present,
  },
  {
    key: "late",
    label: "Late",
    test: (r) => r.status === "LATE",
    count: (s) => s.late,
  },
  {
    key: "absent",
    label: "Absent",
    test: (r) => r.status === "ABSENT",
    count: (s) => s.absent,
  },
  {
    key: "early",
    label: "Early Leave",
    test: (r) => r.earlyLeaveMinutes > 0,
    count: (s) => s.earlyLeave,
  },
  {
    key: "single",
    label: "Single Punch",
    test: (r) => r.missingOut || r.missingIn || r.status === "INCOMPLETE",
    count: (s) => s.incomplete,
  },
  {
    key: "leave",
    label: "Leave",
    test: (r) => r.status === "LEAVE",
    count: (s) => s.leave,
  },
  {
    key: "off",
    label: "Off / Holiday",
    test: (r) => ["WEEKLY_OFF", "HOLIDAY"].includes(r.status),
    count: (s) => s.off,
  },
  {
    key: "upcoming",
    label: "Upcoming",
    test: (r) => r.status === "UPCOMING",
    count: (s) => s.upcoming,
  },
  {
    key: "norec",
    label: "Not Calculated",
    test: (r) => r.status === "NO_RECORD",
    count: (s) => s.noRecord,
  },
];

const Pill = ({ cls, children }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
    {children}
  </span>
);

const SummaryPills = ({ s }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <Pill cls="bg-green-50 text-green-700">P {s.present}</Pill>
    {s.late > 0 && (
      <Pill cls="bg-orange-50 text-orange-700">Late {s.late}</Pill>
    )}
    {s.absent > 0 && <Pill cls="bg-red-50 text-red-700">A {s.absent}</Pill>}
    {s.earlyLeave > 0 && (
      <Pill cls="bg-purple-50 text-purple-700">Early {s.earlyLeave}</Pill>
    )}
    {s.leave > 0 && (
      <Pill cls="bg-indigo-50 text-indigo-700">Leave {s.leave}</Pill>
    )}
    {s.off > 0 && <Pill cls="bg-slate-100 text-slate-600">Off {s.off}</Pill>}
    {s.attendancePct !== null && s.attendancePct !== undefined && (
      <Pill cls="bg-brand-600 text-white">{s.attendancePct}%</Pill>
    )}
  </div>
);

const DepartmentSheet = () => {
  const dispatch = useAppDispatch();
  const departments = useAppSelector((s) => s.departments.departments) || [];
  const sections = useAppSelector((s) => s.reports.sections);
  const activeCompanyId = useAppSelector((s) => s.company.activeCompanyId);
  const user = useAppSelector((s) => s.auth.user);
  const data = useAppSelector((s) => s.reports.deptSheet);
  const loading = useAppSelector((s) => s.reports.deptLoading);

  const [date, setDate] = useState(getToday());
  const [department, setDepartment] = useState("");
  const [section, setSection] = useState("");
  const [statusKey, setStatusKey] = useState("all");
  const [search, setSearch] = useState("");
  const [closed, setClosed] = useState(() => new Set());
  const [error, setError] = useState("");
  const [newPage, setNewPage] = useState(true);
  const [stamp, setStamp] = useState(stampNow());
  const printRef = useRef(null);

  const params = useMemo(
    () => ({
      date,
      ...(department ? { department } : {}),
      ...(section ? { section } : {}),
    }),
    [date, department, section],
  );

  useEffect(() => {
    dispatch(fetchEmployeeSections());
  }, [dispatch, activeCompanyId]);

  const load = async () => {
    setError("");
    try {
      await dispatch(fetchDepartmentSheet(params)).unwrap();
    } catch (e) {
      setError(e);
    }
  };

  // তারিখ / ডিপার্টমেন্ট / সেকশন বদলালে নিজে থেকেই লোড
  useEffect(() => {
    const t = setTimeout(() => {
      dispatch(fetchDepartmentSheet(params))
        .unwrap()
        .then(() => setError(""))
        .catch((e) => setError(e));
    }, 0);
    return () => clearTimeout(t);
  }, [dispatch, params, activeCompanyId]);

  const filter = FILTERS.find((f) => f.key === statusKey) || FILTERS[0];
  const q = search.trim().toLowerCase();
  const rowOk = (r) =>
    filter.test(r) &&
    (!q ||
      r.employeeId.toLowerCase().includes(q) ||
      (r.name || "").toLowerCase().includes(q));

  // ফিল্টার প্রয়োগ করে খালি সেকশন/ডিপার্টমেন্ট বাদ
  const view = useMemo(() => {
    if (!data?.departments) return [];
    return data.departments
      .map((d) => ({
        ...d,
        sections: d.sections
          ?.map((s) => ({ ...s, shown: s.records.filter(rowOk) }))
          .filter((s) => s.shown.length > 0),
      }))
      .filter((d) => d.sections.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, statusKey, q]);

  const toggle = (key) =>
    setClosed((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const allDeptKeys = (data?.departments || []).map((d) => `d:${d.name}`);
  const allClosed =
    allDeptKeys.length > 0 && allDeptKeys.every((k) => closed.has(k));
  const toggleAll = () =>
    setClosed(allClosed ? new Set() : new Set(allDeptKeys));

  // এখন স্ক্রিনে যে কর্মীরা দেখাচ্ছে (ফিল্টার/সার্চ প্রযোজ্য) তারাই CSV-তে যায়
  const shownCount = view.reduce(
    (n, d) => n + d.sections.reduce((m, s) => m + s.shown.length, 0),
    0,
  );

  const printedBy = user?.name || user?.username || "-";
  const reportTitle = `Department Daily Attendance Sheet — ${date}`;
  const filterNote = [
    department
      ? `Department: ${departments.find((x) => x._id === department)?.name || ""}`
      : "",
    section
      ? `Section: ${section === "__NONE__" ? "(No Section)" : section}`
      : "",
    statusKey !== "all" ? `Filter: ${filter.label}` : "",
    q ? `Search: "${search.trim()}"` : "",
  ]
    .filter(Boolean)
    .join("  |  ");

  const exportCSV = () => {
    if (!data?.departments) return;
    downloadDepartmentCsv(
      `department-sheet-${date}.csv`,
      buildDepartmentCsvRows(data.departments, rowOk),
      {
        company: data.company,
        title: reportTitle,
        printedBy: user?.name
          ? `${user.name}${user.role ? ` (${user.role})` : ""}`
          : printedBy,
        printedAt: stampNow(),
      },
    );
  };

  const [exporting, setExporting] = useState(false);
  const exportExcel = async () => {
    if (!data?.departments) return;
    setExporting(true);
    try {
      await downloadDepartmentXlsx(`department-sheet-${date}.xlsx`, data.departments, rowOk, {
        company: data.company,
        title: reportTitle,
        printedBy: user?.name ? `${user.name}${user.role ? ` (${user.role})` : ""}` : printedBy,
        printedAt: stampNow(),
        filterNote,
      });
    } catch (e) {
      setError(e?.message || "Excel export failed");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Department-Sheet-${date}`,
    pageStyle: PAGE_STYLE,
  });
  // প্রিন্টের মুহূর্তের সময় বসিয়ে তারপর প্রিন্ট ডায়ালগ (Save as PDF-ও এখান থেকেই)
  const startPrint = () => {
    setStamp(stampNow());
    setTimeout(() => handlePrint(), 80);
  };

  const sum = data?.summary;
  const weekday = new Date(`${date}T00:00:00+06:00`).toLocaleDateString(
    "en-GB",
    { weekday: "long", day: "2-digit", month: "short", year: "numeric" },
  );

  const cards = sum
    ? [
        { k: "all", label: "Total", v: sum.total, cls: "text-slate-800" },
        {
          k: "present",
          label: "Present",
          v: sum.present,
          cls: "text-green-700",
        },
        { k: "late", label: "Late", v: sum.late, cls: "text-orange-600" },
        { k: "absent", label: "Absent", v: sum.absent, cls: "text-red-600" },
        {
          k: "early",
          label: "Early Leave",
          v: sum.earlyLeave,
          cls: "text-purple-600",
        },
        {
          k: "single",
          label: "Single Punch",
          v: sum.incomplete,
          cls: "text-fuchsia-600",
        },
        { k: "leave", label: "Leave", v: sum.leave, cls: "text-indigo-600" },
        { k: "off", label: "Off / Holiday", v: sum.off, cls: "text-slate-500" },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Department
          </label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Section
          </label>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="">All Sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s === "__NONE__" ? "(No Section)" : s}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[180px] flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Search (ID / Name)
          </label>
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-2.5 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Employee ID বা নাম"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />{" "}
          Refresh
        </button>
        <button
          onClick={exportExcel}
          disabled={!shownCount || exporting}
          className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          <Download size={16} /> {exporting ? "Preparing…" : `Export Excel (${shownCount})`}
        </button>
        <button
          onClick={exportCSV}
          disabled={!shownCount}
          className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <Download size={16} /> CSV
        </button>
        <button
          onClick={startPrint}
          disabled={!shownCount}
          className="flex items-center gap-2 rounded-lg border border-brand-600 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-50"
        >
          <Printer size={16} /> Print / PDF
        </button>
        <label className="flex items-center gap-1.5 pb-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={newPage}
            onChange={(e) => setNewPage(e.target.checked)}
          />{" "}
          প্রতি Department নতুন পাতায়
        </label>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {sum && (
        <>
          <p className="text-sm text-slate-500">
            {weekday} · {data.company}
          </p>

          {/* Summary cards (ক্লিক করলে ফিল্টার হয়) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {cards.map((c) => (
              <button
                key={c.k}
                onClick={() => setStatusKey(statusKey === c.k ? "all" : c.k)}
                className={`rounded-xl border bg-white p-3 text-left transition hover:shadow-sm ${statusKey === c.k ? "ring-2 ring-brand-500" : ""}`}
              >
                <p className="text-xs text-slate-500">{c.label}</p>
                <p className={`text-2xl font-bold ${c.cls}`}>{c.v}</p>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border bg-white px-4 py-3 text-sm">
            <span>
              Attendance:{" "}
              <strong className="text-brand-700">
                {sum.attendancePct === null ? "-" : `${sum.attendancePct}%`}
              </strong>
            </span>
            <span>
              Total OT:{" "}
              <strong className="text-brand-700">
                {hm(sum.overtimeMinutes)}
              </strong>
            </span>
            {sum.upcoming > 0 && (
              <span>
                Shift not started:{" "}
                <strong className="text-yellow-700">{sum.upcoming}</strong>
              </span>
            )}
            {sum.noRecord > 0 && (
              <span className="text-amber-700">
                Not calculated: <strong>{sum.noRecord}</strong> (আগে Daily
                Calculate চালান)
              </span>
            )}
          </div>

          {/* Status chips */}
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setStatusKey(f.key)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${statusKey === f.key ? "tab-on border-brand-600 bg-brand-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
              >
                {f.label} <span className="opacity-75">({f.count(sum)})</span>
              </button>
            ))}
            <button
              onClick={toggleAll}
              className="ml-auto flex items-center gap-1 rounded-lg border bg-white px-3 py-1 text-xs hover:bg-slate-50"
            >
              {allClosed ? (
                <ChevronsUpDown size={14} />
              ) : (
                <ChevronsDownUp size={14} />
              )}{" "}
              {allClosed ? "Expand all" : "Collapse all"}
            </button>
          </div>
        </>
      )}

      {/* Department → Section → Employee */}
      {view.map((d) => {
        const dKey = `d:${d.name}`;
        const dClosed = closed.has(dKey);
        return (
          <div
            key={d.name}
            className="overflow-hidden rounded-xl border bg-white"
          >
            <button
              onClick={() => toggle(dKey)}
              className="flex w-full flex-wrap items-center justify-between gap-2 border-b bg-emerald-50 px-4 py-3 text-left"
            >
              <span className="flex items-center gap-2 font-semibold text-slate-800">
                {dClosed ? (
                  <ChevronRight size={18} />
                ) : (
                  <ChevronDown size={18} />
                )}
                {d.name}
                <span className="text-sm font-normal text-slate-500">
                  ({d.summary.total} জন · {d.sections.length} section)
                </span>
              </span>
              <SummaryPills s={d.summary} />
            </button>

            {!dClosed &&
              d.sections.map((s) => {
                const sKey = `s:${d.name}|${s.name}`;
                const sClosed = closed.has(sKey);
                return (
                  <div key={s.name} className="border-b last:border-b-0">
                    <button
                      onClick={() => toggle(sKey)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2 text-left"
                    >
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        {sClosed ? (
                          <ChevronRight size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                        {s.name}
                        <span className="font-normal text-slate-500">
                          ({s.summary.total})
                        </span>
                      </span>
                      <SummaryPills s={s.summary} />
                    </button>

                    {!sClosed && (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[980px] text-left text-sm">
                          <thead className="text-xs uppercase text-slate-500">
                            <tr>
                              <th className="p-2 pl-4">#</th>
                              <th className="p-2">ID</th>
                              <th className="p-2">Name</th>
                              <th className="p-2">Designation</th>
                              <th className="p-2">Shift</th>
                              <th className="p-2">IN</th>
                              <th className="p-2">OUT</th>
                              <th className="p-2">Status</th>
                              <th className="p-2">Late</th>
                              <th className="p-2">Early Leave</th>
                              <th className="p-2">OT</th>
                              <th className="p-2">Note</th>
                            </tr>
                          </thead>
                          <tbody>
                            {s.shown.map((r, i) => {
                              const st = STATUS[r.status] || STATUS.NO_RECORD;
                              return (
                                <tr
                                  key={r.employeeId}
                                  className={`border-t ${r.status === "ABSENT" ? "bg-red-50/50" : ""}`}
                                >
                                  <td className="p-2 pl-4 text-slate-400">
                                    {i + 1}
                                  </td>
                                  <td className="p-2 font-medium">
                                    {r.employeeId}
                                  </td>
                                  <td className="p-2">{r.name}</td>
                                  <td className="p-2 text-slate-500">
                                    {r.designation || "-"}
                                  </td>
                                  <td className="p-2" title={r.shiftTime}>
                                    {r.shift || "-"}
                                  </td>
                                  <td
                                    className={`p-2 ${r.missingIn ? "font-semibold text-purple-700" : ""}`}
                                  >
                                    {r.inTime ||
                                      (r.missingIn ? "missing" : "--")}
                                  </td>
                                  <td
                                    className={`p-2 ${r.missingOut ? "font-semibold text-purple-700" : ""}`}
                                  >
                                    {r.outTime ||
                                      (r.missingOut ? "missing" : "--")}
                                  </td>
                                  <td className="p-2">
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}
                                    >
                                      {st.label}
                                    </span>
                                  </td>
                                  <td className="p-2">
                                    {r.lateMinutes > 0 ? (
                                      <span
                                        title={`${r.lateMinutes} min`}
                                        className="rounded bg-orange-100 px-1.5 py-0.5 text-xs font-semibold text-orange-700"
                                      >
                                        Late
                                      </span>
                                    ) : (
                                      <span className="text-slate-300">-</span>
                                    )}
                                  </td>
                                  <td className="p-2">
                                    {r.earlyLeaveMinutes > 0 ? (
                                      <span
                                        title={`${r.earlyLeaveMinutes} min`}
                                        className="rounded bg-purple-100 px-1.5 py-0.5 text-xs font-semibold text-purple-700"
                                      >
                                        Early Leave
                                      </span>
                                    ) : (
                                      <span className="text-slate-300">-</span>
                                    )}
                                  </td>
                                  <td
                                    className={`p-2 ${r.overtimeMinutes > 0 ? "font-medium text-brand-700" : "text-slate-300"}`}
                                  >
                                    {r.overtimeMinutes > 0
                                      ? hm(r.overtimeMinutes)
                                      : "-"}
                                  </td>
                                  <td className="p-2 text-xs text-slate-500">
                                    {[
                                      r.missingOut ? "OUT punch নেই" : "",
                                      r.missingIn ? "IN punch নেই" : "",
                                      r.manual ? "Manual edit" : "",
                                      r.remarks,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="border-t bg-slate-50 text-xs font-semibold text-slate-700">
                              <td className="p-2 pl-4" colSpan={8}>
                                Section total ({s.summary.total})
                              </td>
                              <td className="p-2 text-orange-600">
                                {s.summary.late || "-"}
                              </td>
                              <td className="p-2 text-purple-600">
                                {s.summary.earlyLeave || "-"}
                              </td>
                              <td className="p-2 text-brand-700">
                                {s.summary.overtimeMinutes
                                  ? hm(s.summary.overtimeMinutes)
                                  : "-"}
                              </td>
                              <td className="p-2" />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        );
      })}

      {/* প্রিন্ট / PDF লেআউট (স্ক্রিনে লুকানো) */}
      <div style={{ display: "none" }}>
        <div ref={printRef}>
          <DepartmentSheetPrint
            company={data?.company}
            title="Department Daily Attendance Sheet"
            dateText={weekday}
            printedBy={user?.name || user?.username}
            printedByRole={user?.role}
            printedAt={stamp}
            summary={sum}
            departments={view}
            newPagePerDepartment={newPage}
            filterNote={filterNote}
          />
        </div>
      </div>

      {data && view.length === 0 && (
        <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">
          {data.departments?.length
            ? "এই ফিল্টারে কোনো কর্মী নেই।"
            : "এই তারিখে কোনো কর্মী পাওয়া যায়নি।"}
        </p>
      )}
    </div>
  );
};

export default DepartmentSheet;
