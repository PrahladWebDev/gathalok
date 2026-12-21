// Helpers for showing published translations. The original story is never changed:
// everything here works on a copy that is about to be sent to the reader.
const StoryTranslation = require('../models/StoryTranslation');

const LANGS = ['en', 'hi'];

// Fields that count as the story's content. When one of them changes, contentVersion goes up.
const CONTENT_FIELDS = ['title', 'shortDescription', 'fullStory', 'storyHtml', 'origin', 'significance'];

/** 'hi' / 'en' when the request asked for a supported language, otherwise null (= answer as before). */
const parseLang = (value) => {
  const v = String(value || '').toLowerCase().slice(0, 5);
  return LANGS.includes(v) ? v : null;
};

const filled = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * Puts a published translation over a story object, field by field.
 * Any empty translated field falls back to the original's text.
 * The story text is taken as a pair (storyHtml + fullStory): if the translation has either one, both come
 * from the translation, so a Hindi page can never show a half Hindi, half English body.
 */
const mergeTranslation = (story, tr) => {
  const out = { ...story };
  if (filled(tr.title)) out.title = tr.title;
  if (filled(tr.shortDescription)) out.shortDescription = tr.shortDescription;
  if (filled(tr.origin)) out.origin = tr.origin;
  if (filled(tr.significance)) out.significance = tr.significance;
  if (filled(tr.storyHtml) || filled(tr.fullStory)) {
    out.storyHtml = tr.storyHtml || '';
    out.fullStory = tr.fullStory || '';
  }
  if (Array.isArray(tr.alternativeNames) && tr.alternativeNames.some(filled)) {
    out.alternativeNames = tr.alternativeNames.filter(filled);
  }
  if (Array.isArray(story.images) && Array.isArray(tr.imageCaptions) && tr.imageCaptions.length) {
    out.images = story.images.map((img, i) => {
      const hit = tr.imageCaptions.find((c) => c.index === i && filled(c.caption));
      return hit ? { ...img, caption: hit.caption } : img;
    });
  }
  return out;
};

/** True when the original changed after the translation was made. Never a reason to hide it. */
const isOutdated = (tr, story) => (tr.sourceVersion || 1) < (story.contentVersion || 1);

/**
 * Swaps title + shortDescription of a whole page of stories for their published translations.
 * One query for the whole page, no matter how many stories there are.
 * Works on plain (lean) objects and changes them in place.
 */
const localizeList = async (stories, lang) => {
  if (!lang || !Array.isArray(stories) || !stories.length) return stories;
  const ids = stories.map((s) => s._id).filter(Boolean);
  const found = await StoryTranslation.find({ storyId: { $in: ids }, lang, status: 'published' })
    .select('storyId title shortDescription')
    .lean();
  if (!found.length) return stories;
  const byStory = new Map(found.map((t) => [String(t.storyId), t]));
  stories.forEach((s) => {
    const tr = byStory.get(String(s._id));
    if (!tr) return;
    if (filled(tr.title)) s.title = tr.title;
    if (filled(tr.shortDescription) && s.shortDescription !== undefined) s.shortDescription = tr.shortDescription;
    s.translatedLang = lang;
  });
  return stories;
};

/** Story ids whose published translation in `lang` matches the (already escaped) regex. Used by search. */
const searchTranslatedIds = async (lang, regex) => {
  const found = await StoryTranslation.find({
    lang, status: 'published',
    $or: [{ title: regex }, { shortDescription: regex }],
  }).select('storyId').limit(500).lean();
  return found.map((t) => t.storyId);
};

module.exports = { LANGS, CONTENT_FIELDS, parseLang, mergeTranslation, isOutdated, localizeList, searchTranslatedIds, filled };
