import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Search } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchCustomers } from "../../features/marketing/marketingSlice";
import { PageHeader, Alert, Badge, inputCls, btnPrimary, th, td, errMsg } from "../../components/accounts/common";
import CustomerModal from "../../components/marketing/CustomerModal";

const Customers = () => {
  const dispatch = useAppDispatch();
  const { customers, customersLoading } = useAppSelector((s) => s.marketing);
  const canEdit = ["ADMIN", "MARKETING"].includes(useAppSelector((s) => s.auth.user?.role));
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [error, setError] = useState("");

  const load = async () => {
    try { await dispatch(fetchCustomers({ search, active: "all" })).unwrap(); }
    catch (e) { setError(errMsg(e)); }
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [search]);

  return (
    <div className="space-y-5">
      <PageHeader title="Customers" subtitle="Customers (agents / merchandisers) through whom buyer jobs reach this company.">
        {canEdit && <button className={btnPrimary} onClick={() => setModal({})}><Plus size={16} /> New customer</button>}
      </PageHeader>
      <Alert onClose={() => setError("")}>{error}</Alert>
      <div className="relative max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={`${inputCls} pl-9`} placeholder="Search name, contact or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead><tr><th className={th}>Name</th><th className={th}>Contact</th><th className={th}>Phone</th><th className={th}>Country</th><th className={th}>Status</th><th className={th} /></tr></thead>
          <tbody>
            {customersLoading && <tr><td colSpan={6} className="p-6 text-center text-slate-500">Loading…</td></tr>}
            {!customersLoading && customers.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No customers yet. Add a customer before creating a job.</td></tr>}
            {customers.map((c) => (
              <tr key={c._id} className={c.isActive ? "" : "opacity-50"}>
                <td className={`${td} font-medium`}><Link to={`/marketing/customers/${c._id}`} className="text-brand-700 hover:underline">{c.name}</Link></td>
                <td className={td}>{c.contactPerson}</td>
                <td className={td}>{c.phone}</td>
                <td className={td}>{c.country}</td>
                <td className={td}>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                <td className={`${td} text-right`}>
                  {canEdit && <button title="Edit" className="rounded p-1.5 text-blue-600 hover:bg-blue-50" onClick={() => setModal(c)}><Pencil size={16} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal && <CustomerModal customer={modal._id ? modal : null} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
    </div>
  );
};

export default Customers;
