import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { useI18n } from '../i18n';
import { getCategory } from '../assets/data/categories';
import './Leaderboard.css';

const Leaderboard = () => {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('readers');
  const [loading, setLoading] = useState(true);
  const { t, lang } = useI18n();

  useEffect(() => {
    api.get('/leaderboard', { params: { lang } }).then(r => setData(r.data.data)).catch(() => {}).finally(() => setLoading(false));
  }, [lang]);

  const TABS = [
    { id: 'readers',      label: `📚 ${t('Top Readers')}` },
    { id: 'contributors', label: `✍️ ${t('Top Contributors')}` },
    { id: 'stories',      label: `🔥 ${t('Most Popular Stories')}` },
  ];

  if (loading) return (
    <div style={{ paddingTop: '80px' }}>
      <div className="loading-screen"><div className="spinner" /><p>{t('Consulting the archives…')}</p></div>
    </div>
  );

  return (
    <div className="leaderboard">
      <div className="leaderboard__header">
        <div className="container">
          <p className="section-eyebrow">{t('Hall of Fame')}</p>
          <h1>{t('Leaderboard')}</h1>
          <p className="leaderboard__subtitle">{t('The most devoted seekers and storytellers of world folklore.')}</p>
        </div>
      </div>

      <div className="container">
        <div className="leaderboard__tabs">
          {TABS.map(tb => (
            <button
              key={tb.id}
              className={`leaderboard__tab ${tab === tb.id ? 'leaderboard__tab--active' : ''}`}
              onClick={() => setTab(tb.id)}
            >{tb.label}</button>
          ))}
        </div>

        {/* Top Readers */}
        {tab === 'readers' && data?.topReaders && (
          <div className="leaderboard__list">
            {data.topReaders.map((u, i) => (
              <div key={u._id} className={`leaderboard__item ${i < 3 ? 'leaderboard__item--podium' : ''}`}>
                <div className={`leaderboard__rank leaderboard__rank--${i + 1}`}>
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                </div>
                <div className="leaderboard__avatar">
                  {u.avatar?.url
                    ? <img src={u.avatar.url} alt={u.name} />
                    : <div className="leaderboard__avatar-fallback">{u.name?.[0]}</div>
                  }
                </div>
                <div className="leaderboard__user-info">
                  {(u.role === 'contributor' || u.role === 'admin')
                    ? (
                      <Link to={`/u/${u.username}`} className="leaderboard__user-link">
                        <p className="leaderboard__user-name">{u.name}</p>
                      </Link>
                    )
                    : <p className="leaderboard__user-name">{u.name}</p>}
                  <p className="leaderboard__user-handle">@{u.username}</p>
                </div>
                <div className="leaderboard__user-stats">
                  <div className="leaderboard__user-stat">
                    <span>{u.storiesRead || 0}</span>
                    <span>{t('Stories Read')}</span>
                  </div>
                  <div className="leaderboard__user-stat">
                    <span>{u.countriesExplored?.length || 0}</span>
                    <span>{t('Countries')}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Top Contributors */}
        {tab === 'contributors' && data?.topContributors && (
          <div className="leaderboard__list">
            {data.topContributors.map((u, i) => (
              <div key={u._id} className={`leaderboard__item ${i < 3 ? 'leaderboard__item--podium' : ''}`}>
                <div className={`leaderboard__rank leaderboard__rank--${i + 1}`}>
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                </div>
                <div className="leaderboard__avatar">
                  {u.avatar?.url
                    ? <img src={u.avatar.url} alt={u.name} />
                    : <div className="leaderboard__avatar-fallback">{u.name?.[0]}</div>
                  }
                </div>
                <div className="leaderboard__user-info">
                  {(u.role === 'contributor' || u.role === 'admin')
                    ? (
                      <Link to={`/u/${u.username}`} className="leaderboard__user-link">
                        <p className="leaderboard__user-name">{u.name}</p>
                      </Link>
                    )
                    : <p className="leaderboard__user-name">{u.name}</p>}
                  <p className="leaderboard__user-handle">@{u.username}</p>
                </div>
                <div className="leaderboard__user-stats">
                  <div className="leaderboard__user-stat">
                    <span>{u.storiesWritten || 0}</span>
                    <span>{t('Published')}</span>
                  </div>
                  <div className="leaderboard__user-stat">
                    <span>{u.totalLikesReceived || 0}</span>
                    <span>{t('Likes')}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Most Popular Stories */}
        {tab === 'stories' && data?.topStories && (
          <div className="leaderboard__stories-list">
            {data.topStories.map((story, i) => (
              <Link key={story._id} to={`/stories/${story.slug}`} className="leaderboard__story-item">
                <div className={`leaderboard__rank leaderboard__rank--${i + 1}`}>
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                </div>
                <div
                  className="leaderboard__story-img"
                  style={{
                    backgroundImage: story.coverImage?.url ? `url(${story.coverImage.url})` : undefined,
                    backgroundColor: 'var(--surface)',
                  }}
                />
                <div className="leaderboard__story-info">
                  <p className="leaderboard__story-cat">{getCategory(story.category)?.icon} {t(getCategory(story.category)?.name)}</p>
                  <h3 className="leaderboard__story-title" lang={story.translatedLang || undefined}>{story.title}</h3>
                  <p className="leaderboard__story-state">📍 {t(story.country)}</p>
                </div>
                <div className="leaderboard__story-stats">
                  <div className="leaderboard__user-stat">
                    <span>👁 {story.views?.toLocaleString() || 0}</span>
                    <span>{t('Views')}</span>
                  </div>
                  <div className="leaderboard__user-stat">
                    <span>★ {story.averageRating?.toFixed(1) || '—'}</span>
                    <span>{t('Rating')}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
