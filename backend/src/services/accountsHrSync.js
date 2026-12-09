const PaymentRecord = require("../models/PaymentRecord");
const AdvanceLoan = require("../models/AdvanceLoan");
const { PayrollRun, PayrollLine } = require("../models/Payroll");
const { AcVoucher } = require("../models/Accounts");
const { r2, systemAccount, createVoucher, ensureChart } = require("./accountsService");

const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const METHOD_ACCOUNT = { CASH: "CASH", BANK: "BANK", BKASH: "BKASH", OTHER: "CASH" };

const postedKeys = async (companyId, kind) => {
  const rows = await AcVoucher.find({ company: companyId, "source.kind": kind, status: { $ne: "VOID" } })
    .select("source.key source.refIds").lean();
  return {
    keys: new Set(rows.map((r) => r.source.key).filter(Boolean)),
    refs: new Set(rows.flatMap((r) => r.source.refIds || [])),
  };
};

/**
 * HR (Payroll পেমেন্ট, Advance/Loan) থেকে হিসাবের ভাউচার তৈরি। বারবার চালালেও ডুপ্লিকেট হয় না।
 *  1) Payroll payments  -> Dr Salary & Wages, Cr Cash/Bank/bKash
 *  2) Payroll loan recovery -> Dr Salary & Wages, Cr Employee Advances
 *  3) Approved Advance/Loan -> Dr Employee Advances, Cr Cash in Hand
 * dryRun=true হলে শুধু কতগুলো বাকি তা গোনে।
 */
const syncFromHr = async (req, { dryRun = false } = {}) => {
  const companyId = req.companyId;
  await ensureChart(companyId);
  const result = { payroll: 0, recovery: 0, advances: 0, skipped: [] };
  const accs = {};
  for (const k of ["CASH", "BANK", "BKASH", "SALARY_EXP", "EMP_ADVANCE"]) accs[k] = await systemAccount(companyId, k);
  const need = (key) => {
    if (!accs[key]) throw Object.assign(new Error(`সিস্টেম একাউন্ট (${key}) পাওয়া যায়নি — Chart of Accounts ঠিক করুন`), { status: 400 });
    return accs[key];
  };
  const tryPost = async (label, fn) => {
    try {
      if (!dryRun) await fn();
      return true;
    } catch (e) {
      result.skipped.push(`${label}: ${e.message}`);
      return false;
    }
  };

  // 1) Payroll payments
  const payPosted = await postedKeys(companyId, "PAYROLL");
  const payments = (await PaymentRecord.find({ company: companyId }).lean()).filter((p) => !payPosted.refs.has(String(p._id)));
  const groups = new Map();
  for (const p of payments) {
    const key = `${p.month}|${p.method}|${ymd(p.paidAt)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const [key, list] of groups) {
    const [month, method, date] = key.split("|");
    const total = r2(list.reduce((s, p) => s + p.amount, 0));
    const cashKey = METHOD_ACCOUNT[method] || "CASH";
    if (!accs[cashKey]) { result.skipped.push(`Payroll ${key}: ${cashKey} একাউন্ট নেই`); continue; }
    const ok = await tryPost(`Payroll ${key}`, async () => {
      await createVoucher(req, {
        type: "JOURNAL", date,
        narration: `Salary payment ${month} (${method}) — ${list.length} employee`,
        lines: [
          { account: need("SALARY_EXP")._id, debit: total, credit: 0 },
          { account: accs[cashKey]._id, debit: 0, credit: total },
        ],
      }, { autoApprove: true, source: { kind: "PAYROLL", key: `PAYROLL:${key}:${String(list[0]._id)}`, refIds: list.map((p) => String(p._id)) } });
    });
    if (ok) result.payroll++;
  }

  // 2) Payroll recovery of advance/loan installments
  const runs = await PayrollRun.find({ company: companyId, status: "PAID" }).lean();
  for (const run of runs) {
    const key = `PAYROLL_RECOVERY:${run._id}`;
    if (payPosted.keys.has(key)) continue;
    const agg = await PayrollLine.aggregate([
      { $match: { company: run.company, run: run._id } },
      { $group: { _id: null, t: { $sum: "$loanDeduction" } } },
    ]);
    const total = r2(agg[0]?.t || 0);
    if (total <= 0) continue;
    const ok = await tryPost(`Recovery ${run.month}`, async () => {
      await createVoucher(req, {
        type: "JOURNAL", date: ymd(run.paidAt || new Date()),
        narration: `Advance/Loan recovered through payroll ${run.month}`,
        lines: [
          { account: need("SALARY_EXP")._id, debit: total, credit: 0 },
          { account: need("EMP_ADVANCE")._id, debit: 0, credit: total },
        ],
      }, { autoApprove: true, source: { kind: "PAYROLL", key, refIds: [] } });
    });
    if (ok) result.recovery++;
  }

  // 3) Advance / Loan given to employees
  const advPosted = await postedKeys(companyId, "ADVANCE");
  const loans = await AdvanceLoan.find({ company: companyId, status: { $in: ["APPROVED", "CLOSED"] } }).lean();
  for (const loan of loans) {
    const key = `ADVANCE:${loan._id}`;
    if (advPosted.keys.has(key)) continue;
    const ok = await tryPost(`Advance ${loan.employeeId}`, async () => {
      await createVoucher(req, {
        type: "JOURNAL", date: ymd(loan.issueDate || loan.decidedAt || loan.createdAt),
        narration: `${loan.type === "LOAN" ? "Loan" : "Advance"} to ${loan.employeeName} (${loan.employeeId})`,
        lines: [
          { account: need("EMP_ADVANCE")._id, debit: loan.amount, credit: 0 },
          { account: need("CASH")._id, debit: 0, credit: loan.amount },
        ],
      }, { autoApprove: true, source: { kind: "ADVANCE", key, refIds: [String(loan._id)] } });
    });
    if (ok) result.advances++;
  }
  return result;
};

module.exports = { syncFromHr };
