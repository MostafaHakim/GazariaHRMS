import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchBuyerProfile, fetchCustomerProfile } from "../../features/marketing/marketingSlice";
import { Alert, Badge, btnGhost, btnPrimary, th, td, money, fmtDate, errMsg } from "../../components/accounts/common";
import { StatusBadge, ProgressBar, qty } from "../../components/marketing/common";
import BuyerModal from "../../components/marketing/BuyerModal";
import CustomerModal from "../../components/marketing/CustomerModal";

// Buyer ও Customer — দুই জায়গার প্রোফাইল ও অর্ডার ইতিহাস একই পেজ (kind = "buyer" | "customer")
const PartyProfile = ({ kind }) => {
  const { id } = useParams();
  const dispatch = useAppDispatch();
  const canEdit = ["ADMIN", "MARKETING"].includes(useAppSelector((s) => s.auth.user?.role));
  const isBuyer = kind === "buyer";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(false);
  const [tab, setTab] = useState("ALL");

  const load = () => dispatch(isBuyer ? fetchBuyerProfile(id) : fetchCustomerProfile(id)).unwrap().then(setData).catch((e) => setError(errMsg(e)));
  useEffect(() => { setData(null); load(); /* eslint-disable-next-line */ }, [id, kind]);

  if (!data) return error ? <Alert>{error}</Alert> : <div className="flex items-center gap-2 p-6 text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading…</div>;

  const party = data[kind];
  const { stats, orders } = data;
  const shown = orders.filter((o) => (tab === "OPEN" ? ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"].includes(o.status) : tab === "DONE" ? o.status === "DELIVERED" : true));
  const otherKind = isBuyer ? "customer" : "buyer"; // এই তালিকায় অপর পক্ষের কলাম
  const listPath = isBuyer ? "/marketing/buyers" : "/marketing/customers";

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <Link to={listPath} className="text-sm text-slate-500 hover:text-brand-700">← {isBuyer ? "Buyers" : "Customers"}</Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-800">{party.name}</h1>
            {party.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-500">{[party.contactPerson, party.phone, party.email].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-slate-500">{[party.address, party.country].filter(Boolean).join(", ")}</p>
        </div>
        <div className="flex gap-2">
          {canEdit && <button className={btnGhost} onClick={() => setEdit(true)}><Pencil size={16} /> Edit</button>}
          {canEdit && <Link to={`/marketing/orders/new?${kind}=${party._id}`} className={btnPrimary}><Plus size={16} /> New job</Link>}
        </div>
      </div>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Total jobs" value={stats.totalOrders} />
        <Stat label="Open" value={stats.openOrders} />
        <Stat label="Delivered" value={stats.deliveredOrders} />
        <Stat label="Overdue" value={stats.overdueOrders} red={stats.overdueOrders > 0} />
        <div className="rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">Order value (excl. draft/cancelled)</p>
          {stats.value.length === 0 ? <p className="mt-1 text-xl font-bold text-slate-800">—</p> : stats.value.map((v) => <p key={v.currency} className="mt-1 text-lg font-bold tabular-nums text-slate-800">{v.currency} {money(v.value)}</p>)}
        </div>
      </div>

      <div className="rounded-xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="font-semibold text-slate-800">Job history</h2>
          <div className="flex gap-1 text-sm">
            {[["ALL", "All"], ["OPEN", "Open"], ["DONE", "Delivered"]].map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1 ${tab === k ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Job no</th><th className={th}>Category</th><th className={th}>Date</th><th className={th}>{isBuyer ? "Via customer" : "Buyer"}</th><th className={th}>PO</th>
                <th className={`${th} text-right`}>Ordered</th><th className={`${th} text-right`}>Delivered</th><th className={`${th} text-right`}>Pending</th>
                <th className={th}>Delivery date</th><th className={`${th} text-right`}>Total</th><th className={th}>Progress</th><th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={12} className="p-6 text-center text-slate-500">No jobs here yet.</td></tr>}
              {shown.map((o) => (
                <tr key={o._id} className="hover:bg-slate-50">
                  <td className={td}><Link to={`/marketing/orders/${o._id}`} className="font-semibold text-brand-700 hover:underline">{o.jobNo || o.orderNo}</Link>{o.jobNo && <div className="text-[11px] text-slate-400">{o.orderNo}</div>}</td>
                  <td className={td}>{o.category?.name || "—"}</td>
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(o.orderDate)}</td>
                  <td className={td}>{o[otherKind]?.name || "—"}</td>
                  <td className={td}>{o.buyerPO}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(o.orderedQty)}</td>
                  <td className={`${td} text-right tabular-nums`}>{qty(o.deliveredQty)}</td>
                  <td className={`${td} text-right tabular-nums ${o.pendingQty > 0 && o.status !== "CANCELLED" ? "font-medium text-amber-700" : ""}`}>{o.status === "CANCELLED" ? "—" : qty(o.pendingQty)}</td>
                  <td className={`${td} whitespace-nowrap ${o.isOverdue ? "font-semibold text-red-600" : ""}`}>{fmtDate(o.deliveryDate) || "—"}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{o.currency} {money(o.total)}</td>
                  <td className={td}><ProgressBar value={o.progress} /></td>
                  <td className={td}><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {edit && (isBuyer
        ? <BuyerModal buyer={party} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load(); }} />
        : <CustomerModal customer={party} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load(); }} />)}
    </div>
  );
};

const Stat = ({ label, value, red }) => (
  <div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className={`mt-1 text-2xl font-bold ${red ? "text-red-600" : "text-slate-800"}`}>{value}</p></div>
);

export default PartyProfile;
