const mongoose = require("mongoose");
const { AcAccount, AcVoucher, AcInvoice, AcLock, AcCounter, AcParty } = require("../models/Accounts");
const { writeAudit } = require("./auditService");
const { toUtcDay } = require("./retirementService");

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const DEBIT_NORMAL = ["ASSET", "EXPENSE"];
const isDebitNormal = (type) => DEBIT_NORMAL.includes(type);

const fail = (status, message) => {
  const e = new Error(message);
  e.status = status;
  return e;
};

// ---------- ডিফল্ট চার্ট অব একাউন্টস ----------
const DEFAULT_CHART = [
  // code, name, type, group, cashKind, systemKey, cashFlowClass
  ["1001", "Cash in Hand", "ASSET", "Cash & Bank", "CASH", "CASH"],
  ["1010", "Bank Account", "ASSET", "Cash & Bank", "BANK", "BANK"],
  ["1020", "bKash / Mobile Banking", "ASSET", "Cash & Bank", "MOBILE", "BKASH"],
  ["1100", "Accounts Receivable", "ASSET", "Current Assets", null, "AR"],
  ["1150", "Employee Advances", "ASSET", "Current Assets", null, "EMP_ADVANCE"],
  ["1200", "Inventory / Stock", "ASSET", "Current Assets", null, "INVENTORY"],
  ["1500", "Fixed Assets (Machinery etc.)", "ASSET", "Fixed Assets", null, "FIXED_ASSET", "INVESTING"],
  ["2001", "Accounts Payable", "LIABILITY", "Current Liabilities", null, "AP"],
  ["2100", "Salary Payable", "LIABILITY", "Current Liabilities", null, "SALARY_PAYABLE"],
  ["2500", "Bank / Other Loan", "LIABILITY", "Loans", null, "LOAN", "FINANCING"],
  ["3001", "Owner's Capital", "EQUITY", "Equity", null, "CAPITAL", "FINANCING"],
  ["3100", "Owner's Drawings", "EQUITY", "Equity", null, "DRAWINGS", "FINANCING"],
  ["4001", "Sales Income", "INCOME", "Operating Income", null, "SALES"],
  ["4900", "Other Income", "INCOME", "Other Income", null, "OTHER_INCOME"],
  ["5001", "Raw Material Purchase", "EXPENSE", "Direct Cost", null, "RAW_MATERIAL"],
  ["5100", "Salary & Wages", "EXPENSE", "Payroll", null, "SALARY_EXP"],
  ["5200", "Electricity & Utilities", "EXPENSE", "Operating Expense", null, null],
  ["5300", "Factory / Office Rent", "EXPENSE", "Operating Expense", null, null],
  ["5400", "Transport & Carrying", "EXPENSE", "Operating Expense", null, null],
  ["5500", "Repair & Maintenance", "EXPENSE", "Operating Expense", null, null],
  ["5600", "Office & Admin Expense", "EXPENSE", "Operating Expense", null, null],
  ["5700", "Bank Charges & Interest", "EXPENSE", "Financial Expense", null, null],
  ["5900", "Other Expense", "EXPENSE", "Operating Expense", null, "OTHER_EXPENSE"],
];

const ensureChart = async (companyId) => {
  const count = await AcAccount.countDocuments({ company: companyId });
  if (count > 0) return false;
  // একসাথে দুই রিকোয়েস্ট এলে ডুপ্লিকেট কোড এরর (11000) উপেক্ষা করা হয়
  try {
  await AcAccount.insertMany(
    DEFAULT_CHART.map(([code, name, type, group, cashKind, systemKey, cashFlowClass]) => ({
      company: companyId,
      code,
      name,
      type,
      group,
      cashKind,
      systemKey,
      cashFlowClass: cashFlowClass || "OPERATING",
    })),
    { ordered: false },
  );
  } catch (e) {
    if (e.code !== 11000 && !e.writeErrors?.every?.((w) => w.code === 11000)) throw e;
  }
  return true;
};

const systemAccount = async (companyId, key) => AcAccount.findOne({ company: companyId, systemKey: key, isActive: true }).lean();

// ---------- মাস লক ----------
const monthOf = (date) => new Date(date).toISOString().slice(0, 7);
const assertOpen = async (companyId, date) => {
  const month = monthOf(date);
  const lock = await AcLock.findOne({ company: companyId, month }).lean();
  if (lock) throw fail(423, `${month} মাসের হিসাব লক করা আছে — এই মাসে এন্ট্রি/পরিবর্তন করা যাবে না`);
};

// ---------- ভাউচার নম্বর ----------
const PREFIX = { RECEIPT: "RV", PAYMENT: "PV", TRANSFER: "TV", JOURNAL: "JV" };
const nextVoucherNo = async (companyId, type, date) => {
  const year = new Date(date).getUTCFullYear();
  const key = `${type}-${year}`;
  const c = await AcCounter.findOneAndUpdate(
    { company: companyId, key },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `${PREFIX[type]}-${year}-${String(c.seq).padStart(5, "0")}`;
};

// ---------- ইনভয়েসের বকেয়া ----------
// statuses: কোন স্ট্যাটাসের ভাউচারের allocation ধরা হবে
const allocatedByInvoice = async (companyId, invoiceIds, { statuses = ["APPROVED"], excludeVoucher = null } = {}) => {
  if (!invoiceIds.length) return new Map();
  const match = {
    company: oid(companyId),
    status: { $in: statuses },
    "allocations.invoice": { $in: invoiceIds.map(oid) },
  };
  if (excludeVoucher) match._id = { $ne: oid(excludeVoucher) };
  const rows = await AcVoucher.aggregate([
    { $match: match },
    { $unwind: "$allocations" },
    { $match: { "allocations.invoice": { $in: invoiceIds.map(oid) } } },
    { $group: { _id: "$allocations.invoice", paid: { $sum: "$allocations.amount" } } },
  ]);
  return new Map(rows.map((x) => [String(x._id), r2(x.paid)]));
};

// ---------- ভাউচারের লাইন তৈরি ও যাচাই ----------
const loadAccounts = async (companyId, ids) => {
  const list = await AcAccount.find({ company: companyId, _id: { $in: ids.filter((i) => mongoose.isValidObjectId(i)) } }).lean();
  return new Map(list.map((a) => [String(a._id), a]));
};

const buildLines = async (companyId, body) => {
  const type = body.type;
  if (!PREFIX[type]) throw fail(400, "ভাউচারের ধরন সঠিক নয়");
  const amount = r2(body.amount);

  if (type === "JOURNAL") {
    const raw = Array.isArray(body.lines) ? body.lines : [];
    if (raw.length < 2) throw fail(400, "জার্নালে কমপক্ষে ২টি লাইন লাগবে");
    const lines = raw.map((l) => ({
      account: l.account,
      debit: r2(l.debit),
      credit: r2(l.credit),
      note: String(l.note || "").trim(),
    }));
    for (const l of lines) {
      if ((l.debit > 0) === (l.credit > 0)) throw fail(400, "প্রতিটি লাইনে হয় ডেবিট নয় ক্রেডিট দিতে হবে");
    }
    const dr = r2(lines.reduce((s, l) => s + l.debit, 0));
    const cr = r2(lines.reduce((s, l) => s + l.credit, 0));
    if (Math.abs(dr - cr) > 0.004) throw fail(400, `ডেবিট (${dr}) ও ক্রেডিট (${cr}) সমান নয়`);
    const map = await loadAccounts(companyId, lines.map((l) => l.account));
    for (const l of lines) if (!map.get(String(l.account))?.isActive) throw fail(400, "একাউন্ট পাওয়া যায়নি বা নিষ্ক্রিয়");
    return { lines, amount: dr };
  }

  if (!(amount > 0)) throw fail(400, "টাকার পরিমাণ সঠিক নয়");

  if (type === "TRANSFER") {
    const { fromAccount, toAccount } = body;
    if (!fromAccount || !toAccount || String(fromAccount) === String(toAccount))
      throw fail(400, "দুটি আলাদা ক্যাশ/ব্যাংক একাউন্ট বাছুন");
    const map = await loadAccounts(companyId, [fromAccount, toAccount]);
    const a = map.get(String(fromAccount));
    const b = map.get(String(toAccount));
    if (!a?.cashKind || !b?.cashKind || !a.isActive || !b.isActive) throw fail(400, "ট্রান্সফার শুধু ক্যাশ/ব্যাংক একাউন্টের মধ্যে হয়");
    return {
      lines: [
        { account: toAccount, debit: amount, credit: 0 },
        { account: fromAccount, debit: 0, credit: amount },
      ],
      amount,
    };
  }

  const { cashAccount, counterAccount } = body;
  if (!cashAccount || !counterAccount) throw fail(400, "ক্যাশ/ব্যাংক একাউন্ট ও খাত বাছুন");
  if (String(cashAccount) === String(counterAccount)) throw fail(400, "একই একাউন্ট দুই পাশে দেওয়া যাবে না");
  const map = await loadAccounts(companyId, [cashAccount, counterAccount]);
  const cash = map.get(String(cashAccount));
  const counter = map.get(String(counterAccount));
  if (!cash?.cashKind || !cash.isActive) throw fail(400, "ক্যাশ/ব্যাংক একাউন্ট সঠিক নয়");
  if (!counter?.isActive) throw fail(400, "খাত (একাউন্ট) সঠিক নয়");
  if (type === "RECEIPT")
    return {
      lines: [
        { account: cashAccount, debit: amount, credit: 0 },
        { account: counterAccount, debit: 0, credit: amount },
      ],
      amount,
    };
  return {
    lines: [
      { account: counterAccount, debit: amount, credit: 0 },
      { account: cashAccount, debit: 0, credit: amount },
    ],
    amount,
  };
};

const validateAllocations = async (companyId, body, amount, excludeVoucher = null) => {
  const raw = Array.isArray(body.allocations) ? body.allocations.filter((a) => Number(a.amount) > 0) : [];
  if (!raw.length) return [];
  if (!["RECEIPT", "PAYMENT"].includes(body.type)) throw fail(400, "ইনভয়েস মেলানো শুধু Receipt/Payment-এ");
  if (!body.party) throw fail(400, "ইনভয়েস মেলাতে পার্টি বাছুন");
  const ids = raw.map((a) => a.invoice);
  const invoices = await AcInvoice.find({ company: companyId, _id: { $in: ids.filter((i) => mongoose.isValidObjectId(i)) }, status: "ACTIVE" }).lean();
  const byId = new Map(invoices.map((i) => [String(i._id), i]));
  const used = await allocatedByInvoice(companyId, invoices.map((i) => i._id), { statuses: ["APPROVED", "PENDING"], excludeVoucher });
  const wantType = body.type === "RECEIPT" ? "SALE" : "PURCHASE";
  let sum = 0;
  const out = raw.map((a) => {
    const inv = byId.get(String(a.invoice));
    if (!inv) throw fail(400, "ইনভয়েস পাওয়া যায়নি");
    if (String(inv.party) !== String(body.party)) throw fail(400, `ইনভয়েস ${inv.invoiceNo} এই পার্টির নয়`);
    if (inv.type !== wantType) throw fail(400, `ইনভয়েস ${inv.invoiceNo}-এর ধরন এই ভাউচারের সাথে মেলে না`);
    const amt = r2(a.amount);
    const outstanding = r2(inv.total - (used.get(String(inv._id)) || 0));
    if (amt > outstanding + 0.004) throw fail(400, `ইনভয়েস ${inv.invoiceNo}-এর বকেয়া মাত্র ${outstanding}`);
    sum += amt;
    return { invoice: inv._id, amount: amt };
  });
  if (r2(sum) > amount + 0.004) throw fail(400, "মেলানো টাকা ভাউচারের টাকার চেয়ে বেশি");
  return out;
};

const parseDate = (v, label = "তারিখ") => {
  const d = toUtcDay(v);
  if (!d) throw fail(400, `${label} সঠিক নয়`);
  return d;
};

// ---------- ভাউচার তৈরি ----------
// opts.autoApprove: সিস্টেম/ADMIN এন্ট্রি সরাসরি APPROVED
const createVoucher = async (req, body, opts = {}) => {
  const companyId = req.companyId;
  const date = parseDate(body.date);
  await assertOpen(companyId, date);
  const { lines, amount } = await buildLines(companyId, body);
  if (body.party) {
    const p = await AcParty.findOne({ _id: body.party, company: companyId }).select("_id").lean();
    if (!p) throw fail(400, "পার্টি পাওয়া যায়নি");
  }
  const allocations = await validateAllocations(companyId, body, amount);

  const approve = opts.autoApprove || req.user?.role === "ADMIN";
  const voucher = await AcVoucher.create({
    company: companyId,
    voucherNo: await nextVoucherNo(companyId, body.type, date),
    type: body.type,
    date,
    narration: String(body.narration || "").trim(),
    reference: String(body.reference || "").trim(),
    attachmentUrl: String(body.attachmentUrl || "").trim(),
    party: body.party || null,
    lines,
    amount,
    allocations,
    status: approve ? "APPROVED" : "PENDING",
    createdBy: req.user?._id || null,
    createdByName: req.user?.name || "System",
    approvedBy: approve ? req.user?._id || null : null,
    approvedByName: approve ? req.user?.name || "System" : "",
    approvedAt: approve ? new Date() : null,
    source: opts.source || { kind: "MANUAL" },
  });
  await writeAudit(req, {
    action: "VOUCHER_CREATE",
    module: "ACCOUNTS",
    targetId: voucher._id,
    details: { voucherNo: voucher.voucherNo, type: voucher.type, amount, status: voucher.status },
  });
  return voucher;
};

// ---------- ভাউচার এডিট (শুধু PENDING) ----------
const updateVoucher = async (req, voucher, body) => {
  if (voucher.status !== "PENDING") throw fail(409, "শুধু Pending ভাউচার এডিট করা যায়; অ্যাপ্রুভড হলে Void করে নতুন দিন");
  if (voucher.source?.kind && voucher.source.kind !== "MANUAL") throw fail(409, "অটো-তৈরি ভাউচার এডিট করা যায় না");
  const date = parseDate(body.date);
  await assertOpen(req.companyId, voucher.date);
  await assertOpen(req.companyId, date);
  const full = { ...body, type: voucher.type };
  const { lines, amount } = await buildLines(req.companyId, full);
  const allocations = await validateAllocations(req.companyId, full, amount, voucher._id);
  voucher.date = date;
  voucher.narration = String(body.narration || "").trim();
  voucher.reference = String(body.reference || "").trim();
  voucher.attachmentUrl = String(body.attachmentUrl || "").trim();
  voucher.party = body.party || null;
  voucher.lines = lines;
  voucher.amount = amount;
  voucher.allocations = allocations;
  await voucher.save();
  await writeAudit(req, { action: "VOUCHER_UPDATE", module: "ACCOUNTS", targetId: voucher._id, details: { voucherNo: voucher.voucherNo, amount } });
  return voucher;
};

const approveVoucher = async (req, voucher) => {
  if (voucher.status !== "PENDING") throw fail(409, "ভাউচারটি Pending নয়");
  await assertOpen(req.companyId, voucher.date);
  // অ্যাপ্রুভের সময় আবার যাচাই (ইনভয়েসের বকেয়া ইতিমধ্যে অন্য ভাউচারে কমে যেতে পারে)
  if (voucher.allocations?.length) {
    await validateAllocations(
      req.companyId,
      { type: voucher.type, party: voucher.party, allocations: voucher.allocations },
      voucher.amount,
      voucher._id,
    );
  }
  voucher.status = "APPROVED";
  voucher.approvedBy = req.user?._id || null;
  voucher.approvedByName = req.user?.name || "";
  voucher.approvedAt = new Date();
  await voucher.save();
  await writeAudit(req, { action: "VOUCHER_APPROVE", module: "ACCOUNTS", targetId: voucher._id, details: { voucherNo: voucher.voucherNo } });
  return voucher;
};

const voidVoucher = async (req, voucher, reason) => {
  if (voucher.status === "VOID") throw fail(409, "ভাউচারটি আগেই Void");
  if (!String(reason || "").trim()) throw fail(400, "Void-এর কারণ দিন");
  await assertOpen(req.companyId, voucher.date);
  if (voucher.source?.kind === "INVOICE") {
    const inv = await AcInvoice.findOne({ company: req.companyId, voucher: voucher._id, status: "ACTIVE" }).lean();
    if (inv) throw fail(409, "এটি ইনভয়েসের ভাউচার — ইনভয়েস বাতিল করুন");
  }
  if (voucher.type === "JOURNAL" || voucher.source?.kind === "INVOICE") {
    // এই ইনভয়েসে অন্য ভাউচার থেকে টাকা মেলানো থাকলে Void হবে না — পরের চেক ইনভয়েস বাতিলে হয়
  }
  voucher.status = "VOID";
  voucher.voidedBy = req.user?._id || null;
  voucher.voidedAt = new Date();
  voucher.voidReason = String(reason).trim();
  await voucher.save();
  await writeAudit(req, { action: "VOUCHER_VOID", module: "ACCOUNTS", targetId: voucher._id, details: { voucherNo: voucher.voucherNo, reason } });
  return voucher;
};

module.exports = {
  r2, oid, fail, isDebitNormal, DEBIT_NORMAL, ensureChart, systemAccount, assertOpen, monthOf, parseDate,
  nextVoucherNo, allocatedByInvoice, buildLines, createVoucher, updateVoucher, approveVoucher, voidVoucher,
};
