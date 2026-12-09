const express = require("express");
const { authorize } = require("../middleware/authMiddleware");
const c = require("../controllers/accountsController");

const router = express.Router();
router.get("/summary", authorize("ADMIN"), c.groupSummary);
module.exports = router;
