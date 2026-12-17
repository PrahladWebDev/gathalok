import { Node, Mark, Extension, mergeAttributes, textblockTypeInputRule } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import ImageView from './ImageView';
import { youtubeId } from '../storyFormat';

/* Colours are saved by name, not as numbers, so each theme can show a shade that is easy to read. */
export const TONES = [['gold', 'Gold'], ['crimson', 'Crimson'], ['saffron', 'Saffron'], ['forest', 'Green'], ['sky', 'Blue'], ['violet', 'Violet'], ['grey', 'Grey']];
export const MARKS = [['gold', 'Yellow'], ['rose', 'Pink'], ['green', 'Green'], ['blue', 'Blue']];
export const SIZES = [['small', 'Small'], ['', 'Normal'], ['large', 'Large'], ['huge', 'Huge']];

const fromData = (name) => ({ default: null, parseHTML: (el) => el.getAttribute(`data-${name}`), renderHTML: (a) => (a[name] ? { [`data-${name}`]: a[name] } : {}) });

const TextLook = Mark.create({
  name: 'look',
  addAttributes() { return { tone: fromData('tone'), size: fromData('size') }; },
  parseHTML() { return [{ tag: 'span[data-tone]' }, { tag: 'span[data-size]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', HTMLAttributes, 0]; },
  addCommands() {
    return {
      setLook: (attrs) => ({ chain, editor }) => {
        const next = { ...editor.getAttributes('look'), ...attrs };
        return next.tone || next.size ? chain().setMark('look', next).run() : chain().unsetMark('look').run();
      },
    };
  },
});

const Highlight = Mark.create({
  name: 'highlight',
  addAttributes() { return { mark: fromData('mark') }; },
  parseHTML() { return [{ tag: 'mark[data-mark]' }, { tag: 'mark', getAttrs: () => ({ mark: 'gold' }) }]; },
  renderHTML({ HTMLAttributes }) { return ['mark', HTMLAttributes, 0]; },
});

const Align = Extension.create({
  name: 'align',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: { align: { default: null, parseHTML: (el) => { const a = el.getAttribute('data-align') || el.style.textAlign; return /^(center|right|justify)$/.test(a) ? a : null; }, renderHTML: (a) => (a.align ? { 'data-align': a.align } : {}) } },
    }];
  },
  addCommands() {
    return { setAlign: (align) => ({ commands }) => ['paragraph', 'heading'].map((t) => commands.updateAttributes(t, { align: align || null })).some(Boolean) };
  },
  addKeyboardShortcuts() {
    const to = (a) => () => this.editor.commands.setAlign(a);
    return { 'Mod-Shift-l': to(null), 'Mod-Shift-e': to('center'), 'Mod-Shift-r': to('right'), 'Mod-Shift-j': to('justify') };
  },
});

/** Lines of a song, mantra or poem, kept together in the middle of the page. */
const Verse = Node.create({
  name: 'verse',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  parseHTML() { return [{ tag: 'div[data-type=verse]' }]; },
  renderHTML() { return ['div', { 'data-type': 'verse' }, 0]; },
  addCommands() { return { toggleVerse: () => ({ commands }) => commands.toggleWrap('verse') }; },
});

const Video = Node.create({
  name: 'video',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() { return { id: fromData('id') }; },
  parseHTML() {
    return [
      { tag: 'div[data-type=video]' },
      { tag: 'iframe[src]', getAttrs: (el) => { const id = youtubeId(el.getAttribute('src')); return id ? { id } : false; } },
    ];
  },
  renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes({ 'data-type': 'video' }, HTMLAttributes)]; },
  addNodeView() {
    return ({ node }) => {       // a still picture: a real player would take the clicks that select and move it
      const dom = document.createElement('div'); dom.className = 'sc-video sc-video--still';
      const img = document.createElement('img'); img.src = `https://i.ytimg.com/vi/${node.attrs.id}/hqdefault.jpg`; img.alt = ''; img.draggable = false;
      const t = document.createElement('span'); t.textContent = '▶ YouTube video';
      dom.append(img, t); return { dom };
    };
  },
});

const StoryImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null }, caption: { default: '' }, align: { default: 'center' }, width: { default: 70 },
      upload: { default: null }, failed: { default: null },        // only while a picture is on its way
    };
  },
  parseHTML() {
    const read = (el) => {
      const img = el.tagName === 'IMG' ? el : el.querySelector('img');
      if (!img && !el.dataset.upload) return false;
      const align = el.getAttribute('data-align');
      return {
        src: img?.getAttribute('src') || null, upload: el.dataset.upload || null,
        caption: (el.querySelector?.('figcaption')?.textContent || '').trim(),
        align: /^(left|right|full)$/.test(align) ? align : 'center',
        width: Math.min(100, Math.max(10, parseInt(el.getAttribute('data-width'), 10) || 70)),
      };
    };
    return [{ tag: 'figure', getAttrs: read }, { tag: 'img[src]', getAttrs: read }];
  },
  renderHTML({ node }) {
    const { src, caption, align, width, upload } = node.attrs;
    return ['figure', { 'data-type': 'image', 'data-align': align, 'data-width': width, ...(upload ? { 'data-upload': upload } : {}) }, ['img', { src, alt: caption }], ['figcaption', {}, caption]];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView, {
      className: 'se-fig',
      attrs: ({ node }) => ({ 'data-align': node.attrs.align, style: node.attrs.align === 'full' ? 'width:100%' : `width:${node.attrs.width}%` }),
      // the caption box and the buttons handle their own typing and clicks
      stopEvent: ({ event }) => /^(INPUT|TEXTAREA|BUTTON)$/.test(event.target.tagName) || !!event.target.closest?.('[data-own]'),
    });
  },
});

/* "# " and "## " at the start of a line make a heading too, for people used to Markdown. */
const HashHeading = Extension.create({
  name: 'hashHeading',
  addInputRules() { return [textblockTypeInputRule({ find: /^#{1,2}\s$/, type: this.editor.schema.nodes.heading, getAttributes: { level: 3 } })]; },
});

export const makeExtensions = (placeholder) => [
  HashHeading,
  StarterKit.configure({ heading: { levels: [3, 4] }, code: false, codeBlock: false, dropcursor: { color: 'var(--gold)', width: 4 } }),
  Underline, Subscript, Superscript, TextLook, Highlight, Align, Verse, Video, StoryImage,
  Link.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['mailto'], HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
  Table.configure({ resizable: false }), TableRow, TableCell, TableHeader,
  Placeholder.configure({ placeholder: ({ node, editor }) => (node.type.name === 'heading' ? 'Heading' : editor.isEmpty ? placeholder : '') }),
];

/**
 * Cleans what comes from Word, Google Docs and other websites. Keeps headings, bold, lists, links, tables and
 * pictures. Drops fonts, colours and spacing, which would look wrong here. Returns the pictures to copy.
 */
export function cleanPaste(html, startUpload) {
  const body = new DOMParser().parseFromString(html, 'text/html').body; let lost = 0; let id = 0; const jobs = [];
  if (body.querySelector('[data-pm-slice]')) return { html, jobs, lost };          // copied inside this editor
  body.querySelectorAll('script, style, meta, link, title, noscript, form, button, input, select, textarea, svg, canvas, object, embed').forEach((n) => n.remove());
  [...body.querySelectorAll('*')].filter((n) => n.tagName.includes(':')).forEach((n) => n.replaceWith(...n.childNodes));
  body.querySelectorAll('b, strong').forEach((b) => { if (/^(normal|400)$/.test(b.style.fontWeight)) b.replaceWith(...b.childNodes); });   // Google Docs wraps everything in one
  body.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => { const n = document.createElement(/H[12]/.test(h.tagName) ? 'h3' : 'h4'); if (h.style.textAlign) n.style.textAlign = h.style.textAlign; n.append(...h.childNodes); h.replaceWith(n); });
  body.querySelectorAll('br').forEach((b) => { if (b.className === 'Apple-interchange-newline' || b.parentElement === body) b.remove(); });
  body.querySelectorAll('img').forEach((img) => {
    const real = [img.getAttribute('src'), img.getAttribute('data-src'), img.getAttribute('data-original')].find((s) => s && (/^https?:\/\//i.test(s) || /^data:image\/(?!svg)/i.test(s)));
    const src = real || img.getAttribute('src') || ''; const w = parseInt(img.getAttribute('width'), 10); const h = parseInt(img.getAttribute('height'), 10);
    if ((w && w < 25) || (h && h < 25)) { img.remove(); return; }                    // counters and tiny icons
    const own = img.closest('figure'); const cap = own?.querySelector('figcaption')?.textContent.trim() || '';
    if (!real) { if (src) lost += 1; img.remove(); return; }
    const f = document.createElement('figure'); f.dataset.align = own?.dataset.align || 'center'; f.dataset.width = own?.dataset.width || '70';
    const i = document.createElement('img'); i.src = src; const c = document.createElement('figcaption'); c.textContent = cap; f.append(i, c);
    if (!/^https:\/\/res\.cloudinary\.com\//i.test(src) || !src.includes('/gathalok/')) { id += 1; const key = startUpload.key(id); f.dataset.upload = key; jobs.push({ key, src }); }
    (own || img).replaceWith(f);
    // a picture cannot live inside a line of text, so lift it out to sit between the paragraphs
    let top = f.parentElement; while (top && top !== body && /^(A|SPAN|P|B|STRONG|I|EM|U|H3|H4|FONT|PICTURE|FIGURE)$/.test(top.tagName)) {
      const after = top.cloneNode(false); while (f.nextSibling) after.append(f.nextSibling); top.after(f, after); if (!after.textContent.trim() && !after.querySelector('img')) after.remove(); if (!top.textContent.trim() && !top.querySelector('img')) top.remove(); top = f.parentElement;
    }
  });
  return { html: body.innerHTML, jobs, lost };
}
