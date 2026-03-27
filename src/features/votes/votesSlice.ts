import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiClient } from '../../api/client';
import type { PollSummary } from '../../types/models';

type VotesState = {
  polls: PollSummary[];
  results: PollSummary[];
  status: 'idle' | 'loading' | 'failed';
  error: string | null;
};

const initialState: VotesState = {
  polls: [],
  results: [],
  status: 'idle',
  error: null,
};

export const fetchVotesBySocietyThunk = createAsyncThunk(
  'votes/fetchBySociety',
  async (societyId: string, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/votes/${societyId}`);
      return response.data as PollSummary[];
    } catch (error: any) {
      return rejectWithValue(error?.response?.data?.message || 'Unable to fetch vote data');
    }
  },
);

export const createPollThunk = createAsyncThunk(
  'votes/createPoll',
  async (
    payload: { societyId: string; question: string; options: string[]; allowedRoleNames: string[]; isActive: boolean },
    { rejectWithValue },
  ) => {
    try {
      await apiClient.post('/votes', payload);
      return payload.societyId;
    } catch (error: any) {
      return rejectWithValue(error?.response?.data?.message || 'Unable to create poll');
    }
  },
);

export const respondPollThunk = createAsyncThunk(
  'votes/respond',
  async (payload: { pollId: string; optionIndex: number; societyId: string }, { rejectWithValue }) => {
    try {
      await apiClient.post(`/votes/${payload.pollId}/respond`, { optionIndex: payload.optionIndex });
      return payload.societyId;
    } catch (error: any) {
      return rejectWithValue(error?.response?.data?.message || 'Unable to submit vote');
    }
  },
);

const votesSlice = createSlice({
  name: 'votes',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchVotesBySocietyThunk.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchVotesBySocietyThunk.fulfilled, (state, action) => {
        state.status = 'idle';
        state.polls = action.payload;
        state.results = action.payload;
      })
      .addCase(fetchVotesBySocietyThunk.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) || 'Unable to load votes';
      });
  },
});

export default votesSlice.reducer;
