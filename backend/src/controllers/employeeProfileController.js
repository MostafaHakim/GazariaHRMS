const Employee = require("../models/Employee");
const Device = require("../models/Device");
const Leave = require("../models/Leave");
const PaymentRecord = require("../models/PaymentRecord");
const SalaryIncrement = require("../models/SalaryIncrement");
const { PayrollLine, PayrollRun } = require("../models/Payroll");
const { writeAudit } = require("../services/auditService");
const { pushUserToDevice, removeUserFromDevice, validPin } = require("../services/deviceUserService");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const monthKeyUTC = (d) => {
  const x = new Date(d);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
};

const findEmployee = (req) =>
  Employee.findOne({ _id: req.params.id, company: req.companyId, isDeleted: false });

// ছুটির দিনগুলো মাস অনুযায়ী ভাগ করা (একটি ছুটি দুই মাসে পড়লে দুই মাসেই যোগ হয়)
const leaveByMonth = (leaves) => {
  const map = new Map();
  for (const l of leaves) {
    const from = new Date(l.fromDate);
    const to = new Date(l.toDate);
    for (let t = from.getTime(); t <= to.getTime(); t += 86400000) {
      const key = monthKeyUTC(t);
      if (!map.has(key)) map.set(key, { month: key, total: 0, byType: {} });
      const row = map.get(key);
      row.total += 1;
      row.byType[l.leaveType] = (row.byType[l.leaveType] || 0) + 1;
    }
  }
  return [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
};

const machineState = async (req, employee) => {
  const devices = await Device.find({ company: req.companyId, enabled: true }).sort({ name: 1 }).lean();
  const maps = employee.deviceMappings || [];
  return devices.map((d) => {
    const m = maps.find((x) => String(x.deviceId) === d.deviceId);
    return {
      _id: d._id,
      deviceId: d.deviceId,
      name: d.name,
      model: d.model,
      protocol: d.protocol,
      ip: d.ip,
      mapped: !!m,
      deviceUserId: m?.deviceUserId || "",
    };
  });
};

// GET /api/employees/:id/profile
exports.getProfile = async (req, res, next) => {
  try {
    const employee = await Employee.findOne({ _id: req.params.id, company: req.companyId, isDeleted: false })
      .populate("department", "name code")
      .populate("designation", "name")
      .populate("shift", "name")
      .lean();
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });

    const [increments, lines, payments, leaves, devices] = await Promise.all([
      SalaryIncrement.find({ company: req.companyId, employee: employee._id }).sort({ effectiveDate: -1, createdAt: -1 }).lean(),
      PayrollLine.find({ company: req.companyId, employee: employee._id }).lean(),
      PaymentRecord.find({
        company: req.companyId,
        $or: [{ employee: employee._id }, { employee: null, employeeId: employee.employeeId }],
      })
        .sort({ paidAt: -1 })
        .lean(),
      Leave.find({ company: req.companyId, employee: employee._id, status: "APPROVED" }).sort({ fromDate: -1 }).lean(),
      machineState(req, employee),
    ]);

    // মাসভিত্তিক বেতন: Payroll Sheet এর হিসাব + আসলে কত, কবে পরিশোধ হয়েছে
    const runs = await PayrollRun.find({ _id: { $in: lines.map((l) => l.run) } }).select("month status").lean();
    const runById = new Map(runs.map((r) => [String(r._id), r]));
    const salaryMap = new Map();
    const ensure = (month) => {
      if (!salaryMap.has(month)) {
        salaryMap.set(month, {
          month,
          runStatus: "",
          present: 0,
          payableDays: 0,
          leave: 0,
          absent: 0,
          basicSalary: 0,
          netPayable: 0,
          paidAmount: 0,
          payments: [],
        });
      }
      return salaryMap.get(month);
    };
    for (const l of lines) {
      const run = runById.get(String(l.run));
      if (!run) continue;
      const row = ensure(run.month);
      row.runStatus = run.status;
      row.present = l.present;
      row.payableDays = l.payableDays;
      row.leave = l.leave;
      row.absent = l.absent;
      row.basicSalary = l.basicSalary;
      row.netPayable = l.netPayable;
    }
    for (const p of payments) {
      const row = ensure(p.month);
      row.paidAmount = round2(row.paidAmount + p.amount);
      row.payments.push({ amount: p.amount, method: p.method, paidAt: p.paidAt, transactionRef: p.transactionRef, note: p.note });
    }
    const salaryMonths = [...salaryMap.values()].sort((a, b) => b.month.localeCompare(a.month));

    res.json({
      success: true,
      employee,
      salary: {
        grossSalary: employee.grossSalary || 0,
        basicSalary: employee.basicSalary || 0,
        paymentMethod: employee.paymentMethod,
        paymentAccount: employee.paymentAccount,
      },
      increments,
      salaryMonths,
      leaveMonths: leaveByMonth(leaves),
      leaves: leaves.slice(0, 50),
      leaveTotalDays: leaves.reduce((s, l) => s + (l.totalDays || 0), 0),
      devices,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees/:id/increments
exports.addIncrement = async (req, res, next) => {
  try {
    const employee = await findEmployee(req);
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });

    const b = req.body || {};
    const effectiveDate = new Date(b.effectiveDate);
    if (!b.effectiveDate || Number.isNaN(effectiveDate.getTime())) {
      return res.status(400).json({ success: false, message: "কার্যকর তারিখ (Effective date) দিন" });
    }

    const hasGross = b.newGross !== undefined && b.newGross !== "" && b.newGross !== null;
    const hasBasic = b.newBasic !== undefined && b.newBasic !== "" && b.newBasic !== null;
    if (!hasGross && !hasBasic) {
      return res.status(400).json({ success: false, message: "নতুন Gross অথবা Basic বেতন দিন" });
    }
    const newGross = hasGross ? Number(b.newGross) : employee.grossSalary || 0;
    const newBasic = hasBasic ? Number(b.newBasic) : employee.basicSalary || 0;
    if (!Number.isFinite(newGross) || !Number.isFinite(newBasic) || newGross < 0 || newBasic < 0) {
      return res.status(400).json({ success: false, message: "বেতনের পরিমাণ সঠিক নয়" });
    }

    const previousGross = employee.grossSalary || 0;
    const previousBasic = employee.basicSalary || 0;
    const grossDiff = newGross - previousGross;
    const basicDiff = newBasic - previousBasic;
    if (grossDiff === 0 && basicDiff === 0) {
      return res.status(400).json({ success: false, message: "নতুন বেতন বর্তমান বেতনের সমান — কোনো পরিবর্তন নেই" });
    }

    const useGross = grossDiff !== 0;
    const diff = useGross ? grossDiff : basicDiff;
    const base = useGross ? previousGross : previousBasic;

    const record = await SalaryIncrement.create({
      company: req.companyId,
      employee: employee._id,
      employeeId: employee.employeeId,
      effectiveDate,
      type: diff > 0 ? "INCREMENT" : "DECREMENT",
      previousGross,
      newGross,
      previousBasic,
      newBasic,
      incrementAmount: round2(diff),
      incrementPercent: base > 0 ? round2((diff / base) * 100) : 0,
      note: String(b.note || "").trim(),
      source: "MANUAL",
      createdBy: req.user?._id || null,
      createdByName: req.user?.name || "",
    });

    employee.grossSalary = newGross;
    employee.basicSalary = newBasic;
    await employee.save();

    await writeAudit(req, {
      action: "SALARY_CHANGE",
      module: "EMPLOYEE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId, previousGross, newGross, previousBasic, newBasic },
    });

    res.status(201).json({ success: true, message: "বেতন পরিবর্তন সংরক্ষিত হয়েছে", increment: record });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/:id/machine
exports.getMachine = async (req, res, next) => {
  try {
    const employee = await findEmployee(req);
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });
    res.json({ success: true, employeeId: employee.employeeId, devices: await machineState(req, employee) });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees/:id/machine/push
// body: { devices: [{ deviceId: <Device _id>, deviceUserId?: "12" }] }
exports.pushToMachine = async (req, res, next) => {
  try {
    const employee = await findEmployee(req);
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });

    const picks = Array.isArray(req.body?.devices) ? req.body.devices : [];
    if (!picks.length) return res.status(400).json({ success: false, message: "কমপক্ষে একটি ডিভাইস বাছুন" });

    const devices = await Device.find({
      company: req.companyId,
      enabled: true,
      _id: { $in: picks.map((p) => p.deviceId) },
    }).lean();
    const byId = new Map(devices.map((d) => [String(d._id), d]));

    const results = await Promise.all(
      picks.map(async (pick) => {
        const device = byId.get(String(pick.deviceId));
        if (!device) return { deviceId: pick.deviceId, ok: false, message: "ডিভাইস পাওয়া যায়নি বা Disabled" };

        const existing = (employee.deviceMappings || []).find((m) => String(m.deviceId) === device.deviceId);
        const fallback = /^\d{1,9}$/.test(employee.employeeId) ? employee.employeeId : "";
        const pin = String(pick.deviceUserId || existing?.deviceUserId || fallback).trim();

        const base = { deviceId: device._id, deviceCode: device.deviceId, deviceName: device.name, pin };
        if (!validPin(pin)) {
          return { ...base, ok: false, message: "Device User ID (PIN) দিন — সর্বোচ্চ ৯ অক্ষর, শুধু ইংরেজি অক্ষর/সংখ্যা" };
        }

        // একই ডিভাইসে একই PIN অন্য কর্মীর হলে আটকানো
        const clash = await Employee.findOne({
          company: req.companyId,
          isDeleted: false,
          _id: { $ne: employee._id },
          deviceMappings: { $elemMatch: { deviceId: device.deviceId, deviceUserId: pin } },
        })
          .select("employeeId name")
          .lean();
        if (clash) {
          return { ...base, ok: false, message: `এই PIN (${pin}) এই ডিভাইসে ${clash.name} (${clash.employeeId}) এর জন্য ব্যবহৃত` };
        }

        const r = await pushUserToDevice(device, employee, pin);
        return { ...base, ...r };
      }),
    );

    // সফল (বা কিউতে থাকা) ডিভাইসের mapping সংরক্ষণ
    for (const r of results) {
      if (!r.ok) continue;
      employee.deviceMappings = (employee.deviceMappings || []).filter((m) => String(m.deviceId) !== r.deviceCode);
      employee.deviceMappings.push({ deviceId: r.deviceCode, deviceUserId: r.pin });
    }
    if (results.some((r) => r.ok)) await employee.save();

    await writeAudit(req, {
      action: "MACHINE_USER_PUSH",
      module: "DEVICE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId, results: results.map((r) => ({ device: r.deviceCode, ok: r.ok, action: r.action })) },
    });

    res.json({ success: true, results, devices: await machineState(req, employee) });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees/:id/machine/remove
// body: { devices: [<Device _id>, ...] }
exports.removeFromMachine = async (req, res, next) => {
  try {
    const employee = await findEmployee(req);
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });

    const ids = Array.isArray(req.body?.devices) ? req.body.devices : [];
    if (!ids.length) return res.status(400).json({ success: false, message: "কমপক্ষে একটি ডিভাইস বাছুন" });

    const devices = await Device.find({ company: req.companyId, _id: { $in: ids } }).lean();

    const results = await Promise.all(
      devices.map(async (device) => {
        const m = (employee.deviceMappings || []).find((x) => String(x.deviceId) === device.deviceId);
        const base = { deviceId: device._id, deviceCode: device.deviceId, deviceName: device.name, pin: m?.deviceUserId || "" };
        if (!m) return { ...base, ok: true, action: "not_mapped", message: "এই ডিভাইসে এই কর্মীর mapping নেই" };
        const r = await removeUserFromDevice(device, employee, m.deviceUserId);
        return { ...base, ...r };
      }),
    );

    // মেশিন থেকে মুছে গেলে (বা কিউতে গেলে) mapping সরানো হয়; ব্যর্থ হলে mapping থাকে যাতে আবার চেষ্টা করা যায়
    const done = new Set(results.filter((r) => r.ok).map((r) => r.deviceCode));
    if (done.size) {
      employee.deviceMappings = (employee.deviceMappings || []).filter((m) => !done.has(String(m.deviceId)));
      await employee.save();
    }

    await writeAudit(req, {
      action: "MACHINE_USER_REMOVE",
      module: "DEVICE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId, results: results.map((r) => ({ device: r.deviceCode, ok: r.ok, action: r.action })) },
    });

    res.json({ success: true, results, devices: await machineState(req, employee) });
  } catch (error) {
    next(error);
  }
};
