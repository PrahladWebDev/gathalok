import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import api from '../utils/api';
import { setPreferredLanguage } from '../store/slices/authSlice';
import hi from './hi';

/*
 * Website language. English text is the key; a missing key shows the English text itself.
 *   const { t, lang, setLang } = useI18n();
 *   t('Explore Stories')            → 'कहानियाँ खोजें' in Hindi
 *   t('{n} stories', { n: 5 })      → '5 कहानियाँ'
 */
export const LANGUAGES = [{ code: 'en', label: 'English' }, { code: 'hi', label: 'हिन्दी' }];
const DICTIONARIES = { en: {}, hi };
const KEY = 'gathalok_lang';

const clean = (v) => (v === 'hi' || v === 'en' ? v : null);
const stored = () => { try { return clean(localStorage.getItem(KEY)); } catch { return null; } };
const fromBrowser = () => (typeof navigator !== 'undefined' && /^hi\b/i.test(navigator.language || '') ? 'hi' : 'en');

const translate = (lang, key, vars) => {
  let text = (DICTIONARIES[lang] && DICTIONARIES[lang][key]) || key;
  if (vars) Object.keys(vars).forEach((k) => { text = text.split(`{${k}}`).join(String(vars[k])); });
  return text;
};

const I18nContext = createContext({ lang: 'en', setLang: () => {}, t: (k, v) => translate('en', k, v) });

export const I18nProvider = ({ children }) => {
  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth);
  const [lang, setLangState] = useState(() => stored() || 'en');

  // <html lang> and the Devanagari fonts follow the chosen language. (A story page sets <html lang> to the story's language while it is open.)
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dataset.ui = lang; }, [lang]);

  const setLang = useCallback((next) => {
    const l = clean(next); if (!l) return;
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
    // Logged-in readers keep their choice on every device.
    if (user && user.preferredLanguage !== l) {
      dispatch(setPreferredLanguage(l));
      api.patch('/auth/me', { preferredLanguage: l }).catch(() => {});
    }
  }, [user, dispatch]);

  // After sign in: a choice made on this device wins; with none, the saved profile choice is used.
  const userId = user?._id;
  useEffect(() => {
    if (!userId) return;
    const local = stored();
    if (local) {
      if (local !== user.preferredLanguage) { dispatch(setPreferredLanguage(local)); api.patch('/auth/me', { preferredLanguage: local }).catch(() => {}); }
    } else if (clean(user.preferredLanguage) && user.preferredLanguage !== lang) {
      setLangState(user.preferredLanguage);
    }
  }, [userId]);

  // First visit with no saved choice: a Hindi browser starts in Hindi.
  useEffect(() => { if (!stored() && !userId && fromBrowser() === 'hi') setLangState('hi'); }, [userId]);

  const value = useMemo(() => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);
