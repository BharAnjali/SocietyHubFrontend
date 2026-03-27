import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import societyReducer from '../features/society/societySlice';
import votesReducer from '../features/votes/votesSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    society: societyReducer,
    votes: votesReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
