const mongoose = require("mongoose");

// ADMS (push) ডিভাইসের জন্য অপেক্ষমাণ কমান্ড (user add/update/delete)।
// ডিভাইস /iclock/getrequest এ এসে এগুলো নিয়ে যায় এবং /iclock/devicecmd এ ফলাফল জানায়।
const deviceCommandSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    deviceId: { type: String, required: true },
    serialNumber: { type: String, required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null },
    kind: { type: String, enum: ["USER_UPSERT", "USER_DELETE"], required: true },
    pin: { type: String, required: true },
    content: { type: String, required: true },
    status: { type: String, enum: ["PENDING", "SENT", "DONE", "FAILED"], default: "PENDING" },
    returnCode: { type: String, default: "" },
    sentAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

deviceCommandSchema.index({ serialNumber: 1, status: 1, createdAt: 1 });

module.exports = mongoose.model("DeviceCommand", deviceCommandSchema);
