import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { useEditor, EditorContent, BubbleMenu } from '@tiptap/react';
import { DOMParser as PMParser } from '@tiptap/pm/model';
import toast from 'react-hot-toast';
import { uploadImage, uploadImageFrom } from '../../utils/uploadImage';
import { makeExtensions, cleanPaste, TONES, MARKS, SIZES } from './editor/extensions';
import { countWords, youtubeId } from './storyFormat';
import Icon from './editor/icons';
import { useI18n } from '../../i18n';
import './StoryContent.css';
import './StoryEditor.css';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const KEY = IS_MAC ? '⌘' : 'Ctrl+';
let serial = 0;

const imagesOf = (files) => Array.from(files || []).filter((f) => /^image\//.test(f.type));

/**
 * The story editor.
 *   value      rich text (html) to start with. Change `version` to load a new one from outside.
 *   onChange   called with the html on every change
 *   onBusy     called with the number of pictures that are still uploading
 */
const StoryEditor = React.forwardRef(({ value, version = 0, onChange, onBusy }, ref) => {
  const { t: say } = useI18n();
  const live = useRef({}); live.current = { onChange, onBusy };
  const jobs = useRef(new Map());                  // key -> File or address, until the upload is done
  const shell = useRef(null); const area = useRef(null); const picker = useRef(null); const pickFor = useRef(null);
  const [pop, setPop] = useState(null);            // which small window is open in the toolbar
  const [full, setFull] = useState(false);
  const [gap, setGap] = useState(null);            // the "+" between two paragraphs: { top, pos, open }
  const gapRef = useRef(null); gapRef.current = gap;
  const editorRef = useRef(null);

  /* ─── Pictures ─────────────────────────────────────────── */
  const findJob = (key) => { let at = null; editorRef.current?.state.doc.descendants((n, pos) => { if (n.type.name === 'image' && n.attrs.upload === key) at = { pos, node: n }; return at === null; }); return at; };
  const patch = (key, attrs) => {
    const hit = findJob(key); if (!hit) return;
    const { state, view } = editorRef.current;
    view.dispatch(state.tr.setNodeMarkup(hit.pos, undefined, { ...hit.node.attrs, ...attrs }).setMeta('addToHistory', false));
  };
  const tellBusy = () => live.current.onBusy?.([...jobs.current.values()].filter((j) => !j.failed).length);

  const run = useCallback(async (key) => {
    const job = jobs.current.get(key); if (!job) return;
    job.failed = false; tellBusy();
    try {
      const done = await (job.file ? uploadImage(job.file) : uploadImageFrom(job.src));
      jobs.current.delete(key); patch(key, { src: done.url, upload: null, failed: null });
    } catch (err) {
      job.failed = true;
      if (findJob(key)) patch(key, { failed: err.message }); else jobs.current.delete(key);
    }
    if (job.local) URL.revokeObjectURL(job.local);
    tellBusy();
  }, []);

  /** Puts pictures into the story at once, and uploads them while the writer goes on. */
  const addFiles = useCallback((files, at) => {
    const list = imagesOf(files); const editor = editorRef.current;
    if (!list.length) { if (files?.length) toast.error(say('Only pictures can be added here.')); return; }
    const nodes = list.map((file) => { serial += 1; const key = `u${Date.now()}${serial}`; const local = URL.createObjectURL(file); jobs.current.set(key, { file, local }); return { type: 'image', attrs: { src: local, upload: key } }; });
    const { state } = editor; let pos = at;
    if (pos === undefined) {                                    // at the cursor: after this paragraph, or in its place if it is empty
      const { $to, empty } = state.selection; const line = $to.depth ? $to.node(1) : null;
      if (!$to.depth) pos = state.selection.to;
      else if (empty && line.isTextblock && !line.content.size) { const from = $to.before(1); editor.chain().insertContentAt({ from, to: $to.after(1) }, [...nodes, { type: 'paragraph' }]).focus().run(); nodes.forEach((n) => run(n.attrs.upload)); return; }
      else pos = $to.after(1);
    }
    const last = pos >= state.doc.content.size;
    editor.chain().insertContentAt(pos, last ? [...nodes, { type: 'paragraph' }] : nodes).run();
    nodes.forEach((n) => run(n.attrs.upload));
  }, [run]);

  const pick = (then) => { pickFor.current = then; picker.current.value = ''; picker.current.click(); };

  /* ─── The editor ───────────────────────────────────────── */
  const editor = useEditor({
    extensions: makeExtensions(say('Write your tale here, or paste it from Word, Google Docs or any website. Drop pictures anywhere.')),
    content: value || '',
    editorProps: {
      attributes: { class: 'prose story-content se-area', 'aria-label': say('Your story'), role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' },
      handlePaste: (view, e) => {
        const d = e.clipboardData; const files = imagesOf(d?.files);
        if (files.length && !/<(?:p|img|table|h\d|li|div)\b/i.test(d.getData('text/html').replace(/<img[^>]*>/i, ''))) { addFiles(files); return true; }     // a screenshot or one copied picture
        const id = youtubeId(d?.getData('text/plain') || ''); if (id && /^\S+$/.test(d.getData('text/plain').trim())) { editorRef.current.chain().focus().insertContent([{ type: 'video', attrs: { id } }, { type: 'paragraph' }]).run(); return true; }
        return false;
      },
      handleDrop: (view, e, slice, moved) => {
        if (moved || !e.dataTransfer?.files?.length) return false;
        e.preventDefault(); const hit = view.posAtCoords({ left: e.clientX, top: e.clientY }); if (!hit) return true;
        const $p = view.state.doc.resolve(hit.pos); let pos = hit.pos;
        if ($p.depth) { const r = view.nodeDOM($p.before(1))?.getBoundingClientRect?.(); pos = r && e.clientY < r.top + r.height / 2 ? $p.before(1) : $p.after(1); }
        addFiles(e.dataTransfer.files, pos); return true;
      },
      transformPastedHTML: (html) => {
        const batch = `p${Date.now()}`; const out = cleanPaste(html, { key: (n) => `${batch}-${n}` });
        if (out.jobs.length) { out.jobs.forEach((j) => jobs.current.set(j.key, { src: j.src })); setTimeout(() => out.jobs.forEach((j) => run(j.key)), 0); }
        if (out.lost) setTimeout(() => toast(`${out.lost === 1 ? 'A picture' : `${out.lost} pictures`} could not be copied from there. Add ${out.lost === 1 ? 'it' : 'them'} with the picture button.`, { icon: '🖼', duration: 6000 }), 0);
        return out.html;
      },
      clipboardTextParser: (text, $context, plain, view) => {
        // An empty line starts a new paragraph. Without empty lines, every line is one.
        const t = text.replace(/\r\n?/g, '\n').trim(); const div = document.createElement('div');
        t.split(/\n\s*\n/.test(t) ? /\n\s*\n+/ : /\n+/).forEach((block) => { const p = document.createElement('p'); block.split('\n').forEach((l, i) => { if (i) p.append(document.createElement('br')); p.append(l); }); div.append(p); });
        return PMParser.fromSchema(view.state.schema).parseSlice(div, { preserveWhitespace: true, context: $context });
      },
    },
    onCreate: ({ editor: ed }) => { editorRef.current = ed; ed.storage.image = { tools: { retry: run, replace: (getPos) => pick((files) => replace(files, getPos)) } }; },
    onUpdate: ({ editor: ed }) => live.current.onChange?.(ed.getHTML()),
  });
  editorRef.current = editor;

  const replace = (files, getPos) => {
    const file = imagesOf(files)[0]; if (!file) return; serial += 1;
    const key = `u${Date.now()}${serial}`; const local = URL.createObjectURL(file); jobs.current.set(key, { file, local });
    const { state, view } = editorRef.current; const pos = getPos(); const node = state.doc.nodeAt(pos); if (!node) return;
    view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: local, upload: key, failed: null })); run(key);
  };

  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } editorRef.current?.commands.setContent(value || '', false); }, [version]);
  useImperativeHandle(ref, () => ({
    focus: () => editorRef.current?.commands.focus('end'),
    /** Replaces the story with one from a file. Its pictures are uploaded like pasted ones. */
    load: (html) => {
      const ed = editorRef.current; if (!ed) return; const batch = `f${Date.now()}`; const out = cleanPaste(html, { key: (n) => `${batch}-${n}` });
      jobs.current.clear(); out.jobs.forEach((j) => jobs.current.set(j.key, { src: j.src })); ed.commands.setContent(out.html, true); tellBusy(); out.jobs.forEach((j) => run(j.key));
      return out.lost;
    },
  }), [run]);

  /* ─── "+" between paragraphs ───────────────────────────── */
  const gapAt = useCallback((y, coarsePos) => {
    const ed = editorRef.current; if (!ed || !area.current) return null; const base = area.current.getBoundingClientRect(); const gaps = []; let prev = null;
    ed.state.doc.forEach((node, offset) => {
      const dom = ed.view.nodeDOM(offset); if (dom?.nodeType !== 1) return; if (dom.classList.contains('se-fig') && /left|right/.test(dom.dataset.align || '')) return;
      const r = dom.getBoundingClientRect(); gaps.push({ y: prev === null ? r.top - 10 : (prev + r.top) / 2, pos: offset }); prev = r.bottom;
    });
    if (prev !== null) gaps.push({ y: prev + 12, pos: ed.state.doc.content.size });
    const hit = coarsePos !== undefined ? gaps.find((g) => g.pos >= coarsePos) : gaps.reduce((a, g) => (Math.abs(g.y - y) < Math.abs((a?.y ?? Infinity) - y) ? g : a), null);
    return hit && (coarsePos !== undefined || Math.abs(hit.y - y) < 16) ? { top: hit.y - base.top, pos: hit.pos } : null;
  }, []);

  const raf = useRef(0);
  const onMove = (e) => {
    if (e.pointerType === 'touch' || gapRef.current?.open || e.buttons) return; const y = e.clientY; const inPlus = e.target.closest?.('.se-gap'); if (inPlus) return;
    if (e.target.closest?.('.se-img')) { cancelAnimationFrame(raf.current); setGap(null); return; }
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => setGap(gapAt(y)));
  };
  // On a phone there is no mouse, so the "+" stays under the paragraph that has the cursor.
  useEffect(() => {
    if (!editor || !window.matchMedia('(pointer: coarse)').matches) return undefined;
    const place = () => { const { $to } = editor.state.selection; requestAnimationFrame(() => { if (!gapRef.current?.open) setGap(gapAt(0, $to.depth ? $to.after(1) : editor.state.selection.to)); }); };
    editor.on('selectionUpdate', place); editor.on('update', place); return () => { editor.off('selectionUpdate', place); editor.off('update', place); };
  }, [editor, gapAt]);

  const insertAt = (pos, content) => { const ed = editorRef.current; const end = pos >= ed.state.doc.content.size; ed.chain().insertContentAt(pos, end ? [...content, { type: 'paragraph' }] : content).focus(pos + 1).run(); setGap(null); };
  const askVideo = (pos) => { setGap(null); setPop({ name: 'video', pos }); };

  useEffect(() => {
    if (!pop && !gap?.open) return undefined;
    const away = (e) => { if (!e.target.closest?.('.se-pop, .se-gap, [data-pop]')) { setPop(null); setGap(null); } };
    const esc = (e) => { if (e.key === 'Escape') { setPop(null); setGap(null); editorRef.current?.commands.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc); return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [pop, gap?.open]);
  useEffect(() => {
    if (!full || pop || gap?.open) return undefined;
    const esc = (e) => { if (e.key === 'Escape') setFull(false); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [full, pop, gap?.open]);

  useLayoutEffect(() => { document.body.style.overflow = full ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [full]);
  useEffect(() => () => { jobs.current.clear(); }, []);

  if (!editor) return <div className="se se--wait" />;

  /* ─── Toolbar ──────────────────────────────────────────── */
  const go = () => editor.chain().focus(); const is = (n, a) => editor.isActive(n, a); const inTable = is('table'); const look = editor.getAttributes('look');
  const align = editor.getAttributes(is('heading') ? 'heading' : 'paragraph').align || 'left'; const words = countWords(editor.getText({ blockSeparator: ' ' }));
  const T = ({ icon, label: en, keys, run: act, on, off, text: enText }) => { const label = say(en); const text = enText && say(enText); return (
    <button type="button" className={`se-tool ${on ? 'is-on' : ''} ${text ? 'has-text' : ''}`} title={keys ? `${label} (${keys})` : label} aria-label={label} aria-pressed={on === undefined ? undefined : !!on} disabled={off}
      onMouseDown={(e) => e.preventDefault()} onClick={act}><Icon name={icon} />{text}</button>
  ); };
  const Pop = ({ name, icon, label: en, on, children, text }) => { const label = say(en); return (
    <span className="se-popwrap"><button type="button" data-pop className={`se-tool ${on || pop?.name === name ? 'is-on' : ''} ${text ? 'has-text' : ''}`} title={label} aria-label={label} aria-expanded={pop?.name === name} onMouseDown={(e) => e.preventDefault()} onClick={() => setPop(pop?.name === name ? null : { name })}><Icon name={icon} />{text}</button>
      {pop?.name === name && <div className="se-pop">{children}</div>}</span>
  ); };
  const style = is('heading', { level: 3 }) ? 'h3' : is('heading', { level: 4 }) ? 'h4' : 'p';
  const listItem = () => (editor.can().sinkListItem('listItem'));

  return (
    <div className={`se ${full ? 'se--full' : ''}`} ref={shell}>
      <div className="se-bar" role="toolbar" aria-label={say('Story tools')}>
        <div className="se-group">{T({ icon: 'undo', label: 'Undo', keys: `${KEY}Z`, run: () => go().undo().run(), off: !editor.can().undo() })}{T({ icon: 'redo', label: 'Redo', keys: `${KEY}Y`, run: () => go().redo().run(), off: !editor.can().redo() })}</div>
        <div className="se-group">
          <select className="se-style" aria-label={say('Text style')} value={style} onChange={(e) => { const v = e.target.value; if (v === 'p') go().setParagraph().run(); else go().setHeading({ level: Number(v[1]) }).run(); }}>
            <option value="p">{say('Normal text')}</option><option value="h3">{say('Heading')}</option><option value="h4">{say('Small heading')}</option>
          </select>
          <select className="se-style se-style--size" aria-label={say('Text size')} value={look.size || ''} onChange={(e) => go().setLook({ size: e.target.value || null }).run()}>{SIZES.map(([v, nm]) => <option key={nm} value={v}>{say(nm)}</option>)}</select>
        </div>
        <div className="se-group">
          {T({ icon: 'bold', label: 'Bold', keys: `${KEY}B`, on: is('bold'), run: () => go().toggleBold().run() })}
          {T({ icon: 'italic', label: 'Italic', keys: `${KEY}I`, on: is('italic'), run: () => go().toggleItalic().run() })}
          {T({ icon: 'underline', label: 'Underline', keys: `${KEY}U`, on: is('underline'), run: () => go().toggleUnderline().run() })}
          {T({ icon: 'strike', label: 'Strike through', on: is('strike'), run: () => go().toggleStrike().run() })}
          {T({ icon: 'sup', label: 'Raised text', on: is('superscript'), run: () => go().unsetSubscript().toggleSuperscript().run() })}
          {T({ icon: 'sub', label: 'Lowered text', on: is('subscript'), run: () => go().unsetSuperscript().toggleSubscript().run() })}
          {Pop({ name: 'tone', icon: 'color', label: 'Text colour', on: !!look.tone, children: <div className="se-swatches">{[['', 'No colour'], ...TONES].map(([v, nm]) => <button key={nm} type="button" className="se-swatch" title={say(nm)} aria-label={say(nm)} aria-pressed={(look.tone || '') === v} onClick={() => { go().setLook({ tone: v || null }).run(); setPop(null); }}><span data-tone={v || undefined}>A</span></button>)}</div> })}
          {Pop({ name: 'mark', icon: 'highlight', label: 'Highlight', on: is('highlight'), children: <div className="se-swatches">{[['', 'No highlight'], ...MARKS].map(([v, nm]) => <button key={nm} type="button" className="se-swatch" title={say(nm)} aria-label={say(nm)} onClick={() => { if (v) go().setMark('highlight', { mark: v }).run(); else go().unsetMark('highlight').run(); setPop(null); }}>{v ? <mark data-mark={v}>A</mark> : <span>A</span>}</button>)}</div> })}
        </div>
        <div className="se-group">{['left', 'center', 'right', 'justify'].map((a) => <React.Fragment key={a}>{T({ icon: a, label: { left: 'Align left', center: 'Align centre', right: 'Align right', justify: 'Even edges' }[a], on: align === a, run: () => go().setAlign(a === 'left' ? null : a).run() })}</React.Fragment>)}</div>
        <div className="se-group">
          {T({ icon: 'bullets', label: 'Bullet list', on: is('bulletList'), run: () => go().toggleBulletList().run() })}
          {T({ icon: 'numbers', label: 'Numbered list', on: is('orderedList'), run: () => go().toggleOrderedList().run() })}
          {is('listItem') && T({ icon: 'outdent', label: 'Move item left', keys: 'Shift+Tab', run: () => go().liftListItem('listItem').run() })}
          {is('listItem') && T({ icon: 'indent', label: 'Move item right', keys: 'Tab', off: !listItem(), run: () => go().sinkListItem('listItem').run() })}
          {T({ icon: 'quote', label: 'Quote', on: is('blockquote'), run: () => go().toggleBlockquote().run() })}
          {T({ icon: 'verse', label: 'Verse, song or mantra', on: is('verse'), run: () => go().toggleVerse().run() })}
          {T({ icon: 'divider', label: 'Line between scenes', run: () => go().setHorizontalRule().run() })}
        </div>
        <div className="se-group">
          {Pop({ name: 'link', icon: 'link', label: 'Link', on: is('link'), children: <AskUrl say={say} label="Link address" start={editor.getAttributes('link').href || ''} placeholder="https://" action="Add link" remove={is('link') ? () => { go().extendMarkRange('link').unsetLink().run(); setPop(null); } : null}
            done={(u) => { const href = /^(https?:|mailto:)/i.test(u) ? u : /^\S+@\S+\.\w+$/.test(u) ? `mailto:${u}` : `https://${u}`; if (!/^(https?:\/\/[^\s.]+\.\S+|mailto:\S+)$/i.test(href)) return say('Enter a full address, like https://example.com'); if (editor.state.selection.empty && !is('link')) go().insertContent([{ type: 'text', text: u, marks: [{ type: 'link', attrs: { href } }] }, { type: 'text', text: ' ' }]).run(); else go().extendMarkRange('link').setLink({ href }).run(); setPop(null); return ''; }} /> })}
          {T({ icon: 'image', label: 'Add pictures', text: 'Picture', run: () => pick((f) => addFiles(f)) })}
          {Pop({ name: 'video', icon: 'video', label: 'Add a YouTube video', children: <AskUrl say={say} label="YouTube link" placeholder="https://youtu.be/…" action="Add video" done={(u) => { const id = youtubeId(u); if (!id) return say('Paste a YouTube link.'); if (pop.pos !== undefined) insertAt(pop.pos, [{ type: 'video', attrs: { id } }]); else go().insertContent([{ type: 'video', attrs: { id } }, { type: 'paragraph' }]).run(); setPop(null); return ''; }} /> })}
          {T({ icon: 'table', label: 'Add a table', off: inTable, run: () => go().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() })}
        </div>
        <div className="se-group se-group--end">
          {T({ icon: 'clear', label: 'Remove formatting', run: () => go().unsetAllMarks().clearNodes().setAlign(null).run() })}
          {T({ icon: full ? 'small' : 'full', label: full ? 'Leave full screen' : 'Full screen', run: () => { setFull(!full); go().run(); } })}
        </div>
        {inTable && (
          <div className="se-table" role="group" aria-label={say('Table tools')}>
            <b>{say('Table')}</b>
            {[['Row above', 'addRowBefore'], ['Row below', 'addRowAfter'], ['Delete row', 'deleteRow'], ['Column before', 'addColumnBefore'], ['Column after', 'addColumnAfter'], ['Delete column', 'deleteColumn'], ['Delete table', 'deleteTable']].map(([nm, c]) => <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go()[c]().run()}>{say(nm)}</button>)}
          </div>
        )}
      </div>

      <div className="se-scroll" onPointerMove={onMove} onPointerLeave={(e) => { if (e.pointerType !== 'touch' && !gap?.open) setGap(null); }}>
        <div className="se-sheet" ref={area}>
          <EditorContent editor={editor} />
          {gap && (
            <div className={`se-gap ${gap.open ? 'is-open' : ''}`} style={{ top: gap.top }}>
              <button type="button" className="se-gap__plus" aria-label={say('Add something here')} aria-expanded={!!gap.open} onMouseDown={(e) => e.preventDefault()} onClick={() => setGap({ ...gap, open: !gap.open })}><Icon name="plus" /></button>
              {gap.open && (
                <div className="se-gap__menu">
                  <button type="button" onClick={() => { const { pos } = gap; setGap(null); pick((f) => addFiles(f, pos)); }}><Icon name="image" />{say('Picture')}</button>
                  <button type="button" data-pop onClick={() => askVideo(gap.pos)}><Icon name="video" />{say('Video')}</button>
                  <button type="button" onClick={() => insertAt(gap.pos, [{ type: 'paragraph' }])}><Icon name="justify" />{say('Text')}</button>
                  <button type="button" onClick={() => insertAt(gap.pos, [{ type: 'heading', attrs: { level: 3 } }])}><Icon name="color" />{say('Heading')}</button>
                  <button type="button" onClick={() => insertAt(gap.pos, [{ type: 'blockquote', content: [{ type: 'paragraph' }] }])}><Icon name="quote" />{say('Quote')}</button>
                  <button type="button" onClick={() => insertAt(gap.pos, [{ type: 'horizontalRule' }])}><Icon name="divider" />{say('Line')}</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <BubbleMenu editor={editor} tippyOptions={{ duration: 120, maxWidth: 'none' }} shouldShow={({ editor: ed, from, to }) => from !== to && ed.isEditable && !ed.isActive('image') && !ed.isActive('video') && ed.state.doc.textBetween(from, to).trim().length > 0}>
        <div className="se-bubble">
          {T({ icon: 'bold', label: 'Bold', on: is('bold'), run: () => go().toggleBold().run() })}{T({ icon: 'italic', label: 'Italic', on: is('italic'), run: () => go().toggleItalic().run() })}{T({ icon: 'underline', label: 'Underline', on: is('underline'), run: () => go().toggleUnderline().run() })}
          <span className="se-sep" /><button type="button" className={`se-tool has-text ${style === 'h3' ? 'is-on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => go().toggleHeading({ level: 3 }).run()}>{say('Heading')}</button>{T({ icon: 'quote', label: 'Quote', on: is('blockquote'), run: () => go().toggleBlockquote().run() })}
        </div>
      </BubbleMenu>

      <div className="se-foot"><span>{say(words === 1 ? '{n} word' : '{n} words', { n: words.toLocaleString() })}</span><span className="se-foot__tip">{say('Move between two paragraphs and press + to add a picture there. You can also drop or paste pictures.')}</span></div>
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = Array.from(e.target.files || []); pickFor.current?.(f); pickFor.current = null; }} />
    </div>
  );
});

const AskUrl = ({ say = (x) => x, label, start = '', placeholder, action, done, remove }) => {
  const [v, setV] = useState(start); const [bad, setBad] = useState('');
  const submit = () => { if (v.trim()) setBad(done(v.trim()) || ''); };
  return (
    <div className="se-ask"><label>{say(label)}<input autoFocus type="text" inputMode="url" value={v} placeholder={placeholder} onChange={(e) => { setV(e.target.value); setBad(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} /></label>
      {bad && <p role="alert">{bad}</p>}
      <div><button type="button" className="btn btn-gold btn-sm" onClick={submit}>{say(action)}</button>{remove && <button type="button" className="btn btn-ghost btn-sm" onClick={remove}>{say('Remove')}</button>}</div></div>
  );
};

StoryEditor.displayName = 'StoryEditor';
export default StoryEditor;
