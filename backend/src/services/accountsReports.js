const { AcAccount, AcVoucher, AcInvoice, AcParty, AcBudget, AcCheque } = require("../models/Accounts");
const { r2, oid, isDebitNormal, allocatedByInvoice, fail } = require("./accountsService");
const { toUtcDay } = require("./retirementService");

const day = (v, label) => {
  const d = toUtcDay(v);
  if (!d) throw fail(400, `${label} সঠিক নয় (YYYY-MM-DD)`);
  return d;
};
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const monthRange = (month) => {
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 0)) };
};

// ---------- সব APPROVED লাইনের যোগফল ----------
// range: { from, to } (inclusive) | { before } (< before)
const sumsByAccount = async (companyId, range = {}) => {
  const date = {};
  if (range.from) date.$gte = range.from;
  if (range.to) date.$lte = range.to;
  if (range.before) date.$lt = range.before;
  const match = { company: oid(companyId), status: "APPROVED" };
  if (Object.keys(date).length) match.date = date;
  const rows = await AcVoucher.aggregate([
    { $match: match },
    { $unwind: "$lines" },
    { $group: { _id: "$lines.account", debit: { $sum: "$lines.debit" }, credit: { $sum: "$lines.credit" } } },
  ]);
  return new Map(rows.map((x) => [String(x._id), { debit: r2(x.debit), credit: r2(x.credit) }]));
};

// ডেবিট-পজিটিভ সাইনে ব্যালান্স (Asset/Expense স্বাভাবিক)
const debitSigned = (acc, s, includeOpening = true) => {
  const open = includeOpening ? (isDebitNormal(acc.type) ? acc.openingBalance : -acc.openingBalance) : 0;
  return r2(open + (s?.debit || 0) - (s?.credit || 0));
};
// নিজের স্বাভাবিক পাশে ব্যালান্স
const naturalBalance = (acc, s, includeOpening = true) => {
  const d = debitSigned(acc, s, includeOpening);
  return isDebitNormal(acc.type) ? d : r2(-d);
};

const getAccounts = (companyId, filter = {}) =>
  AcAccount.find({ company: companyId, ...filter }).sort({ code: 1 }).lean();

// ---------- একাউন্ট ব্যালান্স তালিকা ----------
const accountBalances = async (companyId, asOf = null) => {
  const [accounts, sums] = await Promise.all([
    getAccounts(companyId),
    sumsByAccount(companyId, asOf ? { to: asOf } : {}),
  ]);
  return accounts.map((a) => ({ ...a, balance: naturalBalance(a, sums.get(String(a._id))) }));
};

// ---------- Cash Book / Bank Book ----------
const cashBook = async (companyId, { account, from, to }) => {
  const f = day(from, "From");
  const t = day(to, "To");
  const cashAccounts = await getAccounts(companyId, { cashKind: { $ne: null } });
  const picked = account && account !== "ALL" ? cashAccounts.filter((a) => String(a._id) === String(account)) : cashAccounts;
  if (!picked.length) throw fail(404, "ক্যাশ/ব্যাংক একাউন্ট পাওয়া যায়নি");
  const ids = picked.map((a) => a._id);
  const idSet = new Set(ids.map(String));

  const before = await sumsByAccount(companyId, { before: f });
  const opening = r2(picked.reduce((s, a) => s + debitSigned(a, before.get(String(a._id))), 0));

  const vouchers = await AcVoucher.find({
    company: companyId,
    status: "APPROVED",
    date: { $gte: f, $lte: t },
    "lines.account": { $in: ids },
  })
    .sort({ date: 1, createdAt: 1 })
    .populate("party", "name")
    .lean();

  const allIds = [...new Set(vouchers.flatMap((v) => v.lines.map((l) => String(l.account))))];
  const accMap = new Map((await AcAccount.find({ _id: { $in: allIds } }).select("name code").lean()).map((a) => [String(a._id), a]));

  let running = opening;
  let totalIn = 0;
  let totalOut = 0;
  const rows = [];
  for (const v of vouchers) {
    // সব ক্যাশ/ব্যাংক একাউন্ট একসাথে দেখলে নিজেদের মধ্যে ট্রান্সফার (শুধু ভেতরের স্থানান্তর) বাদ
    if (v.lines.every((l) => idSet.has(String(l.account)))) continue;
    const mine = v.lines.filter((l) => idSet.has(String(l.account)));
    const receipt = r2(mine.reduce((s, l) => s + l.debit, 0));
    const payment = r2(mine.reduce((s, l) => s + l.credit, 0));
    // একাধিক ক্যাশ একাউন্ট একই ভাউচারে (ALL ভিউতে ট্রান্সফার) — নিট ০ হলে সারি দেখানো হয় কিন্তু ব্যালান্স একই থাকে
    running = r2(running + receipt - payment);
    totalIn = r2(totalIn + receipt);
    totalOut = r2(totalOut + payment);
    const counters = v.lines
      .filter((l) => !idSet.has(String(l.account)))
      .map((l) => accMap.get(String(l.account))?.name)
      .filter(Boolean);
    rows.push({
      date: v.date,
      voucherNo: v.voucherNo,
      type: v.type,
      narration: v.narration,
      reference: v.reference,
      party: v.party?.name || "",
      account: counters.join(", ") || mine.map((l) => accMap.get(String(l.account))?.name).join(" ⇄ "),
      receipt,
      payment,
      balance: running,
    });
  }
  return {
    accounts: picked.map((a) => ({ _id: a._id, name: a.name })),
    from: f, to: t, opening, totalIn, totalOut, closing: running, rows,
  };
};

// ---------- General Ledger ----------
const ledger = async (companyId, { account, from, to }) => {
  const f = day(from, "From");
  const t = day(to, "To");
  const acc = await AcAccount.findOne({ _id: account, company: companyId }).lean();
  if (!acc) throw fail(404, "একাউন্ট পাওয়া যায়নি");
  const before = await sumsByAccount(companyId, { before: f });
  const openingSigned = debitSigned(acc, before.get(String(acc._id)));
  const dn = isDebitNormal(acc.type);
  const vouchers = await AcVoucher.find({
    company: companyId, status: "APPROVED", date: { $gte: f, $lte: t }, "lines.account": acc._id,
  })
    .sort({ date: 1, createdAt: 1 })
    .populate("party", "name")
    .lean();
  let running = openingSigned;
  const rows = vouchers.flatMap((v) =>
    v.lines
      .filter((l) => String(l.account) === String(acc._id))
      .map((l) => {
        running = r2(running + l.debit - l.credit);
        return {
          date: v.date, voucherNo: v.voucherNo, type: v.type, narration: v.narration || l.note,
          party: v.party?.name || "", debit: l.debit, credit: l.credit, balance: dn ? running : r2(-running),
        };
      }),
  );
  return {
    account: { _id: acc._id, code: acc.code, name: acc.name, type: acc.type },
    from: f, to: t, opening: dn ? openingSigned : r2(-openingSigned),
    totalDebit: r2(rows.reduce((s, r) => s + r.debit, 0)),
    totalCredit: r2(rows.reduce((s, r) => s + r.credit, 0)),
    closing: dn ? running : r2(-running), rows,
  };
};

// ---------- Trial Balance ----------
const trialBalance = async (companyId, { asOf }) => {
  const to = day(asOf, "As of");
  const [accounts, sums] = await Promise.all([getAccounts(companyId), sumsByAccount(companyId, { to })]);
  const rows = accounts
    .map((a) => {
      const d = debitSigned(a, sums.get(String(a._id)));
      return { _id: a._id, code: a.code, name: a.name, type: a.type, debit: d > 0 ? d : 0, credit: d < 0 ? -d : 0 };
    })
    .filter((r) => r.debit || r.credit);
  const totalDebit = r2(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = r2(rows.reduce((s, r) => s + r.credit, 0));
  return { asOf: to, rows, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.01 };
};

// ---------- Profit & Loss ----------
const profitLoss = async (companyId, { from, to }) => {
  const f = day(from, "From");
  const t = day(to, "To");
  const [accounts, sums] = await Promise.all([
    getAccounts(companyId, { type: { $in: ["INCOME", "EXPENSE"] } }),
    sumsByAccount(companyId, { from: f, to: t }),
  ]);
  const pick = (type) =>
    accounts
      .filter((a) => a.type === type)
      .map((a) => ({ _id: a._id, code: a.code, name: a.name, group: a.group, amount: naturalBalance(a, sums.get(String(a._id)), false) }))
      .filter((r) => r.amount !== 0);
  const income = pick("INCOME");
  const expense = pick("EXPENSE");
  const totalIncome = r2(income.reduce((s, r) => s + r.amount, 0));
  const totalExpense = r2(expense.reduce((s, r) => s + r.amount, 0));
  return { from: f, to: t, income, expense, totalIncome, totalExpense, netProfit: r2(totalIncome - totalExpense) };
};

// ---------- মাসের পরিচালন খরচ (Group Dashboard) ----------
// শুধু APPROVED ভাউচার। Salary & Wages (SALARY_EXP) বাদ — বেতন Payroll কলামে আলাদা দেখানো হয়, দুবার গোনা এড়াতে
const monthlyOperatingExpense = async (companyId, month) => {
  const { from, to } = monthRange(month);
  const [accounts, sums] = await Promise.all([
    getAccounts(companyId, { type: "EXPENSE" }),
    sumsByAccount(companyId, { from, to }),
  ]);
  return r2(
    accounts
      .filter((a) => a.systemKey !== "SALARY_EXP")
      .reduce((total, a) => total + naturalBalance(a, sums.get(String(a._id)), false), 0),
  );
};

// ---------- Balance Sheet ----------
const balanceSheet = async (companyId, { asOf }) => {
  const to = day(asOf, "As of");
  const [accounts, sums] = await Promise.all([getAccounts(companyId), sumsByAccount(companyId, { to })]);
  const section = (type) =>
    accounts
      .filter((a) => a.type === type)
      .map((a) => ({ _id: a._id, code: a.code, name: a.name, group: a.group, amount: naturalBalance(a, sums.get(String(a._id))) }))
      .filter((r) => r.amount !== 0);
  const assets = section("ASSET");
  const liabilities = section("LIABILITY");
  const equity = section("EQUITY");
  const income = accounts.filter((a) => a.type === "INCOME").reduce((s, a) => s + naturalBalance(a, sums.get(String(a._id)), false), 0);
  const expense = accounts.filter((a) => a.type === "EXPENSE").reduce((s, a) => s + naturalBalance(a, sums.get(String(a._id)), false), 0);
  const profit = r2(income - expense);

  const totalAssets = r2(assets.reduce((s, r) => s + r.amount, 0));
  const totalLiab = r2(liabilities.reduce((s, r) => s + r.amount, 0));
  const totalEquity = r2(equity.reduce((s, r) => s + r.amount, 0));
  // শুরুর ব্যালান্স না মিললে পার্থক্য আলাদা লাইনে দেখানো হয়
  const openDiff = r2(totalAssets - totalLiab - totalEquity - profit);
  const equityRows = [...equity];
  equityRows.push({ name: "Profit / (Loss) — cumulative", amount: profit, computed: true });
  if (Math.abs(openDiff) >= 0.01) equityRows.push({ name: "Opening balance difference", amount: openDiff, computed: true });
  const totalEquityAll = r2(totalEquity + profit + (Math.abs(openDiff) >= 0.01 ? openDiff : 0));
  return {
    asOf: to, assets, liabilities, equity: equityRows, totalAssets, totalLiabilities: totalLiab,
    totalEquity: totalEquityAll, totalLiabilitiesAndEquity: r2(totalLiab + totalEquityAll),
    openingDifference: openDiff,
  };
};

// ---------- Cash Flow Statement (Direct method) ----------
const cashFlow = async (companyId, { from, to }) => {
  const f = day(from, "From");
  const t = day(to, "To");
  const cashAccounts = await getAccounts(companyId, { cashKind: { $ne: null } });
  const cashIds = new Set(cashAccounts.map((a) => String(a._id)));
  const allAccounts = await getAccounts(companyId);
  const accMap = new Map(allAccounts.map((a) => [String(a._id), a]));

  const before = await sumsByAccount(companyId, { before: f });
  const opening = r2(cashAccounts.reduce((s, a) => s + debitSigned(a, before.get(String(a._id))), 0));

  const vouchers = await AcVoucher.find({
    company: companyId, status: "APPROVED", date: { $gte: f, $lte: t },
    "lines.account": { $in: [...cashIds].map(oid) },
  }).select("lines").lean();

  // প্রতিটি non-cash লাইন: (credit − debit) > 0 ⇒ ক্যাশ ঢুকেছে, < 0 ⇒ বেরিয়েছে
  const buckets = { OPERATING: new Map(), INVESTING: new Map(), FINANCING: new Map() };
  for (const v of vouchers) {
    for (const l of v.lines) {
      if (cashIds.has(String(l.account))) continue;
      const net = r2(l.credit - l.debit);
      if (!net) continue;
      const acc = accMap.get(String(l.account));
      const cls = acc?.cashFlowClass || "OPERATING";
      const m = buckets[cls];
      const key = String(l.account);
      m.set(key, r2((m.get(key) || 0) + net));
    }
  }
  const build = (cls) => {
    const items = [...buckets[cls].entries()].map(([id, net]) => ({ account: accMap.get(id)?.name || "?", group: accMap.get(id)?.group || "", net }));
    const inflow = r2(items.filter((i) => i.net > 0).reduce((s, i) => s + i.net, 0));
    const outflow = r2(-items.filter((i) => i.net < 0).reduce((s, i) => s + i.net, 0));
    return { items: items.sort((a, b) => b.net - a.net), inflow, outflow, net: r2(inflow - outflow) };
  };
  const operating = build("OPERATING");
  const investing = build("INVESTING");
  const financing = build("FINANCING");
  const net = r2(operating.net + investing.net + financing.net);
  return { from: f, to: t, opening, operating, investing, financing, net, closing: r2(opening + net) };
};

// ---------- Receivable / Payable Aging ----------
const outstandingInvoices = async (companyId, type, asOf) => {
  const invoices = await AcInvoice.find({ company: companyId, type, status: "ACTIVE", date: { $lte: asOf } })
    .populate("party", "name phone")
    .populate("voucher", "status")
    .lean();
  const live = invoices.filter((i) => i.voucher?.status === "APPROVED");
  const paid = await allocatedByInvoice(companyId, live.map((i) => i._id));
  return live
    .map((i) => ({ ...i, paid: paid.get(String(i._id)) || 0, outstanding: r2(i.total - (paid.get(String(i._id)) || 0)) }))
    .filter((i) => i.outstanding > 0.004);
};

const aging = async (companyId, { type, asOf }) => {
  const to = day(asOf, "As of");
  const t = type === "PURCHASE" ? "PURCHASE" : "SALE";
  const list = await outstandingInvoices(companyId, t, to);
  const buckets = ["current", "d1_30", "d31_60", "d61_90", "d90p"];
  const byParty = new Map();
  for (const inv of list) {
    const overdue = Math.floor((to.getTime() - new Date(inv.dueDate).getTime()) / 86400000);
    const b = overdue <= 0 ? "current" : overdue <= 30 ? "d1_30" : overdue <= 60 ? "d31_60" : overdue <= 90 ? "d61_90" : "d90p";
    const key = String(inv.party?._id);
    if (!byParty.has(key)) byParty.set(key, { party: inv.party?.name || "?", phone: inv.party?.phone || "", total: 0, current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0, invoices: [] });
    const row = byParty.get(key);
    row[b] = r2(row[b] + inv.outstanding);
    row.total = r2(row.total + inv.outstanding);
    row.invoices.push({ invoiceNo: inv.invoiceNo, date: inv.date, dueDate: inv.dueDate, total: inv.total, paid: inv.paid, outstanding: inv.outstanding, overdueDays: Math.max(overdue, 0) });
  }
  const rows = [...byParty.values()].sort((a, b) => b.total - a.total);
  const totals = rows.reduce((s, r) => { for (const k of ["total", ...buckets]) s[k] = r2((s[k] || 0) + r[k]); return s; }, {});
  return { type: t, asOf: to, rows, totals };
};

// ---------- Party ledger ----------
const partyLedger = async (companyId, { party, from, to }) => {
  const f = day(from, "From");
  const t = day(to, "To");
  const p = await AcParty.findOne({ _id: party, company: companyId }).lean();
  if (!p) throw fail(404, "পার্টি পাওয়া যায়নি");
  const arAp = await AcAccount.find({ company: companyId, systemKey: { $in: ["AR", "AP"] } }).lean();
  const arId = String(arAp.find((a) => a.systemKey === "AR")?._id || "");
  const apId = String(arAp.find((a) => a.systemKey === "AP")?._id || "");
  const vouchers = await AcVoucher.find({ company: companyId, status: "APPROVED", party: p._id, date: { $lte: t } })
    .sort({ date: 1, createdAt: 1 }).lean();
  // ব্যালান্স: + = পার্টি আমাদের কাছে ঋণী (Receivable), − = আমরা তার কাছে ঋণী (Payable)
  const effect = (v) => v.lines.reduce((s, l) => {
    const id = String(l.account);
    if (id === arId) return s + l.debit - l.credit;
    if (id === apId) return s - (l.credit - l.debit);
    return s;
  }, 0);
  let running = p.openingBalance || 0;
  const rows = [];
  let opening = running;
  for (const v of vouchers) {
    const e = r2(effect(v));
    if (!e) continue;
    if (new Date(v.date) < f) { running = r2(running + e); opening = running; continue; }
    running = r2(running + e);
    rows.push({ date: v.date, voucherNo: v.voucherNo, type: v.type, narration: v.narration, debit: e > 0 ? e : 0, credit: e < 0 ? -e : 0, balance: running });
  }
  return { party: { _id: p._id, name: p.name, type: p.type, phone: p.phone }, from: f, to: t, opening, rows, closing: running };
};

// ---------- Budget vs Actual ----------
const budgetVsActual = async (companyId, { month }) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) throw fail(400, "মাস সঠিক নয় (YYYY-MM)");
  const { from, to } = monthRange(month);
  const [accounts, sums, budgets] = await Promise.all([
    getAccounts(companyId, { type: { $in: ["INCOME", "EXPENSE"] }, isActive: true }),
    sumsByAccount(companyId, { from, to }),
    AcBudget.find({ company: companyId, month }).lean(),
  ]);
  const bMap = new Map(budgets.map((b) => [String(b.account), b.amount]));
  const rows = accounts
    .map((a) => {
      const actual = naturalBalance(a, sums.get(String(a._id)), false);
      const budget = bMap.get(String(a._id)) || 0;
      return { account: a._id, code: a.code, name: a.name, type: a.type, budget, actual, variance: r2(a.type === "EXPENSE" ? budget - actual : actual - budget) };
    })
    .filter((r) => r.budget || r.actual || true);
  return { month, rows };
};

// ---------- Dashboard ----------
const monthlyCashTotals = async (companyId, from, to) => {
  const cf = await cashFlow(companyId, { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) });
  const inflow = r2(cf.operating.inflow + cf.investing.inflow + cf.financing.inflow);
  const outflow = r2(cf.operating.outflow + cf.investing.outflow + cf.financing.outflow);
  return { inflow, outflow, net: cf.net, closing: cf.closing };
};

const dashboard = async (companyId, todayStr) => {
  const today = day(todayStr, "Today");
  const month = todayStr.slice(0, 7);
  const { from: mFrom } = monthRange(month);
  const balances = await accountBalances(companyId, today);
  const cashAccounts = balances.filter((a) => a.cashKind);
  const totalCash = r2(cashAccounts.reduce((s, a) => s + a.balance, 0));

  const [receivable, payable, pending, chequesDue, thisMonth] = await Promise.all([
    outstandingInvoices(companyId, "SALE", today),
    outstandingInvoices(companyId, "PURCHASE", today),
    AcVoucher.countDocuments({ company: companyId, status: "PENDING" }),
    AcCheque.countDocuments({ company: companyId, status: "PENDING", chequeDate: { $lte: addDays(today, 7) } }),
    monthlyCashTotals(companyId, mFrom, today),
  ]);

  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const m = d.toISOString().slice(0, 7);
    const r = monthRange(m);
    const end = i === 0 ? today : r.to;
    const x = await monthlyCashTotals(companyId, r.from, end);
    trend.push({ month: m, inflow: x.inflow, outflow: x.outflow });
  }
  const overdue = (list) => r2(list.filter((i) => new Date(i.dueDate) < today).reduce((s, i) => s + i.outstanding, 0));
  return {
    cashAccounts: cashAccounts.map((a) => ({ _id: a._id, name: a.name, cashKind: a.cashKind, balance: a.balance })),
    totalCash,
    month: { inflow: thisMonth.inflow, outflow: thisMonth.outflow, net: thisMonth.net },
    receivable: { total: r2(receivable.reduce((s, i) => s + i.outstanding, 0)), overdue: overdue(receivable), count: receivable.length },
    payable: { total: r2(payable.reduce((s, i) => s + i.outstanding, 0)), overdue: overdue(payable), count: payable.length },
    pendingVouchers: pending,
    chequesDueSoon: chequesDue,
    trend,
  };
};

module.exports = {
  accountBalances, cashBook, ledger, trialBalance, profitLoss, balanceSheet, cashFlow, aging, partyLedger,
  budgetVsActual, dashboard, outstandingInvoices, monthRange, sumsByAccount, naturalBalance, monthlyCashTotals,
  monthlyOperatingExpense,
};
