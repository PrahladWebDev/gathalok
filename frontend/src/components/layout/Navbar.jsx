import React, { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logout } from '../../store/slices/authSlice';
import { openAuthModal } from '../../store/slices/uiSlice';
import toast from 'react-hot-toast';
import ThemeToggle from './ThemeToggle';
import LanguageSwitch from './LanguageSwitch';
import api from '../../utils/api';
import { useI18n } from '../../i18n';
import './Navbar.css';

const Navbar = () => {
  const { user } = useSelector(s => s.auth);
  const { t } = useI18n();
  const [waiting, setWaiting] = useState(0);   // translations waiting for an admin
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const { pathname } = useLocation();
  // At the top of the home page the bar lies on the dark banner, so it keeps its light text there in both themes.
  const onBanner = pathname === '/' && !scrolled && !mobileOpen;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Admins see how many translations wait for review.
  useEffect(() => {
    if (user?.role !== 'admin') { setWaiting(0); return undefined; }
    let on = true;
    const load = () => api.get('/admin/translations/count').then(r => { if (on) setWaiting(r.data.data?.waiting || 0); }).catch(() => {});
    load();
    const timer = setInterval(load, 120000);
    return () => { on = false; clearInterval(timer); };
  }, [user?.role, pathname]);

  const handleLogout = () => {
    dispatch(logout());
    toast.success(t('Logged out. Farewell, seeker of tales.'));
    navigate('/');
    setProfileOpen(false);
  };

  const navLinks = [
    { to: '/', label: t('Home'), exact: true },
    { to: '/explore', label: t('Explore') },
    { to: '/map', label: t('World Map') },
    { to: '/leaderboard', label: t('Leaderboard') },
  ];

  return (
    <nav className={`navbar ${scrolled || mobileOpen ? 'navbar--scrolled' : ''}`} data-theme={onBanner ? 'dark' : undefined}>
      <div className="navbar__inner container">
        {/* Logo */}
        <Link to="/" className="navbar__logo">
          <span className="navbar__logo-symbol">॥</span>
          <span className="navbar__logo-text">GathaLok</span>
        </Link>

        {/* Desktop Nav */}
        <ul className="navbar__links">
          {navLinks.map(l => (
            <li key={l.to}>
              <NavLink
                to={l.to}
                end={l.exact}
                className={({ isActive }) => `navbar__link ${isActive ? 'navbar__link--active' : ''}`}
              >
                {l.label}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Right: Auth / User */}
        <div className="navbar__actions">
          <LanguageSwitch />
          <ThemeToggle />
          {user ? (
            <div className="navbar__profile" ref={profileRef}>
              <button
                className="navbar__avatar-btn"
                onClick={() => setProfileOpen(p => !p)}
                aria-label={t('Open profile menu')}
              >
                {user.avatar?.url
                  ? <img src={user.avatar.url} alt={user.name} className="navbar__avatar-img" />
                  : <div className="navbar__avatar-fallback">{(user.name || '?')[0].toUpperCase()}</div>
                }
                <span className="navbar__username">{(user.name || '').split(' ')[0]}</span>
                <span className="navbar__chevron">{profileOpen ? '▲' : '▾'}</span>
              </button>

              {profileOpen && (
                <div className="navbar__dropdown">
                  <div className="navbar__dropdown-header">
                    <p className="navbar__dropdown-name">{user.name}</p>
                    <p className="navbar__dropdown-role">{user.role}</p>
                  </div>
                  <div className="navbar__dropdown-divider" />
                  <Link to="/profile" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>👤 {t('Profile')}</Link>
                  <Link to="/bookmarks" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>🔖 {t('Bookmarks')}</Link>
                  <Link to="/history" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>📜 {t('Reading History')}</Link>
                  <Link to="/notifications" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>🔔 {t('Notifications')}</Link>
                  <Link to="/settings" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>⚙️ {t('Settings')}</Link>
                  {(user.role === 'contributor' || user.role === 'admin') && (
                    <Link to="/contribute" className="navbar__dropdown-item" onClick={() => setProfileOpen(false)}>✍️ {t('Submit Story')}</Link>
                  )}
                  {user.role === 'admin' && (
                    <Link to="/admin" className="navbar__dropdown-item navbar__dropdown-item--admin" onClick={() => setProfileOpen(false)}>⚙️ {t('Admin Panel')}</Link>
                  )}
                  {user.role === 'admin' && (
                    <Link to="/admin/translations" className="navbar__dropdown-item navbar__dropdown-item--admin" onClick={() => setProfileOpen(false)}>🌐 {t('Translations')}{waiting > 0 && <span className="navbar__badge">{waiting}</span>}</Link>
                  )}
                  <div className="navbar__dropdown-divider" />
                  <button className="navbar__dropdown-item navbar__dropdown-item--danger" onClick={handleLogout}>
                    🚪 {t('Sign Out')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="navbar__auth-btns">
              <button className="btn btn-ghost btn-sm" onClick={() => dispatch(openAuthModal('login'))}>{t('Sign In')}</button>
              <button className="btn btn-gold btn-sm" onClick={() => dispatch(openAuthModal('register'))}>{t('Join Free')}</button>
            </div>
          )}

          {/* Mobile hamburger */}
          <button
            className={`navbar__hamburger ${mobileOpen ? 'navbar__hamburger--open' : ''}`}
            onClick={() => setMobileOpen(p => !p)}
            aria-label={t('Toggle menu')}
          >
            <span /><span /><span />
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="navbar__mobile">
          {navLinks.map(l => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.exact}
              className={({ isActive }) => `navbar__mobile-link ${isActive ? 'navbar__mobile-link--active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              {l.label}
            </NavLink>
          ))}
          {(user?.role === 'contributor' || user?.role === 'admin') && (
            <NavLink to="/contribute" className="navbar__mobile-link" onClick={() => setMobileOpen(false)}>{t('Submit a story')}</NavLink>
          )}
          {!user && (
            <div className="navbar__mobile-auth">
              <button className="btn btn-ghost btn-full" onClick={() => { dispatch(openAuthModal('login')); setMobileOpen(false); }}>{t('Sign In')}</button>
              <button className="btn btn-gold btn-full" onClick={() => { dispatch(openAuthModal('register')); setMobileOpen(false); }}>{t('Join Free')}</button>
            </div>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
