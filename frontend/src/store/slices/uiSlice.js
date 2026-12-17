import { createSlice } from '@reduxjs/toolkit';

const KEY = 'gathalok_theme';
// public/index.html already set this before the page was drawn
const startTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    sidebarOpen: false,
    searchOpen: false,
    authModal: null, // 'login' | 'register' | null
    theme: startTheme(), // 'dark' | 'light'
  },
  reducers: {
    toggleSidebar: (s) => { s.sidebarOpen = !s.sidebarOpen; },
    closeSidebar:  (s) => { s.sidebarOpen = false; },
    openSearch:    (s) => { s.searchOpen = true; },
    closeSearch:   (s) => { s.searchOpen = false; },
    setTheme: (s, a) => {
      s.theme = a.payload === 'light' ? 'light' : 'dark';
      document.documentElement.dataset.theme = s.theme;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'light' ? '#F0EBDC' : '#0D0A1A');
      try { localStorage.setItem(KEY, s.theme); } catch { /* private mode */ }
    },
    openAuthModal:  (s, a) => { s.authModal = a.payload; },
    closeAuthModal: (s) => { s.authModal = null; },
  },
});

export const { toggleSidebar, closeSidebar, openSearch, closeSearch, openAuthModal, closeAuthModal, setTheme } = uiSlice.actions;
export default uiSlice.reducer;
