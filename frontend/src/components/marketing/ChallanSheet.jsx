import { QRCodeSVG } from "qrcode.react";
import Logo from "../../assets/logo.png";
import { fmtDate } from "../accounts/common";
import { qty } from "./common";

const box = "border border-slate-300";

const label =
  "bg-slate-50 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-500";

const value = "px-2 py-1 text-[10.5px] font-semibold text-slate-800";

// QR-এর লিংক: কাস্টমার বাইরে থেকে স্ক্যান করবে, তাই অফিসের LAN ঠিকানা নয়, পাবলিক ঠিকানা লাগবে।
// .env এ VITE_PUBLIC_APP_URL=https://your-site.com দিন; না দিলে বর্তমান ঠিকানা (window.location.origin) ব্যবহার হবে।
export const challanPublicUrl = (token) => {
  if (!token) return "";
  const base = String(
    import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin,
  ).replace(/\/+$/, "");
  return `${base}/challan/${token}`;
};

const InfoRow = ({ a, av, b, bv }) => (
  <tr>
    <td className={`${box} ${label} w-[20%]`}>{a}</td>
    <td className={`${box} ${value} w-[30%]`}>{av || "-"}</td>
    <td className={`${box} ${label} w-[20%]`}>{b}</td>
    <td className={`${box} ${value} w-[30%]`}>{bv || "-"}</td>
  </tr>
);

const AddressCard = ({ title, name, address, contact }) => (
  <div className={`${box} overflow-hidden rounded-sm`}>
    <div className="bg-[#173C38] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-widest text-white">
      {title}
    </div>

    <div className="min-h-[54px] px-2.5 py-1.5">
      <p className="text-[11px] font-bold text-slate-900">{name || "-"}</p>

      <p className="mt-0.5 whitespace-pre-line text-[10px] leading-[1.35] text-slate-600">
        {address || "-"}
      </p>

      {contact && (
        <p className="mt-0.5 text-[9.5px] text-slate-600">Contact: {contact}</p>
      )}
    </div>
  </div>
);

const SectionTitle = ({ children }) => (
  <div className="mb-1.5 mt-2.5 flex items-center gap-2">
    <div className="h-3.5 w-1 bg-[#3B9B72]" />
    <h3 className="text-[10px] font-extrabold uppercase tracking-widest text-[#173C38]">
      {children}
    </h3>
  </div>
);

const ChallanSheet = ({ order, delivery }) => {
  const rows = delivery.items.map((line) => ({
    line,
    it: order.items.find((x) => String(x._id) === String(line.item)),
  }));

  const total = rows.reduce((sum, row) => sum + (Number(row.line.qty) || 0), 0);

  const totalCartons = rows.reduce(
    (sum, row) => sum + (Number(row.line.cartons) || 0),
    0,
  );

  const units = [...new Set(rows.map((row) => row.it?.unit).filter(Boolean))];

  const qrUrl = challanPublicUrl(delivery.publicToken);

  const cell =
    "border border-slate-300 px-1.5 py-[4px] text-[9.5px] leading-tight text-slate-700";

  const head =
    "border border-[#173C38] bg-[#173C38] px-1.5 py-1.5 text-left text-[8.5px] font-bold uppercase tracking-wide !text-white";

  return (
    <div
      className="challan-print mx-auto w-full max-w-[794px] bg-white px-6 py-4 text-slate-900"
      style={{
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      {/* HEADER */}
      <div className="flex items-center gap-3 border-b-[3px] border-[#173C38] pb-2">
        <div className="h-14 w-14 shrink-0">
          <img
            src={Logo}
            alt="Company Logo"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="text-[19px] font-extrabold uppercase tracking-wide text-[#173C38]">
            {delivery.fromName}
          </h1>

          <p className="mt-0.5 whitespace-pre-line text-[10px] leading-4 text-slate-600">
            {delivery.fromAddress || "Dashergaon, Bondor, Narayanganj"}
          </p>

          {delivery.fromPhone && (
            <p className="text-[10px] text-slate-700">
              Phone: {delivery.fromPhone}
            </p>
          )}
        </div>

        {/* QR: স্ক্যান করলে এই চালানটি দেখা যাবে */}
        {qrUrl ? (
          <div className="shrink-0 text-center">
            <QRCodeSVG
              value={qrUrl}
              size={64}
              level="M"
              marginSize={0}
              bgColor="#ffffff"
              fgColor="#173C38"
              className="mx-auto"
            />
            <p className="mt-0.5 text-[7px] font-bold uppercase tracking-wider text-slate-500">
              Scan to view challan
            </p>
          </div>
        ) : (
          <div className="text-right">
            <p className="text-[8px] font-bold uppercase tracking-[2px] text-slate-400">
              Official Document
            </p>
            <p className="mt-1 text-[10px] font-bold text-[#173C38]">
              GOODS DELIVERY
            </p>
          </div>
        )}
      </div>

      {/* TITLE */}
      <div className="my-2.5 flex items-center justify-between">
        <div>
          <h2 className="text-[18px] font-extrabold uppercase tracking-wider text-[#173C38]">
            Delivery Challan
          </h2>
          <p className="text-[8px] font-semibold uppercase tracking-[1.5px] text-slate-400">
            Goods Dispatch & Receiving Document
          </p>
        </div>

        <div className="border-l-[3px] border-[#3B9B72] pl-2.5 text-right">
          <p className="text-[8px] font-bold uppercase tracking-widest text-slate-400">
            Challan Reference
          </p>
          <p className="mt-0.5 text-[13px] font-extrabold text-[#173C38]">
            {delivery.challanNo || "-"}
          </p>
          {delivery.editCount > 0 && (
            <p className="text-[8px] font-bold uppercase tracking-wider text-amber-700">
              Revised
              {delivery.editedAt ? ` · ${fmtDate(delivery.editedAt)}` : ""}
            </p>
          )}
        </div>
      </div>

      {/* SUMMARY */}
      <div className="mb-2 grid grid-cols-3 gap-2">
        {[
          {
            label: "Challan Number",
            value: delivery.challanNo,
          },
          {
            label: "Job Number",
            value: order.jobNo || order.orderNo,
          },
          {
            label: "Delivery Date",
            value: fmtDate(delivery.date),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="border border-slate-200 bg-slate-50 px-2.5 py-1.5"
          >
            <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
              {item.label}
            </p>
            <p className="mt-0.5 text-[10.5px] font-extrabold text-[#173C38]">
              {item.value || "-"}
            </p>
          </div>
        ))}
      </div>

      {/* ORDER INFORMATION */}
      <SectionTitle>Order Information</SectionTitle>

      <table className="w-full border-collapse">
        <tbody>
          <InfoRow
            a="Category"
            av={order.category?.name}
            b="Buyer PO"
            bv={order.buyerPO}
          />

          <InfoRow
            a="Work Order No"
            av={order.workOrderNo}
            b="Booking No"
            bv={order.bookingNo}
          />

          <InfoRow
            a="Buyer"
            av={order.buyer?.name}
            b="Customer"
            bv={order.customer?.name}
          />

          <InfoRow
            a="Customer Representative"
            av={order.customerRep}
            b="Sales Representative"
            bv={order.salesRep || order.salesPerson?.name}
          />

          <InfoRow
            a="Vehicle No"
            av={delivery.vehicleNo}
            b="Driver Name"
            bv={delivery.driverName}
          />
        </tbody>
      </table>

      {/* DELIVERY ADDRESS */}
      <SectionTitle>Delivery Details</SectionTitle>

      <div className="grid grid-cols-2 gap-2">
        <AddressCard
          title="Customer Address"
          name={order.customer?.name}
          address={delivery.customerAddress || order.customer?.address}
        />

        <AddressCard
          title="Ship To / Delivery Address"
          name={delivery.shipToName}
          address={delivery.shipToAddress}
          contact={delivery.shipToContact}
        />
      </div>

      {/* PRODUCT TABLE */}
      <div className="mb-1 mt-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-3.5 w-1 bg-[#3B9B72]" />
          <h3 className="text-[10px] font-extrabold uppercase tracking-widest text-[#173C38]">
            Product & Quantity Details
          </h3>
        </div>

        <p className="text-[8px] font-bold uppercase text-slate-400">
          Total Items: {rows.length}
        </p>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={`${head} w-6 text-center`}>SL</th>
            <th className={head}>Order No</th>
            <th className={head}>Style</th>
            <th className={head}>Description</th>
            <th className={head}>Width</th>
            <th className={head}>Color</th>
            <th className={`${head} text-right`}>Quantity</th>
            <th className={head}>Unit</th>
            <th className={`${head} text-right`}>Cartons</th>
          </tr>
        </thead>

        <tbody>
          {rows.map(({ line, it }, index) => (
            <tr
              key={String(line.item)}
              className={index % 2 === 0 ? "bg-white" : "bg-slate-50"}
            >
              <td className={`${cell} text-center`}>{index + 1}</td>

              <td className={cell}>{it?.orderNo || "-"}</td>

              <td className={`${cell} font-semibold`}>{it?.style || "-"}</td>

              <td className={cell}>
                <p className="font-semibold text-slate-800">
                  {it?.itemName || "-"}
                </p>

                {it?.composition && (
                  <p className="text-[8px] text-slate-500">{it.composition}</p>
                )}
              </td>

              <td className={cell}>{it?.width || "-"}</td>

              <td className={cell}>{it?.color || "-"}</td>

              <td className={`${cell} text-right font-bold tabular-nums`}>
                {qty(line.qty)}
              </td>

              <td className={cell}>{it?.unit || "-"}</td>

              <td className={`${cell} text-right font-semibold tabular-nums`}>
                {Number(line.cartons) > 0 ? line.cartons : "-"}
              </td>
            </tr>
          ))}

          <tr className="bg-[#EAF2EF]">
            <td
              colSpan={6}
              className="border border-slate-300 px-2 py-1.5 text-right text-[9px] font-extrabold uppercase tracking-widest text-[#173C38]"
            >
              Grand Total
            </td>

            <td className="border border-slate-300 px-1.5 py-1.5 text-right text-[10px] font-extrabold text-[#173C38]">
              {qty(total)}
            </td>

            <td className="border border-slate-300 px-1.5 py-1.5 text-[9px] font-bold text-[#173C38]">
              {units.length === 1 ? units[0] : ""}
            </td>

            <td className="border border-slate-300 px-1.5 py-1.5 text-right text-[10px] font-extrabold text-[#173C38]">
              {totalCartons > 0 ? totalCartons : "-"}
            </td>
          </tr>
        </tbody>
      </table>

      {/* NOTE */}
      {delivery.note && (
        <div className="mt-2 border-l-[3px] border-[#3B9B72] bg-slate-50 px-2.5 py-1.5">
          <p className="text-[8px] font-bold uppercase tracking-widest text-slate-500">
            Special Instructions / Note
          </p>
          <p className="mt-0.5 whitespace-pre-line text-[9.5px] text-slate-700">
            {delivery.note}
          </p>
        </div>
      )}

      {/* RECEIVING DECLARATION */}
      <div className="mt-2 border border-slate-200 bg-slate-50 px-2 py-1.5">
        <p className="text-center text-[9px] font-semibold italic text-slate-600">
          Received the above-mentioned goods in good condition and correct
          quantity.
        </p>
      </div>

      {/* SIGNATURES */}
      <div className="mt-10 grid grid-cols-4 gap-4 text-center">
        {[
          "Prepared By",
          "Authorised Signature",
          "Delivered By",
          "Received By",
        ].map((label) => (
          <div key={label}>
            <div className="mb-1 border-t border-slate-500" />
            <p className="text-[9px] font-bold uppercase tracking-wide text-slate-700">
              {label}
            </p>
          </div>
        ))}
      </div>

      {/* FOOTER */}
      <div className="mt-5 border-t-2 border-[#173C38] pt-1.5 text-center">
        <p className="text-[9px] font-bold uppercase tracking-widest text-[#173C38]">
          Thank You For Your Business
        </p>

        <p className="mt-0.5 text-[7.5px] text-slate-400">
          This is a computer-generated delivery document.
        </p>
      </div>
    </div>
  );
};

export default ChallanSheet;
