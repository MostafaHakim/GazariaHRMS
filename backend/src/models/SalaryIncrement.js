const mongoose = require("mongoose");

// কর্মীর বেতন পরিবর্তনের ইতিহাস (ইনক্রিমেন্ট / ডিক্রিমেন্ট / সংশোধন)
const salaryIncrementSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    employeeId: { type: String, default: "" },

    effectiveDate: { type: Date, required: true },
    type: { type: String, enum: ["INCREMENT", "DECREMENT", "ADJUSTMENT"], default: "INCREMENT" },

    previousGross: { type: Number, default: 0 },
    newGross: { type: Number, default: 0 },
    previousBasic: { type: Number, default: 0 },
    newBasic: { type: Number, default: 0 },

    // বেতনের যে ফিল্ড বদলেছে তার পার্থক্য (gross বদলালে gross, নইলে basic)
    incrementAmount: { type: Number, default: 0 },
    incrementPercent: { type: Number, default: 0 },

    note: { type: String, default: "", trim: true },
    source: { type: String, enum: ["MANUAL", "EMPLOYEE_EDIT"], default: "MANUAL" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true },
);

salaryIncrementSchema.index({ company: 1, employee: 1, effectiveDate: -1 });

module.exports = mongoose.model("SalaryIncrement", salaryIncrementSchema);
