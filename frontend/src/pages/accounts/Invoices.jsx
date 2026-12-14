import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, HandCoins, Ban } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchInvoices, fetchChart, fetchPartyOptions, createInvoice, cancelInvoice,
} from "../../features/accounts/accountsSlice";
import VoucherModal from "../../components/accounts/VoucherModal";
import { PageHeader, Alert, Modal, Field, Badge, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, today, statusTone, errMsg } from "../../components/accounts/common";

const Invoices = () => {
  const [tab, setTab] = useState("SALE");
  const [state, setState] = useState("");
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.accounts.invoices);
  const parties = useAppSelector((s) => s.accounts.partyOptions);
  const chart = useAppSelector((s) => s.accounts.chart);
  const accounts = useMemo(() => chart.filter((x) => x.isActive), [chart]);
  const [modal, setModal] = useState(false);
  const [pay, setPay] = useState(null);
  const [f, setF] = useState({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      await dispatch(fetchInvoices({ type: tab, ...(state ? { state } : {}) })).unwrap();
    } catch (e) { setError(errMsg(e)); }
  }, [dispatch, tab, state]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  useEffect(() => {
    dispatch(fetchChart());
    dispatch(fetchPartyOptions());
  }, [dispatch]);

  const openNew = () => { setF({ type: tab, party: "", invoiceNo: "", date: today(), dueDate: today(), total: "", account: "", description: "" }); setModal(true); setError(""); };
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const acctList = accounts.filter((a) => (tab === "SALE" ? a.type === "INCOME" : ["EXPENSE", "ASSET"].includes(a.type) && !a.cashKind));

  const save = async (e) => {
    e.preventDefault();
    try {
      const data = await dispatch(createInvoice({ ...f, type: tab, total: Number(f.total) })).unwrap();
      setModal(false); setMsg(data.voucher?.status === "PENDING" ? "Invoice saved — waiting for Admin approval" : "Invoice saved"); load();
    } catch (err) { setError(errMsg(err)); }
  };

  const cancel = async (inv) => {
    const reason = window.prompt(`Cancel invoice ${inv.invoiceNo}? Enter a reason:`);
    if (!reason) return;
    try { await dispatch(cancelInvoice({ id: inv._id, reason })).unwrap(); setMsg("Invoice cancelled"); load(); } catch (err) { setError(errMsg(err)); }
  };

  const startPay = (inv) => {
    const ctl = accounts.find((a) => a.systemKey === (tab === "SALE" ? "AR" : "AP"));
    setPay({ type: tab === "SALE" ? "RECEIPT" : "PAYMENT", party: inv.party?._id, counterAccount: ctl?._id || "", amount: inv.outstanding, allocations: { [inv._id]: inv.outstanding }, narration: `${tab === "SALE" ? "Received against" : "Paid against"} invoice ${inv.invoiceNo}` });
  };

  const totals = rows.filter((r) => r.state !== "CANCELLED").reduce((s, r) => ({ total: s.total + r.total, out: s.out + r.outstanding }), { total: 0, out: 0 });

  return (
    <div className="space-y-5">
      <PageHeader title="Invoices" subtitle="Sales (receivable) and purchase bills (payable)">
        <button className={btnPrimary} onClick={openNew}><Plus size={16} /> New {tab === "SALE" ? "Sales Invoice" : "Purchase Bill"}</button>
      </PageHeader>
      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>
      <Alert onClose={() => setError("")}>{modal ? "" : error}</Alert>

      <div className="flex flex-wrap items-center gap-2">
        {[["SALE", "Sales (Receivable)"], ["PURCHASE", "Purchase (Payable)"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full border px-4 py-1.5 text-sm font-medium ${tab === k ? "tab-on border-brand-600 bg-brand-600 text-white" : "bg-white hover:bg-slate-50"}`}>{l}</button>
        ))}
        <select className={`${inputCls} !w-auto`} value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">All</option><option value="OPEN">Open (unpaid/partial)</option><option value="PAID">Paid</option><option value="CANCELLED">Cancelled</option>
        </select>
        <span className="ml-auto text-sm text-slate-600">Total {money(totals.total)} · Outstanding <b>{money(totals.out)}</b></span>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead><tr><th className={th}>Invoice</th><th className={th}>Party</th><th className={th}>Date</th><th className={th}>Due</th><th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>Paid</th><th className={`${th} text-right`}>Outstanding</th><th className={th}>Status</th><th className={th} /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-slate-500">No invoices</td></tr>}
            {rows.map((i) => (
              <tr key={i._id} className={i.state === "CANCELLED" ? "opacity-50" : ""}>
                <td className={`${td} font-medium`}>{i.invoiceNo}</td>
                <td className={td}>{i.party?.name}</td>
                <td className={td}>{fmtDate(i.date)}</td>
                <td className={`${td} ${i.overdue ? "font-semibold text-red-600" : ""}`}>{fmtDate(i.dueDate)}</td>
                <td className={`${td} text-right tabular-nums`}>{money(i.total)}</td>
                <td className={`${td} text-right tabular-nums`}>{money(i.paid)}</td>
                <td className={`${td} text-right tabular-nums`}>{money(i.outstanding)}</td>
                <td className={td}><Badge tone={statusTone[i.state]}>{i.state.replace("_", " ")}</Badge></td>
                <td className={`${td} text-right whitespace-nowrap`}>
                  {["UNPAID", "PARTIAL"].includes(i.state) && <button className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-brand-700 hover:bg-brand-50" onClick={() => startPay(i)}><HandCoins size={14} />{tab === "SALE" ? "Receive" : "Pay"}</button>}
                  {i.state !== "CANCELLED" && <button className="rounded p-1.5 text-red-600 hover:bg-red-50" title="Cancel" onClick={() => cancel(i)}><Ban size={16} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title={tab === "SALE" ? "New Sales Invoice" : "New Purchase Bill"} onClose={() => setModal(false)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Party">
              <select className={inputCls} value={f.party} onChange={set("party")} required>
                <option value="">Select…</option>
                {parties.filter((p) => p.type === "BOTH" || p.type === (tab === "SALE" ? "CUSTOMER" : "SUPPLIER")).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Invoice / bill no."><input className={inputCls} value={f.invoiceNo} onChange={set("invoiceNo")} required /></Field>
              <Field label="Amount"><input type="number" min="0.01" step="0.01" className={inputCls} value={f.total} onChange={set("total")} required /></Field>
              <Field label="Date"><input type="date" className={inputCls} value={f.date} onChange={set("date")} required /></Field>
              <Field label="Due date"><input type="date" className={inputCls} value={f.dueDate} onChange={set("dueDate")} required /></Field>
            </div>
            <Field label={tab === "SALE" ? "Income account" : "Expense / inventory account"}>
              <select className={inputCls} value={f.account} onChange={set("account")} required>
                <option value="">Select…</option>
                {acctList.map((a) => <option key={a._id} value={a._id}>{a.code} — {a.name}</option>)}
              </select>
            </Field>
            <Field label="Description"><input className={inputCls} value={f.description} onChange={set("description")} /></Field>
            <Alert>{error}</Alert>
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(false)}>Cancel</button><button className={btnPrimary}>Save</button></div>
          </form>
        </Modal>
      )}

      {pay && <VoucherModal initial={pay} onClose={() => setPay(null)} onSaved={(d) => { setPay(null); setMsg(d.message || "Saved"); load(); }} />}
    </div>
  );
};

export default Invoices;
