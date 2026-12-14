import { useEffect, useState } from "react";
import { CalendarCheck, Plus, Trash2, X } from "lucide-react";
import api from "../services/api";
import { useAppSelector } from "../hooks/useAppSelector";

const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        timeZone: "UTC",
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

const isFriday = (s) => s && new Date(`${s}T00:00:00Z`).getUTCDay() === 5;

const emptyForm = () => ({ date: "", name: "", shifts: [], offDate: "", offName: "", remarks: "" });

const WorkingDays = () => {
  const user = useAppSelector((s) => s.auth.user);
  const activeCompanyId = useAppSelector((s) => s.company.activeCompanyId);
  const canManage = ["ADMIN", "HR"].includes(user?.role);

  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const { data } = await api.get("/working-days", { params: { year } });
      setRows(data.workingDays || []);
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, activeCompanyId]);

  useEffect(() => {
    api
      .get("/shifts")
      .then(({ data }) => setShifts((data.shifts || []).filter((s) => s.isActive !== false)))
      .catch(() => setShifts([]));
  }, [activeCompanyId]);

  const toggleShift = (id) =>
    setForm((f) => ({
      ...f,
      shifts: f.shifts.includes(id) ? f.shifts.filter((x) => x !== id) : [...f.shifts, id],
    }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!isFriday(form.date)) return setError("তারিখটি শুক্রবার হতে হবে");
    if (form.offDate && form.offDate === form.date) return setError("বদলি ছুটির তারিখ আলাদা হতে হবে");
    setSaving(true);
    try {
      const { data } = await api.post("/working-days", form);
      setMsg(
        data.message +
          (data.recalculated?.length ? ` — হাজিরা আবার হিসাব হয়েছে: ${data.recalculated.join(", ")}` : ""),
      );
      setOpen(false);
      setForm(emptyForm());
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`${fmt(row.date)} — কর্মদিবস ঘোষণা বাতিল করবেন? শুক্রবার আবার সাপ্তাহিক ছুটি হবে।`)) return;
    try {
      const { data } = await api.delete(`/working-days/${row._id}`);
      setMsg(data.message + " (বদলি ছুটি Holidays পেজ থেকে আলাদা মুছতে হবে)");
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  const inputCls = "w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800">
            <CalendarCheck className="text-emerald-600" size={26} />
            Friday Working Days
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            অন্য দিনের ছুটির বদলে শুক্রবারকে সাধারণ কর্মদিবস ঘোষণা — OT নয়, সাধারণ দিনের মতো Present/Late/Absent।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 rounded-lg border px-3 py-2 text-sm"
          />
          {canManage && (
            <button
              onClick={() => {
                setForm(emptyForm());
                setError("");
                setOpen(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <Plus size={17} /> নতুন ঘোষণা
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="flex justify-between rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {msg}
          <button onClick={() => setMsg("")}><X size={16} /></button>
        </div>
      )}
      {!open && error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3">শুক্রবার (কর্মদিবস)</th>
              <th className="p-3">শিফট</th>
              <th className="p-3">বদলি ছুটি</th>
              <th className="p-3">নোট</th>
              {canManage && <th className="p-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">কোনো ঘোষণা নেই</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r._id} className="border-t">
                <td className="p-3 font-medium">{fmt(r.date)}</td>
                <td className="p-3">
                  {r.shifts?.length ? r.shifts.map((s) => s.name).join(", ") : "সব শিফট"}
                </td>
                <td className="p-3">{r.linkedHoliday ? fmt(r.linkedHoliday.date) : "-"}</td>
                <td className="p-3 text-slate-600">{r.remarks || r.name}</td>
                {canManage && (
                  <td className="p-3 text-right">
                    <button onClick={() => remove(r)} className="rounded-lg p-2 text-red-600 hover:bg-red-50">
                      <Trash2 size={17} />
                    </button>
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
              <h2 className="text-lg font-bold">শুক্রবার কর্মদিবস ঘোষণা</h2>
              <button type="button" onClick={() => setOpen(false)}><X size={20} /></button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">শুক্রবারের তারিখ</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                কোন শিফট কাজ করবে (কিছু না বাছলে সব শিফট)
              </label>
              <div className="flex flex-wrap gap-2">
                {shifts.map((s) => (
                  <label
                    key={s._id}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${
                      form.shifts.includes(s._id)
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "bg-white text-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={form.shifts.includes(s._id)}
                      onChange={() => toggleShift(s._id)}
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">বদলে ছুটির দিন (ঐচ্ছিক)</label>
                <input
                  type="date"
                  value={form.offDate}
                  onChange={(e) => setForm({ ...form, offDate: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">ছুটির নাম</label>
                <input
                  value={form.offName}
                  onChange={(e) => setForm({ ...form, offName: e.target.value })}
                  placeholder="Adjusted holiday"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">নোট</label>
              <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={inputCls} />
            </div>

            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              বদলি ছুটির তারিখ দিলে সেদিন নিজে থেকে Holiday তৈরি হবে। আজ বা আগের তারিখ হলে হাজিরা আবার হিসাব হবে।
            </p>

            {error && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</div>}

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

export default WorkingDays;
