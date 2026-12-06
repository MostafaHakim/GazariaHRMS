const express = require("express");
const { requireCompany } = require("../middleware/companyContext");
const { authorize } = require("../middleware/authMiddleware");

const router = express.Router();

// All employee CRUD/import endpoints require an authenticated, authorized company context.
router.use(requireCompany);

const {
  getEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  bulkCreateEmployees,
} = require("../controllers/employeeController");

const {
  validateRequest,
  employeeRules,
  employeeIdRule,
} = require("../validators/employeeValidator");

const profile = require("../controllers/employeeProfileController");
const canManage = authorize("ADMIN", "HR");

router.get("/", getEmployees);

router.post("/bulk", bulkCreateEmployees);

router.get("/:id/profile", employeeIdRule, validateRequest, profile.getProfile);
router.post("/:id/increments", canManage, employeeIdRule, validateRequest, profile.addIncrement);
router.get("/:id/machine", employeeIdRule, validateRequest, profile.getMachine);
router.post("/:id/machine/push", canManage, employeeIdRule, validateRequest, profile.pushToMachine);
router.post("/:id/machine/remove", canManage, employeeIdRule, validateRequest, profile.removeFromMachine);

router.get("/:id", employeeIdRule, validateRequest, getEmployeeById);

router.post("/", employeeRules, validateRequest, createEmployee);

router.put(
  "/:id",
  [...employeeIdRule, ...employeeRules],
  validateRequest,
  updateEmployee,
);

router.delete("/:id", employeeIdRule, validateRequest, deleteEmployee);

module.exports = router;
