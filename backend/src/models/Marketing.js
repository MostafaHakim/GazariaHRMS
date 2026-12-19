const mongoose = require("mongoose");
const { Schema } = mongoose;
const ref = (to, extra = {}) => ({ type: Schema.Types.ObjectId, ref: to, ...extra });

const ORDER_STATUSES = ["DRAFT", "CONFIRMED", "IN_PRODUCTION", "READY", "PARTIAL_DELIVERED", "DELIVERED", "CANCELLED", "ON_HOLD"];
const UNITS = ["YDS", "MTR", "PCS", "KG", "ROLL", "GROSS"];
const CONSTRUCTIONS = ["KNITTED", "WOVEN", "BRAIDED", "JACQUARD", "DRAWCORD", "OTHER"];

// ---------- Customer / Buyer ----------
const customerSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    address: { type: String, default: "", trim: true }, // কাস্টমারের নিজস্ব ঠিকানা
    deliveryAddress: { type: String, default: "", trim: true }, // ডেলিভারি/শিপিং ঠিকানা
    // কাস্টমারের প্রতিনিধিরা (জব এন্ট্রিতে ড্রপডাউন)
    representatives: {
      type: [{ name: { type: String, required: true, trim: true }, designation: { type: String, default: "", trim: true }, phone: { type: String, default: "", trim: true }, email: { type: String, default: "", trim: true } }],
      default: [],
    },
    country: { type: String, default: "Bangladesh", trim: true },
    notes: { type: String, default: "", trim: true },
    // পরের ধাপে Accounts-এর AcParty-র সঙ্গে সংযোগের জন্য
    party: ref("AcParty", { default: null }),
    isActive: { type: Boolean, default: true },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
customerSchema.index({ company: 1, name: 1 });

// ---------- ড্রপডাউন তালিকা: গাড়ি / ড্রাইভার / আমাদের সেলস রিপ্রেজেন্টেটিভ ----------
const LOOKUP_KINDS = ["VEHICLE", "DRIVER", "SALES_REP"];
const lookupSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    kind: { type: String, enum: LOOKUP_KINDS, required: true },
    name: { type: String, required: true, trim: true }, // গাড়ির নম্বর / ড্রাইভার বা সেলস রিপ্রেজেন্টেটিভের নাম
    phone: { type: String, default: "", trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
lookupSchema.index({ company: 1, kind: 1, name: 1 });

// ---------- Job category (জব কোন ক্যাটাগরির; কোম্পানি অনুযায়ী তালিকা) ----------
const categorySchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
categorySchema.index({ company: 1, name: 1 });

// ---------- Buyer (শেষ ক্রেতা; অর্ডার আসে Customer-এর মাধ্যমে) ----------
const buyerSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    address: { type: String, default: "", trim: true },
    country: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
buyerSchema.index({ company: 1, name: 1 });

// ---------- Order ----------
const itemSchema = new Schema({
  orderNo: { type: String, default: "", trim: true }, // আইটেমের Order No (বায়ার/কাস্টমারের)
  style: { type: String, default: "", trim: true },
  itemName: { type: String, required: true, trim: true }, // যেমন: Waistband Elastic, Drawcord
  construction: { type: String, enum: CONSTRUCTIONS, default: "KNITTED" },
  width: { type: String, default: "", trim: true }, // যেমন: 25 mm
  color: { type: String, default: "", trim: true },
  composition: { type: String, default: "", trim: true }, // যেমন: Polyester 70% / Rubber 30%
  qty: { type: Number, required: true, min: 0.0001 },
  unit: { type: String, enum: UNITS, default: "YDS" },
  unitPrice: { type: Number, default: 0, min: 0 },
  amount: { type: Number, default: 0 },
  stockQty: { type: Number, default: 0, min: 0 }, // এই জবের আন্ডারে মোট কত স্টকে ঢুকেছে
  deliveredQty: { type: Number, default: 0, min: 0 },
  remarks: { type: String, default: "", trim: true },
});

// জবের আন্ডারে স্টক এন্ট্রি (প্রোডাকশন/ফিনিশড স্টকে জমা)
const stockInSchema = new Schema({
  date: { type: Date, required: true },
  ref: { type: String, default: "", trim: true }, // স্লিপ / রেফারেন্স নম্বর
  items: [{ _id: false, item: { type: Schema.Types.ObjectId, required: true }, qty: { type: Number, required: true, min: 0.0001 } }],
  note: { type: String, default: "", trim: true },
  createdBy: ref("User", { default: null }),
  createdByName: { type: String, default: "" },
});

const deliverySchema = new Schema({
  date: { type: Date, required: true },
  challanNo: { type: String, default: "", trim: true }, // নতুন ডেলিভারিতে কন্ট্রোলার বাধ্যতামূলক করে (পুরনো ডেটা ভাঙে না)
  // চালানের QR কোডে থাকা পাবলিক লিংকের গোপন টোকেন (লগইন ছাড়া চালান দেখার জন্য)
  publicToken: { type: String, default: "", trim: true },
  // অ্যাডমিন এডিট করলে: কতবার, কখন, কে, কেন
  editCount: { type: Number, default: 0, min: 0 },
  editedAt: { type: Date, default: null },
  editedByName: { type: String, default: "" },
  editReason: { type: String, default: "", trim: true },
  vehicleNo: { type: String, default: "", trim: true },
  driverName: { type: String, default: "", trim: true },
  // ডেলিভারি চালানে ছাপার জন্য ঠিকানার স্ন্যাপশট (পরে কোম্পানি/কাস্টমারের ঠিকানা বদলালেও পুরনো চালান একই থাকবে)
  fromName: { type: String, default: "", trim: true },
  fromAddress: { type: String, default: "", trim: true },
  fromPhone: { type: String, default: "", trim: true },
  customerAddress: { type: String, default: "", trim: true },
  shipToName: { type: String, default: "", trim: true },
  shipToAddress: { type: String, default: "", trim: true },
  shipToContact: { type: String, default: "", trim: true },
  // cartons = এই চালানে এই আইটেমের কতটি কার্টুন যাচ্ছে (যেমন ১০০০০০ মিটার = ১০০০ কার্টুন)
  items: [{ _id: false, item: { type: Schema.Types.ObjectId, required: true }, qty: { type: Number, required: true, min: 0.0001 }, cartons: { type: Number, default: 0, min: 0 } }],
  note: { type: String, default: "", trim: true },
  createdBy: ref("User", { default: null }),
  createdByName: { type: String, default: "" },
});

const historySchema = new Schema(
  {
    from: { type: String, default: "" },
    to: { type: String, required: true },
    at: { type: Date, default: Date.now },
    by: ref("User", { default: null }),
    byName: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    orderNo: { type: String, required: true }, // সিস্টেম-জেনারেটেড অভ্যন্তরীণ নম্বর
    jobNo: { type: String, default: "", trim: true }, // ম্যানুয়ালি দেওয়া জব নম্বর (কোম্পানিতে ইউনিক)
    category: ref("MkCategory", { default: null }),
    workOrderNo: { type: String, default: "", trim: true },
    bookingNo: { type: String, default: "", trim: true },
    customerRep: { type: String, default: "", trim: true }, // কাস্টমারের প্রতিনিধি
    salesRep: { type: String, default: "", trim: true }, // আমাদের সেলস রিপ্রেজেন্টেটিভ
    buyer: ref("MkBuyer", { default: null }), // শেষ ক্রেতা
    customer: ref("MkCustomer", { required: true }), // যে কাস্টমারের মাধ্যমে অর্ডার এসেছে
    buyerPO: { type: String, default: "", trim: true }, // বায়ারের PO / রেফারেন্স নম্বর
    orderDate: { type: Date, required: true },
    deliveryDate: { type: Date, default: null },
    currency: { type: String, enum: ["BDT", "USD", "EUR"], default: "BDT" },
    items: { type: [itemSchema], default: [] },

    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxPercent: { type: Number, default: 0, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    advanceReceived: { type: Number, default: 0, min: 0 }, // শুধু তথ্য; হিসাব Accounts-এ
    paymentTerms: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },

    status: { type: String, enum: ORDER_STATUSES, default: "DRAFT" },
    onHoldFrom: { type: String, default: "" }, // ON_HOLD থেকে ফিরলে কোন স্ট্যাটাসে যাবে
    cancelReason: { type: String, default: "" },
    confirmedAt: { type: Date, default: null },
    statusHistory: { type: [historySchema], default: [] },
    stockIns: { type: [stockInSchema], default: [] },
    deliveries: { type: [deliverySchema], default: [] },

    salesPerson: ref("User", { default: null }),
    createdBy: ref("User", { required: true }),
    updatedBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
orderSchema.index({ company: 1, orderNo: 1 }, { unique: true });
orderSchema.index({ company: 1, status: 1, deliveryDate: 1 });
orderSchema.index({ company: 1, customer: 1, orderDate: -1 });
orderSchema.index({ company: 1, buyer: 1, orderDate: -1 });
orderSchema.index({ company: 1, category: 1, orderDate: -1 });
// jobNo ফাঁকা থাকা পুরনো অর্ডারগুলো ইউনিক চেকের বাইরে
orderSchema.index({ company: 1, jobNo: 1 }, { unique: true, partialFilterExpression: { jobNo: { $type: "string", $gt: "" } } });
orderSchema.index({ company: 1, "deliveries.challanNo": 1 });
orderSchema.index({ "deliveries.publicToken": 1 }); // QR থেকে পাবলিক চালান খোঁজার জন্য
orderSchema.index({ company: 1, orderDate: -1 });

module.exports = {
  MkCustomer: mongoose.model("MkCustomer", customerSchema),
  MkBuyer: mongoose.model("MkBuyer", buyerSchema),
  MkCategory: mongoose.model("MkCategory", categorySchema),
  MkLookup: mongoose.model("MkLookup", lookupSchema),
  LOOKUP_KINDS,
  MkOrder: mongoose.model("MkOrder", orderSchema),
  ORDER_STATUSES,
  UNITS,
  CONSTRUCTIONS,
};
