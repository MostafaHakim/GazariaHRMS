import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Plus, Trash2, Copy, UserPlus, Loader2 } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchCustomers, fetchBuyers, fetchCategories, saveCategory, saveCustomer, fetchOrder, saveOrder, changeOrderStatus } from "../../features/marketing/marketingSlice";
import { PageHeader, Alert, Field, inputCls, btnPrimary, btnGhost, th, money, today, toInput, errMsg } from "../../components/accounts/common";
import { CONSTRUCTIONS, UNITS, CURRENCIES } from "../../components/marketing/common";
import CustomerModal from "../../components/marketing/CustomerModal";
import BuyerModal from "../../components/marketing/BuyerModal";
import LookupSelect from "../../components/marketing/LookupSelect";

const blankItem = () => ({ orderNo: "", style: "", itemName: "", construction: "KNITTED", width: "", color: "", composition: "", qty: "", unit: "YDS", unitPrice: "", remarks: "" });
const cell = "border-b px-1.5 py-1.5 align-top";
const cellInput = "w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-brand-500";

const OrderForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { customers, buyers, categories } = useAppSelector((s) => s.marketing);
  const [qs] = useSearchParams();

  const [loading, setLoading] = useState(isEdit);
  const [status, setStatus] = useState("DRAFT");
  const [orderNo, setOrderNo] = useState("");
  const [f, setF] = useState({ jobNo: "", category: "", workOrderNo: "", bookingNo: "", customerRep: "", salesRep: "", buyer: qs.get("buyer") || "", customer: qs.get("customer") || "", buyerPO: "", orderDate: today(), deliveryDate: "", currency: "BDT", paymentTerms: "", notes: "", discount: "", taxPercent: "", advanceReceived: "" });
  const [items, setItems] = useState([blankItem()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [customerModal, setCustomerModal] = useState(false);
  const [buyerModal, setBuyerModal] = useState(false);

  useEffect(() => { dispatch(fetchCustomers({})); dispatch(fetchBuyers({})); dispatch(fetchCategories({})); }, [dispatch]);

  const selectedCustomer = customers.find((c) => c._id === f.customer);
  const reps = selectedCustomer?.representatives || [];
  const addRep = async () => {
    if (!selectedCustomer) return setError("Select a customer first");
    const name = window.prompt(`New representative of ${selectedCustomer.name}`);
    if (!name || !name.trim()) return;
    try {
      await dispatch(saveCustomer({ id: selectedCustomer._id, body: { ...selectedCustomer, representatives: [...reps, { name: name.trim() }] } })).unwrap();
      await dispatch(fetchCustomers({}));
      setF((s) => ({ ...s, customerRep: name.trim() }));
    } catch (e) { setError(errMsg(e)); }
  };

  const addCategory = async () => {
    const name = window.prompt("New category name");
    if (!name || !name.trim()) return;
    try {
      const c = await dispatch(saveCategory({ body: { name: name.trim() } })).unwrap();
      await dispatch(fetchCategories({}));
      setF((s) => ({ ...s, category: c._id }));
    } catch (e) { setError(errMsg(e)); }
  };

  useEffect(() => {
    if (!isEdit) return;
    dispatch(fetchOrder(id)).unwrap().then((o) => {
      setStatus(o.status);
      setOrderNo(o.orderNo);
      setF({
        jobNo: o.jobNo || "", category: o.category?._id || "", workOrderNo: o.workOrderNo || "", bookingNo: o.bookingNo || "", customerRep: o.customerRep || "", salesRep: o.salesRep || "", buyer: o.buyer?._id || "", customer: o.customer?._id || "", buyerPO: o.buyerPO || "", orderDate: toInput(o.orderDate), deliveryDate: toInput(o.deliveryDate),
        currency: o.currency, paymentTerms: o.paymentTerms || "", notes: o.notes || "",
        discount: o.discount || "", taxPercent: o.taxPercent || "", advanceReceived: o.advanceReceived || "",
      });
      setItems(o.items.map((i) => ({ ...i, qty: i.qty, unitPrice: i.unitPrice })));
      setLoading(false);
    }).catch((e) => { setError(errMsg(e)); setLoading(false); });
  }, [dispatch, id, isEdit]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setItem = (i, k, v) => setItems((rows) => rows.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
  const addRow = () => setItems((r) => [...r, blankItem()]);
  // একই আইটেম অন্য রঙে দ্রুত যোগ করতে: কপি করলে qty/রঙ ফাঁকা থাকে
  const copyRow = (i) => setItems((r) => { const src = r[i]; const { _id, deliveredQty, ...rest } = src; void _id; void deliveredQty; return [...r.slice(0, i + 1), { ...rest, color: "", qty: "" }, ...r.slice(i + 1)]; });
  const removeRow = (i) => setItems((r) => (r.length === 1 ? r : r.filter((_, idx) => idx !== i)));

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.unitPrice) || 0), 0);
    const discount = Math.min(Number(f.discount) || 0, subtotal);
    const tax = ((subtotal - discount) * (Number(f.taxPercent) || 0)) / 100;
    return { subtotal, discount, tax, total: subtotal - discount + tax };
  }, [items, f.discount, f.taxPercent]);

  const fullEdit = !isEdit || ["DRAFT", "CONFIRMED"].includes(status);

  const submit = async (confirm = false) => {
    setError("");
    if (!f.jobNo.trim()) return setError("Enter the job number");
    if (!f.category) return setError("Select a job category");
    if (!f.buyer) return setError("Select a buyer");
    if (!f.customer) return setError("Select the customer this job came through");
    setBusy(true);
    try {
      const body = { ...f, discount: Number(f.discount) || 0, taxPercent: Number(f.taxPercent) || 0, advanceReceived: Number(f.advanceReceived) || 0, items: items.map(({ deliveredQty, amount, ...i }) => { void deliveredQty; void amount; return { ...i, qty: Number(i.qty), unitPrice: Number(i.unitPrice) || 0 }; }) };
      if (!fullEdit) { delete body.items; delete body.buyer; delete body.customer; delete body.orderDate; delete body.discount; delete body.taxPercent; delete body.currency; }
      if (!isEdit && confirm) body.confirmNow = true;
      const saved = await dispatch(saveOrder({ id, body })).unwrap();
      if (isEdit && confirm && status === "DRAFT") await dispatch(changeOrderStatus({ id, status: "CONFIRMED", note: "Confirmed" })).unwrap();
      navigate(`/marketing/orders/${saved._id}`);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  };

  if (loading) return <div className="flex items-center gap-2 p-6 text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading…</div>;
  if (isEdit && !["DRAFT", "CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"].includes(status)) {
    return <div className="space-y-3 p-2"><Alert>This order is {status.toLowerCase()} and can no longer be edited.</Alert><Link to={`/marketing/orders/${id}`} className={btnGhost}>Back to order</Link></div>;
  }

  return (
    <div className="space-y-5">
      <PageHeader title={isEdit ? `Edit job ${f.jobNo || orderNo}` : "New job"} subtitle={fullEdit ? "Add the buyer, delivery date and each elastic item with width, color and quantity." : "This order is already in progress, so only delivery date, PO, payment terms and notes can change."} />
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Job no (manual)">
          <input className={inputCls} value={f.jobNo} onChange={set("jobNo")} placeholder="e.g. GEIL-1042" required />
        </Field>
        <Field label="Category">
          <div className="flex gap-2">
            <select className={inputCls} value={f.category} onChange={set("category")}>
              <option value="">Select category</option>
              {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <button type="button" className={btnGhost} onClick={addCategory} title="Add a new category"><Plus size={16} /></button>
          </div>
        </Field>
        <Field label="Buyer" className="sm:col-span-2">
          <div className="flex gap-2">
            <select className={inputCls} value={f.buyer} onChange={set("buyer")} disabled={!fullEdit}>
              <option value="">Select buyer</option>
              {buyers.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
            </select>
            {fullEdit && <button type="button" className={btnGhost} onClick={() => setBuyerModal(true)} title="Add a new buyer"><UserPlus size={16} /></button>}
          </div>
        </Field>
        <Field label="Via customer" className="sm:col-span-2">
          <div className="flex gap-2">
            <select className={inputCls} value={f.customer} onChange={(e) => setF((s) => ({ ...s, customer: e.target.value, customerRep: "" }))} disabled={!fullEdit}>
              <option value="">Select customer (order came through)</option>
              {customers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            {fullEdit && <button type="button" className={btnGhost} onClick={() => setCustomerModal(true)} title="Add a new customer"><UserPlus size={16} /></button>}
          </div>
        </Field>
        <Field label="Customer representative">
          <div className="flex gap-2">
            <select className={inputCls} value={f.customerRep} onChange={set("customerRep")}>
              <option value="">{f.customer ? "Select representative" : "Select customer first"}</option>
              {f.customerRep && !reps.some((r) => r.name === f.customerRep) && <option value={f.customerRep}>{f.customerRep}</option>}
              {reps.map((r) => <option key={r._id} value={r.name}>{r.name}{r.designation ? ` (${r.designation})` : ""}</option>)}
            </select>
            <button type="button" className={btnGhost} onClick={addRep} title="Add a representative to this customer"><Plus size={16} /></button>
          </div>
        </Field>
        <Field label="Work order no"><input className={inputCls} value={f.workOrderNo} onChange={set("workOrderNo")} /></Field>
        <Field label="Booking no"><input className={inputCls} value={f.bookingNo} onChange={set("bookingNo")} /></Field>
        <Field label="Our sales representative"><LookupSelect kind="SALES_REP" value={f.salesRep} onChange={(v) => setF((s) => ({ ...s, salesRep: v }))} placeholder="Select sales representative" addLabel="New sales representative name" onError={setError} /></Field>
        <Field label="Buyer PO / reference"><input className={inputCls} value={f.buyerPO} onChange={set("buyerPO")} /></Field>
        <Field label="Currency">
          <select className={inputCls} value={f.currency} onChange={set("currency")} disabled={!fullEdit}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="Order date"><input type="date" className={inputCls} value={f.orderDate} onChange={set("orderDate")} disabled={!fullEdit} required /></Field>
        <Field label="Delivery date"><input type="date" className={inputCls} value={f.deliveryDate} min={f.orderDate} onChange={set("deliveryDate")} /></Field>
        <Field label="Payment terms" className="sm:col-span-2"><input className={inputCls} placeholder="e.g. 30 days after delivery" value={f.paymentTerms} onChange={set("paymentTerms")} /></Field>
      </div>

      <div className="rounded-xl border bg-white">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-semibold text-slate-800">Items</h2>
          {fullEdit && <button type="button" className={btnGhost} onClick={addRow}><Plus size={16} /> Add item</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1350px]">
            <thead>
              <tr>
                <th className={th}>Order no</th><th className={th}>Style</th><th className={th}>Item</th><th className={th}>Type</th><th className={th}>Width</th><th className={th}>Color</th><th className={th}>Composition</th>
                <th className={th}>Qty</th><th className={th}>Unit</th><th className={th}>Unit price</th><th className={`${th} text-right`}>Amount</th><th className={th} />
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => {
                const amount = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
                return (
                  <tr key={it._id || i}>
                    <td className={`${cell} w-28`}><input className={cellInput} value={it.orderNo} onChange={(e) => setItem(i, "orderNo", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} w-28`}><input className={cellInput} value={it.style} onChange={(e) => setItem(i, "style", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} min-w-[170px]`}><input className={cellInput} placeholder="e.g. Waistband elastic" value={it.itemName} onChange={(e) => setItem(i, "itemName", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={cell}><select className={cellInput} value={it.construction} onChange={(e) => setItem(i, "construction", e.target.value)} disabled={!fullEdit}>{CONSTRUCTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></td>
                    <td className={`${cell} w-24`}><input className={cellInput} placeholder="25 mm" value={it.width} onChange={(e) => setItem(i, "width", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} w-32`}><input className={cellInput} value={it.color} onChange={(e) => setItem(i, "color", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} min-w-[150px]`}><input className={cellInput} placeholder="Poly 70 / Rubber 30" value={it.composition} onChange={(e) => setItem(i, "composition", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} w-28`}><input type="number" min="0" step="any" className={`${cellInput} text-right`} value={it.qty} onChange={(e) => setItem(i, "qty", e.target.value)} disabled={!fullEdit} />{it.deliveredQty > 0 && <div className="mt-0.5 text-[11px] text-slate-500">delivered {it.deliveredQty}</div>}</td>
                    <td className={`${cell} w-24`}><select className={cellInput} value={it.unit} onChange={(e) => setItem(i, "unit", e.target.value)} disabled={!fullEdit}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></td>
                    <td className={`${cell} w-28`}><input type="number" min="0" step="any" className={`${cellInput} text-right`} value={it.unitPrice} onChange={(e) => setItem(i, "unitPrice", e.target.value)} disabled={!fullEdit} /></td>
                    <td className={`${cell} whitespace-nowrap px-3 text-right text-sm tabular-nums`}>{money(amount)}</td>
                    <td className={`${cell} whitespace-nowrap`}>
                      {fullEdit && (
                        <>
                          <button type="button" title="Duplicate (for another color)" className="rounded p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => copyRow(i)}><Copy size={15} /></button>
                          <button type="button" title="Remove" className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30" disabled={items.length === 1} onClick={() => removeRow(i)}><Trash2 size={15} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border bg-white p-4">
          <Field label="Notes (shown on the order sheet)"><textarea rows={4} className={inputCls} value={f.notes} onChange={set("notes")} /></Field>
          <Field label="Advance received (for reference; record the payment in Accounts)"><input type="number" min="0" step="any" className={inputCls} value={f.advanceReceived} onChange={set("advanceReceived")} /></Field>
        </div>
        <div className="space-y-2 rounded-xl border bg-white p-4 text-sm">
          <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span className="tabular-nums">{money(totals.subtotal)}</span></div>
          <div className="flex items-center justify-between gap-3"><span className="text-slate-600">Discount</span><input type="number" min="0" step="any" className={`${cellInput} w-36 text-right`} value={f.discount} onChange={set("discount")} disabled={!fullEdit} /></div>
          <div className="flex items-center justify-between gap-3"><span className="text-slate-600">Tax / VAT %</span><input type="number" min="0" max="100" step="any" className={`${cellInput} w-36 text-right`} value={f.taxPercent} onChange={set("taxPercent")} disabled={!fullEdit} /></div>
          <div className="flex justify-between"><span className="text-slate-600">Tax amount</span><span className="tabular-nums">{money(totals.tax)}</span></div>
          <div className="flex justify-between border-t pt-2 text-base font-bold text-slate-800"><span>Total ({f.currency})</span><span className="tabular-nums">{money(totals.total)}</span></div>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Link to={isEdit ? `/marketing/orders/${id}` : "/marketing/orders"} className={btnGhost}>Cancel</Link>
        {(!isEdit || status === "DRAFT") ? (
          <>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => submit(false)}>{isEdit ? "Save draft" : "Save as draft"}</button>
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => submit(true)}>Save & confirm job</button>
          </>
        ) : (
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => submit(false)}>Save changes</button>
        )}
      </div>

      {buyerModal && (
        <BuyerModal
          onClose={() => setBuyerModal(false)}
          onSaved={(b) => { setBuyerModal(false); dispatch(fetchBuyers({})); setF((s) => ({ ...s, buyer: b._id })); }}
        />
      )}
      {customerModal && (
        <CustomerModal
          onClose={() => setCustomerModal(false)}
          onSaved={(c) => { setCustomerModal(false); dispatch(fetchCustomers({})); setF((s) => ({ ...s, customer: c._id })); }}
        />
      )}
    </div>
  );
};

export default OrderForm;
