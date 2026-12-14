import { useEffect, useState, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, TrendingUp, Wallet, CalendarDays, Fingerprint, Plus } from "lucide-react";
import { useAppSelector } from "../hooks/useAppSelector";
import { useAppDispatch } from "../hooks/useAppDispatch";
import { fetchEmployeeProfile, addIncrement } from "../features/employeeProfile/employeeProfileSlice";
import MachinePanel from "../components/employees/MachinePanel";

const errText = (e) => (typeof e === "string" ? e : null) || e?.response?.data?.message || e?.message || "কিছু একটা ভুল হয়েছে";
const money = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-";
const fmtPaid = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "-";
const monthLabel = (m) => {
  const [y, mo] = String(m).split("-");
  return new Date(Date.UTC(+y, +mo - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
};
const LEAVE_LABEL = { CASUAL: "Casual", SICK: "Sick", ANNUAL: "Annual", MATERNITY: "Maternity", UNPAID: "Unpaid", OTHER: "Other" };
const RUN_STATUS = { DRAFT: "Draft", FINALIZED: "Finalized", PAID: "Paid" };

const Card = ({ icon: Icon, title, right, children }) => (
  <section className="rounded-2xl border bg-white p-5 shadow-sm">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
        <Icon size={18} className="text-blue-600" /> {title}
      </h2>
      {right}
    </div>
    {children}
  </section>
);

const Empty = ({ children }) => <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">{children}</p>;

function EmployeeProfile() {
  const { id } = useParams();
  const user = useAppSelector((s) => s.auth?.user);
  const canManage = ["ADMIN", "HR"].includes(user?.role);

  const dispatch = useAppDispatch();
  const data = useAppSelector((s) => s.employeeProfile.profile);
  const loading = useAppSelector((s) => s.employeeProfile.loading);
  const saving = useAppSelector((s) => s.employeeProfile.saving);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({ effectiveDate: "", newGross: "", newBasic: "", note: "" });

  const load = useCallback(async () => {
    setError("");
    try {
      await dispatch(fetchEmployeeProfile(id)).unwrap();
    } catch (e) {
      setError(errText(e));
    }
  }, [dispatch, id]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const openForm = () => {
    setForm({
      effectiveDate: new Date().toISOString().slice(0, 10),
      newGross: data?.salary?.grossSalary || "",
      newBasic: data?.salary?.basicSalary || "",
      note: "",
    });
    setFormError("");
    setShowForm(true);
  };

  const saveIncrement = async (e) => {
    e.preventDefault();
    setFormError("");
    try {
      await dispatch(addIncrement({ id, form })).unwrap();
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(errText(err));
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 p-8 text-slate-500">
        <Loader2 className="animate-spin" size={18} /> লোড হচ্ছে...
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-3 p-6">
        <Link to="/employees" className="inline-flex items-center gap-1 text-sm text-blue-600">
          <ArrowLeft size={16} /> Employee তালিকা
        </Link>
        <div className="rounded-lg bg-red-50 p-4 text-red-700">{error}</div>
      </div>
    );
  }

  const { employee, salary, increments, salaryMonths, leaveMonths, leaves, leaveTotalDays } = data;
  const leaveTypes = [...new Set(leaveMonths.flatMap((m) => Object.keys(m.byType)))];

  return (
    <div className="space-y-5">
      <Link to="/employees" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
        <ArrowLeft size={16} /> Employee তালিকা
      </Link>

      {/* হেডার */}
      <section className="rounded-2xl border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-800">{employee.name}</h1>
            {employee.nameBangla && <div className="text-sm text-slate-500">{employee.nameBangla}</div>}
            <div className="mt-1 text-sm text-slate-600">
              ID: <b>{employee.employeeId}</b>
              {employee.designation?.name && <> · {employee.designation.name}</>}
              {employee.department?.name && <> · {employee.department.name}</>}
              {employee.section && <> · {employee.section}</>}
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs ${employee.employmentStatus === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700"}`}
          >
            {employee.employmentStatus}
          </span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div><dt className="text-slate-500">যোগদান</dt><dd className="font-medium">{fmtDate(employee.joiningDate)}</dd></div>
          <div><dt className="text-slate-500">ধরন</dt><dd className="font-medium">{employee.employmentType}</dd></div>
          <div><dt className="text-slate-500">ফোন</dt><dd className="font-medium">{employee.phone || "-"}</dd></div>
          <div><dt className="text-slate-500">শিফট</dt><dd className="font-medium">{employee.shift?.name || employee.shiftPolicy}</dd></div>
        </dl>
      </section>

      {/* বর্তমান বেতন ও ইনক্রিমেন্ট */}
      <Card
        icon={TrendingUp}
        title="বেতন ও ইনক্রিমেন্ট"
        right={
          canManage && (
            <button
              onClick={openForm}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700"
            >
              <Plus size={15} /> ইনক্রিমেন্ট / বেতন পরিবর্তন
            </button>
          )
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl bg-blue-50 p-3">
            <div className="text-xs text-blue-700">Gross বেতন</div>
            <div className="text-lg font-bold text-blue-900">৳ {money(salary.grossSalary)}</div>
          </div>
          <div className="rounded-xl bg-indigo-50 p-3">
            <div className="text-xs text-indigo-700">Basic বেতন</div>
            <div className="text-lg font-bold text-indigo-900">৳ {money(salary.basicSalary)}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">পেমেন্ট মাধ্যম</div>
            <div className="font-semibold">{salary.paymentMethod}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-slate-500">অ্যাকাউন্ট</div>
            <div className="font-semibold">{salary.paymentAccount || "-"}</div>
          </div>
        </div>

        {showForm && (
          <form onSubmit={saveIncrement} className="mb-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
            <div className="grid gap-3 md:grid-cols-4">
              <label className="text-sm">
                <span className="mb-1 block text-slate-600">কার্যকর তারিখ</span>
                <input type="date" required value={form.effectiveDate}
                  onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-slate-600">নতুন Gross</span>
                <input type="number" min="0" step="any" value={form.newGross}
                  onChange={(e) => setForm({ ...form, newGross: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-slate-600">নতুন Basic</span>
                <input type="number" min="0" step="any" value={form.newBasic}
                  onChange={(e) => setForm({ ...form, newBasic: e.target.value })}
                  className="w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-slate-600">নোট</span>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="যেমন: বার্ষিক ইনক্রিমেন্ট" className="w-full rounded-lg border px-3 py-2" />
              </label>
            </div>
            {formError && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{formError}</div>}
            <div className="flex gap-2">
              <button disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-60">
                {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ"}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">
                বাতিল
              </button>
            </div>
            <p className="text-xs text-slate-500">সংরক্ষণ করলে কর্মীর বর্তমান বেতন সঙ্গে সঙ্গে বদলে যাবে এবং পরের Payroll Generate-এ নতুন বেতন ধরা হবে।</p>
          </form>
        )}

        {increments.length === 0 ? (
          <Empty>এখনো কোনো ইনক্রিমেন্ট/বেতন পরিবর্তনের রেকর্ড নেই।</Empty>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">কার্যকর তারিখ</th>
                  <th className="p-3">আগের Gross</th>
                  <th className="p-3">নতুন Gross</th>
                  <th className="p-3">আগের Basic</th>
                  <th className="p-3">নতুন Basic</th>
                  <th className="p-3">বৃদ্ধি/কমা</th>
                  <th className="p-3">নোট</th>
                </tr>
              </thead>
              <tbody>
                {increments.map((r) => (
                  <tr key={r._id} className="border-t">
                    <td className="p-3">{fmtDate(r.effectiveDate)}</td>
                    <td className="p-3">{money(r.previousGross)}</td>
                    <td className="p-3 font-medium">{money(r.newGross)}</td>
                    <td className="p-3">{money(r.previousBasic)}</td>
                    <td className="p-3 font-medium">{money(r.newBasic)}</td>
                    <td className={`p-3 font-semibold ${r.incrementAmount >= 0 ? "text-brand-600" : "text-red-600"}`}>
                      {r.incrementAmount >= 0 ? "+" : ""}{money(r.incrementAmount)}
                      {r.incrementPercent ? ` (${r.incrementPercent}%)` : ""}
                    </td>
                    <td className="p-3 text-slate-600">
                      {r.note || "-"}
                      {r.createdByName && <div className="text-xs text-slate-400">{r.createdByName}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* মাসভিত্তিক বেতন */}
      <Card icon={Wallet} title="মাসভিত্তিক বেতন (কোন মাসে কত, কবে পেয়েছে)">
        {salaryMonths.length === 0 ? (
          <Empty>এই কর্মীর জন্য এখনো কোনো Payroll বা পেমেন্ট রেকর্ড নেই।</Empty>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">মাস</th>
                  <th className="p-3">Present</th>
                  <th className="p-3">Payable Days</th>
                  <th className="p-3">Net Payable</th>
                  <th className="p-3">পরিশোধ</th>
                  <th className="p-3">পেমেন্টের তারিখ</th>
                  <th className="p-3">Payroll</th>
                </tr>
              </thead>
              <tbody>
                {salaryMonths.map((m) => (
                  <tr key={m.month} className="border-t align-top">
                    <td className="p-3 font-medium">{monthLabel(m.month)}</td>
                    <td className="p-3">{m.present}</td>
                    <td className="p-3">{m.payableDays}</td>
                    <td className="p-3">৳ {money(m.netPayable)}</td>
                    <td className="p-3 font-semibold text-brand-700">
                      {m.paidAmount > 0 ? `৳ ${money(m.paidAmount)}` : <span className="font-normal text-slate-400">-</span>}
                    </td>
                    <td className="p-3">
                      {m.payments.length === 0
                        ? "-"
                        : m.payments.map((p, i) => (
                            <div key={i}>
                              {fmtPaid(p.paidAt)}{" "}
                              <span className="text-xs text-slate-500">({p.method}{m.payments.length > 1 ? ` ৳${money(p.amount)}` : ""})</span>
                            </div>
                          ))}
                    </td>
                    <td className="p-3">
                      {m.runStatus ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{RUN_STATUS[m.runStatus] || m.runStatus}</span>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ছুটি */}
      <Card
        icon={CalendarDays}
        title="ছুটি (মাসভিত্তিক)"
        right={<span className="text-sm text-slate-500">মোট অনুমোদিত ছুটি: <b>{leaveTotalDays}</b> দিন</span>}
      >
        {leaveMonths.length === 0 ? (
          <Empty>কোনো অনুমোদিত ছুটির রেকর্ড নেই।</Empty>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">মাস</th>
                    {leaveTypes.map((t) => (
                      <th key={t} className="p-3">{LEAVE_LABEL[t] || t}</th>
                    ))}
                    <th className="p-3">মোট দিন</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveMonths.map((m) => (
                    <tr key={m.month} className="border-t">
                      <td className="p-3 font-medium">{monthLabel(m.month)}</td>
                      {leaveTypes.map((t) => (
                        <td key={t} className="p-3">{m.byType[t] || "-"}</td>
                      ))}
                      <td className="p-3 font-semibold">{m.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-blue-600">ছুটির তালিকা দেখুন ({leaves.length})</summary>
              <ul className="mt-2 divide-y rounded-xl border">
                {leaves.map((l) => (
                  <li key={l._id} className="flex flex-wrap justify-between gap-2 p-3">
                    <span>{fmtDate(l.fromDate)} → {fmtDate(l.toDate)} · {l.totalDays} দিন · {LEAVE_LABEL[l.leaveType] || l.leaveType}</span>
                    <span className="text-slate-500">{l.reason || ""}</span>
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </Card>

      {/* মেশিন */}
      <Card icon={Fingerprint} title="ফিঙ্গারপ্রিন্ট মেশিন">
        <MachinePanel employeeId={employee._id} canManage={canManage} onChanged={load} />
      </Card>
    </div>
  );
}

export default EmployeeProfile;
