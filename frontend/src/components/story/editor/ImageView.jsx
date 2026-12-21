import React, { useRef } from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import Icon from './icons';
import { useI18n } from '../../../i18n';

const PLACES = [['left', 'wrapLeft', 'Left, text beside it'], ['center', 'middle', 'In the middle'], ['right', 'wrapRight', 'Right, text beside it'], ['full', 'wide', 'Full width']];

/** One picture inside the editor, with its caption, size and place controls. */
const ImageView = ({ node, editor, selected, updateAttributes, deleteNode, getPos, extension }) => {
  const { src, caption, align, width, upload, failed } = node.attrs;
  const box = useRef(null);
  const { t } = useI18n();
  const tools = editor.storage.image?.tools || extension.storage?.tools;

  const place = (a) => updateAttributes({ align: a, ...((a === 'left' || a === 'right') && width > 55 ? { width: 45 } : {}) });

  const resize = (e, side) => {
    e.preventDefault(); e.stopPropagation();
    const area = editor.view.dom; const cs = getComputedStyle(area);
    const full = area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const start = box.current.getBoundingClientRect().width; const x0 = e.clientX; const both = align === 'center' || align === 'full' ? 2 : 1;
    const outer = box.current.closest('.se-fig'); let next = width;
    const move = (ev) => { next = Math.min(100, Math.max(15, Math.round(((start + (ev.clientX - x0) * side * both) / full) * 100))); if (outer) outer.style.width = `${next}%`; };
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); updateAttributes({ width: next, ...(align === 'full' && next < 100 ? { align: 'center' } : {}) }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };

  /** Moves the picture over the paragraph before or after it. */
  const shift = (dir) => {
    const { state, view } = editor; const pos = getPos(); const $p = state.doc.resolve(pos); const index = $p.index(); const parent = $p.parent;
    const other = dir < 0 ? index - 1 : index + 1; if (other < 0 || other >= parent.childCount) return;
    const size = parent.child(other).nodeSize; const tr = state.tr.delete(pos, pos + node.nodeSize); const to = dir < 0 ? pos - size : pos + size;
    tr.insert(to, node); view.dispatch(tr); editor.chain().setNodeSelection(to).run();
    requestAnimationFrame(() => editor.view.nodeDOM(to)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }));
  };

  const tool = (icon, label, onClick, on) => <button type="button" className={`se-tool ${on ? 'is-on' : ''}`} title={t(label)} aria-label={t(label)} aria-pressed={on === undefined ? undefined : on} onMouseDown={(e) => e.preventDefault()} onClick={onClick}><Icon name={icon} /></button>;
  const open = selected && editor.isEditable && !upload;

  return (
    <NodeViewWrapper as="div" ref={box} className={`se-img ${selected ? 'is-selected' : ''} ${failed ? 'is-failed' : ''}`}>
      {open && (
        <div className="se-img__bar" data-own contentEditable={false}>
          {PLACES.map(([a, icon, label]) => <React.Fragment key={a}>{tool(icon, label, () => place(a), align === a)}</React.Fragment>)}
          <span className="se-sep" />
          {tool('up', 'Move up', () => shift(-1))}
          {tool('down', 'Move down', () => shift(1))}
          <span className="se-sep" />
          {tool('swap', 'Use another picture', () => tools?.replace(getPos))}
          {tool('trash', 'Remove picture', deleteNode)}
        </div>
      )}
      <div className="se-img__pic" data-drag-handle>
        {src ? <img src={src} alt="" draggable={false} /> : <div className="se-img__blank" />}
        {upload && !failed && <span className="se-img__state" role="status"><i className="se-spin" />{t('Uploading')}</span>}
        {failed && (
          <span className="se-img__state is-bad" role="alert" data-own>{failed}
            <span><button type="button" onClick={() => tools?.retry(upload)}>{t('Try again')}</button><button type="button" onClick={deleteNode}>{t('Remove')}</button></span>
          </span>
        )}
        {open && [-1, 1].map((s) => <span key={s} data-own className={`se-img__grip ${s < 0 ? 'is-left' : ''}`} title={t('Drag to change the size')} onPointerDown={(e) => resize(e, s)} />)}
      </div>
      {(selected || caption) && !failed && (
        <input data-own className="se-img__caption" value={caption} maxLength={200} placeholder={t('Add a caption (optional)')} aria-label={t('Picture caption')}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor.chain().focus(getPos() + node.nodeSize).run(); } }} />
      )}
    </NodeViewWrapper>
  );
};

export default ImageView;
