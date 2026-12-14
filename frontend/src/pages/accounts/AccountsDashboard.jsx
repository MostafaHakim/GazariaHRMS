import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, ArrowDownCircle, ArrowUpCircle, HandCoins, Receipt, ClipboardCheck, CalendarClock, RefreshCw } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchAccountsDashboard, syncHr,
} from "../../features/accounts/accountsSlice";
import { PageHeader, Alert, money, th, td, btnGhost, btnPrimary, errMsg } from "../../components/accounts/common";

const TONE = { emerald: "text-brand-600", red: "text-red-600", amber: "text-amber-600" };
const Card = ({ icon: Icon, label, value, sub, tone = "emerald", to }) => {
  const body = (
    <div className="rounded-xl border bg-white p-4 transition hover:shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <Icon size={18} className={TONE[tone]} />
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-slate-800">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
};

const AccountsDashboard = () => {
  const role = useAppSelector((s) => s.auth.user?.role);
  const dispatch = useAppDispatch();
  const d = useAppSelector((s) => s.accounts.dashboard);
  const hr = useAppSelector((s) => s.accounts.hrSync);
  const group = useAppSelector((s) => s.accounts.group);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [syncing, setSyncing] = useState(false);

  const load = async () => {
    setError("");
    try {
      await dispatch(fetchAccountsDashboard(role === "ADMIN")).unwrap();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  useEffect(() => {
    dispatch(fetchAccountsDashboard(role === "ADMIN")).unwrap().catch((e) => setError(errMsg(e)));
  }, [dispatch, role]);

  const sync = async () => {
    setSyncing(true);
    try {
      const data = await dispatch(syncHr()).unwrap();
      setMsg(`HR sync done — salary ${data.payroll}, recovery ${data.recovery}, advance ${data.advances}${data.skipped?.length ? ` · skipped: ${data.skipped.join("; ")}` : ""}`);
      load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSyncing(false);
    }
  };

  const hrPending = hr ? hr.payroll + hr.recovery + hr.advances : 0;
  const max = d ? Math.max(1, ...d.trend.flatMap((t) => [t.inflow, t.outflow])) : 1;

  return (
    <div className="space-y-5">
      <PageHeader title="Accounts Dashboard" subtitle="Cash position, receivables, payables and this month's flow">
        <button className={btnGhost} onClick={load}><RefreshCw size={16} /> Refresh</button>
      </PageHeader>
      <Alert onClose={() => setError("")}>{error}</Alert>
      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>

      {hrPending > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <span>{hrPending} HR entries (salary payments {hr.payroll}, advance recovery {hr.recovery}, advances/loans {hr.advances}) are not posted to Accounts yet.</span>
          <button className={btnPrimary} disabled={syncing} onClick={sync}>{syncing ? "Syncing…" : "Post to Accounts"}</button>
        </div>
      )}

      {d && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card icon={Wallet} label="Cash & Bank" value={money(d.totalCash)} sub={`${d.cashAccounts.length} accounts`} to="/accounts/reports" />
            <Card icon={ArrowDownCircle} label="Received this month" value={money(d.month.inflow)} tone="emerald" />
            <Card icon={ArrowUpCircle} label="Paid this month" value={money(d.month.outflow)} tone="red" sub={`Net ${money(d.month.net)}`} />
            <Card icon={ClipboardCheck} label="Pending approvals" value={d.pendingVouchers} tone="amber" to="/accounts/vouchers" />
            <Card icon={HandCoins} label="Receivable" value={money(d.receivable.total)} sub={`${d.receivable.count} invoices · overdue ${money(d.receivable.overdue)}`} to="/accounts/invoices" />
            <Card icon={Receipt} label="Payable" value={money(d.payable.total)} tone="red" sub={`${d.payable.count} bills · overdue ${money(d.payable.overdue)}`} to="/accounts/invoices" />
            <Card icon={CalendarClock} label="Cheques due ≤ 7 days" value={d.chequesDueSoon} tone="amber" to="/accounts/cheques" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-700">Cash & bank balances</h3>
              <table className="w-full">
                <thead><tr><th className={th}>Account</th><th className={th}>Kind</th><th className={`${th} text-right`}>Balance</th></tr></thead>
                <tbody>
                  {d.cashAccounts.map((a) => (
                    <tr key={a._id}><td className={td}>{a.name}</td><td className={td}>{a.cashKind}</td><td className={`${td} text-right tabular-nums ${a.balance < 0 ? "text-red-600" : ""}`}>{money(a.balance)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-700">Last 6 months — money in vs out</h3>
              <div className="flex h-44 items-end gap-3">
                {d.trend.map((t) => (
                  <div key={t.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-36 w-full items-end justify-center gap-1">
                      <div className="w-1/3 rounded-t bg-brand-500" style={{ height: `${(t.inflow / max) * 100}%` }} title={`In ${money(t.inflow)}`} />
                      <div className="w-1/3 rounded-t bg-red-400" style={{ height: `${(t.outflow / max) * 100}%` }} title={`Out ${money(t.outflow)}`} />
                    </div>
                    <span className="text-[10px] text-slate-500">{t.month.slice(2)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500"><span className="text-brand-600">■</span> In &nbsp; <span className="text-red-500">■</span> Out</p>
            </div>
          </div>
        </>
      )}

      {group && (
        <div className="rounded-xl border bg-white p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-700">Group consolidated (all companies)</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr><th className={th}>Company</th><th className={`${th} text-right`}>Cash & Bank</th><th className={`${th} text-right`}>Receivable</th><th className={`${th} text-right`}>Payable</th><th className={`${th} text-right`}>In (month)</th><th className={`${th} text-right`}>Out (month)</th></tr>
              </thead>
              <tbody>
                {group.rows.map((r) => (
                  <tr key={r.company._id}>
                    <td className={td}>{r.company.name}</td>
                    {["cash", "receivable", "payable", "monthIn", "monthOut"].map((k) => <td key={k} className={`${td} text-right tabular-nums`}>{money(r[k])}</td>)}
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold">
                  <td className={td}>Total</td>
                  {["cash", "receivable", "payable", "monthIn", "monthOut"].map((k) => <td key={k} className={`${td} text-right tabular-nums`}>{money(group.totals[k])}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountsDashboard;
