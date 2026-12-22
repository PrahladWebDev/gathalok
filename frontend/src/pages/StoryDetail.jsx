import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchStory } from '../store/slices/storySlice';
import { openAuthModal } from '../store/slices/uiSlice';
import api from '../utils/api';
import { SITE_URL, currentPageUrl } from '../utils/siteUrl';
import StoryCard from '../components/story/StoryCard';
import FollowButton from '../components/user/FollowButton';
import ListenBar from '../components/story/ListenBar';
import StoryContent from '../components/story/StoryContent';
import ReadingTools, { ReadingProgress, PartsList, readTextSize } from '../components/story/ReadingTools';
import { storyToHtml, htmlToWords, htmlForPage, readingMinutes } from '../components/story/storyFormat';
import { getCategory } from '../assets/data/categories';
import toast from 'react-hot-toast';
import { useI18n } from '../i18n';
import './StoryDetail.css';

const Stars = ({ value, interactive, onRate }) => (
  <div className={`stars-row ${interactive ? 'stars-row--interactive' : ''}`}>
    {[1,2,3,4,5].map(i => (
      <button
        key={i}
        className={`star-btn ${i <= value ? 'star-btn--filled' : ''}`}
        onClick={() => interactive && onRate && onRate(i)}
        disabled={!interactive}
        aria-label={`Rate ${i} star${i !== 1 ? 's' : ''}`}
      >★</button>
    ))}
  </div>
);

const CommentItem = ({ comment, onLike, onDelete, onReply, onReport, userId, storyId, depth = 0 }) => {
  const { t, lang } = useI18n();
  const [showReplyBox, setShowReplyBox] = React.useState(false);
  const [replyText, setReplyText] = React.useState('');
  const [replyLoading, setReplyLoading] = React.useState(false);
  const [replies, setReplies] = React.useState([]);
  const [showReplies, setShowReplies] = React.useState(false);
  const [loadingReplies, setLoadingReplies] = React.useState(false);
  const [repliesLoaded, setRepliesLoaded] = React.useState(false);
  const [replyCount, setReplyCount] = React.useState(comment.replyCount || 0);

  const fetchReplies = async () => {
    setLoadingReplies(true);
    try {
      const res = await api.get(`/comments/${storyId}`, { params: { parent: comment._id, limit: 50 } });
      setReplies(res.data.data || []);
      setRepliesLoaded(true);
      setShowReplies(true);
    } catch { toast.error(t('Failed to load replies.')); }
    setLoadingReplies(false);
  };

  const loadReplies = async () => {
    if (showReplies) { setShowReplies(false); return; }
    if (repliesLoaded) { setShowReplies(true); return; }
    fetchReplies();
  };

  // Likes and deletes of replies update this comment's own list.
  const likeReply = async (id) => {
    const count = await onLike(id);
    if (typeof count === 'number') setReplies(prev => prev.map(r => (r._id === id ? { ...r, likeCount: count } : r)));
  };
  const deleteReply = async (id) => {
    const ok = await onDelete(id);
    if (ok) {
      setReplies(prev => prev.filter(r => r._id !== id));
      setReplyCount(n => Math.max(0, n - 1));
    }
  };

  const submitReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setReplyLoading(true);
    try {
      const res = await api.post(`/comments/${storyId}`, { content: replyText, parent: comment._id });
      setReplyCount(n => n + 1);
      // Older replies not fetched yet: load them all (the new one is included).
      if (repliesLoaded) { setReplies(prev => [res.data.data, ...prev]); setShowReplies(true); }
      else await fetchReplies();
      setReplyText('');
      setShowReplyBox(false);
      if (onReply) onReply(comment._id);
      toast.success(t('Reply posted!'));
    } catch { toast.error(t('Failed to post reply.')); }
    setReplyLoading(false);
  };

  return (
    <div className={`comment ${depth > 0 ? 'comment--reply' : ''}`}>
      <div className="comment__avatar">
        {comment.author?.avatar?.url
          ? <img src={comment.author.avatar.url} alt={comment.author.name} />
          : <div className="comment__avatar-fallback">{comment.author?.name?.[0]?.toUpperCase() || '?'}</div>
        }
      </div>
      <div className="comment__body">
        <div className="comment__header">
          <span className="comment__author">{comment.author?.name || t('Anonymous')}</span>
          <span className="comment__date">{new Date(comment.createdAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        <p className="comment__content">{comment.content}</p>
        <div className="comment__actions">
          <button className="comment__like-btn" onClick={() => onLike(comment._id)}>
            ♥ {comment.likeCount || 0}
          </button>
          {userId && depth === 0 && (
            <button className="comment__reply-btn" onClick={() => setShowReplyBox(v => !v)}>
              ↩ {t('Reply')}
            </button>
          )}
          {replyCount > 0 && depth === 0 && (
            <button className="comment__show-replies-btn" onClick={loadReplies} disabled={loadingReplies}>
              {loadingReplies ? '…' : showReplies ? `▲ ${t('Hide replies')}` : `▼ ${replyCount === 1 ? t('1 reply') : t('{n} replies', { n: replyCount })}`}
            </button>
          )}
          {userId && userId !== comment.author?._id && (
            <button className="comment__report-btn" onClick={() => onReport && onReport(comment._id, 'comment')} title={t('Report comment')}>
              ⚑ {t('Report')}
            </button>
          )}
          {userId === comment.author?._id && (
            <button className="comment__delete-btn" onClick={() => onDelete(comment._id)}>{t('Delete')}</button>
          )}
        </div>

        {showReplyBox && (
          <form className="comment__reply-form" onSubmit={submitReply}>
            <textarea
              className="form-textarea comment__reply-textarea"
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              placeholder={t('Write a reply…')}
              rows={2}
            />
            <div className="comment__reply-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowReplyBox(false)}>{t('Cancel')}</button>
              <button type="submit" className="btn btn-gold btn-sm" disabled={!replyText.trim() || replyLoading}>
                {replyLoading ? t('Posting…') : t('Reply')}
              </button>
            </div>
          </form>
        )}

        {showReplies && replies.length > 0 && (
          <div className="comment__replies">
            {replies.map(r => (
              <CommentItem
                key={r._id}
                comment={r}
                onLike={likeReply}
                onDelete={deleteReply}
                onReport={onReport}
                userId={userId}
                storyId={storyId}
                depth={1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const StoryDetail = () => {
  const { slug } = useParams();
  const dispatch = useDispatch();
  const { current: story, loading, error } = useSelector(s => s.stories);
  const { user } = useSelector(s => s.auth);
  const { t, lang: uiLang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  // The reading language comes from the address (?lang=hi), otherwise from the website language.
  const urlLang = searchParams.get('lang');
  const readLang = urlLang === 'hi' || urlLang === 'en' ? urlLang : uiLang;

  const [bookmarked, setBookmarked] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [userRating, setUserRating] = useState(0);
  const [comments, setComments] = useState([]);
  const [commentPage, setCommentPage] = useState(1);
  const [commentPages, setCommentPages] = useState(1);
  const [commentTotal, setCommentTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [zoom, setZoom] = useState(null);             // gallery picture shown large
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [reportModal, setReportModal] = useState(null); // { targetId, targetType }
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [textSize, setTextSize] = useState(readTextSize);
  const taleRef = useRef(null);

  const html = useMemo(() => storyToHtml(story), [story]);
  const words = useMemo(() => htmlToWords(html), [html]);
  const heads = useMemo(() => htmlForPage(html).heads, [html]);

  // Translated title, description, <html lang> and the alternate-language links for search engines.
  const shownLang = story?.language || null;
  const altKey = (story?.availableLanguages || []).join(',');
  useEffect(() => {
    if (!story?.title) return undefined;
    const before = document.title;
    document.title = `${story.title} | GathaLok`;
    const undo = [];
    const setMeta = (selector, make, content) => {
      let el = document.head.querySelector(selector); let created = false;
      if (!el) { el = make(); document.head.appendChild(el); created = true; }
      const prev = el.getAttribute('content');
      el.setAttribute('content', content);
      undo.push(() => { if (created) el.remove(); else if (prev !== null) el.setAttribute('content', prev); });
    };
    const description = (story.shortDescription || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (description) {
      setMeta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' }), description);
      setMeta('meta[property="og:description"]', () => { const m = document.createElement('meta'); m.setAttribute('property', 'og:description'); return m; }, description);
    }
    setMeta('meta[property="og:title"]', () => { const m = document.createElement('meta'); m.setAttribute('property', 'og:title'); return m; }, `${story.title} | GathaLok`);
    const previousLang = document.documentElement.lang;
    if (shownLang) document.documentElement.lang = shownLang;
    const base = `${SITE_URL}/stories/${encodeURIComponent(slug)}`;
    const link = (rel, href, hreflang) => {
      const el = document.createElement('link'); el.rel = rel; el.href = href; if (hreflang) el.hreflang = hreflang;
      el.setAttribute('data-story-seo', '1'); document.head.appendChild(el); undo.push(() => el.remove());
    };
    if (shownLang) link('canonical', `${base}?lang=${shownLang}`);
    const langs = altKey ? altKey.split(',') : [];
    if (langs.length > 1) {
      langs.forEach((l) => link('alternate', `${base}?lang=${l}`, l));
      link('alternate', `${base}?lang=${langs[0]}`, 'x-default');
    }
    return () => { document.title = before; document.documentElement.lang = previousLang; undo.forEach((fn) => fn()); };
  }, [story?.title, story?.shortDescription, shownLang, altKey, slug]);

  useEffect(() => {
    dispatch(fetchStory({ slug, lang: readLang }));
    window.scrollTo(0, 0);
  }, [slug, readLang, dispatch]);

  // Changing the website language while reading also changes the language of the tale (when it can).
  const firstLang = useRef(uiLang);
  useEffect(() => {
    if (firstLang.current === uiLang) return;
    firstLang.current = uiLang;
    setSearchParams((prev) => { const next = new URLSearchParams(prev); next.set('lang', uiLang); return next; }, { replace: true });
  }, [uiLang, setSearchParams]);

  const chooseReadLang = (l) => setSearchParams((prev) => { const next = new URLSearchParams(prev); next.set('lang', l); return next; }, { replace: true });

  // Comments come 20 at a time; "Load more comments" asks for the next page.
  const loadComments = async (storyId, pageNum) => {
    const r = await api.get(`/comments/${storyId}`, { params: { page: pageNum, limit: 20 } });
    const list = r.data.data || [];
    setComments(prev => (pageNum === 1 ? list : [...prev, ...list.filter(c => !prev.some(p => p._id === c._id))]));
    setCommentPage(pageNum);
    setCommentPages(r.data.pagination?.pages || 1);
  };

  const loadMoreComments = async () => {
    if (loadingMore || commentPage >= commentPages) return;
    setLoadingMore(true);
    try { await loadComments(story._id, commentPage + 1); } catch { toast.error(t('Failed to load comments.')); }
    setLoadingMore(false);
  };

  useEffect(() => {
    if (!story?._id) return;
    loadComments(story._id, 1).catch(() => {});
    setCommentTotal(story.totalComments || 0);
    setLikesCount(story.likesCount || 0);
    if (!user) { setLiked(false); setBookmarked(false); setUserRating(0); return; }
    // The server now sends what this reader did with the tale. Older servers
    // don't, so fall back to asking (once, not the whole bookmark list when possible).
    if (typeof story.isLiked === 'boolean') setLiked(story.isLiked);
    else setLiked(story.likes?.some(id => id === user._id || id?.toString() === user._id?.toString()) || false);
    if (typeof story.userRating === 'number') setUserRating(story.userRating);
    else api.get(`/ratings/${story._id}/me`).then(r => setUserRating(r.data.data?.value || 0)).catch(() => {});
    if (typeof story.isBookmarked === 'boolean') setBookmarked(story.isBookmarked);
    else api.get('/bookmarks').then(r => {
      setBookmarked(r.data.data?.some(b => b.story?._id === story._id || b.story === story._id));
    }).catch(() => {});
  }, [story?._id, user]);

  // Gallery picture: Escape closes it, and the page behind does not scroll.
  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setZoom(null); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [zoom]);

  const handleBookmark = async () => {
    if (!user) return dispatch(openAuthModal('login'));
    try {
      const res = await api.post(`/bookmarks/${story._id}`);
      setBookmarked(res.data.bookmarked);
      toast.success(res.data.message);
    } catch { toast.error(t('Failed to bookmark.')); }
  };

  const handleLikeStory = async () => {
    if (!user) return dispatch(openAuthModal('login'));
    try {
      const res = await api.patch(`/stories/${story._id}/like`);
      setLiked(res.data.liked);
      setLikesCount(res.data.likesCount);
      toast.success(res.data.liked ? t('❤️ Liked!') : t('Like removed.'));
    } catch { toast.error(t('Failed to like.')); }
  };

  const handleRate = async (value) => {
    if (!user) return dispatch(openAuthModal('login'));
    try {
      const res = await api.post(`/ratings/${story._id}`, { value });
      setUserRating(value);
      toast.success(t('Rated {n} ★', { n: value }));
    } catch { toast.error(t('Failed to rate.')); }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!user) return dispatch(openAuthModal('login'));
    if (!commentText.trim()) return;
    setCommentLoading(true);
    try {
      const res = await api.post(`/comments/${story._id}`, { content: commentText });
      setComments(prev => [res.data.data, ...prev]);
      setCommentTotal(n => n + 1);
      setCommentText('');
      toast.success(t('Comment posted!'));
    } catch { toast.error(t('Failed to post comment.')); }
    setCommentLoading(false);
  };

  const handleLike = async (commentId) => {
    if (!user) return dispatch(openAuthModal('login'));
    try {
      const res = await api.patch(`/comments/${commentId}/like`);
      setComments(prev => prev.map(c => c._id === commentId
        ? { ...c, likeCount: res.data.likeCount }
        : c
      ));
      return res.data.likeCount;
    } catch { return undefined; }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm(t('Delete this comment? This cannot be undone.'))) return false;
    try {
      await api.delete(`/comments/${commentId}`);
      setComments(prev => prev.filter(c => c._id !== commentId));
      setCommentTotal(n => Math.max(0, n - 1));
      toast.success(t('Comment deleted.'));
      return true;
    } catch { toast.error(t('Failed to delete.')); return false; }
  };

  const handleReport = (targetId, targetType) => {
    if (!user) return dispatch(openAuthModal('login'));
    setReportModal({ targetId, targetType });
    setReportReason('');
  };

  const submitReport = async () => {
    if (!reportReason) { toast.error(t('Please select a reason.')); return; }
    setReportLoading(true);
    try {
      await api.post('/stories/report', { targetId: reportModal.targetId, targetType: reportModal.targetType, reason: reportReason });
      toast.success(t('Report submitted. Thank you!'));
      setReportModal(null);
    } catch { toast.error(t('Failed to submit report.')); }
    setReportLoading(false);
  };


  const handleShare = async () => {
    const url = currentPageUrl();
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: story.title, text: story.shortDescription, url }); } catch { /* closed by the reader */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); toast.success(t('Link copied')); } catch { toast.error(t('Could not copy. Copy the address from the bar above.')); }
  };

  if (loading) return (
    <div className="story-detail story-detail--loading">
      <div className="loading-screen">
        <div className="spinner" />
        <p>{t('Summoning the tale…')}</p>
      </div>
    </div>
  );

  if (error || !story) return (
    <div className="story-detail">
      <div className="container">
        <div className="empty-state" style={{ padding: '8rem 0' }}>
          <div className="icon">📜</div>
          <h3>{t('Story not found')}</h3>
          <p>{t('This tale may have been lost to time.')}</p>
          <Link to="/explore" className="btn btn-gold" style={{ margin: '1rem auto 0' }}>{t('Explore Stories')}</Link>
        </div>
      </div>
    </div>
  );

  return (
    <>
    <ReadingProgress target={taleRef} />
    <div className="story-detail" style={{ '--read-size': textSize }}>
      {/* Hero */}
      <div className={`story-detail__hero ${story.coverImage?.url ? '' : 'story-detail__hero--plain'}`}>
        {/* Left — full cover image */}
        {story.coverImage?.url && (
          <div className="story-detail__hero-image-wrap">
            <img
              src={story.coverImage.url}
              alt={story.title}
              className="story-detail__hero-image"
            />
          </div>
        )}
        {/* Right — text content */}
        <div className="story-detail__hero-content">
          {/* Breadcrumb */}
          <nav className="story-detail__breadcrumb">
            <Link to="/">{t('Home')}</Link>
            <span>/</span>
            <Link to="/explore">{t('Explore')}</Link>
            <span>/</span>
            <Link to={`/countries/${encodeURIComponent(story.country)}`}>{t(story.country)}</Link>
            <span>/</span>
            <span>{story.title}</span>
          </nav>

          <div className="story-detail__meta-row">
            {story.category && (
              <span className="badge badge-gold">
                {getCategory(story.category)?.icon} {t(getCategory(story.category)?.name)}
              </span>
            )}
            {story.isFeatured && <span className="badge badge-saffron">⭐ {t('Featured')}</span>}
          </div>

          <h1 className="story-detail__title" lang={shownLang || undefined}>{story.title}</h1>

          {story.availableLanguages?.length > 1 && (
            <div className="story-lang" role="group" aria-label={t('Reading language')}>
              {story.availableLanguages.map((l) => (
                <button key={l} type="button" lang={l} className={`story-lang__btn ${story.language === l ? 'story-lang__btn--active' : ''}`} aria-pressed={story.language === l} onClick={() => chooseReadLang(l)}>{l === 'hi' ? 'हिन्दी' : 'English'}</button>
              ))}
            </div>
          )}
          {story.isFallback && (
            <p className="story-lang__note" role="status">
              {readLang === 'hi' ? 'हिन्दी में अभी उपलब्ध नहीं — English दिखा रहे हैं' : 'Not available in English yet — showing हिन्दी'}
            </p>
          )}
          {story.translationOutdated && story.language !== story.originalLanguage && (
            <p className="story-lang__note story-lang__note--warn" role="status">{t('The original story was updated after this translation was made.')}</p>
          )}

          {story.alternativeNames?.length > 0 && (
            <p className="story-detail__alt-names">
              {t('Also known as:')} {story.alternativeNames.join(', ')}
            </p>
          )}

          <div className="story-detail__info-row">
            <span>📍 {t(story.country)}</span>
            <span>👁 {story.views?.toLocaleString()} {t('views')}</span>
            <span>★ {story.averageRating?.toFixed(1) || t('Unrated')} ({story.totalRatings || 0} {t('ratings')})</span>
            <span>💬 {commentTotal} {t('comments')}</span>
          </div>
        </div>
      </div>

      <div className="container story-detail__body">
        <div className="story-detail__layout">
          {/* Main Content */}
          <main className="story-detail__main">
            {/* Contributor */}
            {story.contributor && (
              <div className="story-detail__contributor">
                <Link to={`/u/${story.contributor.username}`} className="story-detail__contributor-link">
                  <div className="story-detail__contributor-avatar">
                    {story.contributor.avatar?.url
                      ? <img src={story.contributor.avatar.url} alt={story.contributor.name} />
                      : <div className="story-detail__contributor-fallback">{story.contributor.name?.[0]}</div>
                    }
                  </div>
                  <div>
                    <p className="story-detail__contributor-label">{t('Contributed by')}</p>
                    <p className="story-detail__contributor-name">{story.contributor.name}</p>
                  </div>
                </Link>
                <FollowButton userId={story.contributor._id} />
              </div>
            )}

            {/* Short description */}
            <blockquote className="story-detail__blockquote" lang={shownLang || undefined}>
              {story.shortDescription}
            </blockquote>

            {/* Listen (logged-in users; guests see it locked) */}
            <ListenBar
              title={story.title}
              parts={[
                words,
                story.origin ? `${t('Historical Origin')}.\n\n${story.origin}` : '',
                story.significance ? `${t('Cultural Significance')}.\n\n${story.significance}` : '',
              ]}
              locked={!user}
              onLockedClick={() => dispatch(openAuthModal('login'))}
            />

            <ReadingTools minutes={readingMinutes(words)} size={textSize} onSize={setTextSize} bookmarked={bookmarked} onBookmark={handleBookmark} onShare={handleShare} />
            <PartsList heads={heads} />

            {/* Full Story */}
            <div className="story-detail__section story-detail__tale" ref={taleRef}>
              <StoryContent html={html} lang={shownLang || undefined} />
            </div>

            {/* Origin */}
            {story.origin && (
              <div className="story-detail__section">
                <h2 className="story-detail__section-title">{t('Historical Origin')}</h2>
                <div className="prose story-detail__note" lang={shownLang || undefined}><p>{story.origin}</p></div>
              </div>
            )}

            {/* Cultural Significance */}
            {story.significance && (
              <div className="story-detail__section">
                <h2 className="story-detail__section-title">{t('Cultural Significance')}</h2>
                <div className="prose story-detail__note" lang={shownLang || undefined}><p>{story.significance}</p></div>
              </div>
            )}

            {/* Tags */}
            {story.tags?.length > 0 && (
              <div className="story-detail__tags">
                {story.tags.map(tag => (
                  <Link key={tag} to={`/explore?tag=${tag}`} className="story-detail__tag">
                    #{tag}
                  </Link>
                ))}
              </div>
            )}

            {/* Image Gallery */}
            {story.images?.length > 0 && (
              <div className="story-detail__section">
                <h2 className="story-detail__section-title">{t('Gallery')}</h2>
                <div className="story-detail__gallery">
                  {story.images.map((img, i) => (
                    <div key={i} className="story-detail__gallery-item">
                      <img
                        src={img.url}
                        alt={img.caption || `Image ${i + 1}`}
                        loading="lazy"
                        style={{ cursor: 'zoom-in' }}
                        onClick={() => setZoom({ src: img.url, alt: img.caption || `Image ${i + 1}`, caption: img.caption })}
                      />
                      {img.caption && <p className="story-detail__gallery-caption">{img.caption}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* References */}
            {story.references?.length > 0 && (
              <div className="story-detail__section">
                <h2 className="story-detail__section-title">{t('References')}</h2>
                <ul className="story-detail__references">
                  {story.references.map((ref, i) => (
                    <li key={i}>
                      {ref.url
                        ? <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title || ref.url}</a>
                        : ref.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Rating Section */}
            <div className="story-detail__section story-detail__rating-section">
              <h2 className="story-detail__section-title">{t('Rate This Story')}</h2>
              <div className="story-detail__rating-widget">
                <Stars value={userRating} interactive onRate={handleRate} />
                <p className="story-detail__rating-hint">
                  {userRating > 0
                    ? t('You rated this {n} stars', { n: userRating })
                    : user ? t('Tap a star to rate') : t('Sign in to rate this story')}
                </p>
                <p className="story-detail__rating-avg">
                  {t('Average')}: {story.averageRating?.toFixed(1) || '—'} / 5 {t('from')} {story.totalRatings || 0} {t('readers')}
                </p>
              </div>
            </div>

            {/* Comments */}
            <div className="story-detail__section" id="comments">
              <h2 className="story-detail__section-title">
                {t('Community Discussion')} ({commentTotal})
              </h2>

              {/* Comment form */}
              <form className="comment-form" onSubmit={handleComment}>
                <textarea
                  className="form-textarea"
                  placeholder={user ? t('Share your thoughts on this legend…') : t('Sign in to join the discussion')}
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  disabled={!user}
                  rows={3}
                />
                <div className="comment-form__footer">
                  {!user && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => dispatch(openAuthModal('login'))}
                    >{t('Sign in to comment')}</button>
                  )}
                  {user && (
                    <button
                      type="submit"
                      className="btn btn-gold btn-sm"
                      disabled={!commentText.trim() || commentLoading}
                    >{commentLoading ? t('Posting…') : t('Post Comment')}</button>
                  )}
                </div>
              </form>

              {/* Comment list */}
              <div className="comments-list">
                {comments.length === 0 ? (
                  <p className="comments-empty">{t('Be the first to share your thoughts on this legend.')}</p>
                ) : (
                  comments.map(c => (
                    <CommentItem
                      key={c._id}
                      comment={c}
                      onLike={handleLike}
                      onDelete={handleDeleteComment}
                      onReport={handleReport}
                      onReply={() => setCommentTotal(n => n + 1)}
                      userId={user?._id}
                      storyId={story._id}
                    />
                  ))
                )}
                {commentPage < commentPages && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ margin: '1rem auto 0', display: 'flex' }} onClick={loadMoreComments} disabled={loadingMore}>
                    {loadingMore ? t('Loading…') : t('Load more comments')}
                  </button>
                )}
              </div>
            </div>
          </main>

          {/* Sidebar */}
          <aside className="story-detail__sidebar">
            {/* Actions */}
            <div className="story-detail__action-card">
              {user && story.contributor && user._id === story.contributor._id && (
                <Link
                  to={`/contribute/edit/${story._id}`}
                  className="story-detail__action-btn story-detail__action-btn--active"
                >
                  ✎ {t('Edit Story')}
                </Link>
              )}
              {user && !(story.contributor && user._id === story.contributor._id) && (
                <button
                  className="story-detail__action-btn story-detail__action-btn--report"
                  onClick={() => handleReport(story._id, 'story')}
                >
                  ⚑ {t('Report Story')}
                </button>
              )}
              <button
                className={`story-detail__action-btn ${liked ? 'story-detail__action-btn--active' : ''}`}
                onClick={handleLikeStory}
              >
                {liked ? '❤️' : '🤍'} {likesCount > 0 ? likesCount : ''} {liked ? t('Liked') : t('Like')}
              </button>
              <button
                className={`story-detail__action-btn ${bookmarked ? 'story-detail__action-btn--active' : ''}`}
                onClick={handleBookmark}
              >
                {bookmarked ? `🔖 ${t('Bookmarked')}` : `🔖 ${t('Bookmark')}`}
              </button>
              <button className="story-detail__action-btn" onClick={handleShare}>
                📤 {t('Share')}
              </button>
              <Link
                to={`/explore?country=${encodeURIComponent(story.country)}`}
                className="story-detail__action-btn"
              >
                🗺 {t('More from')} {t(story.country)}
              </Link>
            </div>

            {/* Story Info */}
            <div className="story-detail__info-card">
              <h4>{t('Story Details')}</h4>
              <dl className="story-detail__info-list">
                <dt>{t('Country')}</dt><dd>{t(story.country)}</dd>
                <dt>{t('Category')}</dt><dd>{getCategory(story.category)?.icon} {t(getCategory(story.category)?.name || '')}</dd>
                <dt>{t('Views')}</dt><dd>{story.views?.toLocaleString()}</dd>
                <dt>{t('Rating')}</dt><dd>★ {story.averageRating?.toFixed(1) || 'N/A'}</dd>
                <dt>{t('Added')}</dt><dd>{new Date(story.createdAt).toLocaleDateString(uiLang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' })}</dd>
              </dl>
            </div>

            {/* Related */}
            {story.related?.length > 0 && (
              <div className="story-detail__related">
                <h4>{t('Related Stories')}</h4>
                {story.related.map(r => (
                  <Link key={r._id} to={`/stories/${r.slug}${readLang ? `?lang=${readLang}` : ''}`} className="story-detail__related-item">
                    <div
                      className="story-detail__related-img"
                      style={{ backgroundImage: r.coverImage?.url ? `url(${r.coverImage.url})` : undefined }}
                    />
                    <div>
                      <p className="story-detail__related-title">{r.title}</p>
                      <p className="story-detail__related-meta">📍 {t(r.country)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>

      {/* Gallery picture, large (same look as pictures inside the tale) */}
      {zoom && (
        <div className="sc-zoom" role="dialog" aria-modal="true" aria-label={zoom.alt || 'Picture'} onClick={() => setZoom(null)}>
          <button type="button" className="sc-zoom__close" aria-label="Close" autoFocus>✕</button>
          <img src={zoom.src} alt={zoom.alt} />
          {zoom.caption && <p>{zoom.caption}</p>}
        </div>
      )}

      {/* Report Modal */}
      {reportModal && (
        <div className="modal-overlay" onClick={() => setReportModal(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">{reportModal.targetType === 'story' ? t('Report Story') : t('Report Comment')}</h3>
            <p className="modal-desc">{t('Help us keep GathaLok accurate and respectful.')}</p>
            <div className="report-reasons">
              {['spam', 'inaccurate', 'offensive', 'copyright', 'other'].map(r => (
                <label key={r} className={`report-reason ${reportReason === r ? 'report-reason--selected' : ''}`}>
                  <input type="radio" name="reason" value={r} checked={reportReason === r}
                    onChange={() => setReportReason(r)} />
                  <span>{t(r.charAt(0).toUpperCase() + r.slice(1))}</span>
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setReportModal(null)}>{t('Cancel')}</button>
              <button className="btn btn-gold btn-sm" onClick={submitReport} disabled={reportLoading || !reportReason}>
                {reportLoading ? t('Submitting…') : t('Submit Report')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StoryDetail;
