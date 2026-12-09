const WorkingDay = require("../models/WorkingDay");
const Holiday = require("../models/Holiday");
const Shift = require("../models/Shift");
const Department = require("../models/Department");
const { calculateDailyAttendance } = require("../services/attendanceCalculationService");
const { bdTodayString } = require("../services/retirementService");

const parseDay = (value) => {
  const s = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};
const ds = (d) => d.toISOString().slice(0, 10);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

const populate = (q) =>
  q.populate("shifts", "name code").populate("departments", "name").populate("linkedHoliday", "name date");

// পুরনো (আজ বা তার আগের) তারিখ হলে হাজিরা আবার হিসাব — সম্ভব না হলে চুপচাপ বাদ
const recalcIfPast = async (companyId, dates) => {
  const today = bdTodayString();
  const done = [];
  for (const d of dates.filter(Boolean)) {
    if (ds(d) > today) continue;
    try {
      await calculateDailyAttendance(ds(d), { companyId });
      done.push(ds(d));
    } catch (e) {
      /* Roster না থাকলে ইত্যাদি — ইউজার Daily Attendance থেকে নিজে Calculate করবে */
    }
  }
  return done;
};

const checkRefs = async (req, shifts, departments) => {
  if (shifts.length) {
    const n = await Shift.countDocuments({ _id: { $in: shifts }, company: req.companyId });
    if (n !== new Set(shifts.map(String)).size) return "অন্য কোম্পানির Shift ব্যবহার করা যাবে না";
  }
  if (departments.length) {
    const n = await Department.countDocuments({ _id: { $in: departments }, company: req.companyId });
    if (n !== new Set(departments.map(String)).size) return "অন্য কোম্পানির Department ব্যবহার করা যাবে না";
  }
  return null;
};

exports.listWorkingDays = async (req, res, next) => {
  try {
    const filter = { company: req.companyId };
    if (req.query.year) {
      const y = Number(req.query.year);
      filter.date = { $gte: new Date(Date.UTC(y, 0, 1)), $lt: new Date(Date.UTC(y + 1, 0, 1)) };
    }
    const workingDays = await populate(WorkingDay.find(filter)).sort({ date: 1 }).lean();
    res.json({ success: true, workingDays });
  } catch (e) {
    next(e);
  }
};

// body: { date, name, shifts[], departments[], remarks, offDate?, offName? }
exports.createWorkingDay = async (req, res, next) => {
  try {
    const date = parseDay(req.body.date);
    if (!date) return fail(res, 400, "তারিখ দিন (YYYY-MM-DD)");
    if (date.getUTCDay() !== 5) return fail(res, 400, "এটি শুধু শুক্রবারের জন্য প্রযোজ্য");

    const shifts = Array.isArray(req.body.shifts) ? req.body.shifts : [];
    const departments = Array.isArray(req.body.departments) ? req.body.departments : [];
    const refErr = await checkRefs(req, shifts, departments);
    if (refErr) return fail(res, 400, refErr);

    if (await WorkingDay.findOne({ company: req.companyId, date }))
      return fail(res, 409, "এই তারিখ আগে থেকেই কর্মদিবস ঘোষণা করা আছে — সেটি Edit করুন");

    // বদলে ছুটির দিন (ঐচ্ছিক) — Holiday হিসেবে তৈরি
    let linkedHoliday = null;
    let offDate = null;
    if (req.body.offDate) {
      offDate = parseDay(req.body.offDate);
      if (!offDate) return fail(res, 400, "বদলি ছুটির তারিখ সঠিক নয়");
      linkedHoliday = await Holiday.findOne({ company: req.companyId, date: offDate, isActive: true });
      if (!linkedHoliday) {
        linkedHoliday = await Holiday.create({
          company: req.companyId,
          date: offDate,
          name: String(req.body.offName || "").trim() || `Adjusted holiday (for ${ds(date)})`,
          type: "GLOBAL",
          otIfWorked: true,
          remarks: `Friday ${ds(date)} কর্মদিবস করার বদলে`,
        });
      }
    }

    const wd = await WorkingDay.create({
      company: req.companyId,
      date,
      name: String(req.body.name || "").trim() || "Friday working day",
      shifts,
      departments,
      linkedHoliday: linkedHoliday?._id || null,
      remarks: String(req.body.remarks || "").trim(),
    });

    const recalculated = await recalcIfPast(req.companyId, [date, offDate]);
    res.status(201).json({
      success: true,
      message: "শুক্রবার কর্মদিবস ঘোষণা হয়েছে",
      recalculated,
      workingDay: await populate(WorkingDay.findById(wd._id)).lean(),
    });
  } catch (e) {
    next(e);
  }
};

exports.updateWorkingDay = async (req, res, next) => {
  try {
    const wd = await WorkingDay.findOne({ _id: req.params.id, company: req.companyId });
    if (!wd) return fail(res, 404, "পাওয়া যায়নি");

    const shifts = Array.isArray(req.body.shifts) ? req.body.shifts : wd.shifts;
    const departments = Array.isArray(req.body.departments) ? req.body.departments : wd.departments;
    const refErr = await checkRefs(req, shifts, departments);
    if (refErr) return fail(res, 400, refErr);

    wd.shifts = shifts;
    wd.departments = departments;
    if (req.body.name !== undefined) wd.name = String(req.body.name).trim() || wd.name;
    if (req.body.remarks !== undefined) wd.remarks = String(req.body.remarks).trim();
    if (req.body.isActive !== undefined) wd.isActive = !!req.body.isActive;
    await wd.save();

    const recalculated = await recalcIfPast(req.companyId, [wd.date]);
    res.json({
      success: true,
      message: "আপডেট হয়েছে",
      recalculated,
      workingDay: await populate(WorkingDay.findById(wd._id)).lean(),
    });
  } catch (e) {
    next(e);
  }
};

// মুছলে শুক্রবার আবার সাপ্তাহিক ছুটি; বদলি Holiday আলাদা — Holidays পেজ থেকে মুছতে হবে
exports.deleteWorkingDay = async (req, res, next) => {
  try {
    const wd = await WorkingDay.findOneAndDelete({ _id: req.params.id, company: req.companyId });
    if (!wd) return fail(res, 404, "পাওয়া যায়নি");
    const recalculated = await recalcIfPast(req.companyId, [wd.date]);
    res.json({ success: true, message: "মুছে ফেলা হয়েছে", recalculated });
  } catch (e) {
    next(e);
  }
};
