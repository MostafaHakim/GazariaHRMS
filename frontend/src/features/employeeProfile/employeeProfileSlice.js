import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (e) => e.response?.data?.message || e.message || "কিছু একটা ভুল হয়েছে";
const thunk = (name, fn) =>
  createAsyncThunk(`employeeProfile/${name}`, async (arg, { rejectWithValue }) => {
    try {
      return await fn(arg);
    } catch (e) {
      return rejectWithValue(errMsg(e));
    }
  });

export const fetchEmployeeProfile = thunk("fetchEmployeeProfile", async (id) => (await api.get(`/employees/${id}/profile`)).data);
export const addIncrement = thunk("addIncrement", async ({ id, form }) => (await api.post(`/employees/${id}/increments`, form)).data);

// ফিঙ্গারপ্রিন্ট মেশিন প্যানেল
export const fetchMachine = thunk("fetchMachine", async (employeeId) => (await api.get(`/employees/${employeeId}/machine`)).data);
export const pushToMachine = thunk("pushToMachine", async ({ employeeId, body }) => (await api.post(`/employees/${employeeId}/machine/push`, body)).data);
export const removeFromMachine = thunk("removeFromMachine", async ({ employeeId, body }) => (await api.post(`/employees/${employeeId}/machine/remove`, body)).data);

const employeeProfileSlice = createSlice({
  name: "employeeProfile",
  initialState: { profile: null, profileId: null, loading: true, saving: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchEmployeeProfile.pending, (s, a) => {
        // অন্য কর্মীর প্রোফাইলে গেলে আগের কর্মীর ডেটা দেখানো বন্ধ
        if (s.profileId !== a.meta.arg) s.profile = null;
        s.profileId = a.meta.arg;
        s.loading = true;
      })
      .addCase(fetchEmployeeProfile.fulfilled, (s, a) => {
        if (s.profileId === a.meta.arg) s.profile = a.payload;
        s.loading = false;
      })
      .addCase(fetchEmployeeProfile.rejected, (s) => {
        s.loading = false;
      })
      .addCase(addIncrement.pending, (s) => {
        s.saving = true;
      })
      .addCase(addIncrement.fulfilled, (s) => {
        s.saving = false;
      })
      .addCase(addIncrement.rejected, (s) => {
        s.saving = false;
      });
  },
});

export default employeeProfileSlice.reducer;
