const Employee = require("../models/Employee");
const DailyAttendance = require("../models/DailyAttendance");
const { writeAudit } = require("../services/auditService");
const { applyDueRetirements, toUtcDay } = require("../services/retirementService");

const TYPES = ["Retirement", "Resignation", "Termination", "Other"];

const fail = (res, status, message) => res.status(status).json({ success: false, message });

const populateEmp = (q) =>
  q.populate("department", "name code").populate("designation", "name");

// GET /api/retirements?status=SCHEDULED|COMPLETED|ALL&search=
exports.listRetirements = async (req, res, next) => {
  try {
    await applyDueRetirements(req.companyId);

    const status = String(req.query.status || "ALL").toUpperCase();
    const filter = {
      company: req.companyId,
      isDeleted: { $ne: true },
      "retirement.status": ["SCHEDULED", "COMPLETED"].includes(status)
        ? status
        : { $in: ["SCHEDULED", "COMPLETED"] },
    };
    if (req.query.search) {
      const search = String(req.query.search).trim();
      filter.$or = [
        { employeeId: { $regex: search, $options: "i" } },
        { name: { $regex: search, $options: "i" } },
        { section: { $regex: search, $options: "i" } },
      ];
    }

    const employees = await populateEmp(Employee.find(filter))
      .sort({ "retirement.effectiveDate": -1 })
      .lean();

    res.json({ success: true, employees });
  } catch (error) {
    next(error);
  }
};

// POST /api/retirements  { employee, applicationDate, effectiveDate, type, reason, note }
exports.createRetirement = async (req, res, next) => {
  try {
    const { employee: employeeId, applicationDate, effectiveDate, type, reason, note } = req.body;

    const applied = toUtcDay(applicationDate);
    const effective = toUtcDay(effectiveDate);
    if (!applied) return fail(res, 400, "আবেদনের তারিখ দিন");
    if (!effective) return fail(res, 400, "ইফেক্টিভ তারিখ (শেষ কর্মদিবস) দিন");
    if (type && !TYPES.includes(type)) return fail(res, 400, "ধরন সঠিক নয়");

    const employee = await Employee.findOne({
      _id: employeeId,
      company: req.companyId,
      isDeleted: { $ne: true },
    });
    if (!employee) return fail(res, 404, "কর্মী পাওয়া যায়নি");
    if (employee.employmentStatus === "Retired")
      return fail(res, 409, "এই কর্মী ইতিমধ্যে Retired");
    if (employee.retirement?.status === "SCHEDULED")
      return fail(res, 409, "এই কর্মীর রিটায়ারমেন্ট আগে থেকেই নির্ধারিত আছে — সেটি Edit করুন");
    if (effective < new Date(employee.joiningDate))
      return fail(res, 400, "ইফেক্টিভ তারিখ যোগদানের তারিখের আগে হতে পারে না");

    employee.retirement = {
      status: "SCHEDULED",
      type: type || "Retirement",
      applicationDate: applied,
      effectiveDate: effective,
      reason: String(reason || "").trim(),
      note: String(note || "").trim(),
      recordedBy: req.user?._id || null,
      recordedByName: req.user?.name || "",
      completedAt: null,
    };
    await employee.save();

    // ইফেক্টিভ তারিখ আগেই পার হয়ে থাকলে (পুরনো ঘটনা এন্ট্রি) এখনই কার্যকর
    await applyDueRetirements(req.companyId);

    await writeAudit(req, {
      action: "RETIREMENT_CREATE",
      module: "EMPLOYEE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId, applicationDate, effectiveDate, type: type || "Retirement" },
    });

    const fresh = await populateEmp(Employee.findById(employee._id)).lean();
    res.status(201).json({
      success: true,
      message:
        fresh.employmentStatus === "Retired"
          ? "রিটায়ারমেন্ট কার্যকর হয়েছে, কর্মী disabled"
          : "রিটায়ারমেন্ট নির্ধারিত হয়েছে — ইফেক্টিভ তারিখের পর কর্মী disabled হবে",
      employee: fresh,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/retirements/:id — শুধু SCHEDULED থাকা অবস্থায় তারিখ/কারণ বদল
exports.updateRetirement = async (req, res, next) => {
  try {
    const employee = await Employee.findOne({
      _id: req.params.id,
      company: req.companyId,
      isDeleted: { $ne: true },
    });
    if (!employee || employee.retirement?.status !== "SCHEDULED")
      return fail(res, 404, "নির্ধারিত (Scheduled) রিটায়ারমেন্ট পাওয়া যায়নি");

    const { applicationDate, effectiveDate, type, reason, note } = req.body;
    if (applicationDate !== undefined) {
      const d = toUtcDay(applicationDate);
      if (!d) return fail(res, 400, "আবেদনের তারিখ সঠিক নয়");
      employee.retirement.applicationDate = d;
    }
    if (effectiveDate !== undefined) {
      const d = toUtcDay(effectiveDate);
      if (!d) return fail(res, 400, "ইফেক্টিভ তারিখ সঠিক নয়");
      if (d < new Date(employee.joiningDate))
        return fail(res, 400, "ইফেক্টিভ তারিখ যোগদানের তারিখের আগে হতে পারে না");
      employee.retirement.effectiveDate = d;
    }
    if (type !== undefined) {
      if (!TYPES.includes(type)) return fail(res, 400, "ধরন সঠিক নয়");
      employee.retirement.type = type;
    }
    if (reason !== undefined) employee.retirement.reason = String(reason).trim();
    if (note !== undefined) employee.retirement.note = String(note).trim();
    await employee.save();

    await applyDueRetirements(req.companyId);
    await writeAudit(req, {
      action: "RETIREMENT_UPDATE",
      module: "EMPLOYEE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId, effectiveDate },
    });

    const fresh = await populateEmp(Employee.findById(employee._id)).lean();
    res.json({ success: true, message: "রিটায়ারমেন্ট আপডেট হয়েছে", employee: fresh });
  } catch (error) {
    next(error);
  }
};

// POST /api/retirements/:id/cancel
//  SCHEDULED  -> বাতিল (কর্মী Active-ই থাকে)
//  COMPLETED  -> Reinstate (কর্মী আবার Active; ইফেক্টিভ তারিখের পরের দিনগুলোর জন্য Daily Attendance আবার Calculate করুন)
exports.cancelRetirement = async (req, res, next) => {
  try {
    const employee = await Employee.findOne({
      _id: req.params.id,
      company: req.companyId,
      isDeleted: { $ne: true },
    });
    const current = employee?.retirement?.status;
    if (!employee || !["SCHEDULED", "COMPLETED"].includes(current))
      return fail(res, 404, "রিটায়ারমেন্ট রেকর্ড পাওয়া যায়নি");

    const wasCompleted = current === "COMPLETED";
    employee.retirement.status = "CANCELLED";
    if (wasCompleted) employee.employmentStatus = "Active";
    await employee.save();

    await writeAudit(req, {
      action: wasCompleted ? "RETIREMENT_REINSTATE" : "RETIREMENT_CANCEL",
      module: "EMPLOYEE",
      targetId: employee._id,
      details: { employeeId: employee.employeeId },
    });

    res.json({
      success: true,
      message: wasCompleted
        ? "কর্মী আবার Active করা হয়েছে। প্রয়োজনে Daily Attendance আবার Calculate করুন।"
        : "রিটায়ারমেন্ট বাতিল হয়েছে",
    });
  } catch (error) {
    next(error);
  }
};
