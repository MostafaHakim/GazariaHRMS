import { useEffect, useState } from "react";
import {
  FileBarChart,
  Download,
  Search,
  Clock,
  Building2,
  AlertTriangle,
} from "lucide-react";
import SectionDailyReport from "../components/reports/SectionDailyReport";
import DepartmentSheet from "../components/reports/DepartmentSheet";
import { useAppDispatch } from "../hooks/useAppDispatch";
import { useAppSelector } from "../hooks/useAppSelector";
import { fetchDepartments } from "../features/departments/departmentSlice";
import { fetchOtLateReport } from "../features/reports/reportSlice";

const formatDuration = (minutes = 0) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
};

const downloadCSV = (filename, headers, rows) => {
  const escape = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.join(","),
    ...rows.map((row) => row.map(escape).join(",")),
  ];
  const blob = new Blob(["\ufeff" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const getCurrentMonth = () => {
  const now = new Date();
  const bd = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return bd.toISOString().slice(0, 7);
};

const TAB = {
  SECTION: "section",
  DEPT: "department",
  OT: "ot",
  LATE: "late",
};

const Reports = () => {
  const dispatch = useAppDispatch();

  const [tab, setTab] = useState(TAB.SECTION);
  const [month, setMonth] = useState(getCurrentMonth());
  const [error, setError] = useState("");
  const otLateData = useAppSelector((s) => s.reports.otLate);
  const loading = useAppSelector((s) => s.reports.otLateLoading);

  useEffect(() => {
    dispatch(fetchDepartments({ status: "active" }));
  }, [dispatch]);

  const loadOtLate = async (type) => {
    setError("");
    try {
      await dispatch(fetchOtLateReport({ month, type })).unwrap();
    } catch (err) {
      setError(err);
    }
  };

  const handleLoad = () => {
    if (tab === TAB.OT) loadOtLate("ot");
    else loadOtLate("late");
  };

  const exportOtLateCSV = () => {
    if (!otLateData?.data) return;
    const isOt = tab === TAB.OT;
    const headers = isOt
      ? [
          "Employee ID",
          "Name",
          "OT Days",
          "Total OT (min)",
          "Total OT",
          "Present Days",
        ]
      : [
          "Employee ID",
          "Name",
          "Late Days",
          "Total Late (min)",
          "Total Late",
          "Present Days",
        ];
    const rows = otLateData.data.map((r) =>
      isOt
        ? [
            r.employeeId,
            r.employeeName,
            r.otDays,
            r.totalOvertimeMinutes,
            formatDuration(r.totalOvertimeMinutes),
            r.presentDays,
          ]
        : [
            r.employeeId,
            r.employeeName,
            r.lateDays,
            r.totalLateMinutes,
            formatDuration(r.totalLateMinutes),
            r.presentDays,
          ],
    );
    downloadCSV(
      `${isOt ? "ot" : "late"}-report-${month}.csv`,
      headers,
      rows,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
          <FileBarChart className="text-brand-600" size={26} />
          Reports
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Department → Section daily sheet, OT &amp; Late reports with Excel / CSV export
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab(TAB.SECTION)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === TAB.SECTION
              ? "tab-on bg-brand-600 text-white"
              : "border bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Building2 size={16} />
          Section Daily Report
        </button>
        <button
          onClick={() => setTab(TAB.DEPT)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === TAB.DEPT
              ? "tab-on bg-brand-600 text-white"
              : "border bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Building2 size={16} />
          Department Daily Sheet
        </button>
        <button
          onClick={() => setTab(TAB.OT)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === TAB.OT
              ? "tab-on bg-brand-600 text-white"
              : "border bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Clock size={16} />
          OT Summary
        </button>
        <button
          onClick={() => setTab(TAB.LATE)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === TAB.LATE
              ? "tab-on bg-brand-600 text-white"
              : "border bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <AlertTriangle size={16} />
          Late Report
        </button>
      </div>

      {tab === TAB.SECTION && <SectionDailyReport />}
      {tab === TAB.DEPT && <DepartmentSheet />}

      {/* Filters */}
      {(tab === TAB.OT || tab === TAB.LATE) && (
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Month
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          />
        </div>

        <button
          onClick={handleLoad}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          <Search size={16} />
          {loading ? "Loading..." : "Load Report"}
        </button>

        {otLateData?.data?.length > 0 && (
          <button
            onClick={exportOtLateCSV}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50"
          >
            <Download size={16} />
            Export CSV
          </button>
        )}
      </div>
      )}

      {(tab === TAB.OT || tab === TAB.LATE) && error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* OT / Late Report */}
      {(tab === TAB.OT || tab === TAB.LATE) && otLateData && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 rounded-xl border bg-white p-4 text-sm">
            <span>
              Employees: <strong>{otLateData.totals?.employees}</strong>
            </span>
            {tab === TAB.OT && (
              <span>
                Total OT:{" "}
                <strong>
                  {formatDuration(otLateData.totals?.overtimeMinutes)}
                </strong>
              </span>
            )}
            {tab === TAB.LATE && (
              <span>
                Total Late:{" "}
                <strong>
                  {formatDuration(otLateData.totals?.lateMinutes)}
                </strong>
              </span>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Employee ID</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Present Days</th>
                  {tab === TAB.OT ? (
                    <>
                      <th className="p-3">OT Days</th>
                      <th className="p-3">Total OT</th>
                    </>
                  ) : (
                    <>
                      <th className="p-3">Late Days</th>
                      <th className="p-3">Total Late</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {otLateData.data?.map((r, i) => (
                  <tr key={r.employeeId} className="border-t">
                    <td className="p-3">{i + 1}</td>
                    <td className="p-3 font-medium">{r.employeeId}</td>
                    <td className="p-3">{r.employeeName}</td>
                    <td className="p-3">{r.presentDays}</td>
                    {tab === TAB.OT ? (
                      <>
                        <td className="p-3">{r.otDays}</td>
                        <td className="p-3 font-medium text-brand-700">
                          {formatDuration(r.totalOvertimeMinutes)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="p-3">{r.lateDays}</td>
                        <td className="p-3 font-medium text-orange-600">
                          {formatDuration(r.totalLateMinutes)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!otLateData.data?.length && (
              <p className="p-8 text-center text-sm text-slate-500">
                No data for this month.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
