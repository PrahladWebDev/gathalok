import React, { useEffect, useRef, useState } from 'react';
import ThemeToggle from '../layout/ThemeToggle';
import './ReadingTools.css';

const KEY = 'gathalok_text_size';
const SIZES = [0.9, 1, 1.12, 1.26, 1.42];
export const readTextSize = () => { try { const n = Number(localStorage.getItem(KEY)); return SIZES.includes(n) ? n : 1; } catch { return 1; } };

/** The thin line at the top that shows how far into the tale you are. */
export const ReadingProgress = ({ target }) => {
  const bar = useRef(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0; const el = target.current; if (!el || !bar.current) return;
      const r = el.getBoundingClientRect(); const view = window.innerHeight; const all = r.height - view * 0.6;
      bar.current.style.transform = `scaleX(${Math.min(1, Math.max(0, (view * 0.4 - r.top) / Math.max(all, 1)))})`;
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
    draw(); window.addEventListener('scroll', ask, { passive: true }); window.addEventListener('resize', ask);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); };
  }, [target]);
  return <div className="read-progress" aria-hidden="true"><i ref={bar} /></div>;
};

const ReadingTools = ({ minutes, size, onSize, bookmarked, onBookmark, onShare }) => {
  const at = SIZES.indexOf(size);
  const change = (d) => { const n = SIZES[Math.min(SIZES.length - 1, Math.max(0, at + d))]; onSize(n); try { localStorage.setItem(KEY, String(n)); } catch { /* private mode */ } };
  return (
    <div className="read-tools" role="group" aria-label="Reading tools">
      <span className="read-tools__time">{minutes} min read</span>
      <button type="button" onClick={() => change(-1)} disabled={at === 0} aria-label="Smaller text" title="Smaller text"><span className="read-tools__a">A</span></button>
      <button type="button" onClick={() => change(1)} disabled={at === SIZES.length - 1} aria-label="Larger text" title="Larger text"><span className="read-tools__a is-big">A</span></button>
      <ThemeToggle label />
      <span className="read-tools__gap" />
      <button type="button" onClick={onBookmark} aria-pressed={bookmarked}>{bookmarked ? 'Saved' : 'Save'}</button>
      <button type="button" onClick={onShare}>Share</button>
    </div>
  );
};

/** Links to the parts of a long tale. */
export const PartsList = ({ heads }) => {
  const [open, setOpen] = useState(false);
  if (heads.length < 3) return null;
  return (
    <details className="read-parts" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary>Parts of this tale</summary>
      <ol>{heads.map((h) => <li key={h.id}><a href={`#${h.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' }); }}>{h.text}</a></li>)}</ol></details>
  );
};

export default ReadingTools;
