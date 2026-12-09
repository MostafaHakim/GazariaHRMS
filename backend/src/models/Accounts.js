const mongoose = require("mongoose");
const { Schema } = mongoose;
const ref = (to, extra = {}) => ({ type: Schema.Types.ObjectId, ref: to, ...extra });

// ---------- Chart of Accounts ----------
const accountSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"], required: true },
    group: { type: String, default: "", trim: true },
    // ক্যাশ/ব্যাংক/মোবাইল ব্যাংকিং একাউন্ট হলে (ক্যাশ-বুকে আসে)
    cashKind: { type: String, enum: ["CASH", "BANK", "MOBILE"], default: null },
    // Cash Flow Statement-এ কোন সেকশনে যাবে
    cashFlowClass: { type: String, enum: ["OPERATING", "INVESTING", "FINANCING"], default: "OPERATING" },
    systemKey: { type: String, default: null }, // CASH, BANK, BKASH, AR, AP, SALARY_EXP, EMP_ADVANCE ...
    openingBalance: { type: Number, default: 0 }, // নিজের স্বাভাবিক পাশে (Asset/Expense = ডেবিট, বাকি = ক্রেডিট)
    accountNumber: { type: String, default: "", trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
accountSchema.index({ company: 1, code: 1 }, { unique: true });

// ---------- Party (Customer / Supplier) ----------
const partySchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ["CUSTOMER", "SUPPLIER", "BOTH"], default: "CUSTOMER" },
    phone: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    // + হলে পার্টি আমাদের কাছে পাবে না, বরং তার কাছে আমরা পাব (Receivable); − হলে আমরা দেব (Payable)
    openingBalance: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
partySchema.index({ company: 1, name: 1 });

// ---------- Voucher (Journal entry) ----------
const lineSchema = new Schema(
  {
    account: ref("AcAccount", { required: true }),
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    note: { type: String, default: "" },
  },
  { _id: false },
);

const voucherSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    voucherNo: { type: String, required: true },
    type: { type: String, enum: ["RECEIPT", "PAYMENT", "TRANSFER", "JOURNAL"], required: true },
    date: { type: Date, required: true },
    narration: { type: String, default: "", trim: true },
    reference: { type: String, default: "", trim: true }, // চেক/মানি রিসিট/বিল নম্বর
    attachmentUrl: { type: String, default: "", trim: true },
    party: ref("AcParty", { default: null }),
    lines: { type: [lineSchema], validate: (v) => v.length >= 2 },
    amount: { type: Number, required: true, min: 0.01 },
    allocations: {
      type: [{ _id: false, invoice: ref("AcInvoice", { required: true }), amount: { type: Number, required: true, min: 0.01 } }],
      default: [],
    },
    status: { type: String, enum: ["PENDING", "APPROVED", "VOID"], default: "PENDING" },
    createdBy: ref("User", { default: null }),
    createdByName: { type: String, default: "" },
    approvedBy: ref("User", { default: null }),
    approvedByName: { type: String, default: "" },
    approvedAt: { type: Date, default: null },
    voidedBy: ref("User", { default: null }),
    voidedAt: { type: Date, default: null },
    voidReason: { type: String, default: "" },
    // অটো এন্ট্রি (HR Payroll/Advance, Invoice, Cheque) এর উৎস; key দিয়ে ডুপ্লিকেট আটকানো হয়
    source: {
      kind: { type: String, default: "MANUAL" },
      key: { type: String, default: undefined },
      refIds: { type: [String], default: [] },
    },
  },
  { timestamps: true },
);
voucherSchema.index({ company: 1, voucherNo: 1 }, { unique: true });
voucherSchema.index({ company: 1, date: -1, createdAt: -1 });
voucherSchema.index({ company: 1, status: 1, date: 1 });
voucherSchema.index({ company: 1, "lines.account": 1, date: 1 });
voucherSchema.index(
  { company: 1, "source.key": 1 },
  { unique: true, partialFilterExpression: { "source.key": { $type: "string" } } },
);

// ---------- Invoice (Sales = Receivable, Purchase = Payable) ----------
const invoiceSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    type: { type: String, enum: ["SALE", "PURCHASE"], required: true },
    party: ref("AcParty", { required: true }),
    invoiceNo: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    description: { type: String, default: "", trim: true },
    total: { type: Number, required: true, min: 0.01 },
    account: ref("AcAccount", { required: true }), // Sales Income বা Purchase/Expense একাউন্ট
    voucher: ref("AcVoucher", { default: null }),
    status: { type: String, enum: ["ACTIVE", "CANCELLED"], default: "ACTIVE" },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
invoiceSchema.index({ company: 1, type: 1, invoiceNo: 1 }, { unique: true });
invoiceSchema.index({ company: 1, party: 1, date: -1 });

// ---------- Cheque register ----------
const chequeSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    type: { type: String, enum: ["RECEIVED", "ISSUED"], required: true },
    chequeNo: { type: String, required: true, trim: true },
    bankName: { type: String, default: "", trim: true },
    account: ref("AcAccount", { required: true }), // আমাদের ব্যাংক একাউন্ট
    party: ref("AcParty", { default: null }),
    amount: { type: Number, required: true, min: 0.01 },
    chequeDate: { type: Date, required: true },
    note: { type: String, default: "", trim: true },
    status: { type: String, enum: ["PENDING", "CLEARED", "BOUNCED", "CANCELLED"], default: "PENDING" },
    voucher: ref("AcVoucher", { default: null }),
    clearedAt: { type: Date, default: null },
    createdBy: ref("User", { default: null }),
  },
  { timestamps: true },
);
chequeSchema.index({ company: 1, status: 1, chequeDate: 1 });

// ---------- Budget / Month lock / Counter ----------
const budgetSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    account: ref("AcAccount", { required: true }),
    amount: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);
budgetSchema.index({ company: 1, month: 1, account: 1 }, { unique: true });

const lockSchema = new Schema(
  {
    company: ref("Company", { required: true, index: true }),
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    lockedBy: ref("User", { default: null }),
    lockedByName: { type: String, default: "" },
  },
  { timestamps: true },
);
lockSchema.index({ company: 1, month: 1 }, { unique: true });

const counterSchema = new Schema({
  company: ref("Company", { required: true }),
  key: { type: String, required: true },
  seq: { type: Number, default: 0 },
});
counterSchema.index({ company: 1, key: 1 }, { unique: true });

module.exports = {
  AcAccount: mongoose.model("AcAccount", accountSchema),
  AcParty: mongoose.model("AcParty", partySchema),
  AcVoucher: mongoose.model("AcVoucher", voucherSchema),
  AcInvoice: mongoose.model("AcInvoice", invoiceSchema),
  AcCheque: mongoose.model("AcCheque", chequeSchema),
  AcBudget: mongoose.model("AcBudget", budgetSchema),
  AcLock: mongoose.model("AcLock", lockSchema),
  AcCounter: mongoose.model("AcCounter", counterSchema),
};
