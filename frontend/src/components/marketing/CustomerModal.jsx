import { useState } from "react";
import { Modal, Field, Alert, inputCls, btnPrimary, btnGhost, errMsg } from "../accounts/common";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { saveCustomer } from "../../features/marketing/marketingSlice";

const blank = { name: "", contactPerson: "", phone: "", email: "", address: "", deliveryAddress: "", country: "Bangladesh", notes: "", representatives: [] };

// নতুন/এডিট কাস্টমার ফর্ম — Customers পেজ ও অর্ডার ফর্ম দুই জায়গা থেকেই ব্যবহার হয়
const CustomerModal = ({ customer, onClose, onSaved }) => {
  const dispatch = useAppDispatch();
  const [f, setF] = useState(customer ? { ...blank, ...customer } : blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setRep = (i, k, v) => setF((s) => ({ ...s, representatives: s.representatives.map((r, x) => (x === i ? { ...r, [k]: v } : r)) }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name: f.name, contactPerson: f.contactPerson, phone: f.phone, email: f.email, address: f.address, deliveryAddress: f.deliveryAddress, representatives: f.representatives, country: f.country, notes: f.notes, isActive: f.isActive };
      const saved = await dispatch(saveCustomer({ id: customer?._id, body })).unwrap();
      onSaved?.(saved);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={customer?._id ? "Edit customer" : "New customer"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert onClose={() => setError("")}>{error}</Alert>
        <Field label="Customer name"><input className={inputCls} value={f.name} onChange={set("name")} required autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Contact person"><input className={inputCls} value={f.contactPerson} onChange={set("contactPerson")} /></Field>
          <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={set("email")} /></Field>
          <Field label="Country"><input className={inputCls} value={f.country} onChange={set("country")} /></Field>
        </div>
        <Field label="Customer address"><textarea rows={2} className={inputCls} value={f.address} onChange={set("address")} /></Field>
        <Field label="Delivery address"><textarea rows={2} className={inputCls} placeholder="Where goods are delivered (leave empty to use the customer address)" value={f.deliveryAddress} onChange={set("deliveryAddress")} /></Field>
        <div className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-slate-500">Customer representatives</p>
            <button type="button" className={btnGhost} onClick={() => setF((s) => ({ ...s, representatives: [...(s.representatives || []), { name: "", designation: "", phone: "" }] }))}>+ Add</button>
          </div>
          {(f.representatives || []).length === 0 && <p className="text-xs text-slate-500">No representatives yet. They appear in the job form dropdown.</p>}
          {(f.representatives || []).map((r, i) => (
            <div key={r._id || i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
              <input className={inputCls} placeholder="Name" value={r.name} onChange={(e) => setRep(i, "name", e.target.value)} />
              <input className={inputCls} placeholder="Designation" value={r.designation || ""} onChange={(e) => setRep(i, "designation", e.target.value)} />
              <input className={inputCls} placeholder="Phone" value={r.phone || ""} onChange={(e) => setRep(i, "phone", e.target.value)} />
              <button type="button" className="rounded px-2 text-red-600 hover:bg-red-50" onClick={() => setF((s) => ({ ...s, representatives: s.representatives.filter((_, x) => x !== i) }))}>✕</button>
            </div>
          ))}
        </div>
        <Field label="Notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={set("notes")} /></Field>
        {customer?._id && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={f.isActive !== false} onChange={(e) => setF((s) => ({ ...s, isActive: e.target.checked }))} /> Active
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy}>Save customer</button>
        </div>
      </form>
    </Modal>
  );
};

export default CustomerModal;
