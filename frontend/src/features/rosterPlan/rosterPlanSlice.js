import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (e, fb) => e.response?.data?.message || fb;

export const fetchRosterPreview = createAsyncThunk(
  "rosterPlan/fetchRosterPreview",
  async (params, { rejectWithValue }) => {
    try {
      return (await api.get("/roster-plans/preview", { params })).data;
    } catch (e) {
      return rejectWithValue(errMsg(e, "ডাটা লোড করা যায়নি"));
    }
  },
);

// action: assign | generate | publish (POST), override (PUT)। রিটার্ন: সার্ভারের পুরো ডেটা
export const runRosterPlanAction = createAsyncThunk(
  "rosterPlan/runRosterPlanAction",
  async ({ action, body }, { rejectWithValue }) => {
    try {
      const url = `/roster-plans/${action}`;
      return (action === "override" ? await api.put(url, body) : await api.post(url, body)).data;
    } catch (e) {
      return rejectWithValue(errMsg(e, "কাজটি সম্পন্ন হয়নি"));
    }
  },
);

const rosterPlanSlice = createSlice({
  name: "rosterPlan",
  initialState: { data: null, loading: false, busy: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchRosterPreview.pending, (s) => {
        s.loading = true;
      })
      .addCase(fetchRosterPreview.fulfilled, (s, a) => {
        s.data = a.payload;
        s.loading = false;
      })
      .addCase(fetchRosterPreview.rejected, (s) => {
        s.loading = false;
      })
      .addCase(runRosterPlanAction.pending, (s) => {
        s.busy = true;
      })
      .addCase(runRosterPlanAction.fulfilled, (s) => {
        s.busy = false;
      })
      .addCase(runRosterPlanAction.rejected, (s) => {
        s.busy = false;
      });
  },
});

export default rosterPlanSlice.reducer;
