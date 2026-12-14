const Employee = require("../models/Employee");
const { applyDueRetirements } = require("../services/retirementService");
const SalaryIncrement = require("../models/SalaryIncrement");
const escapeRegex = require("../utils/escapeRegex");

const validateOrgReferences = async (data, companyId) => {
  const Department = require("../models/Department");
  const Designation = require("../models/Designation");
  if (data.department) {
    const departmentExists = await Department.exists({
      _id: data.department,
      company: companyId,
      isActive: true,
    });
    if (!departmentExists)
      return "Selected department does not belong to the active company or is inactive";
  }
  if (data.designation) {
    const designation = await Designation.findOne({
      _id: data.designation,
      company: companyId,
      isActive: true,
    })
      .select("department")
      .lean();
    if (!designation)
      return "Selected designation does not belong to the active company or is inactive";
    if (
      data.department &&
      String(designation.department) !== String(data.department)
    )
      return "Selected designation does not belong to the selected department";
  }
  return null;
};

const allowedFields = [
  "employeeId",
  "name",
  "nameBangla",
  "fatherName",
  "motherName",
  "gender",
  "religion",
  "dateOfBirth",
  "phone",
  "email",
  "presentAddress",
  "permanentAddress",
  "department",
  "designation",
  "section",
  "joiningDate",
  "employmentType",
  "employmentStatus",
  "bloodGroup",
  "nidNumber",
  "grossSalary",
  "basicSalary",
  "paymentMethod",
  "paymentAccount",
  "deviceMappings",
  "photo",
  "remarks",
  "shift",
  "shiftPolicy",
  "rotationStartDate",
  "rotationStartShift",
];

const pickEmployeeFields = (body) => {
  const data = {};

  allowedFields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = body[field];
    }
  });

  return data;
};

// GET ALL EMPLOYEES
exports.getEmployees = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    // ইফেক্টিভ ডেট পার হওয়া রিটায়ারমেন্ট আগে কার্যকর করে নিই
    await applyDueRetirements(req.companyId);

    // Retired কর্মী এখানে দেখা যায় না — শুধু Retirement পেজে
    const filter = {
      company: req.companyId,
      isDeleted: false,
      employmentStatus: { $ne: "Retired" },
    };

    if (req.query.search && String(req.query.search).trim()) {
      const safe = escapeRegex(req.query.search);
      filter.$or = [
        // employeeId বড় হাতের অক্ষরে সংরক্ষিত + prefix-anchored => {company, employeeId} index ব্যবহার করতে পারে
        { employeeId: { $regex: `^${safe}`, $options: "i" } },
        { name: { $regex: safe, $options: "i" } },
        { phone: { $regex: safe } },
        { section: { $regex: safe, $options: "i" } },
      ];
    }

    if (req.query.department) {
      filter.department = req.query.department;
    }

    if (req.query.status && req.query.status !== "Retired") {
      filter.employmentStatus = req.query.status;
    }

    if (req.query.section === "__NONE__") {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ section: "" }, { section: null }] },
      ];
    } else if (req.query.section) {
      filter.section = req.query.section;
    }

    // Section ড্রপডাউনের তালিকা (Department বাছা থাকলে শুধু সেই Department-এর)
    const sectionScope = {
      company: req.companyId,
      isDeleted: false,
      employmentStatus: { $ne: "Retired" },
    };
    if (req.query.department) sectionScope.department = req.query.department;

    const [employees, total, activeCount, allCount, sectionList] =
      await Promise.all([
        Employee.find(filter)
          .populate("department", "name code")
          .populate("designation", "name")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),

        Employee.countDocuments(filter),

        // সব কর্মীর আসল কাউন্ট (পেজ/সার্চ নির্বিশেষে)
        Employee.countDocuments({
          company: req.companyId,
          isDeleted: false,
          employmentStatus: "Active",
        }),
        Employee.countDocuments({
          company: req.companyId,
          isDeleted: false,
          employmentStatus: { $ne: "Retired" },
        }),
        Employee.distinct("section", sectionScope),
      ]);

    res.status(200).json({
      success: true,
      employees,
      sections: sectionList
        .map((x) => String(x || "").trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
      stats: {
        total: allCount,
        active: activeCount,
        inactive: allCount - activeCount,
      },
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET SINGLE EMPLOYEE
exports.getEmployeeById = async (req, res, next) => {
  try {
    const employee = await Employee.findOne({
      _id: req.params.id,
      company: req.companyId,
      isDeleted: false,
    })
      .populate("department", "name code")
      .populate("designation", "name");

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    res.status(200).json({
      success: true,
      employee,
    });
  } catch (error) {
    next(error);
  }
};

// CREATE EMPLOYEE
exports.createEmployee = async (req, res, next) => {
  try {
    const employeeData = pickEmployeeFields(req.body);
    if (employeeData.employmentStatus === "Retired")
      return res.status(400).json({
        success: false,
        message: "Retired করতে Retirement পেজ ব্যবহার করুন",
      });
    const referenceError = await validateOrgReferences(
      employeeData,
      req.companyId,
    );
    if (referenceError)
      return res.status(400).json({ success: false, message: referenceError });
    if (employeeData.employeeId)
      employeeData.employeeId = String(employeeData.employeeId)
        .trim()
        .toUpperCase();

    const existingEmployee = await Employee.findOne({
      company: req.companyId,
      employeeId: employeeData.employeeId,
      isDeleted: { $ne: true },
    })
      .select("_id")
      .lean();

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists",
      });
    }

    // Company is always assigned by the authenticated server context, never by the client.
    const employee = await Employee.create({
      ...employeeData,
      company: req.companyId,
    });

    // Weekly roster auto-assignment is intentionally deferred until the roster
    // module is company-scoped; writing here would mix companies in the old global roster.

    res.status(201).json({
      success: true,
      message: "Employee created successfully",
      employee,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists in this company",
      });
    }
    next(error);
  }
};

// UPDATE EMPLOYEE
exports.updateEmployee = async (req, res, next) => {
  try {
    const employeeData = pickEmployeeFields(req.body);
    if (employeeData.employmentStatus === "Retired")
      return res.status(400).json({
        success: false,
        message: "Retired করতে Retirement পেজ ব্যবহার করুন",
      });
    // Retired কর্মীর স্ট্যাটাস এখান থেকে বদলানো যাবে না (Retirement পেজে Reinstate আছে)
    const current = await Employee.findOne({
      _id: req.params.id,
      company: req.companyId,
      isDeleted: false,
    })
      .select("employmentStatus")
      .lean();
    if (current?.employmentStatus === "Retired")
      return res.status(409).json({
        success: false,
        message:
          "Retired কর্মী এডিট করা যাবে না — আগে Retirement পেজ থেকে Reinstate করুন",
      });
    const referenceError = await validateOrgReferences(
      employeeData,
      req.companyId,
    );
    if (referenceError)
      return res.status(400).json({ success: false, message: referenceError });
    if (employeeData.employeeId) {
      employeeData.employeeId = String(employeeData.employeeId)
        .trim()
        .toUpperCase();
      const duplicate = await Employee.findOne({
        company: req.companyId,
        employeeId: employeeData.employeeId,
        _id: { $ne: req.params.id },
        isDeleted: false,
      })
        .select("_id")
        .lean();
      if (duplicate)
        return res.status(409).json({
          success: false,
          message: "Employee ID already exists in this company",
        });
    }

    const before = await Employee.findOne({
      _id: req.params.id,
      company: req.companyId,
      isDeleted: false,
    })
      .select("employeeId grossSalary basicSalary")
      .lean();

    const employee = await Employee.findOneAndUpdate(
      {
        _id: req.params.id,
        company: req.companyId,
        isDeleted: false,
      },
      { $set: employeeData },
      {
        new: true,
        runValidators: true,
      },
    )
      .populate("department", "name code")
      .populate("designation", "name");

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    // এডিট ফর্ম থেকে বেতন বদলালেও ইতিহাসে রাখি
    if (before) {
      const newGross = employee.grossSalary || 0;
      const newBasic = employee.basicSalary || 0;
      const pg = before.grossSalary || 0;
      const pb = before.basicSalary || 0;
      if (newGross !== pg || newBasic !== pb) {
        const useGross = newGross !== pg;
        const diff = useGross ? newGross - pg : newBasic - pb;
        const base = useGross ? pg : pb;
        try {
          await SalaryIncrement.create({
            company: req.companyId,
            employee: employee._id,
            employeeId: employee.employeeId,
            effectiveDate: new Date(),
            type: "ADJUSTMENT",
            previousGross: pg,
            newGross,
            previousBasic: pb,
            newBasic,
            incrementAmount: Math.round(diff * 100) / 100,
            incrementPercent:
              base > 0 ? Math.round((diff / base) * 10000) / 100 : 0,
            note: "Employee edit ফর্ম থেকে পরিবর্তন",
            source: "EMPLOYEE_EDIT",
            createdBy: req.user?._id || null,
            createdByName: req.user?.name || "",
          });
        } catch (historyError) {
          console.error("Salary history write failed:", historyError.message);
        }
      }
    }

    res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      employee,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists in this company",
      });
    }
    next(error);
  }
};

// DELETE বন্ধ — কর্মী চলে গেলে/যাবে হলে Retirement ব্যবহার করতে হবে
exports.deleteEmployee = async (req, res) => {
  res.status(405).json({
    success: false,
    message:
      "কর্মী ডিলিট করা যায় না। চলে যাওয়া/যাবে এমন কর্মীর জন্য Retirement পেজ ব্যবহার করুন।",
  });
};

// BULK CREATE EMPLOYEES
exports.bulkCreateEmployees = async (req, res, next) => {
  try {
    const { employees } = req.body;
    console.log(employees);
    if (!Array.isArray(employees) || employees.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Employees array is required and must not be empty",
      });
    }

    if (employees.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Maximum 500 employees can be imported at once",
      });
    }

    const results = {
      success: [],
      failed: [],
      total: employees.length,
    };

    // Collect all employeeIds for duplicate check
    const employeeIds = employees
      .map((e) => (e.employeeId || "").toString().trim().toUpperCase())
      .filter(Boolean);

    const existing = await Employee.find({
      company: req.companyId,
      employeeId: { $in: employeeIds },
      isDeleted: { $ne: true },
    })
      .select("employeeId")
      .lean();

    const existingSet = new Set(existing.map((e) => e.employeeId));

    for (let i = 0; i < employees.length; i++) {
      const row = employees[i];
      const rowNum = i + 1;

      try {
        const employeeData = pickEmployeeFields(row);

        // Normalize
        if (employeeData.employeeId) {
          employeeData.employeeId = employeeData.employeeId
            .toString()
            .trim()
            .toUpperCase();
        }

        // Required field checks
        if (!employeeData.employeeId) {
          results.failed.push({
            row: rowNum,
            employeeId: row.employeeId || "",
            name: row.name || "",
            reason: "Employee ID is required",
          });
          continue;
        }

        if (!employeeData.name || !employeeData.name.toString().trim()) {
          results.failed.push({
            row: rowNum,
            employeeId: employeeData.employeeId,
            name: row.name || "",
            reason: "Name is required",
          });
          continue;
        }

        if (!employeeData.joiningDate) {
          results.failed.push({
            row: rowNum,
            employeeId: employeeData.employeeId,
            name: employeeData.name,
            reason: "Joining date is required",
          });
          continue;
        }

        // Duplicate check (in DB + within current batch)
        if (existingSet.has(employeeData.employeeId)) {
          results.failed.push({
            row: rowNum,
            employeeId: employeeData.employeeId,
            name: employeeData.name,
            reason: "Employee ID already exists",
          });
          continue;
        }

        // Mark as used so later rows in same batch don't conflict
        existingSet.add(employeeData.employeeId);

        const referenceError = await validateOrgReferences(
          employeeData,
          req.companyId,
        );
        if (referenceError) {
          results.failed.push({
            row: rowNum,
            employeeId: employeeData.employeeId,
            name: employeeData.name,
            reason: referenceError,
          });
          continue;
        }

        // Defaults
        if (
          !employeeData.employmentStatus ||
          employeeData.employmentStatus === "Retired"
        ) {
          employeeData.employmentStatus = "Active";
        }
        if (!employeeData.employmentType) {
          employeeData.employmentType = "Probation";
        }
        if (!employeeData.gender) {
          employeeData.gender = "Male";
        }

        const employee = await Employee.create({
          ...employeeData,
          company: req.companyId,
        });

        // Weekly roster auto-assignment is deferred until that module is company-scoped.

        results.success.push({
          row: rowNum,
          employeeId: employee.employeeId,
          name: employee.name,
          _id: employee._id,
        });
      } catch (err) {
        results.failed.push({
          row: rowNum,
          employeeId: row.employeeId || "",
          name: row.name || "",
          reason: err.message || "Unknown error",
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `Bulk import completed. ${results.success.length} created, ${results.failed.length} failed.`,
      results,
    });
  } catch (error) {
    next(error);
  }
};
