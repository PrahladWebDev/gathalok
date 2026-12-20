import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../utils/api';
import StoryCard from '../components/story/StoryCard';

// A reading list someone chose to share from the app or the website.
// Opened from links like /u/:username/c/:name
const SharedCollection = () => {
  const { username, name } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null); setError('');
    api.get(`/users/${encodeURIComponent(username)}/collections/${encodeURIComponent(name)}`)
      .then((r) => setData(r.data.data))
      .catch((e) => setError(e.response?.data?.message || 'This collection could not be opened.'));
  }, [username, name]);

  return (
    <div className="container" style={{ padding: '2rem 1rem 4rem', maxWidth: 1100, margin: '0 auto' }}>
      {error ? (
        <p style={{ textAlign: 'center', marginTop: '3rem' }}>{error}</p>
      ) : !data ? (
        <p style={{ textAlign: 'center', marginTop: '3rem' }}>Opening the collection…</p>
      ) : (
        <>
          <p style={{ opacity: 0.7, marginBottom: 4 }}>
            A reading list by <Link to={`/u/${data.owner.username}`}>{data.owner.name}</Link>
          </p>
          <h1 style={{ marginTop: 0 }}>{data.name}</h1>
          <p style={{ opacity: 0.7 }}>{data.stories.length} {data.stories.length === 1 ? 'tale' : 'tales'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1.25rem', marginTop: '1.5rem' }}>
            {data.stories.map((s) => <StoryCard key={s._id} story={s} />)}
          </div>
        </>
      )}
    </div>
  );
};

export default SharedCollection;
