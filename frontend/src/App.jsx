import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Provider, useSelector } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import store from './store';
import { I18nProvider, useI18n } from './i18n';

// Layout
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AuthModal from './components/common/AuthModal';
import ErrorBoundary from './components/common/ErrorBoundary';

// Pages
import Home          from './pages/Home';
import Explore       from './pages/Explore';
import MapPage       from './pages/MapPage';
import StoryDetail   from './pages/StoryDetail';
import Profile       from './pages/Profile';
import AdminDashboard from './pages/AdminDashboard';
import Leaderboard   from './pages/Leaderboard';
import CountryPage   from './pages/CountryPage';
import Settings      from './pages/Settings';
import Notifications from './pages/Notifications';
import PublicProfile from './pages/PublicProfile';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword  from './pages/ResetPassword';
import VerifyEmail    from './pages/VerifyEmail';
import SharedCollection from './pages/SharedCollection';

import './index.css';

// The editor is large, so readers do not download it. It loads when somebody starts to write.
const Contribute = lazy(() => import('./pages/Contribute'));
const ContributeEdit = lazy(() => import('./pages/ContributeEdit'));
const TranslateStory = lazy(() => import('./pages/TranslateStory'));
const AdminTranslations = lazy(() => import('./pages/AdminTranslations'));

// ─── Route guards ─────────────────────────────────────────
const ProtectedRoute = ({ children, adminOnly = false }) => {
  const { user } = useSelector(s => s.auth);
  if (!user) return <Navigate to="/" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
};

// ─── Scroll to top on navigation ──────────────────────────
// React Router keeps the old scroll position when the route changes, so
// clicking a category/country far down the Home page opened /explore
// already scrolled to the bottom. Reset whenever the page (pathname) changes.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
};

// ─── App Shell ────────────────────────────────────────────
const AppShell = () => {
  const { authModal } = useSelector(s => s.ui);
  const { t } = useI18n();

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Navbar />
      {authModal && <AuthModal />}

      <main>
        <Suspense fallback={<div className="loading-screen" style={{ minHeight: '100vh' }}><div className="spinner" /></div>}>
        <Routes>
          <Route path="/"             element={<Home />} />
          <Route path="/explore"      element={<Explore />} />
          <Route path="/map"          element={<MapPage />} />
          <Route path="/stories/:slug" element={<StoryDetail />} />
          <Route path="/countries/:countryName" element={<CountryPage />} />
          <Route path="/leaderboard"  element={<Leaderboard />} />
          <Route path="/u/:username"  element={<PublicProfile />} />
          <Route path="/u/:username/c/:name" element={<SharedCollection />} />

          <Route path="/verify-email/:token"  element={<VerifyEmail />} />
          <Route path="/forgot-password"      element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />

          <Route path="/profile"      element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/bookmarks"    element={<ProtectedRoute><Profile initialTab="bookmarks" /></ProtectedRoute>} />
          <Route path="/history"      element={<ProtectedRoute><Profile initialTab="history" /></ProtectedRoute>} />
          <Route path="/contribute"   element={<ProtectedRoute><Contribute /></ProtectedRoute>} />
          <Route path="/contribute/edit/:id" element={<ProtectedRoute><ContributeEdit /></ProtectedRoute>} />
          <Route path="/contribute/translate/:id/:lang" element={<ProtectedRoute><TranslateStory /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
          <Route path="/settings"     element={<ProtectedRoute><Settings /></ProtectedRoute>} />

          <Route path="/admin"        element={<ProtectedRoute adminOnly><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/translations" element={<ProtectedRoute adminOnly><AdminTranslations /></ProtectedRoute>} />
          <Route path="/admin/stories" element={<Navigate to="/admin?tab=pending" replace />} />

          {/* 404 */}
          <Route path="*" element={
            <div style={{ paddingTop: '80px' }}>
              <div className="container">
                <div className="empty-state" style={{ padding: '10rem 0' }}>
                  <div className="icon">🌑</div>
                  <h3>{t('Page Not Found')}</h3>
                  <p>{t("The myth you're looking for doesn't exist here.")}</p>
                  <a href="/" className="btn btn-gold" style={{ margin: '1.5rem auto 0', display: 'inline-flex' }}>{t('Return Home')}</a>
                </div>
              </div>
            </div>
          } />
        </Routes>
        </Suspense>
      </main>

      <Footer />

      <Toaster
        position="top-center"
        containerStyle={{ top: 76 }}
        toastOptions={{
          duration: 3500,
          style: {
            background: 'var(--surface)',
            color: 'var(--ash)',
            border: '1px solid var(--border-2)',
            fontFamily: 'Inter, sans-serif',
            fontSize: '0.875rem',
          },
          success: { iconTheme: { primary: '#B78C3E', secondary: '#fff' } },
          error:   { iconTheme: { primary: '#C23B3B', secondary: '#fff' } },
        }}
      />
    </BrowserRouter>
  );
};

// ─── Root ─────────────────────────────────────────────────
const App = () => (
  <ErrorBoundary>
    <Provider store={store}>
      <I18nProvider>
        <AppShell />
      </I18nProvider>
    </Provider>
  </ErrorBoundary>
);

export default App;
