import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiClient } from '../../api/client';
import type { Society } from '../../types/models';

type SocietyState = {
  currentSociety: Society | null;
  societiesList: Society[];
  status: 'idle' | 'loading' | 'failed';
  error: string | null;
};

const initialState: SocietyState = {
  currentSociety: null,
  societiesList: [],
  status: 'idle',
  error: null,
};

export const fetchSocietiesThunk = createAsyncThunk('society/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const response = await apiClient.get('/societies');
    return response.data as Society[];
  } catch (error: any) {
    return rejectWithValue(error?.response?.data?.message || 'Unable to fetch societies');
  }
});

export const createSocietyThunk = createAsyncThunk(
  'society/create',
  async (payload: { name: string; address?: string }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post('/societies', payload);
      return response.data as Society;
    } catch (error: any) {
      return rejectWithValue(error?.response?.data?.message || 'Unable to create society');
    }
  },
);

const societySlice = createSlice({
  name: 'society',
  initialState,
  reducers: {
    setCurrentSociety(state, action) {
      state.currentSociety = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSocietiesThunk.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchSocietiesThunk.fulfilled, (state, action) => {
        state.status = 'idle';
        state.societiesList = action.payload;
      })
      .addCase(fetchSocietiesThunk.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) || 'Failed';
      })
      .addCase(createSocietyThunk.fulfilled, (state, action) => {
        state.societiesList.unshift(action.payload);
      });
  },
});

export const { setCurrentSociety } = societySlice.actions;
export default societySlice.reducer;
