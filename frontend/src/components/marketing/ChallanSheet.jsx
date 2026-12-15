import Logo from "../../assets/logo.png";
import { fmtDate } from "../accounts/common";
import { qty } from "./common";

const box = "border border-slate-700";
const lbl =
  "w-[34%] bg-slate-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600";
const val = "px-2 py-1 text-[13px] font-medium text-slate-900";

const Row = ({ a, av, b, bv }) => (
  <tr>
    <td className={`${box} ${lbl}`}>{a}</td>
    <td className={`${box} ${val}`}>{av || " "}</td>
    <td className={`${box} ${lbl}`}>{b}</td>
    <td className={`${box} ${val}`}>{bv || " "}</td>
  </tr>
);

// ডেলিভারি চালান (A4 পোর্ট্রেট) — কোম্পানি/শিপিং ঠিকানা ডেলিভারির সময়ের স্ন্যাপশট
const ChallanSheet = ({ order, delivery }) => {
  const rows = delivery.items.map((l) => ({
    line: l,
    it: order.items.find((x) => String(x._id) === String(l.item)),
  }));
  const total = rows.reduce((s, r) => s + (Number(r.line.qty) || 0), 0);
  const units = [...new Set(rows.map((r) => r.it?.unit).filter(Boolean))];
  const cell = `${box} px-2 py-1.5 text-[12.5px]`;
  const head = `${box}  px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-white`;

  return (
    <div
      className="mx-auto w-full max-w-[794px] bg-white p-7 text-slate-900"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {/* Letterhead */}
      <div className="flex flex-col justify-center items-center gap-4 border-b-4 border-green-800 pb-3">
        <img src={Logo} alt="" className="h-16 w-16 object-contain" />
        <div className="flex flex-col items-center justify-center">
          <p className="text-2xl font-extrabold uppercase tracking-wide text-green-900 font-space ">
            {delivery.fromName}
          </p>
          {delivery.fromAddress ? (
            <p className="mt-0.5 whitespace-pre-line text-[13px] text-slate-700 font-edu">
              {delivery.fromAddress}
            </p>
          ) : (
            <p className="mt-0.5 whitespace-pre-line text-[13px] text-slate-700 font-edu">
              {" "}
              Dashergaon, Bondor, Nazayangonj
            </p>
          )}
          {delivery.fromPhone && (
            <p className="text-[13px] text-slate-700">
              Phone: {delivery.fromPhone}
            </p>
          )}
        </div>
      </div>

      <div className="my-3 flex items-center justify-center">
        <span className="rounded-sm border-2 border-brand-900 px-8 py-1.5 text-lg font-bold uppercase  text-brand-900 font-exo">
          Delivery Challan
        </span>
      </div>

      {/* Reference block */}
      <table className="w-full border-collapse">
        <tbody>
          <Row
            a="Challan no"
            av={<b>{delivery.challanNo}</b>}
            b="Job no"
            bv={<b>{order.jobNo || order.orderNo}</b>}
          />
          <Row
            a="Category"
            av={order.category?.name}
            b="Buyer PO"
            bv={order.buyerPO}
          />
          <Row
            a="Work order no"
            av={order.workOrderNo}
            b="Booking no"
            bv={order.bookingNo}
          />
          <Row
            a="Buyer"
            av={order.buyer?.name}
            b="Customer"
            bv={order.customer?.name}
          />
          <Row
            a="Customer representative"
            av={order.customerRep}
            b="Our sales representative"
            bv={order.salesRep || order.salesPerson?.name}
          />
          <Row
            a="Vehicle no"
            av={delivery.vehicleNo}
            b="Driver"
            bv={delivery.driverName}
          />
          <Row a="Delivery date" av={fmtDate(delivery.date)} b="" bv="" />
        </tbody>
      </table>

      {/* Addresses */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className={`${box} p-2`}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Customer address
          </p>
          <p className="mt-1 text-[13px] font-bold">{order.customer?.name}</p>
          <p className="whitespace-pre-line text-[12.5px] text-slate-700">
            {delivery.customerAddress || order.customer?.address}
          </p>
        </div>
        <div className={`${box} p-2`}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Delivery address
          </p>
          <p className="mt-1 text-[13px] font-bold">{delivery.shipToName}</p>
          <p className="whitespace-pre-line text-[12.5px] text-slate-700">
            {delivery.shipToAddress}
          </p>
          {delivery.shipToContact && (
            <p className="text-[12.5px] text-slate-700">
              Contact: {delivery.shipToContact}
            </p>
          )}
        </div>
      </div>

      {/* Items */}
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr>
            <th className={`${head} w-8`}>#</th>
            <th className={head}>Order no</th>
            <th className={head}>Style</th>
            <th className={head}>Description</th>
            <th className={head}>Width</th>
            <th className={head}>Color</th>
            <th className={`${head} text-right`}>Quantity</th>
            <th className={head}>Unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ line, it }, n) => (
            <tr key={String(line.item)}>
              <td className={cell}>{n + 1}</td>
              <td className={cell}>{it?.orderNo}</td>
              <td className={cell}>{it?.style}</td>
              <td className={cell}>
                {it?.itemName}
                {it?.composition ? (
                  <span className="block text-[11px] text-slate-500">
                    {it.composition}
                  </span>
                ) : null}
              </td>
              <td className={cell}>{it?.width}</td>
              <td className={cell}>{it?.color}</td>
              <td className={`${cell} text-right font-semibold tabular-nums`}>
                {qty(line.qty)}
              </td>
              <td className={cell}>{it?.unit}</td>
            </tr>
          ))}
          <tr className="bg-slate-100">
            <td
              className={`${cell} text-right font-bold uppercase`}
              colSpan={6}
            >
              Total
            </td>
            <td className={`${cell} text-right font-bold tabular-nums`}>
              {qty(total)}
            </td>
            <td className={`${cell} font-semibold`}>
              {units.length === 1 ? units[0] : ""}
            </td>
          </tr>
        </tbody>
      </table>

      {delivery.note && (
        <p className="mt-2 text-[12.5px]">
          <b>Note:</b> {delivery.note}
        </p>
      )}
      <p className="mt-3 text-[11.5px] italic text-slate-600">
        Received the above goods in good condition and correct quantity.
      </p>

      {/* Signatures */}
      <div className="mt-14 grid grid-cols-4 gap-5 text-center text-[11.5px] font-semibold text-slate-700">
        {[
          "Prepared by",
          "Authorised signature",
          "Delivered by",
          "Received by (name,seal,date)",
        ].map((l) => (
          <div key={l} className="border-t border-slate-700 pt-1">
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChallanSheet;
