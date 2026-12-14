import { useEffect, useState } from "react";
import { Lock, Unlock, RefreshCw } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchLocks, createLock, deleteLock, syncHr,
} from "../../features/accounts/accountsSlice";
import { PageHeader, Alert, Field, inputCls, btnPrimary, btnGhost, th, td, fmtDate, today, errMsg } from "../../components/accounts/common";

const AccountsSettings = () => {
  const isAdmin = useAppSelector((s) => s.auth.user?.role) === "ADMIN";
  const dispatch = useAppDispatch();
  const locks = useAppSelector((s) => s.accounts.locks);
  const hr = useAppSelector((s) => s.accounts.hrSync);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      await dispatch(fetchLocks()).unwrap();
    } catch (e) { setError(errMsg(e)); }
  };
  useEffect(() => {
    dispatch(fetchLocks()).unwrap().catch((e) => setError(errMsg(e)));
  }, [dispatch]);

  const lock = async () => {
    try { setMsg(await dispatch(createLock(month)).unwrap()); load(); } catch (e) { setError(errMsg(e)); }
  };
  const unlock = async (m) => {
    if (!window.confirm(`Unlock ${m}? Entries in this month can be changed again.`)) return;
    try { setMsg(await dispatch(deleteLock(m)).unwrap()); load(); } catch (e) { setError(errMsg(e)); }
  };
  const sync = async () => {
    setBusy(true);
    try {
      const data = await dispatch(syncHr()).unwrap();
      setMsg(`Posted — salary ${data.payroll}, recovery ${data.recovery}, advance ${data.advances}${data.skipped?.length ? ` · skipped: ${data.skipped.join("; ")}` : ""}`);
      load();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts Settings" subtitle="Month closing and HR integration" />
      <Alert onClose={() => setError("")}>{error}</Alert>
      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>

      <div className="rounded-xl border bg-white p-5">
        <h2 className="mb-1 text-base font-bold text-slate-800">HR → Accounts posting</h2>
        <p className="mb-3 text-sm text-slate-500">Payroll salary payments, advance recovery through payroll, and approved advances/loans become accounting vouchers. Running it again never duplicates entries.</p>
        {hr && <p className="mb-3 text-sm">Pending: salary payments <b>{hr.payroll}</b> · advance recovery <b>{hr.recovery}</b> · advances/loans <b>{hr.advances}</b></p>}
        {hr?.skipped?.length > 0 && <p className="mb-3 text-xs text-amber-700">Will be skipped: {hr.skipped.join("; ")}</p>}
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={busy} onClick={sync}>{busy ? "Posting…" : "Post to Accounts"}</button>
          <button className={btnGhost} onClick={load}><RefreshCw size={16} /> Check</button>
        </div>
        <p className="mt-3 text-xs text-slate-500">Salary is posted as Dr Salary & Wages / Cr Cash-Bank-bKash by payment method. Advances are posted from Cash in Hand; if paid another way, void the voucher and enter a manual one.</p>
      </div>

      <div className="rounded-xl border bg-white p-5">
        <h2 className="mb-1 text-base font-bold text-slate-800">Month lock</h2>
        <p className="mb-3 text-sm text-slate-500">A locked month cannot get new, edited, approved or voided vouchers.</p>
        {isAdmin ? (
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Field label="Month"><input type="month" className={inputCls} value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
            <button className={btnPrimary} onClick={lock}><Lock size={16} /> Lock month</button>
          </div>
        ) : <p className="mb-3 text-sm text-slate-500">Only Admin can lock or unlock months.</p>}
        <table className="w-full">
          <thead><tr><th className={th}>Month</th><th className={th}>Locked by</th><th className={th}>On</th><th className={th} /></tr></thead>
          <tbody>
            {locks.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-500">No locked months</td></tr>}
            {locks.map((l) => (
              <tr key={l._id}><td className={`${td} font-medium`}>{l.month}</td><td className={td}>{l.lockedByName}</td><td className={td}>{fmtDate(l.createdAt)}</td>
                <td className={`${td} text-right`}>{isAdmin && <button className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-amber-700 hover:bg-amber-50" onClick={() => unlock(l.month)}><Unlock size={14} /> Unlock</button>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AccountsSettings;
