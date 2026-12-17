// Cleans the rich text of a story before it is saved. Only the tags and attributes the editor can make
// are kept, so a story can never carry scripts, forms, frames or styles into a reader's browser.
const sanitizeHtml = require('sanitize-html');

const oneOf = (...list) => new RegExp(`^(?:${list.join('|')})$`);
const ALLOWED = {
  p: { 'data-align': oneOf('center', 'right', 'justify') },
  h3: { 'data-align': oneOf('center', 'right', 'justify') },
  h4: { 'data-align': oneOf('center', 'right', 'justify') },
  div: { 'data-type': oneOf('verse', 'video'), 'data-id': /^[\w-]{11}$/ },
  figure: { 'data-type': oneOf('image'), 'data-align': oneOf('left', 'right', 'center', 'full'), 'data-width': /^(?:[1-9]\d|100)$/ },
  span: {
    'data-tone': oneOf('gold', 'crimson', 'saffron', 'forest', 'sky', 'violet', 'grey'),
    'data-size': oneOf('small', 'large', 'huge'),
  },
  mark: { 'data-mark': oneOf('gold', 'rose', 'green', 'blue') },
  td: { colspan: /^\d{1,2}$/, rowspan: /^\d{1,2}$/ },
  th: { colspan: /^\d{1,2}$/, rowspan: /^\d{1,2}$/ },
  ol: { start: /^\d{1,4}$/ },
};

const keepKnown = (tagName, attribs) => {
  const rules = ALLOWED[tagName] || {};
  const out = {};
  Object.entries(attribs).forEach(([k, v]) => { if (rules[k] && rules[k].test(v)) out[k] = v; });
  return { tagName, attribs: out };
};

const OPTIONS = {
  allowedTags: ['p', 'h3', 'h4', 'br', 'hr', 'strong', 'em', 'u', 's', 'sub', 'sup', 'a', 'ul', 'ol', 'li', 'blockquote',
    'div', 'span', 'mark', 'figure', 'figcaption', 'img', 'table', 'tbody', 'tr', 'td', 'th'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt'],
    ...Object.fromEntries(Object.entries(ALLOWED).map(([tag, rules]) => [tag, Object.keys(rules)])),
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https', 'http'] },
  allowProtocolRelative: false,
  transformTags: {
    ...Object.fromEntries(Object.keys(ALLOWED).map((tag) => [tag, keepKnown])),
    a: (tagName, attribs) => ({ tagName, attribs: { href: attribs.href || '', target: '_blank', rel: 'noopener noreferrer nofollow' } }),
  },
  // a picture without an address, or a video without an id, is nothing
  exclusiveFilter: (f) => (f.tag === 'img' && !f.attribs.src)
    || (f.tag === 'div' && f.attribs['data-type'] === 'video' && !f.attribs['data-id'])
    || (f.tag === 'figure' && !f.mediaChildren.length),
};

exports.cleanStoryHtml = (html) => (typeof html === 'string' ? sanitizeHtml(html, OPTIONS).trim() : '');
