import { useEffect, useState, useCallback } from "react";
import { Fingerprint, Loader2, Trash2, UploadCloud, CheckCircle2, XCircle } from "lucide-react";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchMachine, pushToMachine, removeFromMachine } from "../../features/employeeProfile/employeeProfileSlice";

const errText = (e) => (typeof e === "string" ? e : null) || e?.response?.data?.message || e?.message || "কিছু একটা ভুল হয়েছে";

// একজন কর্মীকে ফিঙ্গারপ্রিন্ট মেশিনে Add / Update / Delete করার প্যানেল
function MachinePanel({ employeeId, canManage = true, onChanged }) {
  const dispatch = useAppDispatch();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState({});
  const [pins, setPins] = useState({});
  const [results, setResults] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await dispatch(fetchMachine(employeeId)).unwrap();
      setDevices(data.devices || []);
      setPins((prev) => {
        const next = { ...prev };
        (data.devices || []).forEach((d) => {
          if (next[d._id] === undefined) next[d._id] = d.deviceUserId || "";
        });
        return next;
      });
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [dispatch, employeeId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const chosen = devices.filter((d) => selected[d._id]);

  const afterAction = (data) => {
    setResults(data.results || []);
    setDevices(data.devices || []);
    onChanged?.();
  };

  const push = async () => {
    if (!chosen.length) return;
    setBusy(true);
    setResults(null);
    try {
      const data = await dispatch(
        pushToMachine({
          employeeId,
          body: { devices: chosen.map((d) => ({ deviceId: d._id, deviceUserId: (pins[d._id] || "").trim() })) },
        }),
      ).unwrap();
      afterAction(data);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!chosen.length) return;
    if (!window.confirm("নির্বাচিত মেশিন থেকে এই কর্মীর ইউজার ও আঙুলের ছাপ মুছে যাবে। নিশ্চিত?")) return;
    setBusy(true);
    setResults(null);
    try {
      const data = await dispatch(
        removeFromMachine({ employeeId, body: { devices: chosen.map((d) => d._id) } }),
      ).unwrap();
      afterAction(data);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-slate-500">
        <Loader2 size={16} className="animate-spin" /> ডিভাইস লোড হচ্ছে...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {devices.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
          এই কোম্পানিতে কোনো Active ডিভাইস নেই। আগে Devices পেজ থেকে ডিভাইস যোগ করুন।
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3"></th>
                <th className="p-3">ডিভাইস</th>
                <th className="p-3">Device User ID (PIN)</th>
                <th className="p-3">অবস্থা</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d._id} className="border-t">
                  <td className="p-3">
                    <input
                      type="checkbox"
                      disabled={!canManage}
                      checked={!!selected[d._id]}
                      onChange={(e) => setSelected((s) => ({ ...s, [d._id]: e.target.checked }))}
                    />
                  </td>
                  <td className="p-3">
                    <div className="font-medium">{d.name}</div>
                    <div className="text-xs text-slate-500">
                      {d.deviceId} · {d.protocol === "ADMS" ? "ADMS (Push)" : d.ip}
                    </div>
                  </td>
                  <td className="p-3">
                    <input
                      value={pins[d._id] ?? ""}
                      disabled={!canManage}
                      onChange={(e) => setPins((p) => ({ ...p, [d._id]: e.target.value }))}
                      placeholder="যেমন 101"
                      maxLength={9}
                      className="w-28 rounded-lg border px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="p-3">
                    {d.mapped ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs text-emerald-700">
                        মেশিনে আছে (PIN {d.deviceUserId})
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">যুক্ত নেই</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canManage && devices.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={push}
            disabled={busy || !chosen.length}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
            মেশিনে Add / Update
          </button>
          <button
            onClick={remove}
            disabled={busy || !chosen.length}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 size={16} /> মেশিন থেকে Delete
          </button>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Fingerprint size={14} /> আঙুলের ছাপ মেশিনেই দিতে হবে; এখান থেকে শুধু ইউজার (ID + নাম) যায়।
          </span>
        </div>
      )}

      {results && (
        <div className="space-y-2">
          {results.map((r, i) => (
            <div
              key={i}
              className={`flex items-start gap-2 rounded-lg p-3 text-sm ${r.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
            >
              {r.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <XCircle size={16} className="mt-0.5 shrink-0" />}
              <div>
                <b>{r.deviceName || r.deviceCode}</b>: {r.message}
                {r.hint && <div className="mt-1 text-xs opacity-80">{r.hint}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MachinePanel;
