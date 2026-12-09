const mongoose = require("mongoose");
const Company = require("../models/Company");
const { AcAccount, AcParty, AcVoucher, AcInvoice, AcCheque, AcBudget, AcLock } = require("../models/Accounts");
const S = require("../services/accountsService");
const R = require("../services/accountsReports");
const { syncFromHr } = require("../services/accountsHrSync");
const { writeAudit } = require("../services/auditService");
const { bdTodayString, toUtcDay } = require("../services/retirementService");

const { r2, fail } = S;

// সার্ভিসের status-সহ error ও Mongo duplicate error সামলায়
const h = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.status) return res.status(e.status).json({ success: false, message: e.message });
    if (e.code === 11000) return res.status(409).json({ success: false, message: "এই কোড/নম্বর আগে থেকেই আছে" });
    if (e.name === "ValidationError") return res.status(400).json({ success: false, message: e.message });
    next(e);
  }
};
const isAdmin = (req) => req.user?.role === "ADMIN";
const needAdmin = (req) => {
  if (!isAdmin(req)) throw fail(403, "শুধু Admin এটি করতে পারবে");
};
const rx = (s) => new RegExp(String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

// ================= Chart of Accounts =================
exports.listAccounts = h(async (req, res) => {
  await S.ensureChart(req.companyId);
  const asOf = toUtcDay(req.query.asOf || bdTodayString());
  res.json({ success: true, accounts: await R.accountBalances(req.companyId, asOf) });
});

exports.createAccount = h(async (req, res) => {
  const b = req.body || {};
  if (!b.code || !b.name || !["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"].includes(b.type)) throw fail(400, "কোড, নাম ও ধরন দিন");
  const cashKind = b.cashKind || null;
  if (cashKind && b.type !== "ASSET") throw fail(400, "ক্যাশ/ব্যাংক একাউন্ট Asset হতে হবে");
  const opening = ["INCOME", "EXPENSE"].includes(b.type) ? 0 : r2(b.openingBalance);
  const acc = await AcAccount.create({
    company: req.companyId, code: String(b.code).trim(), name: String(b.name).trim(), type: b.type,
    group: b.group || "", cashKind, cashFlowClass: b.cashFlowClass || "OPERATING",
    openingBalance: opening, accountNumber: b.accountNumber || "",
  });
  await writeAudit(req, { action: "ACCOUNT_CREATE", module: "ACCOUNTS", targetId: acc._id, details: { code: acc.code, name: acc.name } });
  res.status(201).json({ success: true, account: acc });
});

exports.updateAccount = h(async (req, res) => {
  const acc = await AcAccount.findOne({ _id: req.params.id, company: req.companyId });
  if (!acc) throw fail(404, "একাউন্ট পাওয়া যায়নি");
  const b = req.body || {};
  const used = await AcVoucher.exists({ company: req.companyId, status: { $ne: "VOID" }, "lines.account": acc._id });
  if (b.name !== undefined) acc.name = String(b.name).trim();
  if (b.group !== undefined) acc.group = String(b.group).trim();
  if (b.accountNumber !== undefined) acc.accountNumber = String(b.accountNumber).trim();
  if (b.cashFlowClass) acc.cashFlowClass = b.cashFlowClass;
  if (b.code !== undefined && String(b.code).trim() !== acc.code) {
    if (acc.systemKey) throw fail(409, "সিস্টেম একাউন্টের কোড বদলানো যায় না");
    acc.code = String(b.code).trim();
  }
  if (b.type && b.type !== acc.type) {
    if (acc.systemKey || used) throw fail(409, "ব্যবহৃত/সিস্টেম একাউন্টের ধরন বদলানো যায় না");
    acc.type = b.type;
  }
  if (b.openingBalance !== undefined) {
    if (["INCOME", "EXPENSE"].includes(acc.type)) throw fail(400, "আয়/ব্যয়ের একাউন্টে শুরুর ব্যালান্স হয় না");
    acc.openingBalance = r2(b.openingBalance);
  }
  if (b.isActive !== undefined) {
    if (acc.systemKey && !b.isActive) throw fail(409, "সিস্টেম একাউন্ট নিষ্ক্রিয় করা যায় না");
    acc.isActive = !!b.isActive;
  }
  await acc.save();
  await writeAudit(req, { action: "ACCOUNT_UPDATE", module: "ACCOUNTS", targetId: acc._id, details: { code: acc.code } });
  res.json({ success: true, account: acc });
});

// ================= Parties =================
exports.listParties = h(async (req, res) => {
  const q = { company: req.companyId };
  if (req.query.type && ["CUSTOMER", "SUPPLIER"].includes(req.query.type)) q.type = { $in: [req.query.type, "BOTH"] };
  if (req.query.search) q.name = rx(req.query.search);
  if (req.query.active !== "all") q.isActive = true;
  res.json({ success: true, parties: await AcParty.find(q).sort({ name: 1 }).limit(500).lean() });
});
exports.createParty = h(async (req, res) => {
  const b = req.body || {};
  if (!String(b.name || "").trim()) throw fail(400, "পার্টির নাম দিন");
  const p = await AcParty.create({
    company: req.companyId, name: b.name.trim(), type: b.type || "CUSTOMER", phone: b.phone || "",
    address: b.address || "", openingBalance: r2(b.openingBalance),
  });
  res.status(201).json({ success: true, party: p });
});
exports.updateParty = h(async (req, res) => {
  const p = await AcParty.findOne({ _id: req.params.id, company: req.companyId });
  if (!p) throw fail(404, "পার্টি পাওয়া যায়নি");
  const b = req.body || {};
  for (const k of ["name", "type", "phone", "address"]) if (b[k] !== undefined) p[k] = b[k];
  if (b.openingBalance !== undefined) p.openingBalance = r2(b.openingBalance);
  if (b.isActive !== undefined) p.isActive = !!b.isActive;
  await p.save();
  res.json({ success: true, party: p });
});

// ================= Vouchers =================
const voucherPop = (q) =>
  q.populate("party", "name").populate("lines.account", "code name type");

exports.listVouchers = h(async (req, res) => {
  const q = { company: req.companyId };
  const { type, status, from, to, account, party, search } = req.query;
  if (type) q.type = type;
  if (status) q.status = status;
  if (party && mongoose.isValidObjectId(party)) q.party = party;
  if (account && mongoose.isValidObjectId(account)) q["lines.account"] = account;
  if (from || to) {
    q.date = {};
    if (from) q.date.$gte = S.parseDate(from, "From");
    if (to) q.date.$lte = S.parseDate(to, "To");
  }
  if (search) q.$or = [{ voucherNo: rx(search) }, { narration: rx(search) }, { reference: rx(search) }];
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const [rows, total] = await Promise.all([
    voucherPop(AcVoucher.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)).lean(),
    AcVoucher.countDocuments(q),
  ]);
  res.json({ success: true, vouchers: rows, total, page, pages: Math.ceil(total / limit) });
});

exports.getVoucher = h(async (req, res) => {
  const v = await voucherPop(AcVoucher.findOne({ _id: req.params.id, company: req.companyId })).populate("allocations.invoice", "invoiceNo type total").lean();
  if (!v) throw fail(404, "ভাউচার পাওয়া যায়নি");
  res.json({ success: true, voucher: v });
});

exports.createVoucher = h(async (req, res) => {
  const v = await S.createVoucher(req, req.body || {});
  res.status(201).json({
    success: true,
    message: v.status === "APPROVED" ? "ভাউচার সংরক্ষিত হয়েছে" : "ভাউচার Admin-এর অ্যাপ্রুভালের জন্য জমা হয়েছে",
    voucher: v,
  });
});

const loadVoucher = async (req) => {
  const v = await AcVoucher.findOne({ _id: req.params.id, company: req.companyId });
  if (!v) throw fail(404, "ভাউচার পাওয়া যায়নি");
  return v;
};

exports.updateVoucher = h(async (req, res) => {
  const v = await loadVoucher(req);
  if (!isAdmin(req) && String(v.createdBy) !== String(req.user._id)) throw fail(403, "অন্যের ভাউচার এডিট করা যায় না");
  res.json({ success: true, voucher: await S.updateVoucher(req, v, req.body || {}) });
});

exports.approveVoucher = h(async (req, res) => {
  needAdmin(req);
  res.json({ success: true, message: "অ্যাপ্রুভড", voucher: await S.approveVoucher(req, await loadVoucher(req)) });
});

exports.voidVoucher = h(async (req, res) => {
  const v = await loadVoucher(req);
  if (!isAdmin(req)) {
    // ACCOUNTS শুধু নিজের Pending ভাউচার বাতিল করতে পারে
    if (v.status !== "PENDING" || String(v.createdBy) !== String(req.user._id)) throw fail(403, "অ্যাপ্রুভড ভাউচার Void করতে Admin লাগবে");
  }
  res.json({ success: true, message: "Void করা হয়েছে", voucher: await S.voidVoucher(req, v, req.body?.reason) });
});

// ================= Invoices =================
const invoiceView = async (companyId, invoices) => {
  const paid = await S.allocatedByInvoice(companyId, invoices.map((i) => i._id));
  const today = toUtcDay(bdTodayString());
  return invoices.map((i) => {
    const p = paid.get(String(i._id)) || 0;
    const outstanding = r2(i.total - p);
    let state = "UNPAID";
    if (i.status === "CANCELLED") state = "CANCELLED";
    else if (i.voucher?.status && i.voucher.status !== "APPROVED") state = "PENDING_APPROVAL";
    else if (outstanding <= 0.004) state = "PAID";
    else if (p > 0) state = "PARTIAL";
    return { ...i, paid: p, outstanding, state, overdue: state !== "PAID" && state !== "CANCELLED" && outstanding > 0 && new Date(i.dueDate) < today };
  });
};

exports.listInvoices = h(async (req, res) => {
  const q = { company: req.companyId };
  if (req.query.type) q.type = req.query.type;
  if (req.query.party && mongoose.isValidObjectId(req.query.party)) q.party = req.query.party;
  if (req.query.search) q.invoiceNo = rx(req.query.search);
  const rows = await AcInvoice.find(q).populate("party", "name").populate("voucher", "status voucherNo").populate("account", "name").sort({ date: -1, createdAt: -1 }).limit(500).lean();
  let list = await invoiceView(req.companyId, rows);
  if (req.query.state) list = list.filter((i) => i.state === req.query.state || (req.query.state === "OPEN" && ["UNPAID", "PARTIAL"].includes(i.state)));
  res.json({ success: true, invoices: list });
});

exports.createInvoice = h(async (req, res) => {
  const b = req.body || {};
  if (!["SALE", "PURCHASE"].includes(b.type)) throw fail(400, "ইনভয়েসের ধরন সঠিক নয়");
  if (!String(b.invoiceNo || "").trim()) throw fail(400, "ইনভয়েস নম্বর দিন");
  const total = r2(b.total);
  if (!(total > 0)) throw fail(400, "টাকার পরিমাণ সঠিক নয়");
  const date = S.parseDate(b.date, "ইনভয়েসের তারিখ");
  const dueDate = S.parseDate(b.dueDate || b.date, "পরিশোধের শেষ তারিখ");
  if (dueDate < date) throw fail(400, "শেষ তারিখ ইনভয়েসের তারিখের আগে হতে পারে না");
  const party = await AcParty.findOne({ _id: b.party, company: req.companyId }).lean();
  if (!party) throw fail(400, "পার্টি বাছুন");
  const acc = await AcAccount.findOne({ _id: b.account, company: req.companyId, isActive: true }).lean();
  if (!acc) throw fail(400, b.type === "SALE" ? "আয়ের একাউন্ট (Sales) বাছুন" : "ক্রয়/ব্যয়ের একাউন্ট বাছুন");
  if (b.type === "SALE" && acc.type !== "INCOME") throw fail(400, "বিক্রয়ের জন্য আয়ের (Income) একাউন্ট লাগবে");
  if (b.type === "PURCHASE" && !["EXPENSE", "ASSET"].includes(acc.type)) throw fail(400, "ক্রয়ের জন্য ব্যয় বা সম্পদ (Inventory) একাউন্ট লাগবে");
  const ctl = await S.systemAccount(req.companyId, b.type === "SALE" ? "AR" : "AP");
  if (!ctl) throw fail(400, "Accounts Receivable/Payable একাউন্ট পাওয়া যায়নি");
  if (await AcInvoice.exists({ company: req.companyId, type: b.type, invoiceNo: String(b.invoiceNo).trim() })) throw fail(409, "এই ইনভয়েস নম্বর আগে ব্যবহার হয়েছে");

  const id = new mongoose.Types.ObjectId();
  const lines =
    b.type === "SALE"
      ? [{ account: ctl._id, debit: total, credit: 0 }, { account: acc._id, debit: 0, credit: total }]
      : [{ account: acc._id, debit: total, credit: 0 }, { account: ctl._id, debit: 0, credit: total }];
  const voucher = await S.createVoucher(
    req,
    {
      type: "JOURNAL", date: b.date, party: party._id, lines, reference: String(b.invoiceNo).trim(),
      narration: `${b.type === "SALE" ? "Sales" : "Purchase"} invoice ${b.invoiceNo} — ${party.name}${b.description ? ` (${b.description})` : ""}`,
    },
    { source: { kind: "INVOICE", key: `INVOICE:${id}`, refIds: [String(id)] } },
  );
  const inv = await AcInvoice.create({
    _id: id, company: req.companyId, type: b.type, party: party._id, invoiceNo: String(b.invoiceNo).trim(),
    date, dueDate, description: b.description || "", total, account: acc._id, voucher: voucher._id, createdBy: req.user._id,
  });
  res.status(201).json({ success: true, invoice: inv, voucher });
});

exports.cancelInvoice = h(async (req, res) => {
  const inv = await AcInvoice.findOne({ _id: req.params.id, company: req.companyId });
  if (!inv || inv.status === "CANCELLED") throw fail(404, "ইনভয়েস পাওয়া যায়নি");
  const used = await AcVoucher.exists({ company: req.companyId, status: { $ne: "VOID" }, "allocations.invoice": inv._id });
  if (used) throw fail(409, "এই ইনভয়েসে টাকা মেলানো আছে — আগে সেই Receipt/Payment ভাউচার Void করুন");
  const v = await AcVoucher.findOne({ _id: inv.voucher, company: req.companyId });
  if (v && v.status !== "VOID") {
    if (!isAdmin(req) && v.status === "APPROVED") throw fail(403, "অ্যাপ্রুভড ইনভয়েস বাতিল করতে Admin লাগবে");
    await S.assertOpen(req.companyId, v.date);
    v.status = "VOID"; v.voidedBy = req.user._id; v.voidedAt = new Date(); v.voidReason = String(req.body?.reason || "Invoice cancelled");
    await v.save();
  }
  inv.status = "CANCELLED";
  await inv.save();
  await writeAudit(req, { action: "INVOICE_CANCEL", module: "ACCOUNTS", targetId: inv._id, details: { invoiceNo: inv.invoiceNo } });
  res.json({ success: true, message: "ইনভয়েস বাতিল হয়েছে" });
});

// ================= Cheques =================
exports.listCheques = h(async (req, res) => {
  const q = { company: req.companyId };
  if (req.query.status) q.status = req.query.status;
  if (req.query.type) q.type = req.query.type;
  const rows = await AcCheque.find(q).populate("party", "name").populate("account", "name").populate("voucher", "voucherNo status").sort({ chequeDate: 1 }).limit(500).lean();
  res.json({ success: true, cheques: rows });
});

exports.createCheque = h(async (req, res) => {
  const b = req.body || {};
  if (!["RECEIVED", "ISSUED"].includes(b.type)) throw fail(400, "চেকের ধরন সঠিক নয়");
  if (!String(b.chequeNo || "").trim()) throw fail(400, "চেক নম্বর দিন");
  if (!(r2(b.amount) > 0)) throw fail(400, "টাকার পরিমাণ সঠিক নয়");
  const bank = await AcAccount.findOne({ _id: b.account, company: req.companyId, cashKind: "BANK", isActive: true }).lean();
  if (!bank) throw fail(400, "ব্যাংক একাউন্ট বাছুন");
  if (b.party && !(await AcParty.exists({ _id: b.party, company: req.companyId }))) throw fail(400, "পার্টি পাওয়া যায়নি");
  const c = await AcCheque.create({
    company: req.companyId, type: b.type, chequeNo: String(b.chequeNo).trim(), bankName: b.bankName || "", account: bank._id,
    party: b.party || null, amount: r2(b.amount), chequeDate: S.parseDate(b.chequeDate, "চেকের তারিখ"), note: b.note || "", createdBy: req.user._id,
  });
  res.status(201).json({ success: true, cheque: c });
});

exports.clearCheque = h(async (req, res) => {
  const c = await AcCheque.findOne({ _id: req.params.id, company: req.companyId });
  if (!c || c.status !== "PENDING") throw fail(404, "Pending চেক পাওয়া যায়নি");
  const b = req.body || {};
  let counter = b.counterAccount;
  if (!counter && c.party) counter = (await S.systemAccount(req.companyId, c.type === "RECEIVED" ? "AR" : "AP"))?._id;
  if (!counter) throw fail(400, "কোন খাতে জমা/খরচ হবে তা বাছুন");
  const voucher = await S.createVoucher(
    req,
    {
      type: c.type === "RECEIVED" ? "RECEIPT" : "PAYMENT", date: b.date || bdTodayString(), amount: c.amount,
      cashAccount: c.account, counterAccount: counter, party: c.party, reference: `Cheque ${c.chequeNo}`,
      narration: `Cheque ${c.chequeNo} ${c.type === "RECEIVED" ? "received" : "issued"} — cleared`, allocations: b.allocations,
    },
    { source: { kind: "CHEQUE", key: `CHEQUE:${c._id}`, refIds: [String(c._id)] } },
  );
  c.status = "CLEARED"; c.voucher = voucher._id; c.clearedAt = new Date();
  await c.save();
  res.json({ success: true, cheque: c, voucher });
});

const setChequeStatus = (status) => h(async (req, res) => {
  const c = await AcCheque.findOne({ _id: req.params.id, company: req.companyId });
  if (!c || c.status !== "PENDING") throw fail(404, "Pending চেক পাওয়া যায়নি");
  c.status = status;
  await c.save();
  res.json({ success: true, cheque: c });
});
exports.bounceCheque = setChequeStatus("BOUNCED");
exports.cancelCheque = setChequeStatus("CANCELLED");

// ================= Budget =================
exports.getBudget = h(async (req, res) => {
  res.json({ success: true, ...(await R.budgetVsActual(req.companyId, { month: req.query.month })) });
});
exports.saveBudget = h(async (req, res) => {
  const { month, items } = req.body || {};
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) throw fail(400, "মাস সঠিক নয়");
  if (!Array.isArray(items)) throw fail(400, "items দিন");
  const ids = items.map((i) => i.account).filter((i) => mongoose.isValidObjectId(i));
  const valid = new Set((await AcAccount.find({ company: req.companyId, _id: { $in: ids }, type: { $in: ["INCOME", "EXPENSE"] } }).select("_id").lean()).map((a) => String(a._id)));
  const ops = items.filter((i) => valid.has(String(i.account))).map((i) => ({
    updateOne: {
      filter: { company: req.companyId, month, account: i.account },
      update: { $set: { amount: Math.max(r2(i.amount), 0) } },
      upsert: true,
    },
  }));
  if (ops.length) await AcBudget.bulkWrite(ops);
  await writeAudit(req, { action: "BUDGET_SAVE", module: "ACCOUNTS", targetId: month, details: { count: ops.length } });
  res.json({ success: true, message: "বাজেট সংরক্ষিত" });
});

// ================= Month lock =================
exports.listLocks = h(async (req, res) => {
  res.json({ success: true, locks: await AcLock.find({ company: req.companyId }).sort({ month: -1 }).lean() });
});
exports.lockMonth = h(async (req, res) => {
  needAdmin(req);
  const month = String(req.body?.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw fail(400, "মাস সঠিক নয়");
  const range = R.monthRange(month);
  const pending = await AcVoucher.countDocuments({ company: req.companyId, status: "PENDING", date: { $gte: range.from, $lte: range.to } });
  if (pending) throw fail(409, `${month} মাসে ${pending}টি Pending ভাউচার আছে — আগে অ্যাপ্রুভ/Void করুন`);
  await AcLock.updateOne({ company: req.companyId, month }, { $setOnInsert: { lockedBy: req.user._id, lockedByName: req.user.name } }, { upsert: true });
  await writeAudit(req, { action: "MONTH_LOCK", module: "ACCOUNTS", targetId: month });
  res.json({ success: true, message: `${month} লক হয়েছে` });
});
exports.unlockMonth = h(async (req, res) => {
  needAdmin(req);
  await AcLock.deleteOne({ company: req.companyId, month: req.params.month });
  await writeAudit(req, { action: "MONTH_UNLOCK", module: "ACCOUNTS", targetId: req.params.month });
  res.json({ success: true, message: "আনলক হয়েছে" });
});

// ================= Reports & Dashboard =================
const today = () => bdTodayString();
exports.dashboard = h(async (req, res) => {
  await S.ensureChart(req.companyId);
  res.json({ success: true, ...(await R.dashboard(req.companyId, today())) });
});
exports.cashBook = h(async (req, res) => res.json({ success: true, ...(await R.cashBook(req.companyId, req.query)) }));
exports.ledger = h(async (req, res) => res.json({ success: true, ...(await R.ledger(req.companyId, req.query)) }));
exports.trialBalance = h(async (req, res) => res.json({ success: true, ...(await R.trialBalance(req.companyId, { asOf: req.query.asOf || today() })) }));
exports.profitLoss = h(async (req, res) => res.json({ success: true, ...(await R.profitLoss(req.companyId, req.query)) }));
exports.balanceSheet = h(async (req, res) => res.json({ success: true, ...(await R.balanceSheet(req.companyId, { asOf: req.query.asOf || today() })) }));
exports.cashFlow = h(async (req, res) => res.json({ success: true, ...(await R.cashFlow(req.companyId, req.query)) }));
exports.aging = h(async (req, res) => res.json({ success: true, ...(await R.aging(req.companyId, { type: req.query.type, asOf: req.query.asOf || today() })) }));
exports.partyLedger = h(async (req, res) => res.json({ success: true, ...(await R.partyLedger(req.companyId, req.query)) }));

// ================= HR sync =================
exports.hrSyncPreview = h(async (req, res) => res.json({ success: true, ...(await syncFromHr(req, { dryRun: true })) }));
exports.hrSyncRun = h(async (req, res) => {
  const result = await syncFromHr(req);
  await writeAudit(req, { action: "HR_SYNC", module: "ACCOUNTS", details: { payroll: result.payroll, recovery: result.recovery, advances: result.advances } });
  res.json({ success: true, ...result });
});

// ================= Group consolidated (শুধু Group Admin) =================
exports.groupSummary = h(async (req, res) => {
  needAdmin(req);
  const todayStr = today();
  const t = toUtcDay(todayStr);
  const companies = await Company.find({ isActive: true }).select("name code").sort({ name: 1 }).lean();
  const rows = [];
  for (const c of companies) {
    const bal = await R.accountBalances(c._id, t);
    const cash = r2(bal.filter((a) => a.cashKind).reduce((s, a) => s + a.balance, 0));
    const [rec, pay] = await Promise.all([R.outstandingInvoices(c._id, "SALE", t), R.outstandingInvoices(c._id, "PURCHASE", t)]);
    const m = await R.monthlyCashTotals(c._id, R.monthRange(todayStr.slice(0, 7)).from, t);
    rows.push({
      company: c, cash,
      receivable: r2(rec.reduce((s, i) => s + i.outstanding, 0)),
      payable: r2(pay.reduce((s, i) => s + i.outstanding, 0)),
      monthIn: m.inflow, monthOut: m.outflow,
    });
  }
  const sum = (k) => r2(rows.reduce((s, r) => s + r[k], 0));
  res.json({ success: true, rows, totals: { cash: sum("cash"), receivable: sum("receivable"), payable: sum("payable"), monthIn: sum("monthIn"), monthOut: sum("monthOut") } });
});
