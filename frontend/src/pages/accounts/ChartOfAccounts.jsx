import { useEffect, useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchChart, saveAccount,
} from "../../features/accounts/accountsSlice";
import { PageHeader, Alert, Modal, Field, Badge, inputCls, btnPrimary, btnGhost, th, td, money, errMsg } from "../../components/accounts/common";

const TYPES = ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"];
const empty = { code: "", name: "", type: "EXPENSE", group: "", cashKind: "", cashFlowClass: "OPERATING", openingBalance: "", accountNumber: "" };

const ChartOfAccounts = () => {
  const dispatch = useAppDispatch();
  const rows = useAppSelector((s) => s.accounts.chart);
  const [modal, setModal] = useState(null);
  const [f, setF] = useState(empty);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      await dispatch(fetchChart()).unwrap();
    } catch (e) { setError(errMsg(e)); }
  };
  useEffect(() => {
    dispatch(fetchChart()).unwrap().catch((e) => setError(errMsg(e)));
  }, [dispatch]);

  const openNew = () => { setF(empty); setModal({}); setError(""); };
  const openEdit = (a) => {
    setF({ code: a.code, name: a.name, type: a.type, group: a.group || "", cashKind: a.cashKind || "", cashFlowClass: a.cashFlowClass || "OPERATING", openingBalance: a.openingBalance || "", accountNumber: a.accountNumber || "" });
    setModal(a); setError("");
  };
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...f, cashKind: f.cashKind || null, openingBalance: Number(f.openingBalance) || 0 };
      await dispatch(saveAccount({ id: modal._id, body })).unwrap();
      setModal(null); setMsg("Saved"); load();
    } catch (err) { setError(errMsg(err)); }
  };
  const toggle = async (a) => {
    try { await dispatch(saveAccount({ id: a._id, body: { isActive: !a.isActive } })).unwrap(); load(); } catch (err) { setError(errMsg(err)); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Chart of Accounts" subtitle="Cash/bank accounts, income and expense heads, opening balances">
        <button className={btnPrimary} onClick={openNew}><Plus size={16} /> New Account</button>
      </PageHeader>
      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>
      <Alert onClose={() => setError("")}>{modal ? "" : error}</Alert>

      {TYPES.map((type) => {
        const list = rows.filter((a) => a.type === type);
        if (!list.length) return null;
        return (
          <div key={type} className="overflow-x-auto rounded-xl border bg-white">
            <div className="border-b bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700">{type}</div>
            <table className="w-full">
              <thead><tr><th className={th}>Code</th><th className={th}>Name</th><th className={th}>Group</th><th className={th}>Kind</th><th className={`${th} text-right`}>Balance</th><th className={th} /></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a._id} className={a.isActive ? "" : "opacity-50"}>
                    <td className={td}>{a.code}</td>
                    <td className={`${td} font-medium`}>{a.name}{a.systemKey && <span className="ml-2"><Badge>system</Badge></span>}</td>
                    <td className={td}>{a.group}</td>
                    <td className={td}>{a.cashKind || ""}</td>
                    <td className={`${td} text-right tabular-nums`}>{money(a.balance)}</td>
                    <td className={`${td} text-right whitespace-nowrap`}>
                      <button className="rounded p-1.5 text-blue-600 hover:bg-blue-50" onClick={() => openEdit(a)}><Pencil size={16} /></button>
                      {!a.systemKey && <button className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100" onClick={() => toggle(a)}>{a.isActive ? "Disable" : "Enable"}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {modal && (
        <Modal title={modal._id ? "Edit Account" : "New Account"} onClose={() => setModal(null)}>
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Code"><input className={inputCls} value={f.code} onChange={set("code")} required disabled={!!modal.systemKey} /></Field>
              <Field label="Type">
                <select className={inputCls} value={f.type} onChange={set("type")} disabled={!!modal.systemKey}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              </Field>
            </div>
            <Field label="Name"><input className={inputCls} value={f.name} onChange={set("name")} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Group"><input className={inputCls} value={f.group} onChange={set("group")} /></Field>
              <Field label="Cash flow section">
                <select className={inputCls} value={f.cashFlowClass} onChange={set("cashFlowClass")}>
                  {["OPERATING", "INVESTING", "FINANCING"].map((t) => <option key={t}>{t}</option>)}
                </select>
              </Field>
            </div>
            {f.type === "ASSET" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cash / bank kind">
                  <select className={inputCls} value={f.cashKind} onChange={set("cashKind")} disabled={!!modal.systemKey}>
                    <option value="">Not a cash/bank account</option>
                    <option value="CASH">Cash</option><option value="BANK">Bank</option><option value="MOBILE">Mobile banking</option>
                  </select>
                </Field>
                <Field label="Account number"><input className={inputCls} value={f.accountNumber} onChange={set("accountNumber")} /></Field>
              </div>
            )}
            {!["INCOME", "EXPENSE"].includes(f.type) && (
              <Field label="Opening balance (on its normal side)">
                <input type="number" step="0.01" className={inputCls} value={f.openingBalance} onChange={set("openingBalance")} />
              </Field>
            )}
            <Alert>{error}</Alert>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setModal(null)}>Cancel</button>
              <button className={btnPrimary}>Save</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default ChartOfAccounts;
