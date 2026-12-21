import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import api from '../utils/api';
import toast from 'react-hot-toast';
import StoryForm from '../components/story/StoryForm';
import { storyToHtml } from '../components/story/storyFormat';
import { useI18n } from '../i18n';
import './Contribute.css';

const toForm = (s) => ({
  title: s.title || '', alternativeNames: (s.alternativeNames || []).join(', '), country: s.country || '', category: s.category || '',
  shortDescription: s.shortDescription || '', storyHtml: storyToHtml(s), origin: s.origin || '', significance: s.significance || '',
  tags: (s.tags || []).join(', '), references: (s.references || []).map((r) => (typeof r === 'string' ? r : [r.title !== r.url && r.title, r.url].filter(Boolean).join(' '))).join('\n'),
  coverImage: s.coverImage?.url ? { url: s.coverImage.url, publicId: s.coverImage.publicId || '' } : null,
});

const ContributeEdit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const [story, setStory] = useState(null);
  const { t } = useI18n();

  useEffect(() => {
    let on = true;
    api.get(`/stories/id/${id}`).then((r) => { if (on) setStory(r.data.data); })
      .catch((err) => { if (on) { toast.error(err.response?.data?.message || t('Could not open this story.')); navigate('/profile'); } });
    return () => { on = false; };
  }, [id, navigate]);
  const start = useMemo(() => (story ? toForm(story) : null), [story]);

  if (!user) return <Navigate to="/" />;
  if (!start) return <div className="contribute"><div className="loading-screen" style={{ minHeight: '80vh' }}><div className="spinner" /><p>{t('Opening the story')}</p></div></div>;

  const isAdmin = user.role === 'admin';
  // A story that an admin is reading now cannot be changed at the same time.
  if (story.status === 'pending' && !isAdmin) {
    return (
      <div className="contribute contribute--gate"><div className="container"><div className="contribute__gate-content">
        <span className="contribute__gate-icon" aria-hidden="true">📖</span><h2>{t('This story is being reviewed')}</h2><p>{t('You can change it again after the review.')}</p><Link to="/profile" className="btn btn-gold">{t('Back to your profile')}</Link>
      </div></div></div>
    );
  }

  const onSave = async (payload, status) => {
    try { await api.put(`/stories/${id}`, payload, { timeout: 60000 }); } catch (err) { throw new Error(err.response?.data?.message || t('Could not save. Check your connection and try again.')); }
    toast.success(status === 'draft' ? t('Draft saved.') : isAdmin ? t('Your changes are live.') : t('Sent for review again.'));
    navigate('/profile');
  };

  return (
    <div className="contribute">
      <header className="contribute__header"><div className="container"><Link to="/profile" className="contribute__back">{t('Back to your profile')}</Link><h1>{t('Change your story')}</h1></div></header>
      <div className="container">
        <StoryForm key={id} start={start} storeKey={`gathalok_story_${user._id}_${id}`} onSave={onSave} isAdmin={isAdmin} editing
          notice={<>
            {story.adminNote && <div className="contribute__admin-note"><strong>{t('Note from the reviewer:')}</strong> {story.adminNote}</div>}
            {story.status === 'approved' && !isAdmin && <div className="contribute__admin-note">{t('This story is live. If you save a change, it leaves the site until it is reviewed again.')}</div>}
          </>} />
      </div>
    </div>
  );
};

export default ContributeEdit;
