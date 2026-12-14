import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const msg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchShifts = createAsyncThunk(
  "shifts/fetchShifts",
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get("/shifts");
      return res.data.shifts || [];
    } catch (error) {
      return rejectWithValue(msg(error, "Shift লোড করা যায়নি"));
    }
  },
);

// id থাকলে আপডেট, না থাকলে নতুন তৈরি। রিটার্ন: সার্ভারের message
export const saveShift = createAsyncThunk(
  "shifts/saveShift",
  async ({ id, data }, { dispatch, rejectWithValue }) => {
    try {
      const res = id ? await api.put(`/shifts/${id}`, data) : await api.post("/shifts", data);
      await dispatch(fetchShifts());
      return res.data.message || (id ? "Shift আপডেট হয়েছে" : "Shift তৈরি হয়েছে");
    } catch (error) {
      return rejectWithValue(msg(error, "সেভ করা যায়নি"));
    }
  },
);

export const setShiftActive = createAsyncThunk(
  "shifts/setShiftActive",
  async ({ id, isActive }, { dispatch, rejectWithValue }) => {
    try {
      await api.put(`/shifts/${id}`, { isActive });
      await dispatch(fetchShifts());
      return isActive ? "Shift চালু হয়েছে" : "Shift বন্ধ হয়েছে";
    } catch (error) {
      return rejectWithValue(msg(error, "স্ট্যাটাস বদলানো যায়নি"));
    }
  },
);

const shiftSlice = createSlice({
  name: "shifts",
  initialState: { items: [], loading: true, saving: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchShifts.pending, (state) => {
        state.loading = state.items.length === 0;
      })
      .addCase(fetchShifts.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
      })
      .addCase(fetchShifts.rejected, (state) => {
        state.loading = false;
      })
      .addCase(saveShift.pending, (state) => {
        state.saving = true;
      })
      .addCase(saveShift.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(saveShift.rejected, (state) => {
        state.saving = false;
      });
  },
});

export default shiftSlice.reducer;
