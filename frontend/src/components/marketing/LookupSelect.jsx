import { useEffect } from "react";
import { Plus } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import { fetchLookups, saveLookup } from "../../features/marketing/marketingSlice";
import { inputCls, btnGhost, errMsg } from "../accounts/common";

// গাড়ি / ড্রাইভার / সেলস রিপ্রেজেন্টেটিভ ড্রপডাউন — তালিকায় না থাকলে "+" দিয়ে সঙ্গে সঙ্গে যোগ করা যায়
// kind: "VEHICLE" | "DRIVER" | "SALES_REP"; value ও onChange নামের (string) ওপর কাজ করে
const LookupSelect = ({ kind, value, onChange, placeholder, addLabel, disabled, onError }) => {
  const dispatch = useAppDispatch();
  const items = useAppSelector((s) => s.marketing.lookups[kind]) || [];
  useEffect(() => { dispatch(fetchLookups(kind)); }, [dispatch, kind]);

  const add = async () => {
    const name = window.prompt(addLabel || "Name");
    if (!name || !name.trim()) return;
    try {
      const l = await dispatch(saveLookup({ body: { kind, name: name.trim() } })).unwrap();
      await dispatch(fetchLookups(kind));
      onChange(l.name);
    } catch (e) { onError?.(errMsg(e)); }
  };

  const hasValue = value && !items.some((i) => i.name === value); // পুরনো/মুছে ফেলা মানও দেখাতে
  return (
    <div className="flex gap-2">
      <select className={inputCls} value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">{placeholder || "Select"}</option>
        {hasValue && <option value={value}>{value}</option>}
        {items.map((i) => <option key={i._id} value={i.name}>{i.name}</option>)}
      </select>
      {!disabled && <button type="button" className={btnGhost} onClick={add} title={addLabel || "Add new"}><Plus size={16} /></button>}
    </div>
  );
};

export default LookupSelect;
