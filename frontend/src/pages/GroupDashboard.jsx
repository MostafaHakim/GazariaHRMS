import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Users, Wallet, Receipt, RefreshCw, TrendingUp, AlertCircle } from "lucide-react";
import { useAppDispatch } from "../hooks/useAppDispatch";
import { useAppSelector } from "../hooks/useAppSelector";
import { fetchGroupDashboard } from "../features/group/groupSlice";

const money = (n) => new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT", maximumFractionDigits: 0 }).format(Number(n || 0));
const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const Stat = ({ icon: Icon, label, value, hint }) => <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><p className="text-sm text-slate-500">{label}</p><span className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><Icon size={19}/></span></div><p className="mt-3 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-400">{hint}</p></div>;

export default function GroupDashboard() {
  const [month, setMonth] = useState(currentMonth());
  const dispatch = useAppDispatch();
  const data = useAppSelector((s) => s.group.data);
  const loading = useAppSelector((s) => s.group.loading);
  const refreshing = useAppSelector((s) => s.group.refreshing);
  const [error, setError] = useState("");
  const load = useCallback(async () => { setError(""); try { await dispatch(fetchGroupDashboard(month)).unwrap(); } catch (e) { setError(e); } }, [dispatch, month]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  const companies = data?.companies || [];
  const totals = data?.totals || { employees: 0, payroll: 0, expenses: 0 };
  const maxExpense = useMemo(() => Math.max(1, ...companies.map((c) => Number(c.expenses || 0))), [companies]);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Group Dashboard</h1><p className="mt-1 text-sm text-slate-500">সব সক্রিয় কোম্পানির সম্মিলিত HR ও Finance সারাংশ</p></div><div className="flex items-center gap-2"><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/><button onClick={load} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""}/> Refresh</button></div></div>
    {error && <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17}/>{error}</div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat icon={Building2} label="Active Companies" value={companies.length} hint="বর্তমানে সক্রিয় কোম্পানি"/><Stat icon={Users} label="Total Employees" value={Number(totals.employees || 0).toLocaleString("en-BD")} hint="সব কোম্পানি মিলিয়ে"/><Stat icon={Wallet} label="Payroll Net Payable" value={money(totals.payroll)} hint={`${month} মাসের Payroll Run থেকে`}/><Stat icon={Receipt} label="Operating Expenses" value={money(totals.expenses)} hint={`${month} মাসের Accounts-এর খরচ (বেতন বাদে)`}/></div>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b px-5 py-4"><div><h2 className="font-semibold text-slate-800">Company-wise Overview</h2><p className="text-xs text-slate-500">প্রতিটি কোম্পানির আলাদা সারাংশ</p></div><TrendingUp className="text-brand-600" size={20}/></div>
      {loading ? <div className="p-10 text-center text-sm text-slate-500">Loading dashboard...</div> : companies.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">কোনো সক্রিয় কোম্পানি পাওয়া যায়নি।</div> : <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Company</th><th className="px-5 py-3 text-right">Employees</th><th className="px-5 py-3 text-right">Payroll</th><th className="px-5 py-3 text-right">Expenses (Accounts)</th><th className="px-5 py-3">Payroll Status</th></tr></thead><tbody className="divide-y divide-slate-100">{companies.map((c) => <tr key={c.company?._id} className="hover:bg-slate-50"><td className="px-5 py-4"><p className="font-semibold text-slate-800">{c.company?.name}</p><p className="text-xs text-slate-400">{c.company?.code || "—"}</p></td><td className="px-5 py-4 text-right font-medium tabular-nums">{Number(c.employees || 0).toLocaleString("en-BD")}</td><td className="px-5 py-4 text-right font-medium tabular-nums">{c.payroll ? money(c.payroll.netPayable) : "—"}</td><td className="px-5 py-4 text-right font-medium tabular-nums">{money(c.expenses)}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.payroll?.status ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{c.payroll?.status || "No payroll run"}</span></td></tr>)}</tbody></table></div>}
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-800">Expense comparison</h2><p className="mb-4 text-xs text-slate-500">{month} মাসে কোম্পানিভিত্তিক খরচ (Accounts, বেতন বাদে)</p>{loading ? <p className="text-sm text-slate-400">Loading...</p> : <div className="space-y-4">{companies.map((c) => <div key={c.company?._id}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate text-slate-600">{c.company?.name}</span><strong className="tabular-nums text-slate-800">{money(c.expenses)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(0, Math.min(100, Number(c.expenses || 0) / maxExpense * 100))}%` }}/></div></div>)}</div>}</section>
    <p className="text-xs text-slate-400">নোট: Payroll = সেই মাসের Payroll Run-এর নিট দেয়। Expenses = Accounts-এর Approved ভাউচারের খরচ, বেতন (Salary &amp; Wages) বাদে, কারণ বেতন Payroll কলামে আলাদা আছে। Accounts-এ হিসাব না থাকলে ০ দেখায়।</p>
  </div>;
}
