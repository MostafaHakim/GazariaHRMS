const express = require("express");
const c = require("../controllers/marketingController");

// লগইন ছাড়া খোলা রুট — শুধু QR-এর গোপন টোকেন দিয়ে একটি চালান দেখা যায়
const router = express.Router();
router.get("/challan/:token", c.publicChallan);

module.exports = router;
