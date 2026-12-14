import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Wallet } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchPayments } from "../../features/finance/financeSlice";

const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500";
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const money = (v) =>
  new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT", maximumFractionDigits: 0 }).format(Number(v || 0));

// বেতন পরিশোধের রেকর্ড (শুধু দেখা) — Payroll "Paid" করলে নিজে থেকে তৈরি হয়
export default function PaymentHistory() {
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.finance.payments);
  const loading = useAppSelector((s) => s.finance.paymentsLoading);
  const [month, setMonth] = useState(thisMonth());
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      await dispatch(fetchPayments({ month, limit: 500 })).unwrap();
    } catch (e) {
      setError(e);
    }
  }, [dispatch, month]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const total = rows.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Salary Payment History</h1>
        <p className="mt-1 text-sm text-slate-500">
          নির্বাচিত কোম্পানির বেতন পরিশোধের রেকর্ড। Payroll-এ "Mark Paid" করলে এখানে নিজে থেকে যোগ হয়।
        </p>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="rounded-xl border bg-white p-4 text-xs text-slate-500">
          Payroll Month
          <input type="month" className={`${input} mt-2`} value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Payment Records</p>
          <p className="mt-1 text-2xl font-bold">{rows.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Total Paid</p>
          <p className="mt-1 text-2xl font-bold text-brand-700">{money(total)}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold">Payment Records — {month}</h2>
          <button onClick={load} className="rounded-lg border p-2" aria-label="Refresh">
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">Paid At</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Account / Transaction</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan="6" className="p-8 text-center text-slate-400">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-400">
                    <Wallet className="mx-auto mb-2" />এই মাসে কোনো Payment Record নেই।
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id}>
                    <td className="whitespace-nowrap px-4 py-3">{r.paidAt ? new Date(r.paidAt).toLocaleDateString("en-GB") : "—"}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.employeeName}</p>
                      <p className="text-xs text-slate-400">{r.employeeId || "—"}</p>
                    </td>
                    <td className="px-4 py-3">{r.method}</td>
                    <td className="px-4 py-3">
                      <p>{r.accountNumber || "—"}</p>
                      <p className="text-xs text-slate-400">{r.transactionRef || ""}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(r.amount)}</td>
                    <td className="px-4 py-3">{r.note || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
