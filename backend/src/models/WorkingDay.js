const mongoose = require("mongoose");

// শুক্রবার (সাপ্তাহিক ছুটি) কে সাধারণ কর্মদিবস ঘোষণা — অন্য দিনের ছুটির বদলে।
// ঐ তারিখে (নির্বাচিত শিফট/বিভাগের জন্য) শুক্রবার WEEKLY_OFF/OT ধরা হয় না;
// সাধারণ দিনের মতো Present / Late / Absent হিসাব হয়।
const workingDaySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    date: { type: Date, required: true },
    name: { type: String, trim: true, default: "Friday working day" },

    // খালি = সব শিফট
    shifts: [{ type: mongoose.Schema.Types.ObjectId, ref: "Shift" }],
    // খালি = সব বিভাগ
    departments: [{ type: mongoose.Schema.Types.ObjectId, ref: "Department" }],

    // এর বদলে যে দিন ছুটি দেওয়া হলো (Holiday হিসেবে তৈরি)
    linkedHoliday: { type: mongoose.Schema.Types.ObjectId, ref: "Holiday", default: null },

    remarks: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

workingDaySchema.index({ company: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("WorkingDay", workingDaySchema);
