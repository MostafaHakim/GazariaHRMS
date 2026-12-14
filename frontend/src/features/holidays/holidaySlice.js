import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || error.message || fallback;

export const fetchHolidays = createAsyncThunk(
  "holidays/fetchHolidays",
  async (year, { rejectWithValue }) => {
    try {
      const res = await api.get("/holidays", { params: { year } });
      return res.data.holidays || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "Holiday লোড করা যায়নি"));
    }
  },
);

export const createHoliday = createAsyncThunk(
  "holidays/createHoliday",
  async (form, { rejectWithValue }) => {
    try {
      const res = await api.post("/holidays", form);
      return res.data;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Failed to save"));
    }
  },
);

export const deleteHoliday = createAsyncThunk(
  "holidays/deleteHoliday",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/holidays/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Delete failed"));
    }
  },
);

const holidaySlice = createSlice({
  name: "holidays",
  initialState: { items: [], loading: false, saving: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchHolidays.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchHolidays.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
      })
      .addCase(fetchHolidays.rejected, (state) => {
        state.loading = false;
      })
      .addCase(createHoliday.pending, (state) => {
        state.saving = true;
      })
      .addCase(createHoliday.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(createHoliday.rejected, (state) => {
        state.saving = false;
      })
      .addCase(deleteHoliday.fulfilled, (state, action) => {
        state.items = state.items.filter((h) => h._id !== action.payload);
      });
  },
});

export default holidaySlice.reducer;
