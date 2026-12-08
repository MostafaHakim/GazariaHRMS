const express = require("express");
const { authorize } = require("../middleware/authMiddleware");
const c = require("../controllers/retirementController");

const router = express.Router();
const canManage = authorize("ADMIN", "HR");

router.get("/", c.listRetirements);
router.post("/", canManage, c.createRetirement);
router.put("/:id", canManage, c.updateRetirement);
router.post("/:id/cancel", canManage, c.cancelRetirement);

module.exports = router;
