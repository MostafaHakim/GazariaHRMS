import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchGroupDashboard = createAsyncThunk(
  "group/fetchGroupDashboard",
  async (month, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/group/dashboard", { params: { month } });
      return data;
    } catch (e) {
      return rejectWithValue(e.response?.data?.message || "Group dashboard data could not be loaded.");
    }
  },
);

const groupSlice = createSlice({
  name: "group",
  initialState: { data: null, loading: true, refreshing: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchGroupDashboard.pending, (s) => {
        s.refreshing = true;
      })
      .addCase(fetchGroupDashboard.fulfilled, (s, a) => {
        s.data = a.payload;
        s.loading = false;
        s.refreshing = false;
      })
      .addCase(fetchGroupDashboard.rejected, (s) => {
        s.loading = false;
        s.refreshing = false;
      });
  },
});

export default groupSlice.reducer;
