import { COUNTRIES } from '../../assets/data/countries';
import { CATEGORIES } from '../../assets/data/categories';

/*
 * Reads a whole tale from one .html file, so the form can fill itself.
 * The best file marks each part with data-field="title", "country", "story" and so on (see TEMPLATE).
 * A page with only labels ("Title", "Country"…) works too, and so does any saved article: then we take its title and text.
 * The file is only read here. Nothing in it can run.
 */
export const PARTS = { language: 'Language', title: 'Title', shortDescription: 'Short description', country: 'Country', alternativeNames: 'Other names', category: 'Category', tags: 'Tags', origin: 'Where it comes from', significance: 'Why it matters', references: 'Sources', story: 'Story', cover: 'Cover picture' };
const LABELS = { language: 'language', 'language of this tale': 'language', title: 'title', 'short description': 'shortDescription', description: 'shortDescription', summary: 'shortDescription', country: 'country', 'other names': 'alternativeNames', 'alternative names': 'alternativeNames', 'also known as': 'alternativeNames', category: 'category', tags: 'tags', 'where it comes from': 'origin', origin: 'origin', 'why it matters': 'significance', significance: 'significance', sources: 'references', references: 'references' };
const LIMITS = { title: 150, shortDescription: 400 };
const MULTI = /^(origin|significance|references)$/;
const plain = (s) => String(s).trim().toLowerCase().replace(/[\s_-]+/g, ' ').replace(/\s*[:*]+$/, '').replace(/\s*\(.*\)$/, '');

const textOf = (el) => {
  const c = el.cloneNode(true);
  c.querySelectorAll('button, script, style').forEach((n) => n.remove());
  c.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  c.querySelectorAll('p, li, div').forEach((n) => n.append('\n'));
  return c.textContent.replace(/\r/g, '').split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

const LANG_OF = (word) => { const w = plain(word || ''); return /^(hi|hindi|हिन्दी|हिंदी)/.test(w) ? 'hi' : /^(en|english)/.test(w) ? 'en' : null; };

// A translation inside the same file: <section data-translation="hi"> … the same data-field parts … </section>
// Only the parts that can be translated are read (no country, category, tags or cover).
const TRANSLATABLE = ['title', 'shortDescription', 'alternativeNames', 'origin', 'significance'];
function readTranslation(section) {
  const lang = LANG_OF(section.getAttribute('data-translation') || section.getAttribute('lang'));
  const form = {};
  TRANSLATABLE.forEach((k) => {
    const el = section.querySelector(`[data-field="${k}"]`); if (!el) return;
    let t = textOf(el); if (!MULTI.test(k)) t = t.replace(/\s+/g, ' ');
    if (LIMITS[k] && t.length > LIMITS[k]) t = t.slice(0, LIMITS[k]).replace(/\s+\S*$/, '');
    if (t) form[k] = t;
  });
  const story = section.querySelector('[data-field="story"]');
  const storyHtml = story && (story.textContent.trim() || story.querySelector('img')) ? story.innerHTML : '';
  if (!lang || (!storyHtml && !form.title)) return null;
  return { lang, form, storyHtml };
}

export function readTale(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'); const { body } = doc; const raw = {}; const form = {}; const notes = [];
  doc.querySelectorAll('script, style, noscript, iframe, template').forEach((n) => n.remove());

  // A second language in the same file is taken out first, so it never mixes with the original.
  let translation = null;
  body.querySelectorAll('[data-translation]').forEach((sec) => { if (!translation) translation = readTranslation(sec); sec.remove(); });

  let story = body.querySelector('[data-field="story"]') || body.querySelector('#story');
  body.querySelectorAll('[data-field]').forEach((el) => { const k = el.dataset.field; if (k in PARTS && k !== 'story' && k !== 'cover' && !raw[k]) raw[k] = textOf(el); });

  if (!raw.title) {
    const pairs = [];
    body.querySelectorAll('h1, h2, h3, h4, h5, h6, dt, th, label').forEach((h) => { const k = LABELS[plain(h.textContent)]; const v = h.nextElementSibling; if (k && v && !story?.contains(h)) pairs.push([k, h, v]); });
    if (pairs.some(([k]) => k === 'title') && pairs.length > 1) pairs.forEach(([k, h, v]) => { if (!raw[k]) raw[k] = textOf(v); v.remove(); h.remove(); });
  }
  const coverImg = body.querySelector('img[data-field="cover"], [data-field="cover"] img'); const cover = coverImg?.getAttribute('src') || '';
  coverImg?.remove();

  if (!story) {                                                   // an ordinary page or article
    body.querySelectorAll('nav, header nav, footer, aside, form, button, [data-field]').forEach((n) => n.remove());
    story = body.querySelector('article') || body.querySelector('main') || body;
    const h1 = story.querySelector('h1') || body.querySelector('h1');
    if (!raw.title) raw.title = (h1?.textContent || doc.title || '').trim();
    h1?.remove();
  }

  Object.entries(raw).forEach(([k, v]) => {
    let t = MULTI.test(k) ? v : v.replace(/\s+/g, ' '); if (!t) return;
    if (k === 'country') { const hit = COUNTRIES.find((c) => plain(c.name) === plain(t)); if (!hit) { notes.push(`“${t}” is not in our list of countries. Choose one.`); return; } t = hit.name; }
    if (k === 'category') { const hit = CATEGORIES.find((c) => plain(c.name) === plain(t) || plain(c.slug) === plain(t)); if (!hit) { notes.push(`“${t}” is not one of our categories. Choose one.`); return; } t = hit.slug; }
    if (LIMITS[k] && t.length > LIMITS[k]) { t = t.slice(0, LIMITS[k]).replace(/\s+\S*$/, ''); notes.push(`The ${PARTS[k].toLowerCase()} was too long, so we shortened it.`); }
    form[k] = t;
  });

  // The language the tale is written in: from data-field="language" (or <html lang>), else from the letters
  // of the story itself — mostly Devanagari means Hindi.
  const langWord = plain(form.language || doc.documentElement.getAttribute('lang') || '');
  delete form.language;
  if (LANG_OF(langWord)) form.originalLanguage = LANG_OF(langWord);
  else {
    const words = `${form.title || ''} ${story.textContent || ''}`;
    const dev = (words.match(/[\u0900-\u097F]/g) || []).length; const lat = (words.match(/[A-Za-z]/g) || []).length;
    form.originalLanguage = dev && dev / (dev + lat) >= 0.5 ? 'hi' : 'en';
  }

  const hasStory = !!(story.textContent.trim() || story.querySelector('img'));
  if (translation && translation.lang === form.originalLanguage) {
    notes.push('The second language in the file is the same as the tale\'s language, so it was left out.');
    translation = null;
  }
  return { form, storyHtml: hasStory ? story.innerHTML : '', cover: /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);)/i.test(cover) ? cover : '', notes, translation };
}

const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>GathaLok tale</title></head>
<body>
<!-- Change the words, keep the data-field names. Parts you do not need can be deleted. -->
<!-- The language the tale is written in: English or Hindi. -->
<p data-field="language">English</p>
<h1 data-field="title">The name of the tale</h1>
<p data-field="shortDescription">One or two lines that make people want to read it.</p>
<p data-field="country">India</p>
<!-- One of: ${CATEGORIES.map((c) => c.name.replace(/&/g, 'and')).join(', ')} -->
<p data-field="category">Folk Tales</p>
<p data-field="alternativeNames">First other name, second other name</p>
<p data-field="tags">ghost, river, king</p>
<p data-field="origin">When and where it was first told.</p>
<p data-field="significance">What it means to the people who tell it.</p>
<pre data-field="references">First book or link
Second book or link</pre>
<!-- The cover: the full web address of a picture. -->
<!-- <img data-field="cover" src="https://example.com/cover.jpg"> -->

<div data-field="story">
<p>The first paragraph of the tale.</p>
<h2>A heading</h2>
<p>More of the tale, with <b>bold</b> and <i>italic</i> words.</p>
<!-- <img src="https://example.com/picture.jpg"> -->
<blockquote><p>Something a person in the tale says.</p></blockquote>
</div>

<!-- Optional: the same tale in the other language. It is saved as the tale's Hindi (or English) version.
     Use data-translation="hi" when the tale above is English, or "en" when it is Hindi. Delete this part if you don't need it. -->
<section data-translation="hi">
<h1 data-field="title">कथा का नाम</h1>
<p data-field="shortDescription">एक-दो पंक्तियाँ जो लोगों को पढ़ने के लिए उत्सुक करें।</p>
<p data-field="alternativeNames">दूसरा नाम, तीसरा नाम</p>
<p data-field="origin">यह कथा सबसे पहले कब और कहाँ सुनाई गई।</p>
<p data-field="significance">इसे सुनाने वालों के लिए इसका क्या अर्थ है।</p>
<div data-field="story">
<p>कथा का पहला अनुच्छेद।</p>
</div>
</section>
</body>
</html>
`;
export const downloadTemplate = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/html' })); a.download = 'gathalok-tale-example.html';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
