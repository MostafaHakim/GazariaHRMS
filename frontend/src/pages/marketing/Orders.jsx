import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, FileSpreadsheet, ChevronLeft, ChevronRight } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchOrders, fetchCustomers, fetchBuyers, fetchCategories } from "../../features/marketing/marketingSlice";
import { PageHeader, Alert, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, exportExcel, errMsg } from "../../components/accounts/common";
import { StatusBadge, STATUS_META, STATUS_ORDER, ProgressBar } from "../../components/marketing/common";

const Orders = () => {
  const dispatch = useAppDispatch();
  const [params, setParams] = useSearchParams();
  const { orders, total, page, limit, ordersLoading, customers, buyers, categories } = useAppSelector((s) => s.marketing);
  const canEdit = ["ADMIN", "MARKETING"].includes(useAppSelector((s) => s.auth.user?.role));
  const [error, setError] = useState("");
  const [search, setSearch] = useState(params.get("search") || "");

  const f = {
    status: params.get("status") || "",
    customer: params.get("customer") || "",
    buyer: params.get("buyer") || "",
    category: params.get("category") || "",
    from: params.get("from") || "",
    to: params.get("to") || "",
    overdue: params.get("overdue") || "",
    page: Number(params.get("page")) || 1,
  };
  const q = params.get("search") || "";

  const setFilter = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries({ page: "", ...patch }).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  useEffect(() => { dispatch(fetchCustomers({ active: "all" })); dispatch(fetchBuyers({ active: "all" })); dispatch(fetchCategories({ active: "all" })); }, [dispatch]);
  useEffect(() => {
    dispatch(fetchOrders({ ...f, search: q, limit: 25 })).unwrap().catch((e) => setError(errMsg(e)));
    // eslint-disable-next-line
  }, [dispatch, params]);
  // সার্চ বক্সে টাইপ থামলে ফিল্টার বসে
  useEffect(() => {
    if (search === q) return undefined;
    const t = setTimeout(() => setFilter({ search }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [search]);

  const pages = Math.max(1, Math.ceil(total / limit));
  const exportRows = () =>
    exportExcel("marketing-orders", [{
      name: "Orders",
      rows: [
        ["Job no", "Order no", "Date", "Buyer", "Customer", "Buyer PO", "Items", "Delivery date", "Currency", "Total", "Progress %", "Status"],
        ...orders.map((o) => [o.jobNo || "", o.orderNo, fmtDate(o.orderDate), o.buyer?.name || "", o.customer?.name || "", o.buyerPO, o.items.map((i) => `${i.itemName} ${i.width} ${i.color}`.trim()).join("; "), fmtDate(o.deliveryDate), o.currency, o.total, o.progress, STATUS_META[o.status]?.label || o.status]),
      ],
    }]);

  return (
    <div className="space-y-5">
      <PageHeader title="Jobs" subtitle="Jobs from buyers (via customers), from confirmation to delivery.">
        <button className={btnGhost} onClick={exportRows} disabled={!orders.length}><FileSpreadsheet size={16} className="text-brand-600" /> Excel</button>
        {canEdit && <Link to="/marketing/orders/new" className={btnPrimary}><Plus size={16} /> New job</Link>}
      </PageHeader>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid gap-3 rounded-xl border bg-white p-3 sm:grid-cols-2 lg:grid-cols-8">
        <div className="relative lg:col-span-2">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Job, work order, booking, style, challan…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={inputCls} value={f.status} onChange={(e) => setFilter({ status: e.target.value })}>
          <option value="">All statuses</option>
          <option value="OPEN">Open (not closed)</option>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
        </select>
        <select className={inputCls} value={f.category} onChange={(e) => setFilter({ category: e.target.value })}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <select className={inputCls} value={f.buyer} onChange={(e) => setFilter({ buyer: e.target.value })}>
          <option value="">All buyers</option>
          {buyers.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
        </select>
        <select className={inputCls} value={f.customer} onChange={(e) => setFilter({ customer: e.target.value })}>
          <option value="">All customers</option>
          {customers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <input type="date" className={inputCls} value={f.from} onChange={(e) => setFilter({ from: e.target.value })} title="Order date from" />
        <input type="date" className={inputCls} value={f.to} onChange={(e) => setFilter({ to: e.target.value })} title="Order date to" />
        <label className="flex items-center gap-2 text-sm text-slate-700 lg:col-span-2">
          <input type="checkbox" checked={f.overdue === "1"} onChange={(e) => setFilter({ overdue: e.target.checked ? "1" : "" })} /> Overdue deliveries only
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>Job</th><th className={th}>Category</th><th className={th}>Date</th><th className={th}>Buyer</th><th className={th}>Via customer</th><th className={th}>Items</th>
              <th className={th}>Delivery</th><th className={`${th} text-right`}>Total</th><th className={th}>Delivered</th><th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {ordersLoading && <tr><td colSpan={10} className="p-6 text-center text-slate-500">Loading…</td></tr>}
            {!ordersLoading && orders.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-slate-500">No jobs match these filters.</td></tr>}
            {orders.map((o) => (
              <tr key={o._id} className="hover:bg-slate-50">
                <td className={td}>
                  <Link to={`/marketing/orders/${o._id}`} className="font-semibold text-brand-700 hover:underline">{o.jobNo || o.orderNo}</Link>
                  {o.jobNo && <div className="text-[11px] text-slate-400">{o.orderNo}</div>}
                  {o.buyerPO && <div className="text-xs text-slate-500">PO: {o.buyerPO}</div>}
                </td>
                <td className={td}>{o.category?.name || "—"}</td>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(o.orderDate)}</td>
                <td className={td}>{o.buyer?.name || "—"}</td>
                <td className={td}>{o.customer?.name}</td>
                <td className={td}>
                  {o.items[0]?.itemName}{o.items[0]?.width ? ` · ${o.items[0].width}` : ""}
                  {o.items.length > 1 && <span className="ml-1 text-xs text-slate-500">+{o.items.length - 1} more</span>}
                </td>
                <td className={`${td} whitespace-nowrap ${o.isOverdue ? "font-semibold text-red-600" : ""}`}>
                  {fmtDate(o.deliveryDate) || "—"}{o.isOverdue && <div className="text-[11px] font-normal">Overdue</div>}
                </td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{o.currency} {money(o.total)}</td>
                <td className={td}><ProgressBar value={o.progress} /></td>
                <td className={td}><StatusBadge status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > limit && (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span>{total} jobs · page {page} of {pages}</span>
          <div className="flex gap-2">
            <button className={btnGhost} disabled={page <= 1} onClick={() => setFilter({ page: String(page - 1) })}><ChevronLeft size={16} /> Previous</button>
            <button className={btnGhost} disabled={page >= pages} onClick={() => setFilter({ page: String(page + 1) })}>Next <ChevronRight size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Orders;
