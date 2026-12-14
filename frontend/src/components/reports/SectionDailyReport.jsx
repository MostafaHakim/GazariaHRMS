import { useEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { FileSpreadsheet, Printer, Search } from "lucide-react";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  fetchSectionReport,
  exportSectionReport,
} from "../../features/reports/reportSlice";

const getToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const PAGE_STYLE = `
  @page { size: A4 landscape; margin: 10mm; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; }
`;

const th =
  "border border-slate-300 bg-slate-300 px-2 py-1.5 text-center text-xs font-semibold text-white";
const td = "border border-slate-300 px-2 py-1 text-sm";

const SectionDailyReport = ({ companyName = "" }) => {
  const dispatch = useAppDispatch();
  const [date, setDate] = useState(getToday());
  const data = useAppSelector((s) => s.reports.sectionReport);
  const loading = useAppSelector((s) => s.reports.sectionLoading);
  const exporting = useAppSelector((s) => s.reports.exporting);
  const [error, setError] = useState("");
  const printRef = useRef(null);

  const load = async (d = date) => {
    setError("");
    try {
      await dispatch(fetchSectionReport(d)).unwrap();
    } catch (err) {
      setError(err);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => load(date), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `section-report-${date}`,
    pageStyle: PAGE_STYLE,
  });

  const exportExcel = async () => {
    setError("");
    try {
      await dispatch(exportSectionReport(date)).unwrap();
    } catch {
      setError("Could not download Excel");
    }
  };

  const t = data?.totals;
  const shifts = data?.upcomingShifts || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4 ">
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
        <button
          onClick={() => load()}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          <Search size={16} />
          {loading ? "Loading..." : "Load Report"}
        </button>
        {data && (
          <>
            <button
              onClick={exportExcel}
              disabled={exporting}
              className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <FileSpreadsheet size={16} className="text-brand-600" />
              {exporting ? "..." : "Excel"}
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50"
              title="In the print dialog choose Destination = Save as PDF"
            >
              <Printer size={16} className="text-red-600" />
              PDF / Print
            </button>
          </>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {data && t?.noRecord > 0 && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Attendance has not been calculated for {t.noRecord} employee(s) on
          this date — run Calculate from the Daily Attendance page and reload.
        </div>
      )}

      {data && (
        <div ref={printRef} className="rounded-xl border bg-white p-5">
          <div className="mb-4 text-center">
            <h2 className="text-lg font-bold text-slate-800">
              {companyName || data.company}
            </h2>
            <p className="text-sm font-medium text-slate-600">
              Section-wise Daily Attendance Report — {data.date}
            </p>
          </div>

          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={`${th} text-left`}>Section</th>
                <th className={th}>Total</th>
                <th className={th}>Present</th>
                <th className={th}>Late</th>
                {shifts.map((n) => (
                  <th key={n} className={`${th} !bg-indigo-700 !text-white`}>
                    {n}
                  </th>
                ))}
                <th className={th}>Absent</th>
                <th className={th}>Leave</th>
                <th className={th}>Off / Holiday</th>
              </tr>
            </thead>
            <tbody>
              {data.sections.map((s) => (
                <tr key={s.section}>
                  <td className={`${td} font-medium`}>{s.section}</td>
                  <td className={`${td} text-center`}>{s.total}</td>
                  <td className={`${td} text-center`}>{s.present}</td>
                  <td className={`${td} text-center`}>{s.late}</td>
                  {shifts.map((n) => (
                    <td key={n} className={`${td} text-center text-indigo-700`}>
                      {s.upcoming?.[n] || 0}
                    </td>
                  ))}
                  <td
                    className={`${td} text-center ${s.absent ? "font-semibold text-red-600" : ""}`}
                  >
                    {s.absent}
                  </td>
                  <td className={`${td} text-center`}>{s.leave}</td>
                  <td className={`${td} text-center`}>{s.off}</td>
                </tr>
              ))}
              {!data.sections.length && (
                <tr>
                  <td
                    colSpan={7 + shifts.length}
                    className={`${td} text-center text-slate-500`}
                  >
                    No employees on this date
                  </td>
                </tr>
              )}
              {t && (
                <tr className="bg-slate-100 font-bold">
                  <td className={td}>TOTAL</td>
                  <td className={`${td} text-center`}>{t.total}</td>
                  <td className={`${td} text-center`}>{t.present}</td>
                  <td className={`${td} text-center`}>{t.late}</td>
                  {shifts.map((n) => (
                    <td key={n} className={`${td} text-center`}>
                      {t.upcoming?.[n] || 0}
                    </td>
                  ))}
                  <td className={`${td} text-center`}>{t.absent}</td>
                  <td className={`${td} text-center`}>{t.leave}</td>
                  <td className={`${td} text-center`}>{t.off}</td>
                </tr>
              )}
            </tbody>
          </table>
          {shifts.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              {shifts.join(" / ")} column = employees rostered for a shift that
              has not started yet (not counted as absent). Present includes late
              and currently-in employees.
            </p>
          )}

          <ListTable
            title={`Absent List (${data.absentList.length})`}
            rows={data.absentList}
            withLate={false}
          />
          <ListTable
            title={`Late List (${data.lateList.length})`}
            rows={data.lateList}
            withLate
          />
        </div>
      )}
    </div>
  );
};

const ListTable = ({ title, rows, withLate }) => (
  <div className="mt-6">
    <h3 className="mb-2 text-sm font-bold text-slate-800">{title}</h3>
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className={`${th} text-left`}>Section</th>
          <th className={th}>ID</th>
          <th className={`${th} text-left`}>Name</th>
          <th className={`${th} text-left`}>Department</th>
          <th className={`${th} text-left`}>Designation</th>
          <th className={th}>Shift</th>
          {withLate && <th className={th}>In Time</th>}
          {withLate && <th className={th}>Late (min)</th>}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td
              colSpan={withLate ? 8 : 6}
              className={`${td} text-center text-slate-500`}
            >
              None
            </td>
          </tr>
        )}
        {rows.map((r, i) => (
          <tr key={`${r.employeeId}-${i}`}>
            <td className={td}>{r.section}</td>
            <td className={`${td} text-center`}>{r.employeeId}</td>
            <td className={td}>{r.name}</td>
            <td className={td}>{r.department}</td>
            <td className={td}>{r.designation}</td>
            <td className={`${td} text-center`}>{r.shift}</td>
            {withLate && <td className={`${td} text-center`}>{r.inTime}</td>}
            {withLate && (
              <td className={`${td} text-center`}>{r.lateMinutes}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default SectionDailyReport;
