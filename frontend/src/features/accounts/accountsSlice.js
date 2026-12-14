import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (e) => e?.response?.data?.message || e?.message || "Something went wrong";

// প্রতিটি thunk: সফল হলে ডেটা ফেরত, ব্যর্থ হলে সার্ভারের message (string) দিয়ে reject
const thunk = (name, fn) =>
  createAsyncThunk(`accounts/${name}`, async (arg, { rejectWithValue, dispatch }) => {
    try {
      return await fn(arg, dispatch);
    } catch (e) {
      return rejectWithValue(errMsg(e));
    }
  });

// ---------- Dashboard / HR sync / Locks ----------
export const fetchAccountsDashboard = thunk("fetchAccountsDashboard", async (isAdmin) => {
  const [a, b] = await Promise.all([api.get("/accounts/dashboard"), api.get("/accounts/hr-sync")]);
  let group = null;
  if (isAdmin) group = (await api.get("/accounts-group/summary")).data;
  return { d: a.data, hr: b.data, group };
});
export const syncHr = thunk("syncHr", async () => (await api.post("/accounts/hr-sync")).data);
export const fetchLocks = thunk("fetchLocks", async () => {
  const [l, h] = await Promise.all([api.get("/accounts/locks"), api.get("/accounts/hr-sync")]);
  return { locks: l.data.locks || [], hr: h.data };
});
export const createLock = thunk("createLock", async (month) => (await api.post("/accounts/locks", { month })).data.message);
export const deleteLock = thunk("deleteLock", async (month) => (await api.delete(`/accounts/locks/${month}`)).data.message);

// ---------- Chart of accounts ----------
export const fetchChart = thunk("fetchChart", async () => (await api.get("/accounts/accounts")).data.accounts || []);
export const saveAccount = thunk("saveAccount", async ({ id, body }) => {
  if (id) await api.put(`/accounts/accounts/${id}`, body);
  else await api.post("/accounts/accounts", body);
  return true;
});

// ---------- Parties ----------
export const fetchParties = thunk("fetchParties", async (params) => (await api.get("/accounts/parties", { params })).data.parties || []);
export const fetchPartyOptions = thunk("fetchPartyOptions", async () => (await api.get("/accounts/parties")).data.parties || []);
export const saveParty = thunk("saveParty", async ({ id, body }) => {
  if (id) await api.put(`/accounts/parties/${id}`, body);
  else await api.post("/accounts/parties", body);
  return true;
});
export const fetchPartyLedger = thunk("fetchPartyLedger", async (params) => (await api.get("/accounts/reports/party-ledger", { params })).data);

// ---------- Cheques ----------
export const fetchCheques = thunk("fetchCheques", async (params) => (await api.get("/accounts/cheques", { params })).data.cheques || []);
export const createCheque = thunk("createCheque", async (body) => (await api.post("/accounts/cheques", body)).data);
export const chequeAction = thunk("chequeAction", async ({ id, what }) => (await api.post(`/accounts/cheques/${id}/${what}`)).data);
export const clearCheque = thunk("clearCheque", async ({ id, body }) => (await api.post(`/accounts/cheques/${id}/clear`, body)).data);

// ---------- Invoices ----------
export const fetchInvoices = thunk("fetchInvoices", async (params) => (await api.get("/accounts/invoices", { params })).data.invoices || []);
export const fetchOpenInvoices = thunk("fetchOpenInvoices", async (params) => (await api.get("/accounts/invoices", { params })).data.invoices || []);
export const createInvoice = thunk("createInvoice", async (body) => (await api.post("/accounts/invoices", body)).data);
export const cancelInvoice = thunk("cancelInvoice", async ({ id, reason }) => (await api.post(`/accounts/invoices/${id}/cancel`, { reason })).data);

// ---------- Vouchers ----------
export const fetchVouchers = thunk("fetchVouchers", async (params) => {
  const { data } = await api.get("/accounts/vouchers", { params });
  return { items: data.vouchers || [], total: data.total || 0, pages: data.pages || 1 };
});
export const fetchVoucher = thunk("fetchVoucher", async (id) => (await api.get(`/accounts/vouchers/${id}`)).data.voucher);
export const voucherAction = thunk("voucherAction", async ({ id, action, body }) => (await api.post(`/accounts/vouchers/${id}/${action}`, body)).data);
export const saveVoucher = thunk("saveVoucher", async ({ id, body }) =>
  (id ? await api.put(`/accounts/vouchers/${id}`, body) : await api.post("/accounts/vouchers", body)).data,
);

// ---------- Reports / Budget ----------
export const fetchAccountReport = thunk("fetchAccountReport", async ({ url, params }) => (await api.get(`/accounts/reports/${url}`, { params })).data);
export const fetchBudget = thunk("fetchBudget", async (params) => (await api.get("/accounts/budget", { params })).data);
export const saveAccountBudget = thunk("saveAccountBudget", async (body) => (await api.put("/accounts/budget", body)).data);

const accountsSlice = createSlice({
  name: "accounts",
  initialState: {
    dashboard: null,
    group: null,
    hrSync: null,
    locks: [],
    chart: [],
    parties: [],
    partyOptions: [],
    cheques: [],
    invoices: [],
    vouchers: { items: [], total: 0, pages: 1 },
    vouchersLoading: false,
    saving: false,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAccountsDashboard.fulfilled, (s, a) => {
        s.dashboard = a.payload.d;
        s.hrSync = a.payload.hr;
        s.group = a.payload.group;
      })
      .addCase(fetchLocks.fulfilled, (s, a) => {
        s.locks = a.payload.locks;
        s.hrSync = a.payload.hr;
      })
      .addCase(fetchChart.fulfilled, (s, a) => {
        s.chart = a.payload;
      })
      .addCase(fetchParties.fulfilled, (s, a) => {
        s.parties = a.payload;
      })
      .addCase(fetchPartyOptions.fulfilled, (s, a) => {
        s.partyOptions = a.payload;
      })
      .addCase(fetchCheques.fulfilled, (s, a) => {
        s.cheques = a.payload;
      })
      .addCase(fetchInvoices.fulfilled, (s, a) => {
        s.invoices = a.payload;
      })
      .addCase(fetchVouchers.pending, (s) => {
        s.vouchersLoading = true;
      })
      .addCase(fetchVouchers.fulfilled, (s, a) => {
        s.vouchers = a.payload;
        s.vouchersLoading = false;
      })
      .addCase(fetchVouchers.rejected, (s) => {
        s.vouchersLoading = false;
      })
      .addCase(saveVoucher.pending, (s) => {
        s.saving = true;
      })
      .addCase(saveVoucher.fulfilled, (s) => {
        s.saving = false;
      })
      .addCase(saveVoucher.rejected, (s) => {
        s.saving = false;
      });
  },
});

export default accountsSlice.reducer;
