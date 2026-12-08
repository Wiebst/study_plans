import { configureStore, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { api, User } from './api';

interface AuthState {
  token: string | null;
  user: User | null;
}

const savedToken = localStorage.getItem('token');
const savedUser = localStorage.getItem('user');

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    token: savedToken,
    user: savedUser ? (JSON.parse(savedUser) as User) : null,
  } as AuthState,
  reducers: {
    setAuth(state, action: PayloadAction<{ accessToken: string; user: User }>) {
      state.token = action.payload.accessToken;
      state.user = action.payload.user;
      localStorage.setItem('token', action.payload.accessToken);
      localStorage.setItem('user', JSON.stringify(action.payload.user));
    },
    logout(state) {
      state.token = null;
      state.user = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    },
  },
});

export const { setAuth, logout } = authSlice.actions;

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
