const express = require("express");
const { authorize } = require("../middleware/authMiddleware");
const c = require("../controllers/workingDayController");

const router = express.Router();
const canManage = authorize("ADMIN", "HR");

router.get("/", c.listWorkingDays);
router.post("/", canManage, c.createWorkingDay);
router.put("/:id", canManage, c.updateWorkingDay);
router.delete("/:id", canManage, c.deleteWorkingDay);

module.exports = router;
