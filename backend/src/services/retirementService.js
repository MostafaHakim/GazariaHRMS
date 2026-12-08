const Employee = require("../models/Employee");
const DailyAttendance = require("../models/DailyAttendance");

// বাংলাদেশের আজকের তারিখ (YYYY-MM-DD)
const bdTodayString = () =>
  new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

// "YYYY-MM-DD" -> UTC মধ্যরাত (সিস্টেমের অন্য তারিখগুলোর মতো)
const toUtcDay = (value) => {
  const s = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * ইফেক্টিভ ডেট পার হয়ে যাওয়া SCHEDULED রিটায়ারমেন্ট কার্যকর করে:
 *  - কর্মী "Retired" (disabled) হয়
 *  - ইফেক্টিভ ডেটের পরের দিনের পাঞ্চহীন অ্যাটেন্ডেন্স রেকর্ড (ভুয়া Absent) মুছে যায়
 * ইফেক্টিভ ডেট = শেষ কর্মদিবস; তার পরের দিন থেকে কর্মী disabled।
 */
const applyDueRetirements = async (companyId = null) => {
  const today = toUtcDay(bdTodayString());
  const filter = {
    isDeleted: { $ne: true },
    "retirement.status": "SCHEDULED",
    "retirement.effectiveDate": { $lt: today },
  };
  if (companyId) filter.company = companyId;

  const due = await Employee.find(filter).select("_id company retirement").lean();
  let applied = 0;
  for (const emp of due) {
    await Employee.updateOne(
      { _id: emp._id },
      {
        $set: {
          employmentStatus: "Retired",
          "retirement.status": "COMPLETED",
          "retirement.completedAt": new Date(),
        },
      },
    );
    await DailyAttendance.deleteMany({
      company: emp.company,
      employee: emp._id,
      attendanceDate: { $gt: emp.retirement.effectiveDate },
      punchCount: 0,
      isManuallyEdited: { $ne: true },
    });
    applied++;
  }
  return applied;
};

module.exports = { applyDueRetirements, bdTodayString, toUtcDay };
