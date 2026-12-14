import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchAdvances = createAsyncThunk(
  "advances/fetchAdvances",
  async (params, { rejectWithValue }) => {
    try {
      const res = await api.get("/advances", { params });
      return {
        data: res.data.data || [],
        summary: res.data.summary || {},
        pagination: res.data.pagination || { page: 1, totalPages: 1 },
      };
    } catch (error) {
      return rejectWithValue(errMsg(error, "তালিকা লোড করা যায়নি"));
    }
  },
);

export const searchAdvanceEmployees = createAsyncThunk(
  "advances/searchAdvanceEmployees",
  async (search, { rejectWithValue }) => {
    try {
      const res = await api.get("/employees", {
        params: { search, status: "Active", limit: 8 },
      });
      return res.data.employees || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "কর্মী খোঁজা যায়নি"));
    }
  },
);

// id থাকলে আপডেট (PUT), না থাকলে নতুন এন্ট্রি (POST)। রিটার্ন: সার্ভারের message
export const saveAdvance = createAsyncThunk(
  "advances/saveAdvance",
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const res = id
        ? await api.put(`/advances/${id}`, payload)
        : await api.post("/advances", payload);
      return res.data?.message || "";
    } catch (error) {
      return rejectWithValue(errMsg(error, "অপারেশন ব্যর্থ হয়েছে"));
    }
  },
);

// action: approve | reject | close | cancel
export const runAdvanceAction = createAsyncThunk(
  "advances/runAdvanceAction",
  async ({ id, action, body }, { rejectWithValue }) => {
    try {
      const res = await api.patch(`/advances/${id}/${action}`, body);
      return res.data?.message || "";
    } catch (error) {
      return rejectWithValue(errMsg(error, "অপারেশন ব্যর্থ হয়েছে"));
    }
  },
);

export const deleteAdvance = createAsyncThunk(
  "advances/deleteAdvance",
  async (id, { rejectWithValue }) => {
    try {
      const res = await api.delete(`/advances/${id}`);
      return res.data?.message || "";
    } catch (error) {
      return rejectWithValue(errMsg(error, "অপারেশন ব্যর্থ হয়েছে"));
    }
  },
);

const pending = (state) => {
  state.saving = true;
};
const settled = (state) => {
  state.saving = false;
};

const advanceSlice = createSlice({
  name: "advances",
  initialState: {
    items: [],
    summary: {},
    pagination: { page: 1, totalPages: 1 },
    employeeResults: [],
    loading: false,
    saving: false,
  },
  reducers: {
    clearAdvanceEmployeeResults: (state) => {
      state.employeeResults = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAdvances.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchAdvances.fulfilled, (state, action) => {
        state.items = action.payload.data;
        state.summary = action.payload.summary;
        state.pagination = action.payload.pagination;
        state.loading = false;
      })
      .addCase(fetchAdvances.rejected, (state) => {
        state.loading = false;
      })
      .addCase(searchAdvanceEmployees.fulfilled, (state, action) => {
        state.employeeResults = action.payload;
      })
      .addCase(searchAdvanceEmployees.rejected, (state) => {
        state.employeeResults = [];
      });

    [saveAdvance, runAdvanceAction, deleteAdvance].forEach((thunk) => {
      builder
        .addCase(thunk.pending, pending)
        .addCase(thunk.fulfilled, settled)
        .addCase(thunk.rejected, settled);
    });
  },
});

export const { clearAdvanceEmployeeResults } = advanceSlice.actions;
export default advanceSlice.reducer;
