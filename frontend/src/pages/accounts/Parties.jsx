import { useEffect, useState } from "react";
import { Plus, Pencil, BookOpen, Search } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchParties, saveParty, fetchPartyLedger,
} from "../../features/accounts/accountsSlice";
import { PageHeader, Alert, Modal, Field, Badge, ReportBox, exportExcel, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, monthStart, today, errMsg } from "../../components/accounts/common";

const empty = { name: "", type: "CUSTOMER", phone: "", address: "", openingBalance: "" };

const Parties = () => {
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.accounts.parties);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [f, setF] = useState(empty);
  const [ledger, setLedger] = useState(null);
  const [range, setRange] = useState({ from: monthStart(), to: today() });
  const [error, setError] = useState("");

  const load = async () => {
    try {
      await dispatch(fetchParties({ search, active: "all" })).unwrap();
    } catch (e) { setError(errMsg(e)); }
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [search]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, openingBalance: Number(f.openingBalance) || 0 };
      await dispatch(saveParty({ id: modal._id, body })).unwrap();
      setModal(null); load();
    } catch (err) { setError(errMsg(err)); }
  };

  const openLedger = async (p, r = range) => {
    try {
      const data = await dispatch(fetchPartyLedger({ party: p._id, ...r })).unwrap();
      setLedger({ party: p, data });
    } catch (e) { setError(errMsg(e)); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Parties" subtitle="Customers and suppliers. Positive opening = they owe us; negative = we owe them.">
        <button className={btnPrimary} onClick={() => { setF(empty); setModal({}); }}><Plus size={16} /> New Party</button>
      </PageHeader>
      <Alert onClose={() => setError("")}>{error}</Alert>
      <div className="relative max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={`${inputCls} pl-9`} placeholder="Search party" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead><tr><th className={th}>Name</th><th className={th}>Type</th><th className={th}>Phone</th><th className={`${th} text-right`}>Opening</th><th className={th} /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No parties</td></tr>}
            {rows.map((p) => (
              <tr key={p._id} className={p.isActive ? "" : "opacity-50"}>
                <td className={`${td} font-medium`}>{p.name}</td>
                <td className={td}><Badge tone={p.type === "SUPPLIER" ? "amber" : "blue"}>{p.type}</Badge></td>
                <td className={td}>{p.phone}</td>
                <td className={`${td} text-right tabular-nums`}>{money(p.openingBalance)}</td>
                <td className={`${td} text-right whitespace-nowrap`}>
                  <button title="Ledger" className="rounded p-1.5 text-brand-700 hover:bg-brand-50" onClick={() => openLedger(p)}><BookOpen size={16} /></button>
                  <button title="Edit" className="rounded p-1.5 text-blue-600 hover:bg-blue-50" onClick={() => { setF({ name: p.name, type: p.type, phone: p.phone || "", address: p.address || "", openingBalance: p.openingBalance || "" }); setModal(p); }}><Pencil size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title={modal._id ? "Edit Party" : "New Party"} onClose={() => setModal(null)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type"><select className={inputCls} value={f.type} onChange={set("type")}><option>CUSTOMER</option><option>SUPPLIER</option><option>BOTH</option></select></Field>
              <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set("phone")} /></Field>
            </div>
            <Field label="Address"><input className={inputCls} value={f.address} onChange={set("address")} /></Field>
            <Field label="Opening balance (+ receivable / − payable)"><input type="number" step="0.01" className={inputCls} value={f.openingBalance} onChange={set("openingBalance")} /></Field>
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(null)}>Cancel</button><button className={btnPrimary}>Save</button></div>
          </form>
        </Modal>
      )}

      {ledger && (
        <Modal title={`Ledger — ${ledger.party.name}`} onClose={() => setLedger(null)} wide>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <Field label="From"><input type="date" className={inputCls} value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Field>
            <Field label="To"><input type="date" className={inputCls} value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
            <button className={btnGhost} onClick={() => openLedger(ledger.party, range)}>Load</button>
          </div>
          <ReportBox
            title={`Party Ledger — ${ledger.party.name}`}
            subtitle={`${range.from} to ${range.to} · (+) they owe us, (−) we owe them`}
            onExcel={() => exportExcel(`party-ledger-${ledger.party.name}`, [{ name: "Ledger", rows: [["Date", "Voucher", "Narration", "Debit", "Credit", "Balance"], ["", "", "Opening", "", "", ledger.data.opening], ...ledger.data.rows.map((r) => [fmtDate(r.date), r.voucherNo, r.narration, r.debit, r.credit, r.balance]), ["", "", "Closing", "", "", ledger.data.closing]] }])}
          >
            <table className="w-full">
              <thead><tr><th className={th}>Date</th><th className={th}>Voucher</th><th className={th}>Narration</th><th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th><th className={`${th} text-right`}>Balance</th></tr></thead>
              <tbody>
                <tr className="bg-slate-50"><td className={td} colSpan={5}>Opening balance</td><td className={`${td} text-right tabular-nums`}>{money(ledger.data.opening)}</td></tr>
                {ledger.data.rows.map((r, i) => (
                  <tr key={i}><td className={td}>{fmtDate(r.date)}</td><td className={td}>{r.voucherNo}</td><td className={td}>{r.narration}</td><td className={`${td} text-right tabular-nums`}>{r.debit ? money(r.debit) : ""}</td><td className={`${td} text-right tabular-nums`}>{r.credit ? money(r.credit) : ""}</td><td className={`${td} text-right tabular-nums`}>{money(r.balance)}</td></tr>
                ))}
                <tr className="bg-slate-100 font-bold"><td className={td} colSpan={5}>Closing balance</td><td className={`${td} text-right tabular-nums`}>{money(ledger.data.closing)}</td></tr>
              </tbody>
            </table>
          </ReportBox>
        </Modal>
      )}
    </div>
  );
};

export default Parties;
