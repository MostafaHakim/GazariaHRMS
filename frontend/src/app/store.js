import { configureStore } from "@reduxjs/toolkit";

import employeeReducer from "../features/employees/employeeSlice";
import departmentReducer from "../features/departments/departmentSlice";
import designationReducer from "../features/designations/designationSlice";
import attendanceReducer from "../features/attendance/attendanceSlice";
import rosterReducer from "../features/roster/rosterSlice";
import dailyAttendanceReducer from "../features/dailyAttendance/dailyAttendanceSlice";
import monthlyAttendanceReducer from "../features/dailyAttendance/monthlyAttendanceSlice";
import authReducer from "../features/auth/authSlice";
import companyReducer from "../features/company/companySlice";
import payrollReducer from "../features/payroll/payrollSlice";
import shiftReducer from "../features/shifts/shiftSlice";
import leaveReducer from "../features/leaves/leaveSlice";
import advanceReducer from "../features/advances/advanceSlice";
import holidayReducer from "../features/holidays/holidaySlice";
import workingDayReducer from "../features/workingDays/workingDaySlice";
import retirementReducer from "../features/retirements/retirementSlice";
import deviceReducer from "../features/devices/deviceSlice";
import userReducer from "../features/users/userSlice";
import financeReducer from "../features/finance/financeSlice";
import accountsReducer from "../features/accounts/accountsSlice";
import groupReducer from "../features/group/groupSlice";
import employeeProfileReducer from "../features/employeeProfile/employeeProfileSlice";
import reportReducer from "../features/reports/reportSlice";
import rosterPlanReducer from "../features/rosterPlan/rosterPlanSlice";
import marketingReducer from "../features/marketing/marketingSlice";

export const store = configureStore({
  reducer: {
    employees: employeeReducer,
    departments: departmentReducer,
    designations: designationReducer,
    attendance: attendanceReducer,
    roster: rosterReducer,
    dailyAttendance: dailyAttendanceReducer,
    monthlyAttendance: monthlyAttendanceReducer,
    auth: authReducer,
    company: companyReducer,
    payroll: payrollReducer,
    shifts: shiftReducer,
    leaves: leaveReducer,
    advances: advanceReducer,
    holidays: holidayReducer,
    workingDays: workingDayReducer,
    retirements: retirementReducer,
    devices: deviceReducer,
    users: userReducer,
    finance: financeReducer,
    accounts: accountsReducer,
    group: groupReducer,
    employeeProfile: employeeProfileReducer,
    reports: reportReducer,
    rosterPlan: rosterPlanReducer,
    marketing: marketingReducer,
  },
});
