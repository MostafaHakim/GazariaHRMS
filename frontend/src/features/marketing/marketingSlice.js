import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

const errMsg = (e) => e?.response?.data?.message || e?.message || "Something went wrong";

// সফল হলে ডেটা ফেরত, ব্যর্থ হলে সার্ভারের message (string) দিয়ে reject
const thunk = (name, fn) =>
  createAsyncThunk(`marketing/${name}`, async (arg, { rejectWithValue }) => {
    try {
      return await fn(arg);
    } catch (e) {
      return rejectWithValue(errMsg(e));
    }
  });

export const fetchMarketingSummary = thunk("fetchSummary", async () => (await api.get("/marketing/summary")).data);

export const fetchOrders = thunk("fetchOrders", async (params) => (await api.get("/marketing/orders", { params })).data);
export const fetchOrder = thunk("fetchOrder", async (id) => (await api.get(`/marketing/orders/${id}`)).data.order);
export const saveOrder = thunk("saveOrder", async ({ id, body }) =>
  id ? (await api.put(`/marketing/orders/${id}`, body)).data.order : (await api.post("/marketing/orders", body)).data.order,
);
export const deleteOrder = thunk("deleteOrder", async (id) => (await api.delete(`/marketing/orders/${id}`)).data.message);
export const changeOrderStatus = thunk("changeOrderStatus", async ({ id, status, note }) =>
  (await api.post(`/marketing/orders/${id}/status`, { status, note })).data.order,
);
export const addOrderDelivery = thunk("addOrderDelivery", async ({ id, body }) =>
  (await api.post(`/marketing/orders/${id}/deliveries`, body)).data.order,
);

export const editOrderDelivery = thunk("editOrderDelivery", async ({ id, deliveryId, body }) =>
  (await api.put(`/marketing/orders/${id}/deliveries/${deliveryId}`, body)).data.order,
);

export const addOrderStock = thunk("addOrderStock", async ({ id, body }) =>
  (await api.post(`/marketing/orders/${id}/stock`, body)).data.order,
);

export const fetchLookups = thunk("fetchLookups", async (kind) => ({ kind, items: (await api.get("/marketing/lookups", { params: { kind } })).data.lookups || [] }));
export const saveLookup = thunk("saveLookup", async ({ id, body }) =>
  id ? (await api.put(`/marketing/lookups/${id}`, body)).data.lookup : (await api.post("/marketing/lookups", body)).data.lookup,
);

export const fetchCategories = thunk("fetchCategories", async (params) => (await api.get("/marketing/categories", { params })).data.categories || []);
export const saveCategory = thunk("saveCategory", async ({ id, body }) =>
  id ? (await api.put(`/marketing/categories/${id}`, body)).data.category : (await api.post("/marketing/categories", body)).data.category,
);

export const fetchBuyers = thunk("fetchBuyers", async (params) => (await api.get("/marketing/buyers", { params })).data.buyers || []);
export const saveBuyer = thunk("saveBuyer", async ({ id, body }) =>
  id ? (await api.put(`/marketing/buyers/${id}`, body)).data.buyer : (await api.post("/marketing/buyers", body)).data.buyer,
);
// Buyer / Customer প্রোফাইল (তথ্য + সব অর্ডারের ইতিহাস)
export const fetchBuyerProfile = thunk("fetchBuyerProfile", async (id) => (await api.get(`/marketing/buyers/${id}`)).data);
export const fetchCustomerProfile = thunk("fetchCustomerProfile", async (id) => (await api.get(`/marketing/customers/${id}`)).data);

export const fetchCustomers = thunk("fetchCustomers", async (params) => (await api.get("/marketing/customers", { params })).data.customers || []);
export const saveCustomer = thunk("saveCustomer", async ({ id, body }) =>
  id ? (await api.put(`/marketing/customers/${id}`, body)).data.customer : (await api.post("/marketing/customers", body)).data.customer,
);

const marketingSlice = createSlice({
  name: "marketing",
  initialState: {
    summary: null,
    summaryLoading: true,
    orders: [],
    total: 0,
    page: 1,
    limit: 25,
    ordersLoading: true,
    customers: [],
    customersLoading: true,
    buyers: [],
    buyersLoading: true,
    categories: [],
    lookups: { VEHICLE: [], DRIVER: [], SALES_REP: [] },
  },
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchMarketingSummary.pending, (s) => { s.summaryLoading = true; });
    b.addCase(fetchMarketingSummary.fulfilled, (s, a) => { s.summary = a.payload; s.summaryLoading = false; });
    b.addCase(fetchMarketingSummary.rejected, (s) => { s.summaryLoading = false; });

    b.addCase(fetchOrders.pending, (s) => { s.ordersLoading = true; });
    b.addCase(fetchOrders.fulfilled, (s, a) => {
      s.orders = a.payload.orders || [];
      s.total = a.payload.total || 0;
      s.page = a.payload.page || 1;
      s.limit = a.payload.limit || 25;
      s.ordersLoading = false;
    });
    b.addCase(fetchOrders.rejected, (s) => { s.ordersLoading = false; });

    b.addCase(fetchCustomers.pending, (s) => { s.customersLoading = true; });
    b.addCase(fetchCustomers.fulfilled, (s, a) => { s.customers = a.payload; s.customersLoading = false; });
    b.addCase(fetchCustomers.rejected, (s) => { s.customersLoading = false; });

    b.addCase(fetchLookups.fulfilled, (s, a) => { s.lookups[a.payload.kind] = a.payload.items; });
    b.addCase(fetchCategories.fulfilled, (s, a) => { s.categories = a.payload; });

    b.addCase(fetchBuyers.pending, (s) => { s.buyersLoading = true; });
    b.addCase(fetchBuyers.fulfilled, (s, a) => { s.buyers = a.payload; s.buyersLoading = false; });
    b.addCase(fetchBuyers.rejected, (s) => { s.buyersLoading = false; });
  },
});

export default marketingSlice.reducer;
