import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const msg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchLeaves = createAsyncThunk(
  "leaves/fetchLeaves",
  async (params, { rejectWithValue }) => {
    try {
      const res = await api.get("/leaves", { params });
      return {
        data: res.data.data || [],
        summary: res.data.summary || {},
        pagination: res.data.pagination || { page: 1, totalPages: 1 },
      };
    } catch (error) {
      return rejectWithValue(msg(error, "Leave list load failed"));
    }
  },
);

export const fetchLeaveSections = createAsyncThunk(
  "leaves/fetchLeaveSections",
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get("/employees", { params: { limit: 1 } });
      return res.data.sections || [];
    } catch (error) {
      return rejectWithValue(msg(error, "Section লোড করা যায়নি"));
    }
  },
);

export const searchLeaveEmployees = createAsyncThunk(
  "leaves/searchLeaveEmployees",
  async (search, { rejectWithValue }) => {
    try {
      const res = await api.get("/employees", {
        params: { search, status: "Active", limit: 8 },
      });
      return res.data.employees || [];
    } catch (error) {
      return rejectWithValue(msg(error, "কর্মী খোঁজা যায়নি"));
    }
  },
);

export const createLeave = createAsyncThunk(
  "leaves/createLeave",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await api.post("/leaves", payload);
      return res.data.message || "ছুটি সংরক্ষণ হয়েছে";
    } catch (error) {
      return rejectWithValue(msg(error, "ছুটি সংরক্ষণ করা যায়নি"));
    }
  },
);

export const updateLeaveStatus = createAsyncThunk(
  "leaves/updateLeaveStatus",
  async ({ id, status }, { rejectWithValue }) => {
    try {
      await api.patch(`/leaves/${id}/status`, { status });
      return { id, status };
    } catch (error) {
      return rejectWithValue(msg(error, "Status update failed"));
    }
  },
);

export const deleteLeave = createAsyncThunk(
  "leaves/deleteLeave",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/leaves/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(msg(error, "Delete failed"));
    }
  },
);

const leaveSlice = createSlice({
  name: "leaves",
  initialState: {
    items: [],
    summary: {},
    pagination: { page: 1, totalPages: 1 },
    sections: [],
    employeeResults: [],
    loading: false,
    saving: false,
  },
  reducers: {
    clearEmployeeResults: (state) => {
      state.employeeResults = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchLeaves.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchLeaves.fulfilled, (state, action) => {
        state.items = action.payload.data;
        state.summary = action.payload.summary;
        state.pagination = action.payload.pagination;
        state.loading = false;
      })
      .addCase(fetchLeaves.rejected, (state) => {
        state.loading = false;
      })
      .addCase(fetchLeaveSections.fulfilled, (state, action) => {
        state.sections = action.payload;
      })
      .addCase(searchLeaveEmployees.fulfilled, (state, action) => {
        state.employeeResults = action.payload;
      })
      .addCase(searchLeaveEmployees.rejected, (state) => {
        state.employeeResults = [];
      })
      .addCase(createLeave.pending, (state) => {
        state.saving = true;
      })
      .addCase(createLeave.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(createLeave.rejected, (state) => {
        state.saving = false;
      })
      .addCase(updateLeaveStatus.fulfilled, (state, action) => {
        const leave = state.items.find((l) => l._id === action.payload.id);
        if (leave) leave.status = action.payload.status;
      })
      .addCase(deleteLeave.fulfilled, (state, action) => {
        state.items = state.items.filter((l) => l._id !== action.payload);
      });
  },
});

export const { clearEmployeeResults } = leaveSlice.actions;
export default leaveSlice.reducer;
