import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { useReactToPrint } from "react-to-print";
import { Loader2, Printer } from "lucide-react";
import ChallanSheet from "../components/marketing/ChallanSheet";

// QR স্ক্যান করলে খোলে — লগইন ছাড়া। শুধু এই চালানের তথ্য দেখায়, কিছু এডিট করা যায় না।
// মনে রাখুন: লগইন-টোকেন/কোম্পানি হেডার পাঠানোর ইন্টারসেপ্টর এড়াতে এখানে আলাদা axios ব্যবহার হয়েছে।
const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const PublicChallan = () => {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const sheetRef = useRef(null);
  const print = useReactToPrint({
    contentRef: sheetRef,
    documentTitle: data ? `Challan-${data.delivery.challanNo}` : "Challan",
    pageStyle: "@page { size: A4 portrait; margin: 5mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }",
  });

  useEffect(() => {
    // সার্চ ইঞ্জিনে ইনডেক্স না হওয়ার জন্য
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/public/challan/${encodeURIComponent(token)}`)
      .then((r) => alive && setData(r.data))
      .catch((e) => alive && setError(e?.response?.status === 404 ? "This challan was not found. Please check the QR code." : "Could not load the challan. Please try again."));
    return () => { alive = false; };
  }, [token]);

  if (error) return <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 text-center text-slate-600">{error}</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center gap-2 bg-slate-100 text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading…</div>;

  return (
    <div className="min-h-screen bg-slate-100 p-3 sm:p-6">
      <div className="mx-auto mb-3 flex max-w-[794px] items-center justify-between print:hidden">
        <p className="text-sm font-semibold text-slate-700">Delivery challan {data.delivery.challanNo}</p>
        <button onClick={print} className="inline-flex items-center gap-1.5 rounded-lg bg-[#173C38] px-3 py-2 text-sm font-medium text-white"><Printer size={15} /> Print / Save PDF</button>
      </div>
      {/* ছোট স্ক্রিনে পাশে স্ক্রল, A4 লেআউট অক্ষুণ্ণ */}
      <div className="mx-auto max-w-[794px] overflow-x-auto rounded-lg shadow">
        <div ref={sheetRef} className="min-w-[640px]">
          <ChallanSheet order={data.order} delivery={data.delivery} />
        </div>
      </div>
    </div>
  );
};

export default PublicChallan;
