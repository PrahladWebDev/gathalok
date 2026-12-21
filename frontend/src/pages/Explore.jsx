import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import StoryCard from '../components/story/StoryCard';
import api from '../utils/api';
import { COUNTRIES } from '../assets/data/countries';
import { CATEGORIES } from '../assets/data/categories';
import { useI18n } from '../i18n';
import './Explore.css';

const SORTS = [
  { value: '-createdAt',     label: 'Newest' },
  { value: '-views',         label: 'Most Viewed' },
  { value: '-averageRating', label: 'Highest Rated' },
  { value: 'title',          label: 'A–Z' },
]; // labels are passed through t() where they are shown

const Explore = () => {
  const { t, lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const [stories, setStories] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);

  const search   = searchParams.get('search')   || '';
  const country  = searchParams.get('country')  || '';
  const category = searchParams.get('category') || '';
  const tag      = searchParams.get('tag')      || '';
  const sort     = searchParams.get('sort')      || '-createdAt';
  const page     = Number(searchParams.get('page') || 1);

  // Local search input state — debounced before hitting URL/API
  const [searchInput, setSearchInput] = useState(search);
  const debounceRef = useRef(null);

  // Sync local input if URL param changes externally (e.g. clear filters)
  useEffect(() => { setSearchInput(search); }, [search]);

  // Uses the newest URL (not the one from when the key was pressed), so a
  // filter picked while the search box is still waiting is not lost.
  const updateParam = (key, value) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value); else next.delete(key);
      next.delete('page');
      return next;
    });
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      updateParam('search', val);
    }, 500);
  };

  // Every request gets a number; an answer for an older number is ignored,
  // so a slow earlier search can never replace the newer results.
  const reqId = useRef(0);
  const fetchStories = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const params = { page, limit: 12, sort, lang };
      if (search) params.search = search;
      if (country) params.country = country;
      if (category) params.category = category;
      if (tag) params.tag = tag;
      const res = await api.get('/stories', { params });
      if (id !== reqId.current) return;
      setStories(res.data.data);
      setPagination(res.data.pagination);
    } catch (_) {
      if (id !== reqId.current) return;
      setStories([]);
    }
    setLoading(false);
  }, [search, country, category, tag, sort, page, lang]);

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  const setPage = (p) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', p);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearFilters = () => setSearchParams({});

  const hasFilters = search || country || category || tag || sort !== '-createdAt';

  return (
    <div className="explore">
      {/* Top bar */}
      <div className="explore__topbar">
        <div className="container">
          <h1 className="explore__title">{t('Explore Stories')}</h1>
          <p className="explore__subtitle">
            {pagination ? t('{n} stories from around the world', { n: pagination.total.toLocaleString() }) : t('Searching the archives…')}
          </p>
        </div>
      </div>

      <div className="container">
        <div className="explore__layout">
          {/* Sidebar Filters */}
          <aside className="explore__sidebar">
            <div className="explore__filter-section">
              <div className="explore__filter-header">
                <h3>{t('Filters')}</h3>
                {hasFilters && (
                  <button className="explore__clear-btn" onClick={clearFilters}>{t('Clear all')}</button>
                )}
              </div>

              {/* Search */}
              <div className="explore__filter-group">
                <label className="form-label">{t('Search')}</label>
                <input
                  className="form-input"
                  placeholder={t('Title, creature, place…')}
                  value={searchInput}
                  onChange={handleSearchChange}
                />
              </div>

              {/* Sort */}
              <div className="explore__filter-group">
                <label className="form-label">{t('Sort By')}</label>
                <select className="form-select" value={sort} onChange={e => updateParam('sort', e.target.value)}>
                  {SORTS.map(s => <option key={s.value} value={s.value}>{t(s.label)}</option>)}
                </select>
              </div>

              {/* Country */}
              <div className="explore__filter-group">
                <label className="form-label">{t('Country')}</label>
                <select className="form-select" value={country} onChange={e => updateParam('country', e.target.value)}>
                  <option value="">{t('All Countries')}</option>
                  {COUNTRIES.map(c => (
                    <option key={c.code} value={c.name}>{c.emoji} {t(c.name)}</option>
                  ))}
                </select>
              </div>

              {/* Category */}
              <div className="explore__filter-group">
                <label className="form-label">{t('Category')}</label>
                <div className="explore__cat-list">
                  <button
                    className={`explore__cat-btn ${!category ? 'explore__cat-btn--active' : ''}`}
                    onClick={() => updateParam('category', '')}
                  >{t('All')}</button>
                  {CATEGORIES.map(c => (
                    <button
                      key={c.slug}
                      className={`explore__cat-btn ${category === c.slug ? 'explore__cat-btn--active' : ''}`}
                      onClick={() => updateParam('category', category === c.slug ? '' : c.slug)}
                    >
                      {c.icon} {t(c.name)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Results */}
          <main className="explore__results">
            {/* Active filters */}
            {hasFilters && (
              <div className="explore__active-filters">
                {search   && <span className="explore__filter-chip">🔍 "{search}" <button onClick={() => updateParam('search', '')}>✕</button></span>}
                {country  && <span className="explore__filter-chip">📍 {t(country)} <button onClick={() => updateParam('country', '')}>✕</button></span>}
                {category && <span className="explore__filter-chip">🏷 {t(CATEGORIES.find(c => c.slug === category)?.name || category)} <button onClick={() => updateParam('category', '')}>✕</button></span>}
                {tag      && <span className="explore__filter-chip">#{tag} <button onClick={() => updateParam('tag', '')}>✕</button></span>}
              </div>
            )}

            {loading ? (
              <div className="loading-screen">
                <div className="spinner" />
                <p>{t('Searching the archives…')}</p>
              </div>
            ) : stories.length === 0 ? (
              <div className="empty-state">
                <div className="icon">🌑</div>
                <h3>{t('No stories found')}</h3>
                <p>{t('Try adjusting your filters or search for something else.')}</p>
                <button className="btn btn-gold" style={{ margin: '1rem auto 0' }} onClick={clearFilters}>{t('Clear Filters')}</button>
              </div>
            ) : (
              <>
                <div className="explore__grid">
                  {stories.map(s => <StoryCard key={s._id} story={s} />)}
                </div>

                {/* Pagination */}
                {pagination && pagination.pages > 1 && (
                  <div className="explore__pagination">
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPage(page - 1)}
                      disabled={page <= 1}
                    >{t('← Prev')}</button>
                    <div className="explore__page-nums">
                      {Array.from({ length: Math.min(pagination.pages, 7) }, (_, i) => {
                        const p = i + 1;
                        return (
                          <button
                            key={p}
                            className={`explore__page-num ${p === page ? 'explore__page-num--active' : ''}`}
                            onClick={() => setPage(p)}
                          >{p}</button>
                        );
                      })}
                    </div>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPage(page + 1)}
                      disabled={page >= pagination.pages}
                    >{t('Next →')}</button>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Explore;
