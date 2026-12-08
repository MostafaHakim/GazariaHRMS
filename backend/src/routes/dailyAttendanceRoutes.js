const express = require("express");
const router = express.Router();
const { requireCompany } = require("../middleware/companyContext");
router.use(requireCompany);

const {
  runDailyCalculation,
  getDailyAttendance,
  getMonthlyAttendance,
  manualUpdateAttendance,
  getEmployeeJobCard,
  getSectionJobCards,
  getDepartmentDailySheet,
  getOtLateReport,
  getSectionReport,
  exportSectionReport,
} = require("../controllers/dailyAttendanceController");

router.get("/monthly", getMonthlyAttendance);
router.get("/job-card", getEmployeeJobCard);
router.get("/section-job-cards", getSectionJobCards);
router.get("/department-sheet", getDepartmentDailySheet);
router.get("/ot-late-report", getOtLateReport);
router.get("/section-report", getSectionReport);
router.get("/section-report/export", exportSectionReport);
router.post("/calculate", runDailyCalculation);
router.put("/:id/manual", manualUpdateAttendance);
router.get("/", getDailyAttendance);

module.exports = router;
