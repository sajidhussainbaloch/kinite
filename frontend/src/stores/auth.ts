import { create } from 'zustand';
import type { User } from '../lib/types';
import { apiGet, apiPost } from '../lib/api';

interface AuthState {
  user: User | null;
  loading: boolean;
  initialized: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loadMe: () => Promise<void>;
  setUser: (user: User | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,
  initialized: false,

  async login(identifier, password) {
    set({ loading: true });
    try {
      const data = await apiPost<{ accessToken: string; user: User }>('/api/auth/login', { identifier, password });
      localStorage.setItem('kinite_access', data.accessToken);
      set({ user: data.user, loading: false, initialized: true });
    } catch (err) {
      set({ loading: false, initialized: true });
      throw err;
    }
  },

  async logout() {
    try {
      await apiPost('/api/auth/logout');
    } catch {}
    localStorage.removeItem('kinite_access');
    set({ user: null, initialized: true });
  },

  async loadMe() {
    try {
      const data = await apiGet<{ user: User }>('/api/auth/me');
      set({ user: data.user, initialized: true });
    } catch {
      set({ user: null, initialized: true });
    }
  },

  setUser(user) {
    set({ user });
  },
}));