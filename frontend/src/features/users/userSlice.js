import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchUsers = createAsyncThunk(
  "users/fetchUsers",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/auth/users");
      return data.users || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "Failed to load users"));
    }
  },
);

// id থাকলে আপডেট (PUT), না থাকলে নতুন ইউজার (POST)
export const saveUser = createAsyncThunk(
  "users/saveUser",
  async ({ id, body }, { dispatch, rejectWithValue }) => {
    try {
      if (id) await api.put(`/auth/users/${id}`, body);
      else await api.post("/auth/users", body);
      await dispatch(fetchUsers());
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Failed to save user"));
    }
  },
);

// Group Admin: কোন ইউজার কোন কোম্পানি ব্যবহার করতে পারবে
export const saveCompanyAccess = createAsyncThunk(
  "users/saveCompanyAccess",
  async ({ id, body }, { rejectWithValue }) => {
    try {
      await api.patch(`/users/${id}/company-access`, body);
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Permission update failed."));
    }
  },
);

// SECURITY রোলের জন্য: নির্বাচিত কোম্পানির Active কর্মী
export const fetchPunchEmployees = createAsyncThunk(
  "users/fetchPunchEmployees",
  async ({ company, search }, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/users/punch-employees", {
        params: { company, search: search || undefined },
      });
      return data.employees || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "কর্মী লোড করা যায়নি"));
    }
  },
);

const userSlice = createSlice({
  name: "users",
  initialState: {
    items: [],
    punchEmployees: [],
    punchRequestId: null,
    loading: true,
    saving: false,
  },
  reducers: {
    clearPunchEmployees: (state) => {
      state.punchEmployees = [];
      state.punchRequestId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUsers.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
      })
      .addCase(fetchUsers.rejected, (state) => {
        state.loading = false;
      })
      .addCase(saveUser.pending, (state) => {
        state.saving = true;
      })
      .addCase(saveUser.fulfilled, (state) => {
        state.saving = false;
      })
      .addCase(saveUser.rejected, (state) => {
        state.saving = false;
      })
      .addCase(fetchPunchEmployees.pending, (state, action) => {
        state.punchRequestId = action.meta.requestId;
      })
      .addCase(fetchPunchEmployees.fulfilled, (state, action) => {
        if (state.punchRequestId === action.meta.requestId) state.punchEmployees = action.payload;
      })
      .addCase(fetchPunchEmployees.rejected, (state, action) => {
        if (state.punchRequestId === action.meta.requestId) state.punchEmployees = [];
      });
  },
});

export const { clearPunchEmployees } = userSlice.actions;
export default userSlice.reducer;
