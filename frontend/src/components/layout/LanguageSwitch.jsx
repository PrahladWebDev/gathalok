import React from 'react';
import { useI18n, LANGUAGES } from '../../i18n';

/** English / हिन्दी switch. The choice is remembered in this browser and, when signed in, in the profile. */
const LanguageSwitch = ({ className = '' }) => {
  const { lang, setLang, t } = useI18n();
  return (
    <div className={`lang-switch ${className}`} role="group" aria-label={t('Language')}>
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          className={`lang-switch__btn ${lang === l.code ? 'lang-switch__btn--active' : ''}`}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
        >{l.label}</button>
      ))}
    </div>
  );
};

export default LanguageSwitch;
