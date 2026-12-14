const router = require("express").Router();
const c = require("../controllers/financeController");
const { authorize } = require("../middleware/authMiddleware");

// বেতন পরিশোধের রেকর্ড (শুধু দেখা) ও Audit Log
router.get("/payments", c.listPayments);
router.get("/audit", authorize("ADMIN"), c.listAudit);

module.exports = router;
