import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../utils/api';
import StoryContent from '../components/story/StoryContent';
import { storyToHtml } from '../components/story/storyFormat';
import { useI18n } from '../i18n';
import './AdminDashboard.css';
import './AdminTranslations.css';

const STATUSES = ['in_review', 'published', 'rejected', 'draft'];
const LABEL = { draft: 'Draft', in_review: 'In review', published: 'Published', rejected: 'Rejected' };
const LANG_NAME = { en: 'English', hi: 'हिन्दी' };

// Original and translation, side by side, with Approve / Reject.
const ReviewPanel = ({ id, onDone, onClose }) => {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    setData(null); setRejecting(false); setNote('');
    api.get(`/admin/translations/${id}`).then((r) => { if (on) setData(r.data); })
      .catch((err) => { toast.error(err.response?.data?.message || t('Could not open this translation.')); onClose(); });
    return () => { on = false; };
  }, [id]);

  if (!data) return <div className="atr__panel"><div className="spinner" /></div>;
  const { data: tr, story } = data;
  const origLang = story.originalLanguage || 'en';
  const waiting = tr.status === 'in_review';

  const act = async (kind) => {
    if (kind === 'reject' && !note.trim()) { toast.error(t('Tell the translator what to fix.')); return; }
    setBusy(true);
    try {
      await api.patch(`/admin/translations/${id}/${kind}`, kind === 'reject' ? { reviewNote: note.trim() } : {});
      toast.success(kind === 'approve' ? t('Translation published.') : t('Translation rejected.'));
      onDone();
    } catch (err) { toast.error(err.response?.data?.message || t('Action failed.')); }
    setBusy(false);
  };

  return (
    <div className="atr__panel">
      <div className="atr__panel-head">
        <div>
          <h2 className="atr__panel-title">{story.title}</h2>
          <p className="atr__meta">
            {LANG_NAME[origLang]} → {LANG_NAME[tr.lang]} · {t('by')} {tr.translatedBy?.name || '—'} · <b>{t(LABEL[tr.status])}</b>
            {tr.outdated && <span className="atr__outdated"> · {t('Outdated')}</span>}
          </p>
          {tr.outdated && <p className="atr__warn">{t('The original story changed after this translation was made.')}</p>}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{t('Close')}</button>
      </div>

      <div className="atr__cols">
        <section>
          <p className="atr__col-label">{t('Original')} · {LANG_NAME[origLang]}</p>
          <h3 lang={origLang}>{story.title}</h3>
          <p lang={origLang} className="atr__short">{story.shortDescription}</p>
          <StoryContent html={storyToHtml(story)} lang={origLang} />
          {story.origin && <><h4>{t('Historical Origin')}</h4><p lang={origLang}>{story.origin}</p></>}
          {story.significance && <><h4>{t('Cultural Significance')}</h4><p lang={origLang}>{story.significance}</p></>}
        </section>
        <section>
          <p className="atr__col-label">{t('Translation')} · {LANG_NAME[tr.lang]}</p>
          <h3 lang={tr.lang}>{tr.title || '—'}</h3>
          <p lang={tr.lang} className="atr__short">{tr.shortDescription || '—'}</p>
          {(tr.storyHtml || tr.fullStory)
            ? <StoryContent html={storyToHtml(tr)} lang={tr.lang} />
            : <p className="atr__muted">{t('No story text yet.')}</p>}
          {tr.origin && <><h4>{t('Historical Origin')}</h4><p lang={tr.lang}>{tr.origin}</p></>}
          {tr.significance && <><h4>{t('Cultural Significance')}</h4><p lang={tr.lang}>{tr.significance}</p></>}
          {tr.alternativeNames?.length > 0 && <p lang={tr.lang} className="atr__muted">{t('Also known as:')} {tr.alternativeNames.join(', ')}</p>}
          {tr.imageCaptions?.length > 0 && <ol lang={tr.lang}>{tr.imageCaptions.map((c) => <li key={c.index}>#{c.index + 1}: {c.caption}</li>)}</ol>}
        </section>
      </div>

      {tr.reviewNote && tr.status === 'rejected' && <p className="atr__warn">{t('Note from the reviewer:')} {tr.reviewNote}</p>}

      {waiting && (
        <div className="atr__actions">
          {rejecting ? (
            <>
              <textarea className="form-textarea" rows={3} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('What should the translator fix? (required)')} />
              <div className="atr__buttons">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRejecting(false)} disabled={busy}>{t('Cancel')}</button>
                <button type="button" className="btn btn-sm atr__reject" onClick={() => act('reject')} disabled={busy || !note.trim()}>{busy ? t('Submitting…') : t('Reject')}</button>
              </div>
            </>
          ) : (
            <div className="atr__buttons">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRejecting(true)} disabled={busy}>{t('Reject')}</button>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => act('approve')} disabled={busy}>{busy ? t('Submitting…') : t('Approve and publish')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const AdminTranslations = () => {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'in_review';
  const outdated = params.get('outdated') === 'true';
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [waiting, setWaiting] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState(params.get('id') || null);
  const page = Number(params.get('page') || 1);

  const load = useCallback(() => {
    setLoading(true);
    const q = { page, limit: 20 };
    if (status) q.status = status;
    if (outdated) q.outdated = 'true';
    api.get('/admin/translations', { params: q })
      .then((r) => { setItems(r.data.data); setPagination(r.data.pagination); })
      .catch(() => { setItems([]); toast.error(t('Failed to fetch translations.')); })
      .finally(() => setLoading(false));
    api.get('/admin/translations/count').then((r) => setWaiting(r.data.data?.waiting || 0)).catch(() => {});
  }, [status, outdated, page]);
  useEffect(() => { load(); }, [load]);

  const setFilter = (patch) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    Object.entries(patch).forEach(([k, v]) => { if (v === '' || v === false || v == null) next.delete(k); else next.set(k, v); });
    next.delete('page');
    // status "all" is kept as an explicit empty value, otherwise the default (in review) would come back
    if ('status' in patch && patch.status === '') next.set('status', '');
    return next;
  });

  return (
    <div className="admin">
      <div className="admin__header">
        <div className="container">
          <h1>🌐 {t('Translations')}{waiting > 0 && <span className="navbar__badge atr__badge">{waiting}</span>}</h1>
          <p><Link to="/admin" className="atr__back">← {t('Admin Dashboard')}</Link></p>
        </div>
      </div>

      <div className="container atr">
        <div className="atr__filters">
          <div className="admin__tabs">
            <button type="button" className={`admin__tab ${status === '' ? 'admin__tab--active' : ''}`} onClick={() => setFilter({ status: '' })}>{t('All')}</button>
            {STATUSES.map((s) => (
              <button key={s} type="button" className={`admin__tab ${status === s ? 'admin__tab--active' : ''}`} onClick={() => setFilter({ status: s })}>
                {t(LABEL[s])}{s === 'in_review' && waiting > 0 ? ` (${waiting})` : ''}
              </button>
            ))}
          </div>
          <label className="atr__check"><input type="checkbox" checked={outdated} onChange={(e) => setFilter({ outdated: e.target.checked ? 'true' : '' })} /> {t('Outdated only')}</label>
        </div>

        <div className={`atr__layout ${openId ? 'atr__layout--open' : ''}`}>
          <div className="atr__list">
            {loading ? <div className="spinner" /> : items.length === 0 ? (
              <div className="empty-state"><div className="icon">🌐</div><h3>{t('No translations here')}</h3><p>{t('Nothing matches these filters.')}</p></div>
            ) : items.map((it) => (
              <button key={it._id} type="button" className={`atr__row ${openId === it._id ? 'atr__row--active' : ''}`} onClick={() => setOpenId(it._id)}>
                <span className="atr__row-title">{it.story?.title}</span>
                <span className="atr__row-meta">
                  {LANG_NAME[it.story?.originalLanguage || 'en']} → {LANG_NAME[it.lang]} · {it.translatedBy?.name || '—'} · {new Date(it.updatedAt).toLocaleDateString()}
                </span>
                <span className="atr__row-badges">
                  <span className={`atr__pill atr__pill--${it.status}`}>{t(LABEL[it.status])}</span>
                  {it.outdated && <span className="atr__pill atr__pill--outdated">{t('Outdated')}</span>}
                </span>
              </button>
            ))}
            {pagination && pagination.pages > 1 && (
              <div className="atr__pager">
                <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('page', page - 1); return n; })}>{t('← Prev')}</button>
                <span>{page} / {pagination.pages}</span>
                <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pagination.pages} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('page', page + 1); return n; })}>{t('Next →')}</button>
              </div>
            )}
          </div>

          {openId && <ReviewPanel key={openId} id={openId} onClose={() => setOpenId(null)} onDone={() => { setOpenId(null); load(); }} />}
        </div>
      </div>
    </div>
  );
};

export default AdminTranslations;
