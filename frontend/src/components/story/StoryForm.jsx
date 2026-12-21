import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { COUNTRIES } from '../../assets/data/countries';
import { CATEGORIES, getCategory } from '../../assets/data/categories';
import { uploadImage, uploadImageFrom } from '../../utils/uploadImage';
import StoryEditor from './StoryEditor';
import StoryContent from './StoryContent';
import { readTale, downloadTemplate, PARTS } from './taleFile';
import { cleanHtml, htmlToText, htmlToWords, readingMinutes, countWords } from './storyFormat';
import '../../pages/Contribute.css';

const STEPS = ['About the tale', 'Write it', 'Cover and details', 'Check and send'];
const MIN = 100;
export const EMPTY = { originalLanguage: 'en', title: '', alternativeNames: '', country: '', category: '', shortDescription: '', storyHtml: '', origin: '', significance: '', tags: '', references: '', coverImage: null };
const list = (t, sep) => (t || '').split(sep).map((s) => s.trim()).filter(Boolean);

/* ─── Copy kept in this browser, so a closed tab or lost connection costs nothing ─── */
const kept = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  drop: (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

/**
 * The form for a new story and for changing one.
 *   start      the first values      storeKey   where the copy in this browser is kept
 *   onSave     async (payload, status) => void, throws an Error when it fails
 */
const StoryForm = ({ start = EMPTY, storeKey, onSave, isAdmin, editing = false, notice = null }) => {
  const [form, setForm] = useState(start);
  const [step, setStep] = useState(0);
  const [version, setVersion] = useState(0);                 // loads new text into the editor
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(0);
  const [coverBusy, setCoverBusy] = useState(false);
  const [saving, setSaving] = useState('');
  const [keptAt, setKeptAt] = useState(null);
  const [found, setFound] = useState(() => { const k = kept.get(storeKey); return k?.form && JSON.stringify({ ...EMPTY, ...k.form }) !== JSON.stringify({ ...EMPTY, ...start }) ? k : null; });
  const [incoming, setIncoming] = useState(null);            // a tale read from a file, waiting for a yes before it replaces the form
  const [filled, setFilled] = useState(null);                // what the last file gave: { parts, missing, notes }
  const [translation, setTranslation] = useState(null);      // a second language that came in the same file
  const [tab, setTab] = useState('main');                    // which language is open in step 2
  const [trLoad, setTrLoad] = useState(0);                   // goes up when a file brings a second language
  const [trBusy, setTrBusy] = useState(0);
  const editor = useRef(null);
  const trEditor = useRef(null); const trRaw = useRef('');
  const touched = useRef(false); const top = useRef(null); const latest = useRef(form); latest.current = form;

  const setTr = (patch) => setTranslation((p) => (p ? { ...p, ...patch } : p));
  const setTrField = (name, value) => setTranslation((p) => (p ? { ...p, form: { ...p.form, [name]: value } } : p));
  const trField = (name, label, rows = 3, max) => (translation ? (
    <div className="form-group" lang={translation.lang}>
      <label className="form-label" htmlFor={`tr-${name}`}>{label} ({translation.lang === 'hi' ? 'हिन्दी' : 'English'})</label>
      <textarea id={`tr-${name}`} className="form-textarea" rows={rows} maxLength={max} value={translation.form[name] || ''} onChange={(e) => setTrField(name, e.target.value)} />
    </div>
  ) : null);
  const trName = translation?.lang === 'hi' ? 'हिन्दी' : 'English';
  const mainName = translation?.lang === 'hi' ? 'English' : 'हिन्दी';

  // Puts the file's second language into its own editor, so it can be checked and its pictures uploaded.
  useEffect(() => {
    if (!trLoad) return undefined;
    let timer; let tries = 0;
    const run = () => {
      const lost = trEditor.current?.load(trRaw.current);
      if (lost === undefined && (tries += 1) < 40) { timer = setTimeout(run, 50); return; }
      if (lost) toast.error(`${lost} picture(s) in the second language could not be read. Add them in step 2.`, { duration: 8000 });
    };
    timer = setTimeout(run, 0);
    return () => clearTimeout(timer);
  }, [trLoad]);

  const set = useCallback((patch) => {
    touched.current = true;
    setForm((p) => ({ ...p, ...patch }));
    setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n; });
  }, []);
  const field = (name) => ({ id: `f-${name}`, name, value: form[name], onChange: (e) => set({ [name]: e.target.value }), 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `e-${name}` : undefined });
  const Err = (name) => (errors[name] ? <p className="form-error" id={`e-${name}`} role="alert">{errors[name]}</p> : null);

  const keepNow = useCallback(() => { if (touched.current && kept.set(storeKey, { form: { ...latest.current, storyHtml: cleanHtml(latest.current.storyHtml) }, at: Date.now() })) setKeptAt(new Date()); }, [storeKey]);
  useEffect(() => { if (!touched.current || found) return undefined; const t = setTimeout(keepNow, 1200); return () => clearTimeout(t); }, [form, found, keepNow]);
  useEffect(() => { const save = () => { if (document.hidden && !found) keepNow(); }; document.addEventListener('visibilitychange', save); return () => document.removeEventListener('visibilitychange', save); }, [keepNow, found]);

  const words = useMemo(() => (step === 3 || step === 1 ? htmlToWords(form.storyHtml) : ''), [form.storyHtml, step]);
  const firstPicture = useMemo(() => (step === 2 ? cleanHtml(form.storyHtml).match(/<img[^>]+src="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&') : null), [form.storyHtml, step]);

  /* ─── What is missing ──────────────────────────────────── */
  const check = () => {
    const e = {}; const len = htmlToWords(form.storyHtml).length;
    if (!form.title.trim()) e.title = 'Give your tale a title.'; else if (form.title.length > 150) e.title = 'Keep the title under 150 letters.';
    if (!form.country) e.country = 'Choose the country this tale comes from.';
    if (!form.category) e.category = 'Choose a category.';
    if (!form.shortDescription.trim()) e.shortDescription = 'Write a short description. It shows on the story card.';
    if (len < MIN) e.storyHtml = len ? `Your story needs ${MIN - len} more letters.` : 'Write your story first.';
    return e;
  };
  const stepOf = (name) => (name === 'storyHtml' ? 1 : 0);
  const show = (e) => { setErrors(e); const name = Object.keys(e)[0]; if (!name) return; setStep(stepOf(name)); setTimeout(() => { const el = document.getElementById(`f-${name}`); el?.scrollIntoView({ block: 'center' }); el?.focus?.({ preventScroll: true }); }, 60); };
  const goTo = (n) => {
    if (n > step) { const e = check(); const here = Object.fromEntries(Object.entries(e).filter(([k]) => stepOf(k) < n)); if (Object.keys(here).length) { show(here); return; } }
    setErrors({}); setStep(n); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
  };

  const save = async (status) => {
    if (saving) return;
    if (uploading || trBusy || coverBusy) { toast('Wait a moment. A picture is still uploading.', { icon: '⏳' }); return; }
    if (status === 'draft') { if (!form.title.trim()) { show({ title: 'Give the draft a title, so you can find it later.' }); return; } } else { const e = check(); if (Object.keys(e).length) { show(e); return; } }
    setSaving(status);
    const storyHtml = cleanHtml(form.storyHtml);
    const payload = {
      title: form.title.trim(), country: form.country, category: form.category, shortDescription: form.shortDescription.trim(),
      storyHtml, fullStory: htmlToText(storyHtml), origin: form.origin, significance: form.significance, coverImage: form.coverImage || { url: '', publicId: '' },
      alternativeNames: list(form.alternativeNames, ','), tags: [...new Set(list(form.tags, ',').map((t) => t.replace(/^#/, '').toLowerCase()))],
      references: list(form.references, '\n').map((r) => { const url = r.match(/https?:\/\/\S+/)?.[0] || ''; return { title: url ? r.replace(url, '').replace(/[\s:–-]+$/, '').trim() || url : r, url }; }),
      status: status === 'pending' && isAdmin ? 'approved' : status,
    };
    // The language a tale is written in is chosen once, when it is created. Translations are made later.
    if (!editing) payload.originalLanguage = form.originalLanguage === 'hi' ? 'hi' : 'en';
    if (!payload.category) delete payload.category;
    try { touched.current = false; await onSave(payload, status, editing ? null : translation); kept.drop(storeKey); } catch (err) { touched.current = true; keepNow(); toast.error(err.message || 'Could not save. Try again.', { duration: 6000 }); setSaving(''); }
  };

  const cover = async (files) => {
    const file = Array.from(files || [])[0]; if (!file) return; setCoverBusy(true);
    try { set({ coverImage: await uploadImage(file) }); } catch (err) { toast.error(err.message); }
    setCoverBusy(false);
  };

  /* ─── Fill from a file ─────────────────────────────────── */
  const fill = async (tale) => {
    setIncoming(null); setFound(null); setErrors({});
    const has = { ...tale.form, ...(tale.form.originalLanguage && { language: 1 }), ...(tale.storyHtml && { story: 1 }), ...(tale.cover && { cover: 1 }) }; const notes = [...tale.notes];
    set({ ...EMPTY, ...tale.form });
    const second = editing ? null : tale.translation || null;
    setTranslation(second); setTab('main'); setTrBusy(0);
    if (second) { trRaw.current = second.storyHtml || ''; setTrLoad((n) => n + 1); }
    const lost = editor.current?.load(tale.storyHtml) || 0;
    if (lost) notes.push(`${lost === 1 ? 'A picture' : `${lost} pictures`} in the file ${lost === 1 ? 'is' : 'are'} only on the computer that made it. Add ${lost === 1 ? 'it' : 'them'} in step 2.`);
    const report = () => setFilled({ parts: Object.keys(PARTS).filter((k) => has[k]).map((k) => PARTS[k]), missing: Object.keys(PARTS).filter((k) => !has[k]).map((k) => PARTS[k]), notes: [...notes] });
    report();
    if (tale.cover) {
      setCoverBusy(true);
      try { set({ coverImage: await uploadImageFrom(tale.cover) }); } catch (err) { delete has.cover; notes.push(`The cover could not be uploaded. ${err.message}`); report(); }
      setCoverBusy(false);
    }
  };
  const openFile = async (files) => {
    const file = Array.from(files || [])[0]; if (!file) return;
    if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') { toast.error('Choose an .html file.'); return; }
    if (file.size > 40 * 1024 * 1024) { toast.error('That file is too big. The limit is 40 MB.'); return; }
    let tale; try { tale = readTale(await file.text()); } catch { toast.error('That file could not be read.'); return; }
    if (!tale.storyHtml && !Object.keys(tale.form).length) { toast.error('There is no tale in that file.'); return; }
    if (form.title.trim() || form.shortDescription.trim() || htmlToWords(form.storyHtml)) setIncoming(tale); else fill(tale);
  };

  const restore = () => { setForm({ ...EMPTY, ...found.form }); setVersion((v) => v + 1); touched.current = true; setFound(null); };
  const category = getCategory(form.category); const country = COUNTRIES.find((c) => c.name === form.country);
  const ready = step === 3 ? Object.keys(check()).length === 0 : false;

  return (
    <div className="sf" ref={top}>
      {notice}
      {found && (
        <div className="sf-found" role="status">
          <p><b>You have work that was not saved</b>{form.title || found.form.title ? <> for “{found.form.title || form.title}”</> : ''}, from {new Date(found.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.</p>
          <div><button type="button" className="btn btn-gold btn-sm" onClick={restore}>Bring it back</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => { kept.drop(storeKey); setFound(null); }}>Discard</button></div>
        </div>
      )}

      <ol className="sf-steps">
        {STEPS.map((s, i) => <li key={s} className={i === step ? 'is-now' : i < step ? 'is-done' : ''}><button type="button" onClick={() => goTo(i)} aria-current={i === step ? 'step' : undefined}><i>{i < step ? '✓' : i + 1}</i><span>{s}</span></button></li>)}
      </ol>

      {step === 0 && (
        <section className="sf-card">
          {!editing && (
            <div className="sf-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); openFile(e.dataTransfer.files); }}>
              {incoming ? (
                <div role="alert"><p><b>Replace what you have written?</b> The file{incoming.form.title ? <> “{incoming.form.title}”</> : ''} will take the place of everything in this form.</p>
                  <div className="sf-file__act"><button type="button" className="btn btn-gold btn-sm" onClick={() => fill(incoming)}>Replace it</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setIncoming(null)}>Keep mine</button></div></div>
              ) : (
                <>
                  <div className="sf-file__text" role="status">
                    {filled ? <p><b>Filled from your file: </b>{filled.parts.join(', ')}.{filled.missing.length > 0 && <> Not in the file: {filled.missing.join(', ')}.</>}</p>
                      : <p><b>Have the whole tale in one .html file?</b> We can fill in every step for you.</p>}
                    {filled?.notes.map((n) => <p key={n} className="sf-file__note">{n}</p>)}
                    {translation && (
                      <p className="sf-file__extra">
                        <b>{translation.lang === 'hi' ? 'हिन्दी version' : 'English version'} found in the file</b>
                        {translation.form.title ? <> (“{translation.form.title}”)</> : ''} — check it in step 2. It will be saved with this tale{isAdmin ? ' and go live with it' : ' and sent for review'}.{' '}
                        <button type="button" className="sf-link" onClick={() => { setTranslation(null); setTab('main'); setTrBusy(0); }}>Don't add it</button>
                      </p>
                    )}
                  </div>
                  <div className="sf-file__act"><label className="btn btn-ghost btn-sm">{filled ? 'Use another file' : 'Fill from file'}<input type="file" accept=".html,.htm,text/html" onChange={(e) => { const picked = Array.from(e.target.files); e.target.value = ''; openFile(picked); }} /></label><button type="button" className="sf-link" onClick={downloadTemplate}>Get an example file</button></div>
                </>
              )}
            </div>
          )}
          <div className="form-group"><label className="form-label" htmlFor="f-title">Title</label><input className="form-input sf-title" maxLength={160} placeholder="The lady of Bhangarh fort" {...field('title')} />{Err('title')}</div>
          {trField('title', 'Title', 1, 150)}
          <div className="form-group"><label className="form-label" htmlFor="f-shortDescription">Short description</label><textarea className="form-textarea sf-short" maxLength={400} rows={3} placeholder="One or two lines that make people want to read it" {...field('shortDescription')} /><p className="form-hint-count">{form.shortDescription.length}/400</p>{Err('shortDescription')}</div>
          {trField('shortDescription', 'Short description', 3, 400)}
          {!editing && (
            <div className="form-group"><label className="form-label" htmlFor="f-originalLanguage">Language of this tale</label>
              <select className="form-select" {...field('originalLanguage')}><option value="en">English</option><option value="hi">हिन्दी (Hindi)</option></select>
              <p className="form-hint-count">Write the tale in this language. A translation can be added later from your profile.</p></div>
          )}
          <div className="sf-two">
            <div className="form-group"><label className="form-label" htmlFor="f-country">Country</label><select className="form-select" {...field('country')}><option value="">Choose a country</option>{COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.emoji} {c.name}</option>)}</select>{Err('country')}</div>
            <div className="form-group"><label className="form-label" htmlFor="f-alternativeNames">Other names <span className="form-hint">(optional)</span></label><input className="form-input" placeholder="Separate them with commas" {...field('alternativeNames')} /></div>
          </div>
          {trField('alternativeNames', 'Other names', 1)}
          <fieldset className="form-group sf-cats" id="f-category" tabIndex={-1}><legend className="form-label">Category</legend>
            <div className="contribute__cat-grid">{CATEGORIES.map((c) => <button key={c.slug} type="button" aria-pressed={form.category === c.slug} className={`contribute__cat-option ${form.category === c.slug ? 'contribute__cat-option--selected' : ''}`} onClick={() => set({ category: c.slug })}><span aria-hidden="true">{c.icon}</span><span>{c.name}</span></button>)}</div>{Err('category')}
          </fieldset>
        </section>
      )}

      {/* The editor stays alive while you look at other steps, so undo and running uploads are not lost. */}
      <section className="sf-write" id="f-storyHtml" hidden={step !== 1} tabIndex={-1}>
        {translation && (
          <div className="sf-foot__in" role="group" aria-label="Language to check">
            <button type="button" className={`btn btn-sm ${tab === 'main' ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={tab === 'main'} onClick={() => setTab('main')}>{mainName}</button>
            <button type="button" className={`btn btn-sm ${tab === 'tr' ? 'btn-gold' : 'btn-ghost'}`} aria-pressed={tab === 'tr'} onClick={() => setTab('tr')}>{trName}</button>
          </div>
        )}
        <div hidden={!!translation && tab === 'tr'}>
          <h2 className="sf-write__title">{form.title || 'Your tale'}</h2>
          {Err('storyHtml')}
          <StoryEditor ref={editor} value={form.storyHtml} version={version} onChange={(storyHtml) => set({ storyHtml })} onBusy={setUploading} />
        </div>
        {translation && (
          <div hidden={tab !== 'tr'} lang={translation.lang}>
            <StoryEditor ref={trEditor} value="" version={0} onChange={(storyHtml) => setTr({ storyHtml })} onBusy={setTrBusy} />
          </div>
        )}
      </section>

      {step === 2 && (
        <section className="sf-card">
          <div className="form-group"><span className="form-label">Cover picture</span>
            {form.coverImage?.url ? (
              <div className="sf-cover"><img src={form.coverImage.url} alt="Cover" /><div><label className="btn btn-ghost btn-sm">{coverBusy ? 'Uploading' : 'Change'}<input type="file" accept="image/*" hidden onChange={(e) => { cover(e.target.files); e.target.value = ''; }} /></label><button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ coverImage: null })}>Remove</button></div></div>
            ) : (
              <>
                <label className={`sf-drop ${coverBusy ? 'is-busy' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); cover(e.dataTransfer.files); }}><input type="file" accept="image/*" hidden onChange={(e) => { cover(e.target.files); e.target.value = ''; }} /><b>{coverBusy ? 'Uploading your cover' : 'Choose a cover, or drop it here'}</b><span>A wide picture looks best. Large photos are made smaller for you.</span></label>
                {firstPicture && !coverBusy && <button type="button" className="sf-link" onClick={() => set({ coverImage: { url: firstPicture, publicId: '' } })}>Use the first picture of the story</button>}
              </>
            )}
          </div>
          <div className="form-group"><label className="form-label" htmlFor="f-tags">Tags <span className="form-hint">(optional)</span></label><input className="form-input" placeholder="ghost, fort, rajasthan" {...field('tags')} />{form.tags.trim() && <p className="sf-tags">{list(form.tags, ',').map((t, i) => <span key={`${t}${i}`}>#{t.replace(/^#/, '').toLowerCase()}</span>)}</p>}</div>
          <div className="form-group"><label className="form-label" htmlFor="f-origin">Where it comes from <span className="form-hint">(optional)</span></label><textarea className="form-textarea" rows={3} placeholder="When and where was it first told? Which real events are linked to it?" {...field('origin')} /></div>
          {trField('origin', 'Where it comes from')}
          <div className="form-group"><label className="form-label" htmlFor="f-significance">Why it matters <span className="form-hint">(optional)</span></label><textarea className="form-textarea" rows={3} placeholder="What does this tale mean to the people who tell it?" {...field('significance')} /></div>
          {trField('significance', 'Why it matters')}
          <div className="form-group"><label className="form-label" htmlFor="f-references">Sources <span className="form-hint">(optional)</span></label><textarea className="form-textarea" rows={3} placeholder="Books, articles or links you used. One on each line." {...field('references')} /></div>
        </section>
      )}

      {step === 3 && (
        <section className="sf-check">
          <p className="sf-check__intro">This is how readers will see it.</p>
          <article className="sf-preview">
            {form.coverImage?.url && <img className="sf-preview__cover" src={form.coverImage.url} alt="" />}
            <div className="sf-preview__body">
              <p className="sf-preview__meta">{[country && `${country.emoji} ${country.name}`, category?.name, `${readingMinutes(words)} min read`, `${countWords(words).toLocaleString()} words`].filter(Boolean).join('  ·  ')}</p>
              <h2>{form.title || 'No title yet'}</h2>
              <p className="sf-preview__short">{form.shortDescription}</p>
              <StoryContent html={cleanHtml(form.storyHtml)} />
            </div>
          </article>
          {translation && (
            <>
              <p className="sf-check__intro">{trName} version</p>
              <article className="sf-preview" lang={translation.lang}>
                <div className="sf-preview__body">
                  <h2>{translation.form.title}</h2>
                  <p className="sf-preview__short">{translation.form.shortDescription}</p>
                  <StoryContent html={cleanHtml(translation.storyHtml)} />
                  {translation.form.origin && <><h3>Where it comes from</h3><p>{translation.form.origin}</p></>}
                  {translation.form.significance && <><h3>Why it matters</h3><p>{translation.form.significance}</p></>}
                </div>
              </article>
            </>
          )}
          {!ready && <p className="sf-missing">Something is missing. Press the button and we will take you to it.</p>}
        </section>
      )}

      <div className="sf-foot">
        <div className="sf-foot__in">
          {step > 0 && <button type="button" className="btn btn-ghost" onClick={() => goTo(step - 1)}>Back</button>}
          <p className="sf-state" role="status">{uploading + trBusy ? `Uploading ${uploading + trBusy} ${uploading + trBusy === 1 ? 'picture' : 'pictures'}` : saving ? 'Saving' : keptAt ? `Kept in this browser at ${keptAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}</p>
          <button type="button" className="btn btn-ghost" onClick={() => save('draft')} disabled={!!saving}>{saving === 'draft' ? 'Saving' : 'Save draft'}</button>
          {step < 3 ? <button type="button" className="btn btn-gold" onClick={() => goTo(step + 1)}>Next</button>
            : <button type="button" className="btn btn-gold" onClick={() => save('pending')} disabled={!!saving}>{saving === 'pending' ? 'Sending' : isAdmin ? 'Publish' : editing ? 'Send for review again' : 'Send for review'}</button>}
        </div>
      </div>
    </div>
  );
};

export default StoryForm;