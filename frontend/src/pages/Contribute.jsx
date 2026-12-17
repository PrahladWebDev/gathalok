import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { createStory } from '../store/slices/storySlice';
import { openAuthModal } from '../store/slices/uiSlice';
import { becomeContributor } from '../store/slices/authSlice';
import toast from 'react-hot-toast';
import StoryForm from '../components/story/StoryForm';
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

  if (!user) return <Gate title="Share a tale" text="Sign in to add stories from your region, family or culture." action="Sign in" onClick={() => dispatch(openAuthModal('login'))} />;
  if (user.role === 'user') {
    return (
      <Gate title="Become a contributor" text="It is free and takes one click. After that you can write and send tales." action={busy ? 'One moment' : 'Become a contributor'} busy={busy}
        onClick={async () => {
          setBusy(true);
          const res = await dispatch(becomeContributor());
          setBusy(false);
          if (res.meta.requestStatus === 'fulfilled') toast.success('You are now a contributor!'); else toast.error(res.payload || 'That did not work. Try again.');
        }} />
    );
  }

  const isAdmin = user.role === 'admin';
  const onSave = async (payload, status) => {
    const res = await dispatch(createStory(payload));
    if (res.meta.requestStatus !== 'fulfilled') throw new Error(res.payload || 'Could not send your story. Try again.');
    toast.success(status === 'draft' ? 'Draft saved. You can find it in your profile.' : isAdmin ? 'Your story is live!' : 'Sent for review. We will tell you when it is live.');
    navigate('/profile');
  };

  return (
    <div className="contribute">
      <header className="contribute__header"><div className="container"><h1>Share a tale</h1><p className="contribute__subtitle">{isAdmin ? 'You are an admin, so your story goes live at once.' : 'We read every story and usually answer in 1 to 3 days.'}</p></div></header>
      <div className="container"><StoryForm storeKey={`gathalok_story_${user._id}_new`} onSave={onSave} isAdmin={isAdmin} /></div>
    </div>
  );
};

export default Contribute;
