import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import api from '../utils/api';
import StoryEditor from '../components/story/StoryEditor';
import StoryContent from '../components/story/StoryContent';
import { readTale } from '../components/story/taleFile';
import { cleanHtml, htmlToText, htmlToWords, storyToHtml } from '../components/story/storyFormat';
import { useI18n } from '../i18n';
import './Contribute.css';
import './TranslateStory.css';

const LANG_NAME = { en: 'English', hi: 'हिन्दी' };
const EMPTY = { title: '', shortDescription: '', storyHtml: '', origin: '', significance: '', alternativeNames: '', imageCaptions: [] };
const STATUS_LABEL = { draft: 'Draft', in_review: 'In review', published: 'Published', rejected: 'Rejected' };

const toForm = (tr, story) => ({
  title: tr?.title || '',
  shortDescription: tr?.shortDescription || '',
  storyHtml: tr?.storyHtml || (tr?.fullStory ? storyToHtml({ fullStory: tr.fullStory }) : ''),
  origin: tr?.origin || '',
  significance: tr?.significance || '',
  alternativeNames: (tr?.alternativeNames || []).join(', '),
  imageCaptions: (story?.images || []).map((_, i) => tr?.imageCaptions?.find((c) => c.index === i)?.caption || ''),
});

/**
 * Translation editor: the original on one side (read only), the translation form on the other.
 * Saving only writes the translation. The original story is never changed here.
 */
const TranslateStory = () => {
  const { id, lang } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const { t } = useI18n();
  const [story, setStory] = useState(null);
  const [tr, setTr] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState('');
  const [uploading, setUploading] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [fileNote, setFileNote] = useState(null);   // what "Fill from file" filled in, and any warnings
  const touched = useRef(false);
  const editor = useRef(null);

  useEffect(() => {
    let on = true;
    Promise.all([api.get(`/stories/id/${id}`), api.get(`/stories/${id}/translations/${lang}`)])
      .then(([s, r]) => {
        if (!on) return;
        setStory(s.data.data); setTr(r.data.data);
        setForm(toForm(r.data.data, s.data.data)); setVersion((v) => v + 1); setLoaded(true);
      })
      .catch((err) => { if (on) { toast.error(err.response?.data?.message || t('Could not open this story.')); navigate('/profile'); } });
    return () => { on = false; };
  }, [id, lang, navigate]);

  // Leaving with unsaved text asks first.
  useEffect(() => {
    const warn = (e) => { if (touched.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const originalHtml = useMemo(() => (story ? storyToHtml(story) : ''), [story]);
  const set = (patch) => { touched.current = true; setForm((f) => ({ ...f, ...patch })); };

  if (!user) return <Navigate to="/" />;
  if (!loaded) return <div className="contribute"><div className="loading-screen" style={{ minHeight: '80vh' }}><div className="spinner" /><p>{t('Opening the story')}</p></div></div>;

  const originalLang = story.originalLanguage || 'en';
  const status = tr?.status;
  const locked = status === 'in_review';
  const outdated = !!tr?.outdated;

  const payload = (submit) => {
    const storyHtml = cleanHtml(form.storyHtml);
    return {
      title: form.title.trim(),
      shortDescription: form.shortDescription.trim(),
      storyHtml,
      fullStory: htmlToText(storyHtml),
      origin: form.origin,
      significance: form.significance,
      alternativeNames: form.alternativeNames.split(',').map((n) => n.trim()).filter(Boolean),
      imageCaptions: form.imageCaptions.map((caption, index) => ({ index, caption })).filter((c) => c.caption.trim()),
      submit,
    };
  };

  const save = async (submit) => {
    if (saving || locked) return;
    if (uploading) { toast(t('Wait a moment. A picture is still uploading.'), { icon: '⏳' }); return; }
    if (submit) {
      const missing = [];
      if (!form.title.trim()) missing.push(t('title'));
      if (!form.shortDescription.trim()) missing.push(t('short description'));
      if (htmlToWords(form.storyHtml).length === 0) missing.push(t('story text'));
      if (missing.length) { toast.error(t('Fill in the {list} first.', { list: missing.join(', ') })); return; }
    }
    setSaving(submit ? 'submit' : 'draft');
    try {
      const res = await api.post(`/stories/${id}/translations/${lang}`, payload(submit), { timeout: 60000 });
      touched.current = false;
      setTr(res.data.data);
      toast.success(res.data.data?.status === 'published' ? t('Published.') : submit ? t('Sent for review.') : t('Draft saved.'));
      if (submit) navigate('/profile');
    } catch (err) {
      toast.error(err.response?.data?.message || t('Could not save. Check your connection and try again.'), { duration: 6000 });
    }
    setSaving('');
  };

  // Fills the translation from an .html file, the same file format as "Fill from file" on a new tale.
  // Only translation fields are taken (country, category and tags belong to the original).
  const openFile = async (files) => {
    const file = Array.from(files || [])[0]; if (!file || locked) return;
    if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') { toast.error(t('Choose an .html file.')); return; }
    if (file.size > 40 * 1024 * 1024) { toast.error(t('That file is too big. The limit is 40 MB.')); return; }
    let tale; try { tale = readTale(await file.text()); } catch { toast.error(t('That file could not be read.')); return; }
    const f = tale.form;
    if (!tale.storyHtml && !f.title && !f.shortDescription) { toast.error(t('There is no tale in that file.')); return; }
    const hasText = form.title.trim() || form.shortDescription.trim() || htmlToWords(form.storyHtml).length;
    if (hasText && !window.confirm(t('Replace what you have written with the file?'))) return;

    const next = {
      title: f.title || '',
      shortDescription: f.shortDescription || '',
      alternativeNames: f.alternativeNames || '',
      origin: f.origin || '',
      significance: f.significance || '',
    };
    set({ ...next, storyHtml: tale.storyHtml || '' });
    const lost = tale.storyHtml ? (editor.current?.load(tale.storyHtml) || 0) : 0;
    if (!tale.storyHtml) setVersion((v) => v + 1);

    const notes = [];
    if (f.originalLanguage && f.originalLanguage !== lang) {
      notes.push(t('This file looks like it is in {found}, not {wanted}. Check that you chose the right file.', { found: LANG_NAME[f.originalLanguage], wanted: LANG_NAME[lang] }));
    }
    if (lost) notes.push(t('{n} pictures in the file are only on the computer that made it. Add them in the story box.', { n: lost }));
    const parts = [['title', t('Title')], ['shortDescription', t('Short description')], ['alternativeNames', t('Other names')], ['origin', t('Historical Origin')], ['significance', t('Cultural Significance')]]
      .filter(([k]) => next[k]).map(([, label]) => label);
    if (tale.storyHtml) parts.push(t('Story'));
    setFileNote({ name: file.name, parts, notes });
    toast.success(t('Filled from the file. Check it, then save.'));
  };

  const removeDraft = async () => {
    if (!window.confirm(t('Delete this draft? This cannot be undone.'))) return;
    setBusy(true);
    try { await api.delete(`/stories/${id}/translations/${lang}`); touched.current = false; toast.success(t('Draft deleted.')); navigate('/profile'); }
    catch (err) { toast.error(err.response?.data?.message || t('Could not delete the draft.')); }
    setBusy(false);
  };

  return (
    <div className="contribute translate">
      <header className="contribute__header">
        <div className="container">
          <Link to="/profile" className="contribute__back">{t('Back to your profile')}</Link>
          <h1>{t(lang === 'hi' ? 'Hindi version' : 'English version')}</h1>
        </div>
      </header>

      <div className="container">
        {status && (
          <div className={`translate__status translate__status--${status}`} role="status">
            <b>{t(STATUS_LABEL[status])}</b>
            {outdated && <span> · {t('The original story changed after this translation was made. Please check it.')}</span>}
            {status === 'published' && <span> · {t('This version is live. If you save a change, it leaves the site until an admin approves it again.')}</span>}
            {status === 'in_review' && <span> · {t('This translation is being reviewed. You can change it after the review.')}</span>}
          </div>
        )}
        {status === 'rejected' && tr.reviewNote && <div className="contribute__admin-note"><strong>{t('Note from the reviewer:')}</strong> {tr.reviewNote}</div>}

        <div className="translate__grid">
          {/* ─── The original (read only) ─── */}
          <section className="translate__col translate__col--original" aria-label={t('Original')}>
            <p className="translate__label">{t('Original')} · {LANG_NAME[originalLang]}</p>
            <h2 lang={originalLang} className="translate__title">{story.title}</h2>
            <p lang={originalLang} className="translate__short">{story.shortDescription}</p>
            {story.alternativeNames?.length > 0 && <p lang={originalLang} className="translate__muted">{t('Also known as:')} {story.alternativeNames.join(', ')}</p>}
            <StoryContent html={originalHtml} lang={originalLang} />
            {story.origin && <><h3 className="translate__h">{t('Historical Origin')}</h3><p lang={originalLang}>{story.origin}</p></>}
            {story.significance && <><h3 className="translate__h">{t('Cultural Significance')}</h3><p lang={originalLang}>{story.significance}</p></>}
            {story.images?.some((i) => i.caption) && (
              <><h3 className="translate__h">{t('Gallery')}</h3>
                <ol lang={originalLang}>{story.images.map((img, i) => <li key={i}>{img.caption || '—'}</li>)}</ol></>
            )}
          </section>

          {/* ─── The translation ─── */}
          <section className="translate__col" aria-label={t('Translation')}>
            <p className="translate__label">{t('Translation')} · {LANG_NAME[lang]}</p>
            {!locked && (
              <div className="sf-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); openFile(e.dataTransfer.files); }}>
                <div className="sf-file__text" role="status">
                  {fileNote ? (
                    <>
                      <p><b>{fileNote.name}</b> — {t('filled in')}: {fileNote.parts.join(', ')}</p>
                      {fileNote.notes.map((n) => <p key={n} className="sf-file__note">{n}</p>)}
                    </>
                  ) : (
                    <p>{t('Have the translation in an .html file? Fill the form from it, or drop the file here.')}</p>
                  )}
                </div>
                <div className="sf-file__act">
                  <label className="btn btn-ghost btn-sm">{fileNote ? t('Use another file') : t('Fill from file')}
                    <input type="file" accept=".html,.htm,text/html" onChange={(e) => { const picked = Array.from(e.target.files); e.target.value = ''; openFile(picked); }} />
                  </label>
                </div>
              </div>
            )}
            <fieldset className="translate__fields" disabled={locked} lang={lang}>
              <div className="form-group"><label className="form-label" htmlFor="t-title">{t('Title')}</label>
                <input id="t-title" className="form-input" maxLength={150} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="t-short">{t('Short description')}</label>
                <textarea id="t-short" className="form-textarea" rows={3} maxLength={400} value={form.shortDescription} onChange={(e) => set({ shortDescription: e.target.value })} />
                <p className="form-hint-count">{form.shortDescription.length}/400</p></div>
              <div className="form-group"><label className="form-label" htmlFor="t-alt">{t('Other names')} <span className="form-hint">({t('optional')})</span></label>
                <input id="t-alt" className="form-input" placeholder={t('Separate them with commas')} value={form.alternativeNames} onChange={(e) => set({ alternativeNames: e.target.value })} /></div>
              <div className="form-group"><span className="form-label">{t('Story')}</span>
                <StoryEditor ref={editor} value={form.storyHtml} version={version} onChange={(storyHtml) => set({ storyHtml })} onBusy={setUploading} /></div>
              <div className="form-group"><label className="form-label" htmlFor="t-origin">{t('Historical Origin')} <span className="form-hint">({t('optional')})</span></label>
                <textarea id="t-origin" className="form-textarea" rows={3} value={form.origin} onChange={(e) => set({ origin: e.target.value })} /></div>
              <div className="form-group"><label className="form-label" htmlFor="t-sig">{t('Cultural Significance')} <span className="form-hint">({t('optional')})</span></label>
                <textarea id="t-sig" className="form-textarea" rows={3} value={form.significance} onChange={(e) => set({ significance: e.target.value })} /></div>
              {story.images?.length > 0 && (
                <div className="form-group"><span className="form-label">{t('Picture captions')} <span className="form-hint">({t('optional')})</span></span>
                  {story.images.map((img, i) => (
                    <div key={i} className="translate__caption">
                      <img src={img.url} alt="" />
                      <input className="form-input" aria-label={`${t('Caption')} ${i + 1}`} placeholder={img.caption || ''} value={form.imageCaptions[i] || ''}
                        onChange={(e) => set({ imageCaptions: form.imageCaptions.map((c, k) => (k === i ? e.target.value : c)) })} />
                    </div>
                  ))}
                </div>
              )}
              <p className="translate__muted">{t('Anything you leave empty is shown in the original language.')}</p>
            </fieldset>
          </section>
        </div>
      </div>

      <div className="sf-foot">
        <div className="sf-foot__in">
          <p className="sf-state" role="status">{uploading ? t('Uploading {n} pictures', { n: uploading }) : saving ? t('Saving…') : ''}</p>
          {(status === 'draft' || status === 'rejected') && <button type="button" className="btn btn-ghost" onClick={removeDraft} disabled={busy || !!saving}>{t('Delete draft')}</button>}
          <button type="button" className="btn btn-ghost" onClick={() => save(false)} disabled={!!saving || locked}>{saving === 'draft' ? t('Saving…') : t('Save draft')}</button>
          <button type="button" className="btn btn-gold" onClick={() => save(true)} disabled={!!saving || locked}>{saving === 'submit' ? t('Sending…') : user.role === 'admin' ? t('Publish') : t('Submit for review')}</button>
        </div>
      </div>
    </div>
  );
};

export default TranslateStory;
