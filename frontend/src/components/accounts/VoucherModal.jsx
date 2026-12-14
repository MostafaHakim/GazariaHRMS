import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { useAppSelector } from "../../hooks/useAppSelector";
import {
  fetchChart,
  fetchPartyOptions,
  fetchOpenInvoices,
  saveVoucher,
} from "../../features/accounts/accountsSlice";
import { Modal, Field, Alert, inputCls, btnPrimary, btnGhost, money, today, toInput, errMsg } from "./common";

const TYPES = [
  ["RECEIPT", "Receipt (money in)"],
  ["PAYMENT", "Payment (money out)"],
  ["TRANSFER", "Transfer"],
  ["JOURNAL", "Journal"],
];

const blankLine = () => ({ account: "", debit: "", credit: "", note: "" });

// initial: নতুন ভাউচারের প্রি-ফিল; voucher: PENDING ভাউচার এডিট
const VoucherModal = ({ initial = {}, voucher = null, onClose, onSaved }) => {
  const editing = !!voucher;
  const dispatch = useAppDispatch();
  const chart = useAppSelector((s) => s.accounts.chart);
  const parties = useAppSelector((s) => s.accounts.partyOptions);
  const saving = useAppSelector((s) => s.accounts.saving);
  const accounts = useMemo(() => chart.filter((x) => x.isActive), [chart]);
  const [openInvoices, setOpenInvoices] = useState([]);
  const [error, setError] = useState("");

  const [f, setF] = useState(() => {
    if (voucher) {
      const cashLine = voucher.lines.find((l) => l.account?.cashKind);
      return {
        type: voucher.type,
        date: toInput(voucher.date),
        narration: voucher.narration || "",
        reference: voucher.reference || "",
        party: voucher.party?._id || "",
        amount: voucher.amount,
        cashAccount: "",
        counterAccount: "",
        fromAccount: "",
        toAccount: "",
        lines: voucher.lines.map((l) => ({ account: l.account?._id, debit: l.debit || "", credit: l.credit || "", note: l.note || "" })),
        allocations: Object.fromEntries((voucher.allocations || []).map((a) => [a.invoice?._id || a.invoice, a.amount])),
        _cashLine: cashLine,
      };
    }
    return {
      type: initial.type || "RECEIPT",
      date: today(),
      narration: initial.narration || "",
      reference: "",
      party: initial.party || "",
      amount: initial.amount || "",
      cashAccount: "",
      counterAccount: initial.counterAccount || "",
      fromAccount: "",
      toAccount: "",
      lines: [blankLine(), blankLine()],
      allocations: initial.allocations || {},
    };
  });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    (async () => {
      try {
        const [a] = await Promise.all([dispatch(fetchChart()).unwrap(), dispatch(fetchPartyOptions()).unwrap()]);
        const list = a.filter((x) => x.isActive);
        // এডিটে Receipt/Payment-এর দুই পাশ লাইন থেকে বের করা
        if (voucher && ["RECEIPT", "PAYMENT"].includes(voucher.type)) {
          const cash = voucher.lines.find((l) => list.find((x) => x._id === l.account?._id)?.cashKind);
          const other = voucher.lines.find((l) => l !== cash);
          setF((s) => ({ ...s, cashAccount: cash?.account?._id || "", counterAccount: other?.account?._id || "" }));
        }
        if (voucher?.type === "TRANSFER") {
          const to = voucher.lines.find((l) => l.debit > 0);
          const from = voucher.lines.find((l) => l.credit > 0);
          setF((s) => ({ ...s, toAccount: to?.account?._id || "", fromAccount: from?.account?._id || "" }));
        }
      } catch (e) {
        setError(errMsg(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cashAccounts = useMemo(() => accounts.filter((a) => a.cashKind), [accounts]);
  const otherAccounts = useMemo(() => accounts.filter((a) => !a.cashKind || f.type === "JOURNAL"), [accounts, f.type]);

  // পার্টির বকেয়া ইনভয়েস (Receipt = Sales, Payment = Purchase)
  useEffect(() => {
    if (!["RECEIPT", "PAYMENT"].includes(f.type) || !f.party) {
      setOpenInvoices([]);
      return;
    }
    (async () => {
      try {
        const invoices = await dispatch(
          fetchOpenInvoices({ party: f.party, type: f.type === "RECEIPT" ? "SALE" : "PURCHASE", state: "OPEN" }),
        ).unwrap();
        setOpenInvoices(invoices);
      } catch {
        setOpenInvoices([]);
      }
    })();
  }, [dispatch, f.party, f.type]);

  const allocTotal = Object.values(f.allocations).reduce((s, v) => s + (Number(v) || 0), 0);
  const jDr = f.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const jCr = f.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const body = {
      type: f.type, date: f.date, narration: f.narration, reference: f.reference, party: f.party || null,
    };
    if (f.type === "JOURNAL") body.lines = f.lines.filter((l) => l.account || l.debit || l.credit);
    else {
      body.amount = Number(f.amount);
      if (f.type === "TRANSFER") Object.assign(body, { fromAccount: f.fromAccount, toAccount: f.toAccount });
      else {
        Object.assign(body, { cashAccount: f.cashAccount, counterAccount: f.counterAccount });
        body.allocations = Object.entries(f.allocations)
          .filter(([, v]) => Number(v) > 0)
          .map(([invoice, amount]) => ({ invoice, amount: Number(amount) }));
      }
    }
    try {
      const data = await dispatch(saveVoucher({ id: editing ? voucher._id : undefined, body })).unwrap();
      onSaved(data);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const acctOption = (a) => (
    <option key={a._id} value={a._id}>
      {a.code} — {a.name}
    </option>
  );

  return (
    <Modal title={editing ? `Edit ${voucher.voucherNo}` : "New Voucher"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        {!editing && (
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([k, l]) => (
              <button
                type="button"
                key={k}
                onClick={() => setF((s) => ({ ...s, type: k }))}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium ${f.type === k ? "tab-on border-brand-600 bg-brand-600 text-white" : "hover:bg-slate-50"}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">
            <input type="date" value={f.date} onChange={set("date")} className={inputCls} required />
          </Field>
          <Field label="Reference (cheque / bill / MR no.)">
            <input value={f.reference} onChange={set("reference")} className={inputCls} />
          </Field>
          {f.type !== "JOURNAL" && (
            <Field label="Amount">
              <input type="number" min="0.01" step="0.01" value={f.amount} onChange={set("amount")} className={inputCls} required />
            </Field>
          )}
        </div>

        {["RECEIPT", "PAYMENT"].includes(f.type) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={f.type === "RECEIPT" ? "Deposit to (Cash / Bank)" : "Pay from (Cash / Bank)"}>
              <select value={f.cashAccount} onChange={set("cashAccount")} className={inputCls} required>
                <option value="">Select…</option>
                {cashAccounts.map(acctOption)}
              </select>
            </Field>
            <Field label={f.type === "RECEIPT" ? "Income / source account" : "Expense / purpose account"}>
              <select value={f.counterAccount} onChange={set("counterAccount")} className={inputCls} required>
                <option value="">Select…</option>
                {otherAccounts.map(acctOption)}
              </select>
            </Field>
            <Field label="Party (optional)" className="sm:col-span-2">
              <select value={f.party} onChange={set("party")} className={inputCls}>
                <option value="">— none —</option>
                {parties.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </Field>
          </div>
        )}

        {f.type === "TRANSFER" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From">
              <select value={f.fromAccount} onChange={set("fromAccount")} className={inputCls} required>
                <option value="">Select…</option>
                {cashAccounts.map(acctOption)}
              </select>
            </Field>
            <Field label="To">
              <select value={f.toAccount} onChange={set("toAccount")} className={inputCls} required>
                <option value="">Select…</option>
                {cashAccounts.map(acctOption)}
              </select>
            </Field>
          </div>
        )}

        {f.type === "JOURNAL" && (
          <div className="space-y-2">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="p-1">Account</th><th className="p-1 w-28">Debit</th><th className="p-1 w-28">Credit</th><th className="p-1">Note</th><th />
                  </tr>
                </thead>
                <tbody>
                  {f.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="p-1">
                        <select value={l.account} onChange={(e) => setF((s) => ({ ...s, lines: s.lines.map((x, j) => (j === i ? { ...x, account: e.target.value } : x)) }))} className={inputCls}>
                          <option value="">Select…</option>
                          {accounts.map(acctOption)}
                        </select>
                      </td>
                      {["debit", "credit"].map((k) => (
                        <td className="p-1" key={k}>
                          <input type="number" min="0" step="0.01" value={l[k]} onChange={(e) => setF((s) => ({ ...s, lines: s.lines.map((x, j) => (j === i ? { ...x, [k]: e.target.value, ...(k === "debit" && e.target.value ? { credit: "" } : {}), ...(k === "credit" && e.target.value ? { debit: "" } : {}) } : x)) }))} className={inputCls} />
                        </td>
                      ))}
                      <td className="p-1">
                        <input value={l.note} onChange={(e) => setF((s) => ({ ...s, lines: s.lines.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) }))} className={inputCls} />
                      </td>
                      <td className="p-1">
                        {f.lines.length > 2 && (
                          <button type="button" onClick={() => setF((s) => ({ ...s, lines: s.lines.filter((_, j) => j !== i) }))} className="p-1 text-red-500"><Trash2 size={16} /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => setF((s) => ({ ...s, lines: [...s.lines, blankLine()] }))} className={btnGhost}><Plus size={14} /> Add line</button>
              <span className={Math.abs(jDr - jCr) < 0.005 && jDr > 0 ? "text-brand-700" : "text-red-600"}>
                Debit {money(jDr)} · Credit {money(jCr)} {Math.abs(jDr - jCr) >= 0.005 && `· diff ${money(jDr - jCr)}`}
              </span>
            </div>
          </div>
        )}

        {["RECEIPT", "PAYMENT"].includes(f.type) && openInvoices.length > 0 && (
          <div className="rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium text-slate-700">
              Settle {f.type === "RECEIPT" ? "sales" : "purchase"} invoices (optional)
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="p-1">Invoice</th><th className="p-1">Due</th><th className="p-1 text-right">Outstanding</th><th className="p-1 w-32">Apply</th>
                </tr>
              </thead>
              <tbody>
                {openInvoices.map((i) => (
                  <tr key={i._id}>
                    <td className="p-1">{i.invoiceNo}</td>
                    <td className="p-1">{toInput(i.dueDate)}</td>
                    <td className="p-1 text-right">{money(i.outstanding)}</td>
                    <td className="p-1">
                      <input type="number" min="0" max={i.outstanding} step="0.01" value={f.allocations[i._id] ?? ""} onChange={(e) => setF((s) => ({ ...s, allocations: { ...s.allocations, [i._id]: e.target.value } }))} className={inputCls} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-right text-xs text-slate-500">Applied {money(allocTotal)} of {money(f.amount)}</p>
          </div>
        )}

        <Field label="Narration">
          <textarea rows={2} value={f.narration} onChange={set("narration")} className={inputCls} />
        </Field>

        <Alert>{error}</Alert>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
          <button disabled={saving} className={btnPrimary}>{saving ? "Saving…" : editing ? "Update" : "Save voucher"}</button>
        </div>
      </form>
    </Modal>
  );
};

export default VoucherModal;
