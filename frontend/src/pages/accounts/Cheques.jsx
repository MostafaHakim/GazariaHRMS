import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchCheques, fetchChart, fetchPartyOptions, createCheque, chequeAction, clearCheque,
} from "../../features/accounts/accountsSlice";
import { PageHeader, Alert, Modal, Field, Badge, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, today, statusTone, errMsg } from "../../components/accounts/common";

const Cheques = () => {
  const [status, setStatus] = useState("PENDING");
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.accounts.cheques);
  const chart = useAppSelector((s) => s.accounts.chart);
  const parties = useAppSelector((s) => s.accounts.partyOptions);
  const accounts = useMemo(() => chart.filter((x) => x.isActive), [chart]);
  const banks = useMemo(() => accounts.filter((x) => x.cashKind === "BANK"), [accounts]);
  const [modal, setModal] = useState(false);
  const [clear, setClear] = useState(null);
  const [f, setF] = useState({});
  const [cf, setCf] = useState({ date: today(), counterAccount: "" });
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try { await dispatch(fetchCheques({ status })).unwrap(); } catch (e) { setError(errMsg(e)); }
  }, [dispatch, status]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    dispatch(fetchChart());
    dispatch(fetchPartyOptions());
  }, [dispatch]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    try { await dispatch(createCheque({ ...f, amount: Number(f.amount) })).unwrap(); setModal(false); setMsg("Cheque saved"); load(); } catch (err) { setError(errMsg(err)); }
  };
  const act = async (c, what) => {
    try { await dispatch(chequeAction({ id: c._id, what })).unwrap(); setMsg(`Cheque ${what === "bounce" ? "marked bounced" : "cancelled"}`); load(); } catch (err) { setError(errMsg(err)); }
  };
  const doClear = async (e) => {
    e.preventDefault();
    try {
      const data = await dispatch(clearCheque({ id: clear._id, body: { date: cf.date, ...(cf.counterAccount ? { counterAccount: cf.counterAccount } : {}) } })).unwrap();
      setClear(null); setMsg(`Cleared — voucher ${data.voucher.voucherNo} (${data.voucher.status})`); load();
    } catch (err) { setError(errMsg(err)); }
  };

  const days = (d) => Math.ceil((new Date(d) - new Date(today())) / 86400000);

  return (
    <div className="space-y-5">
      <PageHeader title="Cheque Register" subtitle="Received and issued cheques — a voucher is posted when a cheque clears">
        <button className={btnPrimary} onClick={() => { setF({ type: "RECEIVED", chequeNo: "", bankName: "", account: "", party: "", amount: "", chequeDate: today(), note: "" }); setModal(true); setError(""); }}><Plus size={16} /> New Cheque</button>
      </PageHeader>
      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>
      <Alert onClose={() => setError("")}>{modal || clear ? "" : error}</Alert>
      <div className="flex gap-2">
        {["PENDING", "CLEARED", "BOUNCED", "CANCELLED"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-4 py-1.5 text-sm font-medium ${status === s ? "tab-on border-brand-600 bg-brand-600 text-white" : "bg-white hover:bg-slate-50"}`}>{s}</button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead><tr><th className={th}>Cheque</th><th className={th}>Type</th><th className={th}>Bank account</th><th className={th}>Party</th><th className={th}>Cheque date</th><th className={`${th} text-right`}>Amount</th><th className={th}>Status</th><th className={th} /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-slate-500">No cheques</td></tr>}
            {rows.map((c) => (
              <tr key={c._id}>
                <td className={`${td} font-medium`}>{c.chequeNo}<div className="text-xs text-slate-500">{c.bankName}</div></td>
                <td className={td}><Badge tone={c.type === "RECEIVED" ? "green" : "amber"}>{c.type}</Badge></td>
                <td className={td}>{c.account?.name}</td>
                <td className={td}>{c.party?.name || "—"}</td>
                <td className={td}>{fmtDate(c.chequeDate)}{c.status === "PENDING" && days(c.chequeDate) <= 7 && <span className="ml-1 text-xs text-amber-600">({days(c.chequeDate) < 0 ? `${-days(c.chequeDate)}d overdue` : `${days(c.chequeDate)}d`})</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{money(c.amount)}</td>
                <td className={td}><Badge tone={statusTone[c.status]}>{c.status}</Badge>{c.voucher?.voucherNo && <div className="text-xs text-slate-500">{c.voucher.voucherNo}</div>}</td>
                <td className={`${td} text-right whitespace-nowrap`}>
                  {c.status === "PENDING" && (<>
                    <button className="rounded px-2 py-1 text-xs text-brand-700 hover:bg-brand-50" onClick={() => { setClear(c); setCf({ date: today(), counterAccount: "" }); setError(""); }}>Clear</button>
                    <button className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50" onClick={() => act(c, "bounce")}>Bounce</button>
                    <button className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100" onClick={() => act(c, "cancel")}>Cancel</button>
                  </>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title="New Cheque" onClose={() => setModal(false)}>
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type"><select className={inputCls} value={f.type} onChange={set("type")}><option value="RECEIVED">Received</option><option value="ISSUED">Issued</option></select></Field>
              <Field label="Cheque no."><input className={inputCls} value={f.chequeNo} onChange={set("chequeNo")} required /></Field>
              <Field label="Our bank account"><select className={inputCls} value={f.account} onChange={set("account")} required><option value="">Select…</option>{banks.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select></Field>
              <Field label="Bank name (other side)"><input className={inputCls} value={f.bankName} onChange={set("bankName")} /></Field>
              <Field label="Party"><select className={inputCls} value={f.party} onChange={set("party")}><option value="">—</option>{parties.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>
              <Field label="Amount"><input type="number" min="0.01" step="0.01" className={inputCls} value={f.amount} onChange={set("amount")} required /></Field>
              <Field label="Cheque date"><input type="date" className={inputCls} value={f.chequeDate} onChange={set("chequeDate")} required /></Field>
              <Field label="Note"><input className={inputCls} value={f.note} onChange={set("note")} /></Field>
            </div>
            {banks.length === 0 && <Alert>Add a Bank account in Chart of Accounts first.</Alert>}
            <Alert>{error}</Alert>
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(false)}>Cancel</button><button className={btnPrimary}>Save</button></div>
          </form>
        </Modal>
      )}

      {clear && (
        <Modal title={`Clear cheque ${clear.chequeNo}`} onClose={() => setClear(null)}>
          <form onSubmit={doClear} className="space-y-3">
            <p className="text-sm text-slate-600">{clear.type === "RECEIVED" ? "Deposit" : "Payment"} of <b>{money(clear.amount)}</b> {clear.party?.name ? `— ${clear.party.name}` : ""}</p>
            <Field label="Clearing date"><input type="date" className={inputCls} value={cf.date} onChange={(e) => setCf((s) => ({ ...s, date: e.target.value }))} required /></Field>
            <Field label={clear.party ? "Account (blank = Receivable/Payable of the party)" : "Income / expense account"}>
              <select className={inputCls} value={cf.counterAccount} onChange={(e) => setCf((s) => ({ ...s, counterAccount: e.target.value }))} required={!clear.party}>
                <option value="">{clear.party ? "Auto (AR / AP)" : "Select…"}</option>
                {accounts.filter((a) => !a.cashKind).map((a) => <option key={a._id} value={a._id}>{a.code} — {a.name}</option>)}
              </select>
            </Field>
            <Alert>{error}</Alert>
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setClear(null)}>Cancel</button><button className={btnPrimary}>Clear & post</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default Cheques;
