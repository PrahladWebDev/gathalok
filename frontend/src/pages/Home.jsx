import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchFeatured, fetchTrending } from '../store/slices/storySlice';
import { openAuthModal } from '../store/slices/uiSlice';
import StoryCard from '../components/story/StoryCard';
import api from '../utils/api';
import { CATEGORIES } from '../assets/data/categories';
import { COUNTRIES } from '../assets/data/countries';
import { getRealmImage, getCategoryImage } from '../assets/data/localImages';
import LiveHero from '../components/home/LiveHero';
import { useI18n } from '../i18n';
import './Home.css';

/* ─── Static data ─────────────────────────────────────────── */

const VOICES = [
  { quote: 'My grandmother told me the same story about the weeping woman near our well. Finding it here made me weep too.', name: 'Priya R.', loc: 'Jaipur, India' },
  { quote: 'I had never heard of these spirits outside my village. This archive taught me they appear in different countries too.', name: 'Arjun M.', loc: 'Mysuru, India' },
  { quote: 'A researcher finally taking indigenous folklore seriously. This is what preservation looks like.', name: 'Meera T.', loc: 'Shillong, India' },
];

const PROCESS = [
  { icon: '📖', step: 'Read', desc: 'Explore reviewed stories from every corner of the world.' },
  { icon: '✍️', step: 'Contribute', desc: 'Submit a legend from your region, family, or culture.' },
  { icon: '🔍', step: 'Review', desc: 'Our editorial team verifies and contextualises each story.' },
  { icon: '🌍', step: 'Preserve', desc: 'Approved stories join the living archive forever.' },
];

/* ─── Animated counter ────────────────────────────────────── */
function useCounter(target, duration = 1800) {
  const [count, setCount] = useState(0);
  const raf = useRef();
  const start = useRef();
  useEffect(() => {
    start.current = null;
    const step = (ts) => {
      if (!start.current) start.current = ts;
      const progress = Math.min((ts - start.current) / duration, 1);
      setCount(Math.floor(progress * target));
      if (progress < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, duration]);
  return count;
}

/* ─── Typewriter ──────────────────────────────────────────── */
const PHRASES = ['Sacred Places', 'Ghost Stories', 'Tribal Legends', 'Ancient Curses', 'Living Myths'];
function Typewriter() {
  const { t } = useI18n();
  const [idx, setIdx] = useState(0);
  const [displayed, setDisplayed] = useState('');
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    const full = t(PHRASES[idx]);
    if (!deleting && displayed.length < full.length) {
      const t = setTimeout(() => setDisplayed(full.slice(0, displayed.length + 1)), 60);
      return () => clearTimeout(t);
    }
    if (!deleting && displayed.length === full.length) {
      const t = setTimeout(() => setDeleting(true), 1800);
      return () => clearTimeout(t);
    }
    if (deleting && displayed.length > 0) {
      const t = setTimeout(() => setDisplayed(displayed.slice(0, -1)), 35);
      return () => clearTimeout(t);
    }
    if (deleting && displayed.length === 0) {
      setDeleting(false);
      setIdx(i => (i + 1) % PHRASES.length);
    }
  }, [displayed, deleting, idx, t]);
  return (
    <span className="hero__typewriter">
      {displayed}<span className="hero__cursor">|</span>
    </span>
  );
}

/* ─── Mandala SVG ─────────────────────────────────────────── */
function Mandala({ className }) {
  return (
    <svg className={className} viewBox="0 0 400 400" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="200" cy="200" r="190" stroke="rgba(183,140,62,0.08)" strokeWidth="1"/>
      <circle cx="200" cy="200" r="170" stroke="rgba(183,140,62,0.06)" strokeWidth="1"/>
      <circle cx="200" cy="200" r="150" stroke="rgba(183,140,62,0.1)" strokeWidth="0.5"/>
      {Array.from({length: 16}).map((_, i) => {
        const a = (i * 360 / 16) * Math.PI / 180;
        const a2 = ((i + 0.5) * 360 / 16) * Math.PI / 180;
        const x1 = 200 + 170 * Math.cos(a); const y1 = 200 + 170 * Math.sin(a);
        const x2 = 200 + 130 * Math.cos(a2); const y2 = 200 + 130 * Math.sin(a2);
        const x3 = 200 + 170 * Math.cos(a + Math.PI / 8); const y3 = 200 + 170 * Math.sin(a + Math.PI / 8);
        return <path key={i} d={`M200 200 L${x1} ${y1} L${x2} ${y2} L${x3} ${y3}Z`} fill="rgba(183,140,62,0.04)" stroke="rgba(183,140,62,0.15)" strokeWidth="0.5"/>;
      })}
      {Array.from({length: 8}).map((_, i) => {
        const a = (i * 45) * Math.PI / 180;
        const x1 = 200 + 100 * Math.cos(a); const y1 = 200 + 100 * Math.sin(a);
        const cx1 = 200 + 80 * Math.cos(a - 0.3); const cy1 = 200 + 80 * Math.sin(a - 0.3);
        const cx2 = 200 + 80 * Math.cos(a + 0.3); const cy2 = 200 + 80 * Math.sin(a + 0.3);
        return <path key={i} d={`M200 200 Q${cx1} ${cy1} ${x1} ${y1} Q${cx2} ${cy2} 200 200`} fill="rgba(183,140,62,0.07)" stroke="rgba(183,140,62,0.2)" strokeWidth="0.5"/>;
      })}
      {Array.from({length: 24}).map((_, i) => {
        const a = (i * 15) * Math.PI / 180;
        const x = 200 + 115 * Math.cos(a); const y = 200 + 115 * Math.sin(a);
        return <circle key={i} cx={x} cy={y} r="1.5" fill="rgba(183,140,62,0.3)"/>;
      })}
      <circle cx="200" cy="200" r="24" fill="rgba(183,140,62,0.05)" stroke="rgba(183,140,62,0.3)" strokeWidth="1"/>
      <circle cx="200" cy="200" r="10" fill="rgba(183,140,62,0.15)"/>
      <circle cx="200" cy="200" r="4" fill="rgba(183,140,62,0.6)"/>
    </svg>
  );
}

/* ─── Main Component ──────────────────────────────────────── */
const Home = () => {
  const { t, lang } = useI18n();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { featured, trending } = useSelector(s => s.stories);
  const { user } = useSelector(s => s.auth);

  const [recent, setRecent] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeVoice, setActiveVoice] = useState(0);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const statsRef = useRef();
  const [statsVisible, setStatsVisible] = useState(false);
  const [countryCounts, setCountryCounts] = useState({});

  // Real numbers from the archive
  const totalStories = Object.values(countryCounts).reduce((sum, n) => sum + (n || 0), 0);
  const totalCountries = Object.values(countryCounts).filter(n => n > 0).length;
  const storiesCount = useCounter(statsVisible ? totalStories : 0, 1600);
  const countriesCount = useCounter(statsVisible ? totalCountries : 0, 1000);

  useEffect(() => {
    dispatch(fetchFeatured(lang));
    dispatch(fetchTrending(lang));
    api.get('/stories', { params: { limit: 6, sort: '-createdAt', lang } })
      .then(r => setRecent(r.data.data)).catch(() => {});
    const timer = setTimeout(() => setHeroLoaded(true), 100);
    return () => clearTimeout(timer);
  }, [dispatch, lang]);

  // Real tale counts for the country cards (cards still show without them)
  useEffect(() => {
    api.get('/countries/stats').then(r => {
      const map = {};
      (r.data.data || []).forEach(c => { map[c._id] = c.storyCount; });
      setCountryCounts(map);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setStatsVisible(true); }, { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const t = setInterval(() => setActiveVoice(v => (v + 1) % VOICES.length), 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!featured.length) return;
    const t = setInterval(() => setCarouselIdx(i => (i + 1) % Math.min(featured.length, 5)), 5000);
    return () => clearInterval(t);
  }, [featured.length]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) navigate(`/explore?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const heroStory = featured[carouselIdx] || featured[0];
  const heroCover = heroStory?.coverImage?.url;

  return (
    <div className={`home ${heroLoaded ? 'home--loaded' : ''}`}>

      {/* ══════════════════════════════════════════════════════
          HERO — Full image with text below
      ══════════════════════════════════════════════════════ */}
      <section className="lp-hero">
        <div className="lp-hero__image-wrapper">
          {heroCover
            ? <img src={heroCover} alt="GathaLok Hero Banner" className="lp-hero__image" />
            : <LiveHero alt="GathaLok Hero Banner" className="lp-hero__image" />}
        </div>
        
        {/* Text content below the image */}
        <div className="lp-hero__content-wrapper">
          <div className="container">
            <div className="lp-hero__text-content">
              <p className="lp-hero__eyebrow">
                <span className="lp-hero__eyebrow-line" />
                {t('World Folklore Archive')}
                <span className="lp-hero__eyebrow-line" />
              </p>

              <h1 className="lp-hero__title">
                {t('Every village holds a ghost.')}<br />
                <span className="lp-hero__title-gold">{t('We keep them alive.')}</span>
              </h1>

              <p className="lp-hero__subtitle">
                {t('Discover')} <Typewriter /> {t('from countries around the world —')}<br className="lp-hero__br"/>
                {t('preserved by the communities who lived them.')}
              </p>

              <form className="lp-hero__search" onSubmit={handleSearch}>
                <span className="lp-hero__search-icon">🔍</span>
                <input
                  className="lp-hero__search-input"
                  placeholder={t('Search: Bhangarh, Vetala, Sundarbans…')}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                <button type="submit" className="btn btn-gold lp-hero__search-btn">{t('Search')}</button>
              </form>

              <div className="lp-hero__actions">
                <Link to="/explore" className="lp-hero__cta-primary">
                  {t('Explore Archive')}
                  <span className="lp-hero__cta-arrow">→</span>
                </Link>
                <Link to="/map" className="lp-hero__cta-secondary">🗺 {t('World Map')}</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          STATS — Animated counters
      ══════════════════════════════════════════════════════ */}
      <div className="lp-stats" ref={statsRef}>
        <div className="container lp-stats__inner">
          <div className="lp-stats__item">
            <span className="lp-stats__num">{storiesCount.toLocaleString()}</span>
            <span className="lp-stats__label">{t('Stories Archived')}</span>
          </div>
          <div className="lp-stats__sep" />
          <div className="lp-stats__item">
            <span className="lp-stats__num">{countriesCount}</span>
            <span className="lp-stats__label">{t('Countries Covered')}</span>
          </div>
          <div className="lp-stats__sep" />
          <div className="lp-stats__item">
            <span className="lp-stats__num">{CATEGORIES.length}</span>
            <span className="lp-stats__label">{t('Story Categories')}</span>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════
          TRENDING — Asymmetric editorial grid
      ══════════════════════════════════════════════════════ */}
      {trending.length > 0 && (
        <section className="lp-section lp-trending">
          <div className="container">
            <header className="lp-section__header">
              <div className="lp-section__label">{t('This Week')}</div>
              <h2 className="lp-section__title">{t('Trending Tales')}</h2>
              <Link to="/explore?sort=-views" className="lp-section__link">{t('View all →')}</Link>
            </header>
            <div className="lp-trending__grid">
              {trending.slice(0, 5).map((s, i) => (
                <div key={s._id} className={`lp-trending__cell lp-trending__cell--${i}`}>
                  <StoryCard story={s} size={i === 0 ? 'large' : 'normal'} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════
          COUNTRIES — Horizontal scroll with glow cards
      ══════════════════════════════════════════════════════ */}
      <section className="lp-section lp-states">
        <div className="container">
          <header className="lp-section__header">
            <div className="lp-section__label">{t('Explore by Region')}</div>
            <h2 className="lp-section__title">{t('Journey Across the World')}</h2>
            <Link to="/map" className="lp-section__link">{t('Open Map →')}</Link>
          </header>
        </div>
        <div className="lp-states__scroll-wrap">
          <div className="lp-states__track">
            {[0, 1].map(copy => COUNTRIES.map(country => {
              const photo = getRealmImage(country.name);
              const count = countryCounts[country.name];
              return (
                <Link
                  key={`${country.name}-${copy}`}
                  to={`/countries/${encodeURIComponent(country.name)}`}
                  className="lp-state-card"
                  aria-hidden={copy === 1 ? 'true' : undefined}
                  tabIndex={copy === 1 ? -1 : undefined}
                >
                  {photo && <img className="lp-state-card__img" src={photo} alt="" loading="lazy" draggable="false" />}
                  <div className="lp-state-card__shade" />
                  {count !== undefined && (
                    <span className="lp-state-card__count">{count ? `${count} ${count === 1 ? t('tale') : t('tales')}` : t('No tales yet')}</span>
                  )}
                  <span className="lp-state-card__bottom">
                    <img
                      className="lp-state-card__flag"
                      src={`https://flagcdn.com/w40/${country.code.toLowerCase()}.png`}
                      alt=""
                      width="26"
                      height="19"
                      onError={e => { e.currentTarget.style.display = 'none'; }}
                    />
                    <span className="lp-state-card__name">{t(country.name)}</span>
                  </span>
                  <span className="lp-state-card__arrow">→</span>
                </Link>
              );
            }))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          CATEGORIES — big round pictures with a coloured glow
      ══════════════════════════════════════════════════════ */}
      <section className="lp-section lp-categories">
        <div className="container">
          <header className="lp-section__header">
            <div className="lp-section__label">{t('Discover')}</div>
            <h2 className="lp-section__title">{t('Browse by Category')}</h2>
          </header>
          <div className="lp-cat-grid">
            {CATEGORIES.map(cat => {
              const photo = getCategoryImage(cat.slug);
              return (
                <Link
                  key={cat.slug}
                  to={`/explore?category=${cat.slug}`}
                  className="lp-cat-card"
                  style={{ '--cat': cat.color }}
                >
                  <span className="lp-cat-card__circle">
                    {photo
                      ? <img src={photo} alt="" loading="lazy" draggable="false" />
                      : <span className="lp-cat-card__icon">{cat.icon}</span>}
                  </span>
                  <span className="lp-cat-card__name">{t(cat.name)}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          VOICES — Community testimonials
      ══════════════════════════════════════════════════════ */}
      <section className="lp-voices">
        <Mandala className="lp-voices__mandala" />
        <div className="container lp-voices__inner">
          <div className="lp-section__label lp-voices__label">{t('From Our Community')}</div>
          <div className="lp-voices__stage">
            {VOICES.map((v, i) => (
              <div
                key={i}
                className={`lp-voice ${i === activeVoice ? 'lp-voice--active' : i === (activeVoice + VOICES.length - 1) % VOICES.length ? 'lp-voice--prev' : 'lp-voice--next'}`}
              >
                <p className="lp-voice__quote">“{t(v.quote)}”</p>
                <div className="lp-voice__credit">
                  <span className="lp-voice__name">{v.name}</span>
                  <span className="lp-voice__loc">📍 {v.loc}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="lp-voices__dots">
            {VOICES.map((_, i) => (
              <button
                key={i}
                className={`lp-voices__dot ${i === activeVoice ? 'lp-voices__dot--active' : ''}`}
                onClick={() => setActiveVoice(i)}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          HOW IT WORKS
      ══════════════════════════════════════════════════════ */}
      <section className="lp-section lp-how">
        <div className="container">
          <header className="lp-section__header lp-section__header--center">
            <div className="lp-section__label">{t('The Archive')}</div>
            <h2 className="lp-section__title">{t('How Preservation Works')}</h2>
          </header>
          <div className="lp-how__steps">
            {PROCESS.map((p, i) => (
              <div key={i} className="lp-how__step">
                <div className="lp-how__step-num">0{i + 1}</div>
                <div className="lp-how__step-icon">{p.icon}</div>
                <h3 className="lp-how__step-title">{t(p.step)}</h3>
                <p className="lp-how__step-desc">{t(p.desc)}</p>
                {i < PROCESS.length - 1 && <div className="lp-how__connector" />}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          RECENT — Grid of 6
      ══════════════════════════════════════════════════════ */}
      {recent.length > 0 && (
        <section className="lp-section">
          <div className="container">
            <header className="lp-section__header">
              <div className="lp-section__label">{t('Fresh from the Archives')}</div>
              <h2 className="lp-section__title">{t('Recently Added')}</h2>
              <Link to="/explore?sort=-createdAt" className="lp-section__link">{t('View all →')}</Link>
            </header>
            <div className="grid-3">
              {recent.map(s => <StoryCard key={s._id} story={s} />)}
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════
          FINAL CTA — Full-bleed atmospheric
      ══════════════════════════════════════════════════════ */}
      <section className="lp-cta">
        <Mandala className="lp-cta__mandala" />
        <div className="container lp-cta__inner">
          <p className="lp-cta__eyebrow">✦ {t('Join the Archive')} ✦</p>
          <h2 className="lp-cta__title">
            {t('Your village has a story')}<br />
            {t('the world should hear.')}
          </h2>
          <p className="lp-cta__body">
            {t('Every family holds a legend passed through generations. Every region has a haunting no outsider has written down. Help us preserve oral heritage from around the world before the last teller falls silent.')}
          </p>
          <div className="lp-cta__actions">
            {user ? (
              <Link to="/contribute" className="lp-cta__btn-primary">{t('Share Your Story →')}</Link>
            ) : (
              <>
                <button className="lp-cta__btn-primary" onClick={() => dispatch(openAuthModal('register'))}>
                  {t('Create Free Account')}
                </button>
                <Link to="/explore" className="lp-cta__btn-secondary">{t('Browse First')}</Link>
              </>
            )}
          </div>
        </div>
      </section>

    </div>
  );
};

export default Home;
