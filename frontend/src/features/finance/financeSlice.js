import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchPayments = createAsyncThunk(
  "finance/fetchPayments",
  async (params, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/finance/payments", { params });
      return data.payments || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "Payment history could not be loaded."));
    }
  },
);

export const fetchAuditLogs = createAsyncThunk(
  "finance/fetchAuditLogs",
  async (params, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/finance/audit", { params });
      return data.logs || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "Audit log could not be loaded."));
    }
  },
);

const financeSlice = createSlice({
  name: "finance",
  initialState: {
    payments: [],
    paymentsLoading: true,
    auditLogs: [],
    auditLoading: true,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPayments.pending, (s) => {
        s.paymentsLoading = true;
      })
      .addCase(fetchPayments.fulfilled, (s, a) => {
        s.payments = a.payload;
        s.paymentsLoading = false;
      })
      .addCase(fetchPayments.rejected, (s) => {
        s.paymentsLoading = false;
      })
      .addCase(fetchAuditLogs.pending, (s) => {
        s.auditLoading = true;
      })
      .addCase(fetchAuditLogs.fulfilled, (s, a) => {
        s.auditLogs = a.payload;
        s.auditLoading = false;
      })
      .addCase(fetchAuditLogs.rejected, (s) => {
        s.auditLoading = false;
      });
  },
});

export default financeSlice.reducer;
