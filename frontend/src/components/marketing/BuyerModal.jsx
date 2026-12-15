import { useState } from "react";
import { Modal, Field, Alert, inputCls, btnPrimary, btnGhost, errMsg } from "../accounts/common";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { saveBuyer } from "../../features/marketing/marketingSlice";

const blank = { name: "", contactPerson: "", phone: "", email: "", address: "", country: "", notes: "" };

// নতুন/এডিট বায়ার ফর্ম — Buyers পেজ ও জব ফর্ম দুই জায়গা থেকেই ব্যবহার হয়
const BuyerModal = ({ buyer, onClose, onSaved }) => {
  const dispatch = useAppDispatch();
  const [f, setF] = useState(buyer ? { ...blank, ...buyer } : blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name: f.name, contactPerson: f.contactPerson, phone: f.phone, email: f.email, address: f.address, country: f.country, notes: f.notes, isActive: f.isActive };
      const saved = await dispatch(saveBuyer({ id: buyer?._id, body })).unwrap();
      onSaved?.(saved);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={buyer?._id ? "Edit buyer" : "New buyer"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert onClose={() => setError("")}>{error}</Alert>
        <Field label="Buyer name"><input className={inputCls} value={f.name} onChange={set("name")} required autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Contact person"><input className={inputCls} value={f.contactPerson} onChange={set("contactPerson")} /></Field>
          <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={set("email")} /></Field>
          <Field label="Country"><input className={inputCls} value={f.country} onChange={set("country")} /></Field>
        </div>
        <Field label="Address"><input className={inputCls} value={f.address} onChange={set("address")} /></Field>
        <Field label="Notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={set("notes")} /></Field>
        {buyer?._id && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={f.isActive !== false} onChange={(e) => setF((s) => ({ ...s, isActive: e.target.checked }))} /> Active
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy}>Save buyer</button>
        </div>
      </form>
    </Modal>
  );
};

export default BuyerModal;
