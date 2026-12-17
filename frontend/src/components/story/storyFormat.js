import DOMPurify from 'dompurify';

/*
 * A story is kept in two forms:
 *   storyHtml   the full rich text. The website edits and shows this one.
 *   fullStory   a simple text version of the same story:
 *                 paragraphs separated by a blank line, **bold**, *italic*, ## Heading, > Quote, - List item
 *                 [[img|align|width%|url|caption]]
 *               Older stories have only this form, and the phone and desktop apps read it.
 */

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ─── The simple form ────────────────────────────────────── */
const IMG_RE = /^\[\[img\|(left|right|center|full)\|(\d{1,3}|s|m|l)\|(https?:\/\/[^|\]\s]+)\|?([^\]]*)\]\]$/;
const OLD_SIZES = {
  left: { s: 28, m: 40, l: 55 }, right: { s: 28, m: 40, l: 55 },
  center: { s: 40, m: 65, l: 85 }, full: { s: 100, m: 100, l: 100 },
};

const parseImg = (block) => {
  const m = block.trim().match(IMG_RE);
  if (!m) return null;
  const width = /^\d+$/.test(m[2]) ? clamp(parseInt(m[2], 10), 10, 100) : OLD_SIZES[m[1]][m[2]];
  return { align: m[1], width, url: m[3], caption: (m[4] || '').trim() };
};
const imgToken = ({ align, width, url, caption }) =>
  `[[img|${align}|${clamp(Math.round(width), 10, 100)}|${url.replace(/[|\]\s]/g, encodeURIComponent)}|${String(caption).replace(/[|[\]\n]/g, ' ').trim()}]]`;

const splitBlocks = (text) =>
  (text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map((b) => b.replace(/^\n+|\n+$/g, '')).filter((b) => b.trim() !== '');

const inline = (t) =>
  esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

const figure = ({ align, width, url, caption }) =>
  `<figure data-type="image" data-align="${align}" data-width="${width}"><img src="${esc(url)}" alt="${esc(caption)}"><figcaption>${esc(caption)}</figcaption></figure>`;

/** Simple text → rich text, so old stories open in the editor and on the story page. */
export const textToHtml = (text) => splitBlocks(text).map((block) => {
  const img = parseImg(block);
  if (img) return figure(img);
  if (block.startsWith('## ')) return `<h3>${inline(block.slice(3))}</h3>`;
  if (block.startsWith('> ')) return `<blockquote><p>${inline(block.replace(/^>\s?/gm, ''))}</p></blockquote>`;
  const lines = block.split('\n');
  if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li><p>${inline(l.slice(2))}</p></li>`).join('')}</ul>`;
  return `<p>${inline(block)}</p>`;
}).join('');

/** The rich text of any story, old or new. */
export const storyToHtml = (story) => story?.storyHtml || textToHtml(story?.fullStory);

/* ─── Cleaning ───────────────────────────────────────────── */
const CLEAN = {
  ALLOWED_TAGS: ['p', 'h3', 'h4', 'br', 'hr', 'strong', 'em', 'u', 's', 'sub', 'sup', 'a', 'ul', 'ol', 'li', 'blockquote',
    'div', 'span', 'mark', 'figure', 'figcaption', 'img', 'table', 'tbody', 'tr', 'td', 'th'],
  ALLOWED_ATTR: ['href', 'target', 'rel', 'src', 'alt', 'colspan', 'rowspan', 'start',
    'data-type', 'data-align', 'data-width', 'data-tone', 'data-size', 'data-mark', 'data-id'],
  ALLOW_DATA_ATTR: false,
  // the address rule below is only for href and src
  ADD_URI_SAFE_ATTR: ['target', 'rel', 'colspan', 'rowspan', 'start', 'data-type', 'data-align', 'data-width', 'data-tone', 'data-size', 'data-mark', 'data-id'],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
};
const toDom = (html) => new DOMParser().parseFromString(`<body>${DOMPurify.sanitize(html || '', CLEAN)}</body>`, 'text/html').body;

/** What gets saved: no pictures that are still uploading, and no empty lines at the end. */
export const cleanHtml = (html) => {
  const body = toDom(html);
  body.querySelectorAll('figure').forEach((f) => { if (!f.querySelector('img[src]')) f.remove(); });
  while (body.lastElementChild && body.lastElementChild.tagName === 'P' && !body.lastElementChild.textContent.trim() && !body.lastElementChild.querySelector('img')) body.lastElementChild.remove();
  return body.innerHTML;
};

/* ─── Rich text → the simple form, for the apps ──────────── */
const simpleInline = (node) => {
  let out = '';
  node.childNodes.forEach((n) => {
    if (n.nodeType === 3) { out += n.nodeValue.replace(/\u00a0/g, ' '); return; }
    if (n.nodeType !== 1) return;
    if (n.tagName === 'BR') { out += '\n'; return; }
    const t = simpleInline(n);
    const mark = n.tagName === 'STRONG' ? '**' : n.tagName === 'EM' ? '*' : '';
    if (!mark || t.includes('*')) { out += t; return; }
    const [, a, mid, b] = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
    out += mid ? `${a}${mark}${mid}${mark}${b}` : t;
  });
  return out;
};
const oneLine = (n) => simpleInline(n).replace(/\s*\n\s*/g, ' ').trim();

export const htmlToText = (html) => {
  const blocks = [];
  const add = (t) => { if (t.trim()) blocks.push(t.trim()); };
  const list = (el, depth) => [...el.children].flatMap((li, i) => {
    const copy = li.cloneNode(true); copy.querySelectorAll('ul,ol').forEach((x) => x.remove());
    const sub = [...li.children].filter((c) => /^(UL|OL)$/.test(c.tagName)).flatMap((c) => list(c, depth + 1));
    const t = oneLine(copy);
    return [...(t ? [`- ${el.tagName === 'OL' ? `${(parseInt(el.getAttribute('start'), 10) || 1) + i}. ` : ''}${t}`] : []), ...sub];
  });
  const walk = (el) => [...el.childNodes].forEach((n) => {
    if (n.nodeType === 3) { add(n.nodeValue); return; }
    if (n.nodeType !== 1) return;
    const type = n.getAttribute('data-type');
    if (n.tagName === 'FIGURE') {
      const img = n.querySelector('img');
      if (img?.getAttribute('src')) blocks.push(imgToken({ align: n.dataset.align || 'center', width: parseInt(n.dataset.width, 10) || 60, url: img.getAttribute('src'), caption: n.querySelector('figcaption')?.textContent || '' }));
    } else if (type === 'video') add(`https://youtu.be/${n.dataset.id}`);
    else if (/^H[1-6]$/.test(n.tagName)) { const t = oneLine(n).replace(/\*/g, ''); if (t) blocks.push(`## ${t}`); }
    else if (n.tagName === 'BLOCKQUOTE') { const t = [...n.children].map((c) => simpleInline(c).trim()).filter(Boolean).join('\n'); if (t) blocks.push(t.split('\n').map((l) => `> ${l}`).join('\n')); }
    else if (n.tagName === 'UL' || n.tagName === 'OL') { const t = list(n, 0).join('\n'); if (t) blocks.push(t); }
    else if (n.tagName === 'TABLE') [...n.querySelectorAll('tr')].forEach((tr) => { const cells = [...tr.children].map(oneLine); if (cells.some(Boolean)) add(cells.join(' | ')); });
    else if (n.tagName === 'HR') blocks.push('✦');
    else if (type === 'verse') add([...n.children].map((c) => simpleInline(c).trim()).join('\n'));
    else if (n.tagName === 'DIV') walk(n);
    else add(simpleInline(n));
  });
  walk(toDom(html));
  return blocks.join('\n\n');
};

/** Only the words: for "Listen", the length check and the reading time. */
export const htmlToWords = (html) => {
  const body = toDom(html);
  body.querySelectorAll('figure, hr, [data-type=video]').forEach((n) => n.remove());
  body.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  body.querySelectorAll('p, h3, h4, li, tr').forEach((n) => n.append('\n\n'));
  body.querySelectorAll('td, th').forEach((n) => n.append(' '));
  return body.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
};
export const countWords = (text) => (text.match(/[^\s]+/g) || []).length;
export const readingMinutes = (text) => Math.max(1, Math.round(countWords(text) / 200));

/** The 11 character id in any kind of YouTube link. */
export const youtubeId = (url) => {
  const m = String(url).trim().match(/^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/i);
  return m ? m[1] : null;
};

/** Rich text made ready for the page: widths set, videos playable, headings numbered for the contents list. */
export const htmlForPage = (html) => {
  const body = toDom(html); const heads = [];
  body.querySelectorAll('figure').forEach((f) => {
    const img = f.querySelector('img'); if (!img) { f.remove(); return; }
    const align = /^(left|right|full)$/.test(f.dataset.align) ? f.dataset.align : 'center';
    f.className = `sc-img sc-img--${align}`;
    if (align !== 'full') f.style.width = `${clamp(parseInt(f.dataset.width, 10) || 60, 10, 100)}%`;
    img.setAttribute('loading', 'lazy'); img.setAttribute('decoding', 'async');
    const cap = f.querySelector('figcaption'); if (cap && !cap.textContent.trim()) cap.remove();
    if (!img.getAttribute('alt')) img.setAttribute('alt', cap?.textContent.trim() || '');
  });
  body.querySelectorAll('div[data-type=video]').forEach((v) => {
    if (!/^[\w-]{11}$/.test(v.dataset.id || '')) { v.remove(); return; }
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${v.dataset.id}`; f.title = 'Video'; f.loading = 'lazy'; f.allow = 'encrypted-media; picture-in-picture; fullscreen'; f.setAttribute('allowfullscreen', ''); f.referrerPolicy = 'strict-origin-when-cross-origin';
    v.className = 'sc-video'; v.replaceChildren(f);
  });
  body.querySelectorAll('table').forEach((t) => { const w = document.createElement('div'); w.className = 'sc-table'; t.replaceWith(w); w.append(t); });
  body.querySelectorAll('h3, h4').forEach((h, i) => { const t = h.textContent.trim(); if (!t) return; h.id = `part-${i + 1}`; if (h.tagName === 'H3') heads.push({ id: h.id, text: t }); });
  const first = body.firstElementChild; if (first?.tagName === 'P' && !first.dataset.align && /^[A-Za-z]/.test(first.textContent.trim()) && first.textContent.trim().length > 120) first.classList.add('sc-first');
  return { html: body.innerHTML, heads };
};
