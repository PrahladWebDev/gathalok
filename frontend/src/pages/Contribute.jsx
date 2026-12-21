import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { createStory } from '../store/slices/storySlice';
import { openAuthModal } from '../store/slices/uiSlice';
import { becomeContributor } from '../store/slices/authSlice';
import toast from 'react-hot-toast';
import StoryForm from '../components/story/StoryForm';
import api from '../utils/api';
import { uploadImageFrom } from '../utils/uploadImage';
import { cleanPaste } from '../components/story/editor/extensions';
import { cleanHtml, htmlToText } from '../components/story/storyFormat';
import { useI18n } from '../i18n';
import './Contribute.css';

const Gate = ({ title, text, action, onClick, busy }) => (
  <div className="contribute contribute--gate"><div className="container"><div className="contribute__gate-content">
    <span className="contribute__gate-icon" aria-hidden="true">📜</span><h2>{title}</h2><p>{text}</p>
    <button type="button" className="btn btn-gold btn-lg" onClick={onClick} disabled={busy}>{action}</button>
  </div></div></div>
);

const Contribute = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const [busy, setBusy] = useState(false);
  const { t } = useI18n();

  if (!user) return <Gate title={t('Share a tale')} text={t('Sign in to add stories from your region, family or culture.')} action={t('Sign in')} onClick={() => dispatch(openAuthModal('login'))} />;
  if (user.role === 'user') {
    return (
      <Gate title={t('Become a contributor')} text={t('It is free and takes one click. After that you can write and send tales.')} action={busy ? t('One moment') : t('Become a contributor')} busy={busy}
        onClick={async () => {
          setBusy(true);
          const res = await dispatch(becomeContributor());
          setBusy(false);
          if (res.meta.requestStatus === 'fulfilled') toast.success(t('You are now a contributor!')); else toast.error(res.payload || t('That did not work. Try again.'));
        }} />
    );
  }

  const isAdmin = user.role === 'admin';
  // The translation's story gets the same clean-up the editor gives the original (headings become the
  // site's h3/h4, bold/italic become strong/em, pictures become captioned figures). Then its pictures
  // (built into the file, or from another website) are copied into our own storage: the server keeps
  // only web links. The same picture is uploaded once, even if it appears twice.
  const uploadPictures = async (raw) => {
    const doc = new DOMParser().parseFromString(cleanPaste(raw, { key: (n) => `t${n}` }).html, 'text/html');
    [['b', 'strong'], ['i', 'em']].forEach(([from, to]) => doc.body.querySelectorAll(from).forEach((el) => {
      const n = doc.createElement(to); n.append(...el.childNodes); el.replaceWith(n);
    }));
    const imgs = Array.from(doc.querySelectorAll('img')).filter((img) => {
      const src = img.getAttribute('src') || '';
      return /^data:image\//i.test(src) || (/^https?:\/\//i.test(src) && !/res\.cloudinary\.com\/.*\/gathalok\//i.test(src));
    });
    const done = new Map(); let failed = 0;
    for (const img of imgs) {
      const src = img.getAttribute('src');
      try {
        if (!done.has(src)) done.set(src, (await uploadImageFrom(src)).url);
        img.setAttribute('src', done.get(src));
      } catch {
        failed += 1;
        (img.closest('figure') || img).remove();
      }
    }
    return { html: doc.body.innerHTML, failed };
  };

  // translation: a second language that came in the same .html file ({ lang, form, storyHtml }), or null.
  const onSave = async (payload, status, translation) => {
    const res = await dispatch(createStory(payload));
    if (res.meta.requestStatus !== 'fulfilled') throw new Error(res.payload || t('Could not send your story. Try again.'));
    const story = res.payload?.data;
    toast.success(status === 'draft' ? t('Draft saved. You can find it in your profile.') : isAdmin ? t('Your story is live!') : t('Sent for review. We will tell you when it is live.'));

    // The tale is saved; now its other-language version. A failure here never loses the tale itself.
    if (translation && story?._id) {
      const tr = translation.form;
      try {
        const pics = await uploadPictures(translation.storyHtml || '');
        if (pics.failed) toast.error(`${pics.failed === 1 ? 'A picture' : `${pics.failed} pictures`} in the ${translation.lang === 'hi' ? 'Hindi' : 'English'} version could not be uploaded. Add ${pics.failed === 1 ? 'it' : 'them'} from My Contributions.`, { duration: 8000 });
        const storyHtml = cleanHtml(pics.html);
        await api.post(`/stories/${story._id}/translations/${translation.lang}`, {
          title: tr.title || '',
          shortDescription: tr.shortDescription || '',
          storyHtml,
          fullStory: htmlToText(storyHtml),
          origin: tr.origin || '',
          significance: tr.significance || '',
          alternativeNames: (tr.alternativeNames || '').split(',').map((n) => n.trim()).filter(Boolean),
          submit: status !== 'draft',
        }, { timeout: 60000 });
        const name = translation.lang === 'hi' ? 'Hindi' : 'English';
        toast.success(status === 'draft' ? `${name} version saved as a draft too.` : isAdmin ? `${name} version is live too.` : `${name} version sent for review too.`);
      } catch (err) {
        toast.error(`The tale is saved, but its ${translation.lang === 'hi' ? 'Hindi' : 'English'} version was not: ${err.response?.data?.message || 'try again from My Contributions → Add version.'}`, { duration: 8000 });
      }
    }
    navigate('/profile');
  };

  return (
    <div className="contribute">
      <header className="contribute__header"><div className="container"><h1>{t('Share a tale')}</h1><p className="contribute__subtitle">{isAdmin ? t('You are an admin, so your story goes live at once.') : t('We read every story and usually answer in 1 to 3 days.')}</p></div></header>
      <div className="container"><StoryForm storeKey={`gathalok_story_${user._id}_new`} onSave={onSave} isAdmin={isAdmin} /></div>
    </div>
  );
};

export default Contribute;
