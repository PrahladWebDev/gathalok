import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import './Footer.css';

const Footer = () => {
  const { t } = useI18n();
  return (
  <footer className="footer">
    <div className="container">
      <div className="footer__grid">
        {/* Brand */}
        <div className="footer__brand">
          <Link to="/" className="footer__logo">
            <span className="footer__logo-symbol">॥</span>
            <span className="footer__logo-text">GathaLok</span>
          </Link>
          <p className="footer__tagline">
            {t("Preserving the world's folklore, myths, and oral traditions for generations to come. Every story matters.")}
          </p>
          <div className="footer__badge">
            <span>🌍 {t('Made with love for storytellers everywhere')}</span>
          </div>
        </div>

        {/* Explore */}
        <div className="footer__col">
          <h4 className="footer__col-title">{t('Explore')}</h4>
          <nav className="footer__links">
            <Link to="/explore">{t('All Stories')}</Link>
            <Link to="/map">{t('World Map')}</Link>
            <Link to="/leaderboard">{t('Leaderboard')}</Link>
            <Link to="/explore?category=ghost-stories">{t('Ghost Stories')}</Link>
            <Link to="/explore?category=mythological-creatures">{t('Mythological Creatures')}</Link>
          </nav>
        </div>

        {/* Popular Countries */}
        <div className="footer__col">
          <h4 className="footer__col-title">{t('Popular Countries')}</h4>
          <nav className="footer__links">
            {['India', 'Mexico', 'Ireland', 'Japan', 'Egypt', 'Greece'].map(c => (
              <Link key={c} to={`/countries/${encodeURIComponent(c)}`}>{c}</Link>
            ))}
          </nav>
        </div>

        {/* Contribute */}
        <div className="footer__col">
          <h4 className="footer__col-title">{t('Contribute')}</h4>
          <nav className="footer__links">
            <Link to="/contribute">{t('Submit a Story')}</Link>
            <Link to="/profile">{t('Your Profile')}</Link>
            <Link to="/bookmarks">{t('Bookmarks')}</Link>
          </nav>
        </div>
      </div>

      <div className="footer__bottom">
        <p className="footer__copy">© {new Date().getFullYear()} GathaLok. {t('Built with React, Node.js & MongoDB.')}</p>
        <p className="footer__quote">“{t('Stories are the threads that weave civilization.')}” — {t('Ancient Indian Proverb')}</p>
      </div>
    </div>
  </footer>
  );
};

export default Footer;
