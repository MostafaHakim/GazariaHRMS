import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (error, fallback) => error.response?.data?.message || fallback;

export const fetchExpenses = createAsyncThunk(
  "finance/fetchExpenses",
  async (params, { rejectWithValue }) => {
    try {
      const { data } = await api.get("/finance/expenses", { params });
      return data.expenses || [];
    } catch (error) {
      return rejectWithValue(errMsg(error, "Expense list could not be loaded."));
    }
  },
);

export const createExpense = createAsyncThunk(
  "finance/createExpense",
  async (body, { rejectWithValue }) => {
    try {
      await api.post("/finance/expenses", body);
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Expense could not be saved."));
    }
  },
);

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

export const createPayment = createAsyncThunk(
  "finance/createPayment",
  async (body, { rejectWithValue }) => {
    try {
      await api.post("/finance/payments", body);
      return true;
    } catch (error) {
      return rejectWithValue(errMsg(error, "Payment record could not be saved."));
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
    expenses: [],
    expensesLoading: true,
    expensesSaving: false,
    payments: [],
    paymentsLoading: true,
    paymentsSaving: false,
    auditLogs: [],
    auditLoading: true,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchExpenses.pending, (s) => {
        s.expensesLoading = true;
      })
      .addCase(fetchExpenses.fulfilled, (s, a) => {
        s.expenses = a.payload;
        s.expensesLoading = false;
      })
      .addCase(fetchExpenses.rejected, (s) => {
        s.expensesLoading = false;
      })
      .addCase(createExpense.pending, (s) => {
        s.expensesSaving = true;
      })
      .addCase(createExpense.fulfilled, (s) => {
        s.expensesSaving = false;
      })
      .addCase(createExpense.rejected, (s) => {
        s.expensesSaving = false;
      })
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
      .addCase(createPayment.pending, (s) => {
        s.paymentsSaving = true;
      })
      .addCase(createPayment.fulfilled, (s) => {
        s.paymentsSaving = false;
      })
      .addCase(createPayment.rejected, (s) => {
        s.paymentsSaving = false;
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
