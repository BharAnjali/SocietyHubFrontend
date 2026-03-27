import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { apiClient } from '../../api/client';
import type { AuthUser } from '../../types/models';

type AuthState = {
  user: AuthUser | null;
  token: string | null;
  role: string | null;
  status: 'idle' | 'loading' | 'failed';
  error: string | null;
};

const token = localStorage.getItem('token');
const cachedUser = localStorage.getItem('user');

const initialState: AuthState = {
  user: cachedUser ? (JSON.parse(cachedUser) as AuthUser) : null,
  token,
  role: cachedUser ? (JSON.parse(cachedUser) as AuthUser).globalRole : null,
  status: 'idle',
  error: null,
};

export const loginThunk = createAsyncThunk(
  'auth/login',
  async (payload: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post('/auth/login', payload);
      return response.data as { accessToken: string; user: AuthUser };
    } catch (error: any) {
      return rejectWithValue(error?.response?.data?.message || 'Login failed');
    }
  },
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout(state) {
      state.user = null;
      state.token = null;
      state.role = null;
      state.error = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    },
    hydrateAuth(state, action: PayloadAction<{ token: string | null; user: AuthUser | null }>) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      state.role = action.payload.user?.globalRole || null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginThunk.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loginThunk.fulfilled, (state, action) => {
        state.status = 'idle';
        state.token = action.payload.accessToken;
        state.user = action.payload.user;
        state.role = action.payload.user.globalRole;
        localStorage.setItem('token', action.payload.accessToken);
        localStorage.setItem('user', JSON.stringify(action.payload.user));
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) || 'Login failed';
      });
  },
});

export const { logout, hydrateAuth } = authSlice.actions;
export default authSlice.reducer;
