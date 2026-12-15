require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { MkCustomer, MkBuyer, MkCategory, MkLookup, MkOrder } = require("../models/Marketing");

(async () => {
  try {
    await connectDB();
    await MkCustomer.createIndexes();
    await MkBuyer.createIndexes();
    await MkCategory.createIndexes();
    await MkLookup.createIndexes();
    await MkOrder.createIndexes();
    console.log("Marketing indexes prepared");
    await mongoose.disconnect();
  } catch (error) {
    console.error("Marketing index preparation failed:", error);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
})();
