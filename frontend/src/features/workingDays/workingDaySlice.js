import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || error.message || fallback;

export const fetchWorkingDays = createAsyncThunk(
  "workingDays/fetchWorkingDays",
  async (year, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/working-days", { params: { year } });
      return data.workingDays || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "লোড করা যায়নি"));
    }
  },
);

// রিটার্ন: সার্ভারের পুরো ডেটা ({ message, recalculated })
export const createWorkingDay = createAsyncThunk(
  "workingDays/createWorkingDay",
  async (form, { rejectWithValue }) => {
    try {
      const { data } = await api.post("/working-days", form);
      return data;
    } catch (error) {
      return rejectWithValue(errMsg(error, "সংরক্ষণ করা যায়নি"));
    }
  },
);

export const deleteWorkingDay = createAsyncThunk(
  "workingDays/deleteWorkingDay",
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.delete(`/working-days/${id}`);
      return { id, message: data.message };
    } catch (error) {
      return rejectWithValue(errMsg(error, "মুছে ফেলা যায়নি"));
    }
  },
);

const workingDaySlice = createSlice({
  name: "workingDays",
  initialState: { items: [], saving: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWorkingDays.fulfilled, (state, action) => {
        state.items = action.payload;
      })
      .addCase(createWorkingDay.pending, (state) => {
        state.saving = true;
      })
      .addCase(createWorkingDay.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(createWorkingDay.rejected, (state) => {
        state.saving = false;
      })
      .addCase(deleteWorkingDay.fulfilled, (state, action) => {
        state.items = state.items.filter((r) => r._id !== action.payload.id);
      });
  },
});

export default workingDaySlice.reducer;
