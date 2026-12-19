const crypto = require("crypto");
const mongoose = require("mongoose");
const { AcCounter } = require("../models/Accounts");
const { UNITS, CONSTRUCTIONS } = require("../models/Marketing");

const OPEN_STATUSES = ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"];
const DELIVERABLE_STATUSES = ["CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED"];
// অর্ডারের পরিমাণের চেয়ে সর্বোচ্চ কত % বেশি ডেলিভারি দেওয়া যাবে (ইলাস্টিকে সাধারণত ±৫%)
const OVER_DELIVERY_TOLERANCE = 0.05;

// কোন স্ট্যাটাস থেকে কোন স্ট্যাটাসে যাওয়া যাবে (ON_HOLD থেকে ফেরা আলাদাভাবে হ্যান্ডেল হয়)
const TRANSITIONS = {
  DRAFT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PRODUCTION", "READY", "ON_HOLD", "CANCELLED"],
  IN_PRODUCTION: ["READY", "ON_HOLD", "CANCELLED"],
  READY: ["ON_HOLD", "CANCELLED"],
  PARTIAL_DELIVERED: ["DELIVERED"], // কম পরিমাণে ডেলিভারি শেষ ধরে অর্ডার বন্ধ করা
  ON_HOLD: ["CANCELLED"], // + onHoldFrom
  DELIVERED: [],
  CANCELLED: [],
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const round4 = (n) => Math.round((Number(n) || 0) * 10000) / 10000;

// "YYYY-MM-DD" → UTC মধ্যরাত (সিস্টেমের বাকি অংশের মতো)
const parseDate = (value) => {
  if (!value) return null;
  const s = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined; // অবৈধ
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

const todayBD = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

// ক্লায়েন্টের পাঠানো আইটেম যাচাই + অঙ্ক হিসাব। existing = আগের আইটেমগুলো (deliveredQty ধরে রাখতে)
const sanitizeItems = (items, existing = []) => {
  if (!Array.isArray(items) || items.length === 0) return { error: "At least one item is required" };
  const old = new Map(existing.map((i) => [String(i._id), i]));
  const out = [];
  for (let idx = 0; idx < items.length; idx += 1) {
    const it = items[idx] || {};
    const row = idx + 1;
    const itemName = String(it.itemName || "").trim();
    const qty = Number(it.qty);
    const unitPrice = Number(it.unitPrice) || 0;
    if (!itemName) return { error: `Item ${row}: name is required` };
    if (!(qty > 0)) return { error: `Item ${row}: quantity must be greater than 0` };
    if (unitPrice < 0) return { error: `Item ${row}: unit price cannot be negative` };
    const unit = UNITS.includes(it.unit) ? it.unit : "YDS";
    const construction = CONSTRUCTIONS.includes(it.construction) ? it.construction : "OTHER";
    const prev = it._id && mongoose.isValidObjectId(it._id) ? old.get(String(it._id)) : null;
    const delivered = prev ? prev.deliveredQty || 0 : 0;
    const stock = prev ? prev.stockQty || 0 : 0;
    if (qty < delivered) return { error: `Item ${row}: quantity cannot be less than already delivered (${delivered})` };
    out.push({
      ...(prev ? { _id: prev._id } : {}),
      orderNo: String(it.orderNo || "").trim(),
      style: String(it.style || "").trim(),
      itemName,
      construction,
      width: String(it.width || "").trim(),
      color: String(it.color || "").trim(),
      composition: String(it.composition || "").trim(),
      qty: round4(qty),
      unit,
      unitPrice: round4(unitPrice),
      amount: round2(qty * unitPrice),
      stockQty: stock,
      deliveredQty: delivered,
      remarks: String(it.remarks || "").trim(),
    });
  }
  return { items: out };
};

const computeTotals = (items, discount, taxPercent) => {
  const subtotal = round2(items.reduce((s, i) => s + i.amount, 0));
  const disc = Math.min(round2(discount), subtotal);
  const taxable = subtotal - disc;
  const tax = round2((taxable * (Number(taxPercent) || 0)) / 100);
  return { subtotal, discount: disc, taxPercent: Number(taxPercent) || 0, taxAmount: tax, total: round2(taxable + tax) };
};

// ORD-2026-0001 (কোম্পানি ও বছর অনুযায়ী আলাদা ক্রম; Accounts-এর কাউন্টার মডেলই ব্যবহার হচ্ছে)
const nextOrderNo = async (companyId, date) => {
  const year = new Date(date).getUTCFullYear();
  const c = await AcCounter.findOneAndUpdate(
    { company: companyId, key: `ORDER-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `ORD-${year}-${String(c.seq).padStart(4, "0")}`;
};

// স্টক জমা করা যাবে যে স্ট্যাটাসে (বন্ধ/বাতিল ছাড়া)
const STOCKABLE_STATUSES = ["DRAFT", "CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "ON_HOLD"];

// CH-2026-0001 (কোম্পানি ও বছর অনুযায়ী অটো ক্রম)
const nextChallanNo = async (companyId, date) => {
  const year = new Date(date).getUTCFullYear();
  const c = await AcCounter.findOneAndUpdate(
    { company: companyId, key: `CHALLAN-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `CH-${year}-${String(c.seq).padStart(4, "0")}`;
};

// QR-এর জন্য অনুমান-অযোগ্য টোকেন (৩২ বাইট এনট্রপির ২৪ অক্ষর: ১৪৪ বিট)
const newPublicToken = () => crypto.randomBytes(18).toString("base64url");
const PUBLIC_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;

const allowedNextStatuses = (order) => {
  const next = [...(TRANSITIONS[order.status] || [])];
  if (order.status === "ON_HOLD" && order.onHoldFrom) next.unshift(order.onHoldFrom);
  const hasDelivery = (order.items || []).some((i) => (i.deliveredQty || 0) > 0);
  return hasDelivery ? next.filter((s) => s !== "CANCELLED") : next;
};

module.exports = {
  OPEN_STATUSES,
  DELIVERABLE_STATUSES,
  STOCKABLE_STATUSES,
  OVER_DELIVERY_TOLERANCE,
  TRANSITIONS,
  round2,
  round4,
  parseDate,
  todayBD,
  sanitizeItems,
  computeTotals,
  nextOrderNo,
  nextChallanNo,
  allowedNextStatuses,
  newPublicToken,
  PUBLIC_TOKEN_RE,
};
