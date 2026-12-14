require("dotenv").config();
const mongoose = require("mongoose");
const Employee = require("../src/models/Employee");

// ব্যবহার:
//   node scripts/fixDeletedEmployeeId.js                -> index ঠিক করে + আটকে থাকা (deleted) কর্মীদের তালিকা দেখায়
//   node scripts/fixDeletedEmployeeId.js --release EMP001 [--company <companyId>]
//        -> ওই আইডির deleted রেকর্ডটির আইডি বদলে "EMP001__DELETED__<time>" করে দেয় (ডেটা মুছে না), device mapping সরায়
(async () => {
  try {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in backend/.env");
    await mongoose.connect(process.env.MONGODB_URI);
    const col = Employee.collection;

    // 1) পুরনো full-unique index বাদ দিয়ে partial-unique index বসানো
    const indexes = await col.indexes();
    const old = indexes.find((i) => i.name === "company_employeeId_unique");
    if (old && !old.partialFilterExpression) {
      console.log("Dropping old company_employeeId_unique ...");
      await col.dropIndex("company_employeeId_unique");
    }
    await col.createIndex(
      { company: 1, employeeId: 1 },
      { unique: true, name: "company_employeeId_unique", partialFilterExpression: { isDeleted: false } },
    );
    await col.createIndex({ company: 1, isDeleted: 1, employmentStatus: 1, createdAt: -1 });
    console.log("Partial unique index ready (deleted employees no longer block IDs).");

    // 2) আটকে থাকা deleted কর্মী
    const args = process.argv.slice(2);
    const ri = args.indexOf("--release");
    const ci = args.indexOf("--company");
    const filter = { isDeleted: true };
    if (ci >= 0) filter.company = new mongoose.Types.ObjectId(args[ci + 1]);

    if (ri < 0) {
      const list = await Employee.find(filter).select("company employeeId name updatedAt").lean();
      console.log(`Soft-deleted employees: ${list.length}`);
      list.forEach((e) => console.log(`- ${e.employeeId} | ${e.name} | company=${e.company} | _id=${e._id}`));
    } else {
      const id = String(args[ri + 1] || "").trim().toUpperCase();
      if (!id) throw new Error("--release এর পরে Employee ID দিন");
      const docs = await Employee.find({ ...filter, employeeId: id });
      if (!docs.length) console.log("এই আইডির কোনো deleted রেকর্ড পাওয়া যায়নি।");
      for (const d of docs) {
        const newId = `${d.employeeId}__DELETED__${Date.now()}`;
        await Employee.updateOne({ _id: d._id }, { $set: { employeeId: newId, deviceMappings: [] } });
        console.log(`Released: ${d.employeeId} -> ${newId} (_id=${d._id})`);
      }
    }
  } catch (e) {
    console.error("Failed:", e.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
