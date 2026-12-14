import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import * as XLSX from "xlsx";
import { X, FileSpreadsheet, Printer } from "lucide-react";

export const money = (n) =>
  (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" })
    : "";

export const today = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
export const monthStart = () => today().slice(0, 8) + "01";
export const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
export const errMsg = (e) => (typeof e === "string" ? e : null) || e?.response?.data?.message || e?.message || "Something went wrong";

export const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500";
export const btnPrimary =
  "inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50";
export const th = "border-b bg-slate-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-600";
export const td = "border-b px-3 py-2 text-sm";

export const Field = ({ label, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
    {children}
  </label>
);

export const Modal = ({ title, onClose, children, wide = false }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
    <div className={`my-6 w-full ${wide ? "max-w-4xl" : "max-w-lg"} rounded-xl bg-white p-5 shadow-xl`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-800">{title}</h2>
        <button type="button" onClick={onClose} className="rounded p-1 hover:bg-slate-100">
          <X size={20} />
        </button>
      </div>
      {children}
    </div>
  </div>
);

export const Alert = ({ kind = "error", children, onClose }) =>
  children ? (
    <div
      className={`flex items-start justify-between gap-3 rounded-lg p-3 text-sm ${
        kind === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"
      }`}
    >
      <span>{children}</span>
      {onClose && (
        <button type="button" onClick={onClose}>
          <X size={16} />
        </button>
      )}
    </div>
  ) : null;

export const Badge = ({ tone = "slate", children }) => {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700",
    blue: "bg-blue-100 text-blue-700",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>;
};

export const statusTone = { APPROVED: "green", PENDING: "amber", VOID: "red", PAID: "green", PARTIAL: "blue", UNPAID: "amber", PENDING_APPROVAL: "amber", CANCELLED: "red", CLEARED: "green", BOUNCED: "red" };

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
    <div>
      <h1 className="text-2xl font-bold text-slate-800">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

// ---- Excel export: sheets = [{ name, rows: [[...], ...] }]
export const exportExcel = (filename, sheets) => {
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws["!cols"] = (s.rows[0] || []).map((_, i) => ({
      wch: Math.min(40, Math.max(10, ...s.rows.map((r) => String(r[i] ?? "").length + 2))),
    }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 30));
  });
  XLSX.writeFile(wb, `${filename}.xlsx`);
};

const PAGE_STYLE = `@page { size: A4 portrait; margin: 12mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } tr { page-break-inside: avoid; }`;

// রিপোর্টের বক্স: শিরোনামসহ Excel ও PDF(Print) বাটন
export const ReportBox = ({ title, subtitle, company, onExcel, children, landscape = false }) => {
  const ref = useRef(null);
  const print = useReactToPrint({
    contentRef: ref,
    documentTitle: title,
    pageStyle: landscape ? PAGE_STYLE.replace("portrait", "landscape") : PAGE_STYLE,
  });
  return (
    <div className="space-y-3">
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onExcel} className={btnGhost}>
          <FileSpreadsheet size={16} className="text-brand-600" /> Excel
        </button>
        <button
          type="button"
          onClick={print}
          className={btnGhost}
          title="In the print dialog choose Destination = Save as PDF"
        >
          <Printer size={16} className="text-red-600" /> PDF / Print
        </button>
      </div>
      <div ref={ref} className="rounded-xl border bg-white p-5">
        <div className="mb-4 text-center">
          {company && <p className="text-base font-bold text-slate-800">{company}</p>}
          <p className="text-sm font-semibold text-slate-700">{title}</p>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
};

export const Num = ({ v, bold = false, red = false }) => (
  <span className={`tabular-nums ${bold ? "font-bold" : ""} ${red && v < 0 ? "text-red-600" : ""}`}>{money(v)}</span>
);
