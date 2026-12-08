import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UserMinus, Plus, Search, X, Pencil, Undo2 } from "lucide-react";
import api from "../services/api";
import { useAppSelector } from "../hooks/useAppSelector";

const TYPES = [
  ["Retirement", "অবসর (Retirement)"],
  ["Resignation", "পদত্যাগ (Resignation)"],
  ["Termination", "বরখাস্ত (Termination)"],
  ["Other", "অন্যান্য"],
];
const typeLabel = (v) => TYPES.find(([k]) => k === v)?.[1] || v || "-";

const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" })
    : "-";
const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const today = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

const emptyForm = () => ({
  type: "Retirement",
  applicationDate: today(),
  effectiveDate: "",
  reason: "",
  note: "",
});

const Retirements = () => {
  const user = useAppSelector((s) => s.auth.user);
  const canManage = ["ADMIN", "HR"].includes(user?.role);
  const [params, setParams] = useSearchParams();

  const [tab, setTab] = useState("SCHEDULED");
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  // modal
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null); // বিদ্যমান রেকর্ড এডিট হলে সেই কর্মী
  const [employee, setEmployee] = useState(null);
  const [empSearch, setEmpSearch] = useState("");
  const [empResults, setEmpResults] = useState([]);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/retirements", {
        params: { status: tab, ...(search.trim() ? { search: search.trim() } : {}) },
      });
      setRows(data.employees || []);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    load();
  }, [load]);

  // Employees পেজ থেকে ?employee=<id> দিয়ে এলে ফর্ম খুলে দেওয়া
  useEffect(() => {
    const id = params.get("employee");
    if (!id || !canManage) return;
    (async () => {
      try {
        const { data } = await api.get(`/employees/${id}`);
        setEditing(null);
        setEmployee(data.employee);
        setForm(emptyForm());
        setFormError("");
        setOpen(true);
      } catch {
        /* ignore */
      } finally {
        setParams({}, { replace: true });
      }
    })();
  }, [params, canManage, setParams]);

  // নতুন এন্ট্রির জন্য কর্মী সার্চ
  useEffect(() => {
    if (!open || editing || employee || empSearch.trim().length < 1) {
      setEmpResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get("/employees", {
          params: { search: empSearch.trim(), status: "Active", limit: 8 },
        });
        setEmpResults((data.employees || []).filter((e) => e.retirement?.status !== "SCHEDULED"));
      } catch {
        setEmpResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [empSearch, open, editing, employee]);

  const openNew = () => {
    setEditing(null);
    setEmployee(null);
    setEmpSearch("");
    setForm(emptyForm());
    setFormError("");
    setOpen(true);
  };

  const openEdit = (emp) => {
    setEditing(emp);
    setEmployee(emp);
    setForm({
      type: emp.retirement?.type || "Retirement",
      applicationDate: toInput(emp.retirement?.applicationDate),
      effectiveDate: toInput(emp.retirement?.effectiveDate),
      reason: emp.retirement?.reason || "",
      note: emp.retirement?.note || "",
    });
    setFormError("");
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!employee) return setFormError("কর্মী বাছুন");
    if (!form.applicationDate) return setFormError("আবেদনের তারিখ দিন");
    if (!form.effectiveDate) return setFormError("ইফেক্টিভ তারিখ দিন");
    setSaving(true);
    try {
      const { data } = editing
        ? await api.put(`/retirements/${editing._id}`, form)
        : await api.post("/retirements", { employee: employee._id, ...form });
      setMsg(data.message);
      setOpen(false);
      setTab(data.employee?.employmentStatus === "Retired" ? "COMPLETED" : "SCHEDULED");
      load();
    } catch (err) {
      setFormError(err.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  const cancelOrReinstate = async (emp) => {
    const done = emp.retirement?.status === "COMPLETED";
    const ok = window.confirm(
      done
        ? `${emp.name} কে আবার Active করবেন?`
        : `${emp.name} এর রিটায়ারমেন্ট বাতিল করবেন?`,
    );
    if (!ok) return;
    try {
      const { data } = await api.post(`/retirements/${emp._id}/cancel`);
      setMsg(data.message);
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const inputCls = "w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
            <UserMinus className="text-emerald-600" size={26} />
            Retirement
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            যারা চলে গেছে বা যাবে — ইফেক্টিভ তারিখের পর কর্মী disabled হবে এবং শুধু এই পেজেই পাওয়া যাবে।
          </p>
        </div>
        {canManage && (
          <button
            onClick={openNew}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Plus size={17} />
            নতুন রিটায়ারমেন্ট
          </button>
        )}
      </div>

      {msg && (
        <div className="flex justify-between rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {msg}
          <button onClick={() => setMsg("")}><X size={16} /></button>
        </div>
      )}
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4">
        {[
          ["SCHEDULED", "নির্ধারিত (যাবে)"],
          ["COMPLETED", "কার্যকর (চলে গেছে)"],
        ].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${
              tab === k ? "border-emerald-600 bg-emerald-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID / নাম / সেকশন"
            className="rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3">ID</th>
              <th className="p-3">নাম</th>
              <th className="p-3">বিভাগ / সেকশন</th>
              <th className="p-3">ধরন</th>
              <th className="p-3">আবেদনের তারিখ</th>
              <th className="p-3">ইফেক্টিভ তারিখ</th>
              <th className="p-3">কারণ</th>
              {canManage && <th className="p-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">Loading...</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-slate-500">কোনো রেকর্ড নেই</td></tr>
            )}
            {rows.map((emp) => (
              <tr key={emp._id} className="border-t">
                <td className="p-3 font-medium">{emp.employeeId}</td>
                <td className="p-3">{emp.name}</td>
                <td className="p-3">
                  {emp.department?.name || "-"}
                  {emp.section ? ` / ${emp.section}` : ""}
                </td>
                <td className="p-3">{typeLabel(emp.retirement?.type)}</td>
                <td className="p-3">{fmt(emp.retirement?.applicationDate)}</td>
                <td className="p-3 font-medium">{fmt(emp.retirement?.effectiveDate)}</td>
                <td className="p-3 text-slate-600">{emp.retirement?.reason || "-"}</td>
                {canManage && (
                  <td className="p-3">
                    <div className="flex justify-end gap-2">
                      {emp.retirement?.status === "SCHEDULED" && (
                        <button
                          onClick={() => openEdit(emp)}
                          className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                          title="তারিখ/কারণ এডিট"
                        >
                          <Pencil size={17} />
                        </button>
                      )}
                      <button
                        onClick={() => cancelOrReinstate(emp)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-amber-700 hover:bg-amber-50"
                      >
                        <Undo2 size={15} />
                        {emp.retirement?.status === "COMPLETED" ? "Reinstate" : "বাতিল"}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{editing ? "রিটায়ারমেন্ট এডিট" : "নতুন রিটায়ারমেন্ট"}</h2>
              <button type="button" onClick={() => setOpen(false)}><X size={20} /></button>
            </div>

            {/* কর্মী */}
            {employee ? (
              <div className="flex items-center justify-between rounded-lg border bg-slate-50 p-3 text-sm">
                <span>
                  <strong>{employee.employeeId}</strong> — {employee.name}
                  {employee.section ? ` (${employee.section})` : ""}
                </span>
                {!editing && (
                  <button type="button" onClick={() => setEmployee(null)} className="text-xs text-blue-600">
                    পরিবর্তন
                  </button>
                )}
              </div>
            ) : (
              <div className="relative">
                <input
                  autoFocus
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="কর্মীর ID বা নাম লিখে সার্চ করুন"
                  className={inputCls}
                />
                {empResults.length > 0 && (
                  <div className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-lg border bg-white shadow">
                    {empResults.map((e) => (
                      <button
                        type="button"
                        key={e._id}
                        onClick={() => { setEmployee(e); setEmpResults([]); }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        <strong>{e.employeeId}</strong> — {e.name}
                        <span className="text-slate-500"> {e.section ? `· ${e.section}` : ""}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">আবেদনের তারিখ</label>
                <input type="date" value={form.applicationDate} onChange={set("applicationDate")} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">ইফেক্টিভ তারিখ (শেষ কর্মদিবস)</label>
                <input type="date" value={form.effectiveDate} onChange={set("effectiveDate")} className={inputCls} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">ধরন</label>
              <select value={form.type} onChange={set("type")} className={inputCls}>
                {TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">কারণ</label>
              <input value={form.reason} onChange={set("reason")} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">নোট</label>
              <textarea rows={2} value={form.note} onChange={set("note")} className={inputCls} />
            </div>

            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              ইফেক্টিভ তারিখ পর্যন্ত কর্মী চালু থাকবে (হাজিরা/বেতন হিসাব হবে)। তার পরের দিন থেকে কর্মী
              disabled হয়ে Employees ও অন্য সব জায়গা থেকে সরে যাবে।
            </p>

            {formError && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{formError}</div>}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2 text-sm">
                বাতিল
              </button>
              <button
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "সংরক্ষণ"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Retirements;
