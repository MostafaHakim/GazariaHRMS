import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchDevices = createAsyncThunk(
  "devices/fetchDevices",
  async (_, { rejectWithValue }) => {
    try {
      const r = await api.get("/devices");
      return r.data.devices || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "ডিভাইস লোড করা যায়নি"));
    }
  },
);

// id থাকলে আপডেট, না থাকলে নতুন
export const saveDevice = createAsyncThunk(
  "devices/saveDevice",
  async ({ id, form }, { rejectWithValue }) => {
    try {
      if (id) await api.put(`/devices/${id}`, form);
      else await api.post("/devices", form);
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "সংরক্ষণ করা যায়নি"));
    }
  },
);

export const testDeviceConnection = createAsyncThunk(
  "devices/testDeviceConnection",
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/devices/${id}/test`);
      return data;
    } catch (error) {
      return rejectWithValue(errMsg(error, "পরীক্ষা করা যায়নি"));
    }
  },
);

export const syncDeviceLogs = createAsyncThunk(
  "devices/syncDeviceLogs",
  async (id, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`/devices/${id}/sync`);
      return data;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Sync করা যায়নি"));
    }
  },
);

export const mapDeviceEmployee = createAsyncThunk(
  "devices/mapDeviceEmployee",
  async ({ id, employeeId, deviceUserId }, { rejectWithValue }) => {
    try {
      await api.post(`/devices/${id}/map-employee`, { employeeId, deviceUserId });
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Mapping করা যায়নি"));
    }
  },
);

export const disableDevice = createAsyncThunk(
  "devices/disableDevice",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/devices/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Disable করা যায়নি"));
    }
  },
);

const deviceSlice = createSlice({
  name: "devices",
  initialState: { items: [], loading: true, saving: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDevices.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchDevices.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
      })
      .addCase(fetchDevices.rejected, (state) => {
        state.loading = false;
      })
      .addCase(saveDevice.pending, (state) => {
        state.saving = true;
      })
      .addCase(saveDevice.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(saveDevice.rejected, (state) => {
        state.saving = false;
      });
  },
});

export default deviceSlice.reducer;
