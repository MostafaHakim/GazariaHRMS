const PaymentRecord = require("../models/PaymentRecord");
const AuditLog = require("../models/AuditLog");

// বেতন পরিশোধের রেকর্ড — Payroll "Paid" করলে স্বয়ংক্রিয়ভাবে তৈরি হয় (হাতে যোগ করার উপায় নেই)
exports.listPayments = async (req, res, next) => {
  try {
    const q = { company: req.companyId };
    if (req.query.month) q.month = req.query.month;
    const rows = await PaymentRecord.find(q)
      .sort({ paidAt: -1 })
      .limit(Math.min(Number(req.query.limit) || 500, 1000))
      .lean();
    res.json({ success: true, payments: rows });
  } catch (e) {
    next(e);
  }
};

exports.listAudit = async (req, res, next) => {
  try {
    const q = req.user.role === "ADMIN" ? { $or: [{ company: req.companyId }, { company: null }] } : { company: req.companyId };
    if (req.query.module) q.module = req.query.module;
    const rows = await AuditLog.find(q)
      .populate("actor", "name username")
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(req.query.limit) || 200, 500))
      .lean();
    res.json({ success: true, logs: rows });
  } catch (e) {
    next(e);
  }
};

/**
 * Group Dashboard (শুধু Group Admin)
 *  - employees : সক্রিয় কর্মী
 *  - payroll   : সেই মাসের Payroll Run-এর নিট দেয়
 *  - expenses  : Accounts-এর মাসের পরিচালন খরচ (Approved ভাউচার, Salary & Wages বাদে)
 */
exports.groupDashboard = async (req, res, next) => {
  try {
    if (req.user.role !== "ADMIN") return res.status(403).json({ success: false, message: "Group Admin only" });

    const Company = require("../models/Company");
    const Employee = require("../models/Employee");
    const { PayrollRun, PayrollLine } = require("../models/Payroll");
    const { monthlyOperatingExpense } = require("../services/accountsReports");

    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month || "")
      ? req.query.month
      : new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 7);

    const companies = await Company.find({ isActive: true }).select("name code").lean();

    const result = await Promise.all(
      companies.map(async (c) => {
        const [employees, run, expenses] = await Promise.all([
          Employee.countDocuments({ company: c._id, isDeleted: false, employmentStatus: "Active" }),
          PayrollRun.findOne({ company: c._id, month }).lean(),
          monthlyOperatingExpense(c._id, month).catch(() => 0), // হিসাবের চার্ট না থাকলে ০
        ]);

        let payroll = null;
        if (run) {
          const sums = await PayrollLine.aggregate([
            { $match: { company: c._id, run: run._id } },
            { $group: { _id: null, netPayable: { $sum: "$netPayable" }, employees: { $sum: 1 } } },
          ]);
          payroll = { status: run.status, ...(sums[0] || { netPayable: 0, employees: 0 }) };
        }
        return { company: c, employees, payroll, expenses };
      }),
    );

    res.json({
      success: true,
      month,
      companies: result,
      totals: result.reduce(
        (a, x) => ({
          employees: a.employees + x.employees,
          payroll: a.payroll + (x.payroll?.netPayable || 0),
          expenses: a.expenses + x.expenses,
        }),
        { employees: 0, payroll: 0, expenses: 0 },
      ),
    });
  } catch (e) {
    next(e);
  }
};
