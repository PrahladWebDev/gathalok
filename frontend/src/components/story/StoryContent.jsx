import React, { useEffect, useMemo, useState } from 'react';
import { htmlForPage } from './storyFormat';
import './StoryContent.css';

/** Shows a story. Tapping a picture opens it large. */
const StoryContent = ({ html, className = '', lang }) => {
  const page = useMemo(() => htmlForPage(html), [html]);      // cleaned again here, so old or copied text is safe too
  const [zoom, setZoom] = useState(null);

  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setZoom(null); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [zoom]);

  const onClick = (e) => {
    if (e.target.tagName !== 'IMG' || e.target.closest('a')) return;
    setZoom({ src: e.target.currentSrc || e.target.src, alt: e.target.alt, caption: e.target.closest('figure')?.querySelector('figcaption')?.textContent });
  };

  return (
    <>
      <div lang={lang} className={`prose story-content story-content--page ${className}`} onClick={onClick} dangerouslySetInnerHTML={{ __html: page.html }} />
      {zoom && (
        <div className="sc-zoom" role="dialog" aria-modal="true" aria-label={zoom.alt || 'Picture'} onClick={() => setZoom(null)}>
          <button type="button" className="sc-zoom__close" aria-label="Close" autoFocus>✕</button>
          <img src={zoom.src} alt={zoom.alt} />
          {zoom.caption && <p>{zoom.caption}</p>}
        </div>
      )}
    </>
  );
};

export default StoryContent;
