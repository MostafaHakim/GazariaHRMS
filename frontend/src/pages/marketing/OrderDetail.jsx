import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import { Pencil, Printer, Truck, Trash2, Loader2, PackagePlus, FileText } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchOrder, changeOrderStatus, addOrderDelivery, editOrderDelivery, addOrderStock, deleteOrder } from "../../features/marketing/marketingSlice";
import { Alert, Modal, Field, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, today, errMsg } from "../../components/accounts/common";
import { StatusBadge, STATUS_META, ProgressBar, constructionLabel, qty } from "../../components/marketing/common";
import ChallanSheet from "../../components/marketing/ChallanSheet";
import LookupSelect from "../../components/marketing/LookupSelect";

const ACTION_LABEL = {
  CONFIRMED: "Confirm order",
  IN_PRODUCTION: "Start production",
  READY: "Mark ready",
  ON_HOLD: "Put on hold",
  DELIVERED: "Close as delivered",
  CANCELLED: "Cancel order",
};
const NEEDS_NOTE = ["CANCELLED"];
const asksNote = ["CANCELLED", "ON_HOLD", "DELIVERED"];

const OrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const role = useAppSelector((s) => s.auth.user?.role);
  const canEdit = ["ADMIN", "MARKETING"].includes(role);
  const isAdmin = role === "ADMIN"; // চালান সংশোধন শুধু অ্যাডমিন
  const { companies, activeCompanyId } = useAppSelector((s) => s.company);
  const company = companies.find((c) => String(c._id) === String(activeCompanyId));

  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusModal, setStatusModal] = useState(null); // { status, note }
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [stockModal, setStockModal] = useState(null);
  const [challan, setChallan] = useState(null);
  const [busy, setBusy] = useState(false);

  const sheetRef = useRef(null);
  const challanRef = useRef(null);
  const printChallan = useReactToPrint({ contentRef: challanRef, documentTitle: challan ? `Challan-${challan.challanNo}` : "Challan", pageStyle: "@page { size: A4 portrait; margin: 12mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }" });
  const print = useReactToPrint({ contentRef: sheetRef, documentTitle: order?.jobNo || order?.orderNo || "Job", pageStyle: "@page { size: A4 landscape; margin: 12mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } tr { page-break-inside: avoid; }" });

  const load = useCallback(async () => {
    try { setOrder(await dispatch(fetchOrder(id)).unwrap()); }
    catch (e) { setError(errMsg(e)); }
  }, [dispatch, id]);
  useEffect(() => {
    let alive = true;
    dispatch(fetchOrder(id)).unwrap().then((o) => alive && setOrder(o)).catch((e) => alive && setError(errMsg(e)));
    return () => { alive = false; };
  }, [dispatch, id]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    setError("");
    try { const o = await fn(); if (o?._id) await load(); setNotice(okMsg); return true; }
    catch (e) { setError(errMsg(e)); return false; }
    finally { setBusy(false); }
  };

  const doStatus = async (status, note) => {
    if (await run(() => dispatch(changeOrderStatus({ id, status, note })).unwrap(), `Order is now ${STATUS_META[status].label.toLowerCase()}`)) setStatusModal(null);
  };
  const onAction = (status) => {
    if (asksNote.includes(status)) setStatusModal({ status, note: "" });
    else doStatus(status, "");
  };

  const openStock = () => setStockModal({ date: today(), ref: "", note: "", qtys: {} });
  const saveStock = async (e) => {
    e.preventDefault();
    const items = Object.entries(stockModal.qtys).filter(([, v]) => Number(v) > 0).map(([item, v]) => ({ item, qty: Number(v) }));
    const { date, ref, note } = stockModal;
    if (await run(() => dispatch(addOrderStock({ id, body: { date, ref, note, items } })).unwrap(), "Stock added to job")) setStockModal(null);
  };

  const openDelivery = () => {
    const cu = order.customer || {};
    setDeliveryModal({
      date: today(), vehicleNo: "", driverName: "", note: "", qtys: {}, cartons: {},
      shipToName: cu.name || "", shipToAddress: cu.deliveryAddress || cu.address || "", shipToContact: [order.customerRep, cu.phone].filter(Boolean).join(" · "),
    });
  };
  // অ্যাডমিন: আগের ডেলিভারি/চালান সংশোধন (চালান নম্বর ও QR একই থাকে)
  const openEditDelivery = (d) => {
    const qtys = {}; const cartons = {}; const oldQtys = {};
    d.items.forEach((l) => { qtys[l.item] = l.qty; cartons[l.item] = l.cartons || ""; oldQtys[l.item] = l.qty; });
    setDeliveryModal({
      editId: d._id, challanNo: d.challanNo, oldQtys, reason: "",
      date: String(d.date).slice(0, 10), vehicleNo: d.vehicleNo || "", driverName: d.driverName || "", note: d.note || "", qtys, cartons,
      shipToName: d.shipToName || "", shipToAddress: d.shipToAddress || "", shipToContact: d.shipToContact || "",
    });
  };
  const saveDelivery = async (e) => {
    e.preventDefault();
    const items = Object.entries(deliveryModal.qtys).filter(([, v]) => Number(v) > 0).map(([item, v]) => ({ item, qty: Number(v), cartons: Number(deliveryModal.cartons?.[item]) || 0 }));
    const { qtys, cartons, editId, challanNo, oldQtys, ...body } = deliveryModal;
    void qtys; void cartons; void challanNo; void oldQtys;
    if (editId) {
      if (await run(() => dispatch(editOrderDelivery({ id, deliveryId: editId, body: { ...body, items } })).unwrap(), "Challan updated")) setDeliveryModal(null);
      return;
    }
    if (await run(() => dispatch(addOrderDelivery({ id, body: { ...body, items } })).unwrap(), "Delivery recorded — challan ready to print")) setDeliveryModal(null);
  };

  const remove = async () => {
    if (!window.confirm("Delete this draft job? This cannot be undone.")) return;
    try { await dispatch(deleteOrder(id)).unwrap(); navigate("/marketing/orders", { replace: true }); }
    catch (e) { setError(errMsg(e)); }
  };

  if (!order) return error ? <div className="space-y-3"><Alert>{error}</Alert><Link to="/marketing/orders" className={btnGhost}>Back to jobs</Link></div> : <div className="flex items-center gap-2 p-6 text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading…</div>;

  const c = order.customer || {};
  const b = order.buyer || {};
  const canStock = canEdit && ["DRAFT", "CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"].includes(order.status);
  const canDeliver = canEdit && ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED"].includes(order.status);
  const resume = order.status === "ON_HOLD" ? order.onHoldFrom : "";

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <Link to="/marketing/orders" className="text-sm text-slate-500 hover:text-brand-700">← Jobs</Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-800">Job {order.jobNo || order.orderNo}</h1>
            <StatusBadge status={order.status} />
            {order.isOverdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">Delivery overdue</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={print}><Printer size={16} /> Print</button>
          {canEdit && !["DELIVERED", "CANCELLED"].includes(order.status) && <Link to={`/marketing/orders/${id}/edit`} className={btnGhost}><Pencil size={16} /> Edit</Link>}
          {canStock && <button className={btnGhost} onClick={openStock}><PackagePlus size={16} /> Add stock</button>}
          {canDeliver && <button className={btnGhost} onClick={openDelivery}><Truck size={16} /> Delivery &amp; challan</button>}
          {canEdit && order.status === "DRAFT" && <button className={`${btnGhost} text-red-600`} onClick={remove}><Trash2 size={16} /> Delete</button>}
        </div>
      </div>

      <Alert onClose={() => setError("")}>{error}</Alert>
      <Alert kind="ok" onClose={() => setNotice("")}>{notice}</Alert>

      {canEdit && order.nextStatuses.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-3">
          <span className="text-sm text-slate-600">Next step:</span>
          {order.nextStatuses.map((s) => {
            const primary = ["CONFIRMED", "IN_PRODUCTION", "READY"].includes(s) && s === order.nextStatuses[0];
            const label = s === resume ? `Resume (${STATUS_META[s].label.toLowerCase()})` : ACTION_LABEL[s] || STATUS_META[s].label;
            return (
              <button key={s} disabled={busy} onClick={() => onAction(s)} className={primary ? btnPrimary : `${btnGhost} ${s === "CANCELLED" ? "text-red-600" : ""}`}>{label}</button>
            );
          })}
        </div>
      )}

      <div ref={sheetRef} className="space-y-4 rounded-xl border bg-white p-5">
        <div className="text-center">
          {company && <p className="text-base font-bold text-slate-800">{company.name}</p>}
          <p className="text-sm font-semibold text-slate-700">Job sheet — {order.jobNo || order.orderNo}</p>
        </div>

        <div className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><span className="text-slate-500">Buyer</span><div className="font-medium text-slate-800">{b._id ? <Link to={`/marketing/buyers/${b._id}`} className="text-brand-700 hover:underline print:text-slate-800">{b.name}</Link> : "—"}</div></div>
          <div><span className="text-slate-500">Via customer</span><div className="font-medium text-slate-800">{c._id ? <Link to={`/marketing/customers/${c._id}`} className="text-brand-700 hover:underline print:text-slate-800">{c.name}</Link> : "—"}</div></div>
          <Info label="Category" value={order.category?.name} />
          <Info label="Customer representative" value={order.customerRep} />
          <Info label="Work order no" value={order.workOrderNo} />
          <Info label="Booking no" value={order.bookingNo} />
          <Info label="Customer contact" value={[c.contactPerson, c.phone].filter(Boolean).join(" · ")} />
          <Info label="Buyer PO" value={order.buyerPO} />
          <Info label="Sales representative" value={order.salesRep || order.salesPerson?.name} />
          <Info label="Order date" value={fmtDate(order.orderDate)} />
          <Info label="Delivery date" value={fmtDate(order.deliveryDate)} />
          <Info label="Payment terms" value={order.paymentTerms} />
          <div><span className="text-slate-500">Delivered</span><div className="mt-1"><ProgressBar value={order.progress} /></div></div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>#</th><th className={th}>Order no</th><th className={th}>Style</th><th className={th}>Item</th><th className={th}>Width</th><th className={th}>Color</th><th className={th}>Composition</th>
                <th className={`${th} text-right`}>Ordered</th><th className={`${th} text-right`}>Stock in</th><th className={`${th} text-right`}>Delivered</th><th className={`${th} text-right`}>In stock</th><th className={`${th} text-right`}>Pending</th>
                <th className={`${th} text-right`}>Unit price</th><th className={`${th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((i, n) => (
                <tr key={i._id}>
                  <td className={td}>{n + 1}</td>
                  <td className={td}>{i.orderNo}</td>
                  <td className={td}>{i.style}</td>
                  <td className={td}>{i.itemName}<div className="text-xs text-slate-500">{constructionLabel(i.construction)}{i.remarks ? ` · ${i.remarks}` : ""}</div></td>
                  <td className={td}>{i.width}</td>
                  <td className={td}>{i.color}</td>
                  <td className={td}>{i.composition}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(i.qty)} {i.unit}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(i.stockQty)}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(i.deliveredQty)}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(Math.max(0, (i.stockQty || 0) - (i.deliveredQty || 0)))}</td>
                  <td className={`${td} text-right tabular-nums ${i.qty > i.deliveredQty && order.status !== "CANCELLED" ? "font-medium text-amber-700" : ""}`}>{qty(Math.max(0, i.qty - i.deliveredQty))}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(i.unitPrice)}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(i.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ml-auto max-w-xs space-y-1 text-sm">
          <Row label="Subtotal" value={money(order.subtotal)} />
          {order.discount > 0 && <Row label="Discount" value={`− ${money(order.discount)}`} />}
          {order.taxPercent > 0 && <Row label={`Tax / VAT (${order.taxPercent}%)`} value={money(order.taxAmount)} />}
          <Row label={`Total (${order.currency})`} value={money(order.total)} bold />
          {order.advanceReceived > 0 && <Row label="Advance received" value={money(order.advanceReceived)} />}
        </div>
        {order.notes && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><span className="font-medium">Notes: </span>{order.notes}</p>}
        {order.status === "CANCELLED" && order.cancelReason && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700"><span className="font-medium">Cancelled: </span>{order.cancelReason}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 print:hidden">
        <div className="space-y-4">
          <div className="rounded-xl border bg-white">
            <h2 className="border-b px-4 py-3 font-semibold text-slate-800">Deliveries &amp; challans</h2>
            {order.deliveries.length === 0 ? <p className="p-4 text-sm text-slate-500">Nothing delivered yet.</p> : (
              <ul className="divide-y">
                {order.deliveries.map((d) => (
                  <li key={d._id} className="space-y-1 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{fmtDate(d.date)}{d.challanNo && ` · Challan ${d.challanNo}`}</span>
                      <span className="flex gap-1">
                        {isAdmin && order.status !== "CANCELLED" && <button className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs text-slate-700 hover:bg-slate-50" onClick={() => openEditDelivery(d)}><Pencil size={13} /> Edit</button>}
                        <button className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs text-slate-700 hover:bg-slate-50" onClick={() => setChallan(d)}><FileText size={13} /> Challan</button>
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">{[d.vehicleNo && `Vehicle ${d.vehicleNo}`, d.shipToName && `To: ${d.shipToName}`, d.createdByName].filter(Boolean).join(" · ")}</div>
                    {d.editCount > 0 && <div className="text-xs text-amber-700">Edited {d.editCount}× · last by {d.editedByName || "admin"}{d.editedAt ? `, ${fmtDate(d.editedAt)}` : ""}{d.editReason ? ` — ${d.editReason}` : ""}</div>}
                    <ul className="text-slate-700">
                      {d.items.map((l) => { const it = order.items.find((x) => String(x._id) === String(l.item)); return <li key={String(l.item)}>{[it?.orderNo, it?.style].filter(Boolean).join(" / ")} {it?.itemName} {it?.width} {it?.color} — {qty(l.qty)} {it?.unit}{l.cartons > 0 && ` · ${l.cartons} carton`}</li>; })}
                    </ul>
                    {d.note && <div className="text-xs text-slate-500">{d.note}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border bg-white">
            <h2 className="border-b px-4 py-3 font-semibold text-slate-800">Stock received</h2>
            {(order.stockIns || []).length === 0 ? <p className="p-4 text-sm text-slate-500">No stock added to this job yet.</p> : (
              <ul className="divide-y">
                {[...order.stockIns].reverse().map((st) => (
                  <li key={st._id} className="space-y-1 p-4 text-sm">
                    <div className="flex justify-between"><span className="font-medium">{fmtDate(st.date)}{st.ref && ` · ${st.ref}`}</span><span className="text-xs text-slate-500">{st.createdByName}</span></div>
                    <ul className="text-slate-700">
                      {st.items.map((l) => { const it = order.items.find((x) => String(x._id) === String(l.item)); return <li key={String(l.item)}>{[it?.orderNo, it?.style].filter(Boolean).join(" / ")} {it?.itemName} {it?.width} {it?.color} — {qty(l.qty)} {it?.unit}</li>; })}
                    </ul>
                    {st.note && <div className="text-xs text-slate-500">{st.note}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="rounded-xl border bg-white">
          <h2 className="border-b px-4 py-3 font-semibold text-slate-800">History</h2>
          <ul className="divide-y">
            {[...order.statusHistory].reverse().map((h, i) => (
              <li key={i} className="flex items-start justify-between gap-3 p-4 text-sm">
                <div>
                  <StatusBadge status={h.to} />
                  {h.note && <p className="mt-1 text-slate-600">{h.note}</p>}
                </div>
                <div className="text-right text-xs text-slate-500">{h.byName}<br />{new Date(h.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {statusModal && (
        <Modal title={ACTION_LABEL[statusModal.status] || "Change status"} onClose={() => setStatusModal(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); doStatus(statusModal.status, statusModal.note); }}>
            <Field label={NEEDS_NOTE.includes(statusModal.status) ? "Reason (required)" : "Note (optional)"}>
              <textarea rows={3} className={inputCls} value={statusModal.note} required={NEEDS_NOTE.includes(statusModal.status)} autoFocus onChange={(e) => setStatusModal((s) => ({ ...s, note: e.target.value }))} />
            </Field>
            {statusModal.status === "DELIVERED" && <p className="text-xs text-slate-500">Some items are not fully delivered. Closing marks the order as delivered with the quantities recorded so far.</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setStatusModal(null)}>Back</button>
              <button className={btnPrimary} disabled={busy}>{ACTION_LABEL[statusModal.status]}</button>
            </div>
          </form>
        </Modal>
      )}

      {stockModal && (
        <Modal title="Add stock to this job" onClose={() => setStockModal(null)} wide>
          <form className="space-y-3" onSubmit={saveStock}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date"><input type="date" className={inputCls} value={stockModal.date} onChange={(e) => setStockModal((s) => ({ ...s, date: e.target.value }))} required /></Field>
              <Field label="Slip / reference"><input className={inputCls} value={stockModal.ref} onChange={(e) => setStockModal((s) => ({ ...s, ref: e.target.value }))} /></Field>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full">
                <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Ordered</th><th className={`${th} text-right`}>Stock so far</th><th className={`${th} text-right`}>Add now</th></tr></thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i._id}>
                      <td className={td}>{[i.orderNo, i.style].filter(Boolean).join(" / ")} {i.itemName} {i.width} {i.color}</td>
                      <td className={`${td} text-right tabular-nums`}>{qty(i.qty)} {i.unit}</td>
                      <td className={`${td} text-right tabular-nums`}>{qty(i.stockQty)}</td>
                      <td className={`${td} w-36`}><input type="number" min="0" max={Math.max(0, Math.round(i.qty * 1.05 * 10000) / 10000 - (i.stockQty || 0))} step="any" className={`${inputCls} text-right`} value={stockModal.qtys[i._id] ?? ""} onChange={(e) => setStockModal((s) => ({ ...s, qtys: { ...s.qtys, [i._id]: e.target.value } }))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">Stock per item cannot exceed the ordered quantity by more than 5%, because more than that can never be delivered.</p>
            <Field label="Note"><input className={inputCls} value={stockModal.note} onChange={(e) => setStockModal((s) => ({ ...s, note: e.target.value }))} /></Field>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setStockModal(null)}>Cancel</button>
              <button className={btnPrimary} disabled={busy}>Save stock</button>
            </div>
          </form>
        </Modal>
      )}

      {deliveryModal && (
        <Modal title={deliveryModal.editId ? `Edit challan ${deliveryModal.challanNo}` : "Delivery & challan"} onClose={() => setDeliveryModal(null)} wide>
          <form className="space-y-3" onSubmit={saveDelivery}>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Delivery date"><input type="date" className={inputCls} value={deliveryModal.date} onChange={(e) => setDeliveryModal((s) => ({ ...s, date: e.target.value }))} required /></Field>
              <Field label="Challan no"><input className={`${inputCls} bg-slate-50 text-slate-500`} value={deliveryModal.editId ? deliveryModal.challanNo : "Auto-generated"} disabled /></Field>
              <Field label="Vehicle"><LookupSelect kind="VEHICLE" value={deliveryModal.vehicleNo} onChange={(v) => setDeliveryModal((s) => ({ ...s, vehicleNo: v }))} placeholder="Select vehicle" addLabel="New vehicle number" onError={setError} /></Field>
              <Field label="Driver"><LookupSelect kind="DRIVER" value={deliveryModal.driverName} onChange={(v) => setDeliveryModal((s) => ({ ...s, driverName: v }))} placeholder="Select driver" addLabel="New driver name" onError={setError} /></Field>
            </div>
            <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
              <div className="space-y-1 text-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">Our company (from profile)</p>
                <p className="font-medium">{company?.legalName || company?.name}</p>
                <p className="whitespace-pre-line text-slate-600">{company?.address || <span className="text-red-600">No address in company profile</span>}</p>
                <p className="text-slate-600">{[company?.phone, company?.email].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="space-y-1 text-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">Customer address</p>
                <p className="font-medium">{order.customer?.name}</p>
                <p className="whitespace-pre-line text-slate-600">{order.customer?.address || "—"}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">Delivery address</p>
                <input className={inputCls} placeholder="Receiver name" value={deliveryModal.shipToName} onChange={(e) => setDeliveryModal((s) => ({ ...s, shipToName: e.target.value }))} />
                <textarea rows={2} className={inputCls} placeholder="Delivery address" value={deliveryModal.shipToAddress} onChange={(e) => setDeliveryModal((s) => ({ ...s, shipToAddress: e.target.value }))} />
                <input className={inputCls} placeholder="Contact person / phone" value={deliveryModal.shipToContact} onChange={(e) => setDeliveryModal((s) => ({ ...s, shipToContact: e.target.value }))} />
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full">
                <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Pending</th><th className={`${th} text-right`}>In stock</th><th className={`${th} text-right`}>Deliver now</th><th className={`${th} text-right`}>Cartons</th></tr></thead>
                <tbody>
                  {order.items.map((i) => {
                    // এডিটে এই চালানের পুরনো পরিমাণ ফেরত ধরে হিসাব
                    const mine = deliveryModal.editId ? deliveryModal.oldQtys[i._id] || 0 : 0;
                    const bal = Math.max(0, i.qty - (i.deliveredQty - mine));
                    const inStock = Math.max(0, (i.stockQty || 0) - (i.deliveredQty - mine));
                    return (
                      <tr key={i._id}>
                        <td className={td}>{[i.orderNo, i.style].filter(Boolean).join(" / ")} {i.itemName} {i.width} {i.color}</td>
                        <td className={`${td} text-right tabular-nums`}>{qty(bal)} {i.unit}</td>
                        <td className={`${td} text-right tabular-nums ${inStock <= 0 ? "text-red-600" : ""}`}>{qty(inStock)}</td>
                        <td className={`${td} w-40`}>
                          <div className="flex items-center gap-1">
                            <input type="number" min="0" step="any" className={`${inputCls} text-right`} value={deliveryModal.qtys[i._id] ?? ""} onChange={(e) => setDeliveryModal((s) => ({ ...s, qtys: { ...s.qtys, [i._id]: e.target.value } }))} />
                            <button type="button" title="Fill the most that is in stock" className="rounded border px-2 py-2 text-xs text-slate-600 hover:bg-slate-50" onClick={() => setDeliveryModal((s) => ({ ...s, qtys: { ...s.qtys, [i._id]: Math.min(bal, inStock) } }))}>All</button>
                          </div>
                        </td>
                        <td className={`${td} w-28`}>
                          <input type="number" min="0" step="1" placeholder="0" className={`${inputCls} text-right`} value={deliveryModal.cartons?.[i._id] ?? ""} onChange={(e) => setDeliveryModal((s) => ({ ...s, cartons: { ...s.cartons, [i._id]: e.target.value } }))} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {deliveryModal.editId && <Field label="Reason for edit (optional)"><input className={inputCls} placeholder="e.g. wrong quantity entered" value={deliveryModal.reason} onChange={(e) => setDeliveryModal((s) => ({ ...s, reason: e.target.value }))} /></Field>}
            <Field label="Note"><input className={inputCls} value={deliveryModal.note} onChange={(e) => setDeliveryModal((s) => ({ ...s, note: e.target.value }))} /></Field>
            <p className="text-xs text-slate-500">Only stock added to this job can be delivered. Up to 5% above the ordered quantity is accepted per item. The job becomes “Delivered” once every item is fully delivered.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setDeliveryModal(null)}>Cancel</button>
              <button className={btnPrimary} disabled={busy}>{deliveryModal.editId ? "Save changes" : "Save delivery"}</button>
            </div>
          </form>
        </Modal>
      )}

      {challan && (
        <Modal title={`Challan ${challan.challanNo}`} onClose={() => setChallan(null)} wide>
          <div className="mb-3 flex justify-end"><button className={btnPrimary} onClick={printChallan}><Printer size={16} /> Print challan</button></div>
          <div className="max-h-[70vh] overflow-auto rounded-lg border"><div ref={challanRef}><ChallanSheet order={order} delivery={challan} /></div></div>
        </Modal>
      )}
    </div>
  );
};

const Info = ({ label, value }) => (
  <div><span className="text-slate-500">{label}</span><div className="font-medium text-slate-800">{value || "—"}</div></div>
);
const Row = ({ label, value, bold }) => (
  <div className={`flex justify-between ${bold ? "border-t pt-1 text-base font-bold text-slate-800" : "text-slate-600"}`}><span>{label}</span><span className="tabular-nums">{value}</span></div>
);

export default OrderDetail;
