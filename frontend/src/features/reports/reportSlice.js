import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (e) => e.response?.data?.message || e.message || "কিছু একটা ভুল হয়েছে";
const thunk = (name, fn) =>
  createAsyncThunk(`reports/${name}`, async (arg, { rejectWithValue }) => {
    try {
      return await fn(arg);
    } catch (e) {
      return rejectWithValue(errMsg(e));
    }
  });

// JobCard (রেজাল্ট পেজের লোকাল ফর্ম/প্রিন্ট স্টেটের সাথে জড়িত, তাই data ফেরত দেয়)
export const fetchJobCard = thunk("fetchJobCard", async (params) => (await api.get("/daily-attendance/job-card", { params })).data);
export const fetchSectionJobCards = thunk("fetchSectionJobCards", async (params) => (await api.get("/daily-attendance/section-job-cards", { params })).data);
// Section ড্রপডাউনের তালিকা
export const fetchEmployeeSections = thunk("fetchEmployeeSections", async () => (await api.get("/employees", { params: { limit: 1 } })).data.sections || []);
// Attendance পেজের Device / Section / Department ফিল্টার
export const fetchAttendanceFilterOptions = thunk("fetchAttendanceFilterOptions", async () => {
  const { data } = await api.get("/attendance/filter-options");
  return { devices: data.devices || [], sections: data.sections || [], departments: data.departments || [] };
});
// Dashboard: আজকের অ্যাটেনডেন্স সারাংশ + Pending ছুটি
export const fetchDashboardAttendance = thunk("fetchDashboardAttendance", async (date) => {
  const [att, leave] = await Promise.all([
    api.get("/daily-attendance", { params: { date, limit: 1 } }),
    api.get("/leaves", { params: { status: "PENDING", limit: 1 } }),
  ]);
  return { summary: att.data.summary || null, pendingLeaves: leave.data.summary?.pending || 0 };
});
// Reports পেজ
export const fetchDepartmentSheet = thunk("fetchDepartmentSheet", async (params) => (await api.get("/daily-attendance/department-sheet", { params })).data);
export const fetchOtLateReport = thunk("fetchOtLateReport", async (params) => (await api.get("/daily-attendance/ot-late-report", { params })).data);
export const fetchSectionReport = thunk("fetchSectionReport", async (date) => (await api.get("/daily-attendance/section-report", { params: { date } })).data);
// Excel ডাউনলোড — ব্লব Redux-এ রাখা যায় না, তাই ডাউনলোডটা thunk-এর ভেতরেই হয়
export const exportSectionReport = thunk("exportSectionReport", async (date) => {
  const res = await api.get("/daily-attendance/section-report/export", { params: { date }, responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `section-report-${date}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
});

const reportSlice = createSlice({
  name: "reports",
  initialState: {
    sections: [],
    attendanceFilterOptions: { devices: [], sections: [], departments: [] },
    deptSheet: null,
    deptLoading: false,
    otLate: null,
    otLateLoading: false,
    sectionReport: null,
    sectionLoading: false,
    dashboard: { summary: null, pendingLeaves: 0, loading: true, failed: false, updatedAt: null },
    exporting: false,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchEmployeeSections.fulfilled, (s, a) => {
        s.sections = a.payload;
      })
      .addCase(fetchEmployeeSections.rejected, (s) => {
        s.sections = [];
      })
      .addCase(fetchAttendanceFilterOptions.fulfilled, (s, a) => {
        s.attendanceFilterOptions = a.payload;
      })
      .addCase(fetchDashboardAttendance.fulfilled, (s, a) => {
        s.dashboard = { summary: a.payload.summary, pendingLeaves: a.payload.pendingLeaves, loading: false, failed: false, updatedAt: Date.now() };
      })
      .addCase(fetchDashboardAttendance.rejected, (s) => {
        s.dashboard = { ...s.dashboard, summary: null, loading: false, failed: true };
      })
      .addCase(fetchDepartmentSheet.pending, (s) => {
        s.deptLoading = true;
      })
      .addCase(fetchDepartmentSheet.fulfilled, (s, a) => {
        s.deptSheet = a.payload;
        s.deptLoading = false;
      })
      .addCase(fetchDepartmentSheet.rejected, (s) => {
        s.deptSheet = null;
        s.deptLoading = false;
      })
      .addCase(fetchOtLateReport.pending, (s) => {
        s.otLateLoading = true;
      })
      .addCase(fetchOtLateReport.fulfilled, (s, a) => {
        s.otLate = a.payload;
        s.otLateLoading = false;
      })
      .addCase(fetchOtLateReport.rejected, (s) => {
        s.otLate = null;
        s.otLateLoading = false;
      })
      .addCase(fetchSectionReport.pending, (s) => {
        s.sectionLoading = true;
      })
      .addCase(fetchSectionReport.fulfilled, (s, a) => {
        s.sectionReport = a.payload;
        s.sectionLoading = false;
      })
      .addCase(fetchSectionReport.rejected, (s) => {
        s.sectionReport = null;
        s.sectionLoading = false;
      })
      .addCase(exportSectionReport.pending, (s) => {
        s.exporting = true;
      })
      .addCase(exportSectionReport.fulfilled, (s) => {
        s.exporting = false;
      })
      .addCase(exportSectionReport.rejected, (s) => {
        s.exporting = false;
      });
  },
});

export default reportSlice.reducer;
