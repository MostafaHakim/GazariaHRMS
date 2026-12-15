import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, AlertTriangle, CalendarClock } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchMarketingSummary } from "../../features/marketing/marketingSlice";
import { PageHeader, Alert, btnPrimary, money, fmtDate, errMsg } from "../../components/accounts/common";
import { StatusBadge, STATUS_ORDER } from "../../components/marketing/common";

const MarketingDashboard = () => {
  const dispatch = useAppDispatch();
  const { summary, summaryLoading } = useAppSelector((s) => s.marketing);
  const canEdit = ["ADMIN", "MARKETING"].includes(useAppSelector((s) => s.auth.user?.role));
  const [error, setError] = useState("");

  useEffect(() => { dispatch(fetchMarketingSummary()).unwrap().catch((e) => setError(errMsg(e))); }, [dispatch]);

  if (summaryLoading && !summary) return <p className="p-6 text-slate-500">Loading…</p>;
  const by = summary?.byStatus || {};
  const open = ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"].reduce((n, s) => n + (by[s]?.count || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Marketing" subtitle="Where every order stands today.">
        {canEdit && <Link to="/marketing/orders/new" className={btnPrimary}><Plus size={16} /> New order</Link>}
      </PageHeader>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/marketing/orders?overdue=1" className={`rounded-xl border p-4 ${summary?.overdue ? "border-red-200 bg-red-50" : "bg-white"}`}>
          <p className="flex items-center gap-2 text-sm text-slate-600"><AlertTriangle size={16} className={summary?.overdue ? "text-red-600" : "text-slate-400"} /> Overdue deliveries</p>
          <p className={`mt-2 text-3xl font-bold ${summary?.overdue ? "text-red-700" : "text-slate-800"}`}>{summary?.overdue || 0}</p>
        </Link>
        <Link to="/marketing/orders?status=OPEN" className="rounded-xl border bg-white p-4">
          <p className="flex items-center gap-2 text-sm text-slate-600"><CalendarClock size={16} className="text-slate-400" /> Due in the next 7 days</p>
          <p className="mt-2 text-3xl font-bold text-slate-800">{summary?.dueSoon || 0}</p>
        </Link>
        <Link to="/marketing/orders?status=OPEN" className="rounded-xl border bg-white p-4">
          <p className="text-sm text-slate-600">Open orders</p>
          <p className="mt-2 text-3xl font-bold text-slate-800">{open}</p>
        </Link>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-slate-600">Ordered this month</p>
          {(summary?.thisMonth || []).length === 0 ? <p className="mt-2 text-3xl font-bold text-slate-800">0</p> : summary.thisMonth.map((m) => (
            <p key={m.currency} className="mt-2 text-xl font-bold tabular-nums text-slate-800">{m.currency} {money(m.value)} <span className="text-xs font-normal text-slate-500">· {m.count} orders</span></p>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="rounded-xl border bg-white lg:col-span-2">
          <h2 className="border-b px-4 py-3 font-semibold text-slate-800">Orders by status</h2>
          <ul className="divide-y">
            {STATUS_ORDER.map((s) => (
              <li key={s}>
                <Link to={`/marketing/orders?status=${s}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50">
                  <StatusBadge status={s} />
                  <span className="tabular-nums text-slate-700">{by[s]?.count || 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border bg-white lg:col-span-3">
          <h2 className="border-b px-4 py-3 font-semibold text-slate-800">Latest orders</h2>
          {(summary?.recent || []).length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No orders yet. {canEdit && <Link to="/marketing/orders/new" className="text-brand-700 underline">Create the first one.</Link>}</p>
          ) : (
            <ul className="divide-y">
              {summary.recent.map((o) => (
                <li key={o._id}>
                  <Link to={`/marketing/orders/${o._id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                    <div>
                      <p className="font-semibold text-brand-700">{o.jobNo || o.orderNo}</p>
                      <p className="text-slate-600">{o.customer?.name}{o.deliveryDate ? ` · due ${fmtDate(o.deliveryDate)}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular-nums text-slate-800">{o.currency} {money(o.total)}</p>
                      <StatusBadge status={o.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default MarketingDashboard;
