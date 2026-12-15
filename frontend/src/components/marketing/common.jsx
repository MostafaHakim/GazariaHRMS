import { money } from "../accounts/common";

export const STATUS_META = {
  DRAFT: { label: "Draft", cls: "bg-slate-100 text-slate-700" },
  CONFIRMED: { label: "Confirmed", cls: "bg-blue-100 text-blue-700" },
  IN_PRODUCTION: { label: "In production", cls: "bg-amber-100 text-amber-800" },
  READY: { label: "Ready", cls: "bg-teal-100 text-teal-700" },
  PARTIAL_DELIVERED: { label: "Partly delivered", cls: "bg-violet-100 text-violet-700" },
  DELIVERED: { label: "Delivered", cls: "bg-emerald-100 text-emerald-700" },
  ON_HOLD: { label: "On hold", cls: "bg-orange-100 text-orange-700" },
  CANCELLED: { label: "Cancelled", cls: "bg-red-100 text-red-700" },
};

export const STATUS_ORDER = ["DRAFT", "CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "DELIVERED", "ON_HOLD", "CANCELLED"];

export const StatusBadge = ({ status }) => {
  const m = STATUS_META[status] || { label: status, cls: "bg-slate-100 text-slate-700" };
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${m.cls}`}>{m.label}</span>;
};

export const CONSTRUCTIONS = [
  { value: "KNITTED", label: "Knitted" },
  { value: "WOVEN", label: "Woven" },
  { value: "BRAIDED", label: "Braided" },
  { value: "JACQUARD", label: "Jacquard" },
  { value: "DRAWCORD", label: "Drawcord" },
  { value: "OTHER", label: "Other" },
];
export const UNITS = ["YDS", "MTR", "PCS", "KG", "ROLL", "GROSS"];
export const CURRENCIES = ["BDT", "USD", "EUR"];
export const constructionLabel = (v) => CONSTRUCTIONS.find((c) => c.value === v)?.label || v;

export const qty = (n) => (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 4 });
export const withCur = (n, cur = "BDT") => `${cur} ${money(n)}`;

// অগ্রগতির বার
export const ProgressBar = ({ value = 0 }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
      <div className={`h-full ${value >= 100 ? "bg-emerald-500" : "bg-brand-600"}`} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
    <span className="text-xs tabular-nums text-slate-500">{value}%</span>
  </div>
);
