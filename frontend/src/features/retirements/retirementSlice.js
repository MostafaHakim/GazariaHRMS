import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || error.message || fallback;

export const fetchRetirements = createAsyncThunk(
  "retirements/fetchRetirements",
  async (params, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/retirements", { params });
      return data.employees || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "লোড করা যায়নি"));
    }
  },
);

// Employees পেজ থেকে ?employee=<id> দিয়ে এলে একজন কর্মী আনা
export const fetchRetirementEmployee = createAsyncThunk(
  "retirements/fetchRetirementEmployee",
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`/employees/${id}`);
      return data.employee;
    } catch (error) {
      return rejectWithValue(errMsg(error, "কর্মী পাওয়া যায়নি"));
    }
  },
);

export const searchRetirementEmployees = createAsyncThunk(
  "retirements/searchRetirementEmployees",
  async (search, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/employees", {
        params: { search, status: "Active", limit: 8 },
      });
      return (data.employees || []).filter((e) => e.retirement?.status !== "SCHEDULED");
    } catch (error) {
      return rejectWithValue(errMsg(error, "কর্মী খোঁজা যায়নি"));
    }
  },
);

// id থাকলে আপডেট, না থাকলে নতুন। রিটার্ন: { message, employee }
export const saveRetirement = createAsyncThunk(
  "retirements/saveRetirement",
  async ({ id, data: body }, { rejectWithValue }) => {
    try {
      const { data } = id
        ? await api.put(`/retirements/${id}`, body)
        : await api.post("/retirements", body);
      return data;
    } catch (error) {
      return rejectWithValue(errMsg(error, "সংরক্ষণ করা যায়নি"));
    }
  },
);

export const cancelRetirement = createAsyncThunk(
  "retirements/cancelRetirement",
  async (employeeId, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/retirements/${employeeId}/cancel`);
      return data.message;
    } catch (error) {
      return rejectWithValue(errMsg(error, "বাতিল করা যায়নি"));
    }
  },
);

const retirementSlice = createSlice({
  name: "retirements",
  initialState: {
    items: [],
    employeeResults: [],
    searchRequestId: null,
    loading: false,
    saving: false,
  },
  reducers: {
    clearRetirementEmployeeResults: (state) => {
      state.employeeResults = [];
      state.searchRequestId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRetirements.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchRetirements.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
      })
      .addCase(fetchRetirements.rejected, (state) => {
        state.loading = false;
      })
      .addCase(searchRetirementEmployees.pending, (state, action) => {
        state.searchRequestId = action.meta.requestId;
      })
      // পুরনো (দেরিতে আসা) সার্চ রেসপন্স উপেক্ষা
      .addCase(searchRetirementEmployees.fulfilled, (state, action) => {
        if (state.searchRequestId === action.meta.requestId) state.employeeResults = action.payload;
      })
      .addCase(searchRetirementEmployees.rejected, (state, action) => {
        if (state.searchRequestId === action.meta.requestId) state.employeeResults = [];
      })
      .addCase(saveRetirement.pending, (state) => {
        state.saving = true;
      })
      .addCase(saveRetirement.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(saveRetirement.rejected, (state) => {
        state.saving = false;
      });
  },
});

export const { clearRetirementEmployeeResults } = retirementSlice.actions;
export default retirementSlice.reducer;
