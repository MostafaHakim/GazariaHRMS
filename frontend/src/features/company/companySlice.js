import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../services/api';

const ACTIVE_COMPANY_KEY = 'gazaria_hrms_active_company';
export const fetchCompanies = createAsyncThunk('company/fetchCompanies', async (_, { rejectWithValue }) => {
  try {
    const { data } = await api.get('/companies');
    return data.companies || [];
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Could not load companies');
  }
});

// Companies পেজ: নিষ্ক্রিয়সহ সব কোম্পানি
export const fetchAllCompanies = createAsyncThunk('company/fetchAllCompanies', async (_, { rejectWithValue }) => {
  try {
    const { data } = await api.get('/companies', { params: { all: 1 } });
    return data.companies || [];
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'কোম্পানির তালিকা লোড করা যায়নি');
  }
});
export const saveCompany = createAsyncThunk('company/saveCompany', async ({ id, body }, { rejectWithValue }) => {
  try {
    if (id) await api.patch(`/companies/${id}`, body);
    else await api.post('/companies', body);
    return true;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'সংরক্ষণ করা যায়নি');
  }
});
export const setCompanyActive = createAsyncThunk('company/setCompanyActive', async ({ id, isActive }, { rejectWithValue }) => {
  try {
    await api.patch(`/companies/${id}`, { isActive });
    return true;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'পরিবর্তন করা যায়নি');
  }
});

const companySlice = createSlice({
  name: 'company',
  initialState: { companies: [], activeCompanyId: localStorage.getItem(ACTIVE_COMPANY_KEY) || '', loading: false, error: null, adminCompanies: [], adminLoading: true, adminSaving: false },
  reducers: {
    setActiveCompany(state, action) {
      state.activeCompanyId = action.payload || '';
      if (action.payload) localStorage.setItem(ACTIVE_COMPANY_KEY, action.payload);
      else localStorage.removeItem(ACTIVE_COMPANY_KEY);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchCompanies.pending, (state) => { state.loading = true; state.error = null; });
    builder.addCase(fetchCompanies.fulfilled, (state, action) => {
      state.loading = false;
      state.companies = action.payload;
      const allowed = action.payload.some(c => String(c._id) === state.activeCompanyId);
      if (!allowed) {
        state.activeCompanyId = action.payload[0]?._id || '';
        if (state.activeCompanyId) localStorage.setItem(ACTIVE_COMPANY_KEY, state.activeCompanyId);
        else localStorage.removeItem(ACTIVE_COMPANY_KEY);
      }
    });
    builder.addCase(fetchAllCompanies.pending, (state) => { state.adminLoading = true; });
    builder.addCase(fetchAllCompanies.fulfilled, (state, action) => { state.adminCompanies = action.payload; state.adminLoading = false; });
    builder.addCase(fetchAllCompanies.rejected, (state) => { state.adminLoading = false; });
    builder.addCase(saveCompany.pending, (state) => { state.adminSaving = true; });
    builder.addCase(saveCompany.fulfilled, (state) => { state.adminSaving = false; });
    builder.addCase(saveCompany.rejected, (state) => { state.adminSaving = false; });
    builder.addCase(fetchCompanies.rejected, (state, action) => { state.loading = false; state.error = action.payload; });
  },
});
export const { setActiveCompany } = companySlice.actions;
export default companySlice.reducer;
