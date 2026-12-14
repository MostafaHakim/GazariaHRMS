import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Receipt, X } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchExpenses, createExpense } from "../../features/finance/financeSlice";
const input =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500";
const blank = {
  date: new Date().toISOString().slice(0, 10),
  category: "",
  description: "",
  amount: "",
  paymentMethod: "CASH",
  reference: "",
};
const money = (v) =>
  new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(Number(v || 0));
export default function Expenses() {
  const role = useAppSelector((s) => s.auth.user?.role);
  const canWrite = role !== "HR";
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.finance.expenses),
    loading = useAppSelector((s) => s.finance.expensesLoading),
    saving = useAppSelector((s) => s.finance.expensesSaving);
  const [error, setError] = useState(""),
    [open, setOpen] = useState(false),
    [form, setForm] = useState(blank),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      await dispatch(
        fetchExpenses({ ...(from ? { from } : {}), ...(to ? { to } : {}) }),
      ).unwrap();
    } catch (e) {
      setError(e || "Expense list could not be loaded.");
    }
  }, [dispatch, from, to]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await dispatch(
        createExpense({ ...form, amount: Number(form.amount) }),
      ).unwrap();
      setForm(blank);
      setOpen(false);
      await load();
    } catch (err) {
      setError(err || "Expense could not be saved.");
    }
  };
  const total = rows
    .filter((r) => r.status !== "VOID")
    .reduce((s, r) => s + Number(r.amount || 0), 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Expense Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            নির্বাচিত কোম্পানির খরচের হিসাব
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              setError("");
              setForm(blank);
              setOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus size={17} /> Add Expense
          </button>
        )}
      </div>
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Listed Records</p>
          <p className="mt-1 text-2xl font-bold">{rows.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-4 sm:col-span-2">
          <p className="text-xs text-slate-500">
            Recorded Total (excluding void)
          </p>
          <p className="mt-1 text-2xl font-bold text-brand-700">
            {money(total)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-4">
        <label className="text-xs text-slate-500">
          From
          <input
            className={`${input} mt-1`}
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="text-xs text-slate-500">
          To
          <input
            className={`${input} mt-1`}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="border-b px-5 py-4 font-semibold text-slate-800">
          Expense Records
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category / Description</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-400">
                    <Receipt className="mx-auto mb-2" />
                    কোনো Expense পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id}>
                    <td className="whitespace-nowrap px-4 py-3">
                      {new Date(r.date).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{r.category}</p>
                      <p className="text-xs text-slate-400">
                        {r.description || "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3">{r.paymentMethod}</td>
                    <td className="px-4 py-3">{r.reference || "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {money(r.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${r.status === "VOID" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={submit}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Expense</h2>
              <button type="button" onClick={() => setOpen(false)}>
                <X />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                Date
                <input
                  required
                  type="date"
                  className={`${input} mt-1`}
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Category
                <input
                  required
                  className={`${input} mt-1`}
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  placeholder="Transport, Utility..."
                />
              </label>
              <label className="text-sm">
                Amount (BDT)
                <input
                  required
                  min="0.01"
                  step="0.01"
                  type="number"
                  className={`${input} mt-1`}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </label>
              <label className="text-sm">
                Payment Method
                <select
                  className={`${input} mt-1`}
                  value={form.paymentMethod}
                  onChange={(e) =>
                    setForm({ ...form, paymentMethod: e.target.value })
                  }
                >
                  {["CASH", "BANK", "BKASH", "OTHER"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm sm:col-span-2">
                Description
                <input
                  className={`${input} mt-1`}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </label>
              <label className="text-sm sm:col-span-2">
                Reference
                <input
                  className={`${input} mt-1`}
                  value={form.reference}
                  onChange={(e) =>
                    setForm({ ...form, reference: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
