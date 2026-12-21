import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setTheme } from '../../store/slices/uiSlice';
import { useI18n } from '../../i18n';

/** Switches between the dark and the light page. The choice is remembered in this browser. */
const ThemeToggle = ({ className = '', label = false }) => {
  const theme = useSelector((s) => s.ui.theme);
  const dispatch = useDispatch();
  const next = theme === 'dark' ? 'light' : 'dark';
  const { t } = useI18n();
  const tip = next === 'light' ? t('Switch to light theme') : t('Switch to dark theme');
  return (
    <button type="button" className={`theme-toggle ${className}`} onClick={() => dispatch(setTheme(next))} title={tip} aria-label={tip}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {theme === 'dark'
          ? <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400" />
          : <path d="M20.500 14.500A8.500 8.500 0 0 1 9.500 3.500a8.500 8.500 0 1 0 11 11z" />}
      </svg>
      {label && <span>{next === 'light' ? t('Light theme') : t('Dark theme')}</span>}
    </button>
  );
};

export default ThemeToggle;
