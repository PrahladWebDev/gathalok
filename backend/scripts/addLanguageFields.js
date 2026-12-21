/**
 * One-time migration for the Hindi / translations feature.
 *
 * For every story that has no `originalLanguage` or no `contentVersion` yet it sets
 *   originalLanguage  'hi' when the story text is mostly Devanagari, otherwise 'en'
 *   contentVersion    1
 * It also makes sure the StoryTranslation collection and its indexes exist.
 *
 * Safe to run more than once: it only fills fields that are missing, and never changes a value that is already set.
 *
 * Run from the backend folder (it reads MONGODB_URI from backend/.env):
 *   node scripts/addLanguageFields.js
 *   npm run migrate:languages
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Story = require('../models/Story');
const StoryTranslation = require('../models/StoryTranslation');

const DEVANAGARI = /[\u0900-\u097F]/g;
const LATIN = /[A-Za-z]/g;
// A story is Hindi when most of its letters are Devanagari. A few quoted Sanskrit or Hindi words
// inside an English story (a mantra, a name) do not make it a Hindi story.
const MAJORITY = 0.5;

const detect = (text) => {
  const dev = (String(text || '').match(DEVANAGARI) || []).length;
  const lat = (String(text || '').match(LATIN) || []).length;
  if (!dev) return { lang: 'en', dev, lat, mixed: false };
  const lang = dev / (dev + lat) >= MAJORITY ? 'hi' : 'en';
  return { lang, dev, lat, mixed: lang === 'en' };
};

(async () => {
  if (!process.env.MONGODB_URI) { console.error('MONGODB_URI is not set. Put it in backend/.env'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected.');

  const filter = { $or: [{ originalLanguage: { $exists: false } }, { contentVersion: { $exists: false } }] };
  const total = await Story.collection.countDocuments(filter);
  console.log(`Stories to update: ${total}`);

  const cursor = Story.collection.find(filter, { projection: { title: 1, fullStory: 1, originalLanguage: 1, contentVersion: 1 } });
  let ops = []; let hindi = 0; let english = 0; let versions = 0; const mixed = [];
  const flush = async () => { if (ops.length) { await Story.collection.bulkWrite(ops, { ordered: false }); ops = []; } };

  for await (const doc of cursor) {
    const $set = {};
    if (doc.originalLanguage === undefined) {
      const d = detect(doc.fullStory);
      $set.originalLanguage = d.lang;
      if (d.lang === 'hi') hindi += 1; else english += 1;
      if (d.mixed) mixed.push(`${doc.title} (Devanagari ${d.dev}, Latin ${d.lat})`);
    }
    if (doc.contentVersion === undefined) { $set.contentVersion = 1; versions += 1; }
    if (Object.keys($set).length) ops.push({ updateOne: { filter: { _id: doc._id }, update: { $set } } });
    if (ops.length >= 500) await flush();
  }
  await flush();

  await StoryTranslation.createIndexes();

  console.log(`originalLanguage set: ${hindi + english} (hi: ${hindi}, en: ${english})`);
  console.log(`contentVersion set to 1: ${versions}`);
  if (mixed.length) {
    console.log(`\nMarked 'en' although they contain some Devanagari (please glance at them):`);
    mixed.forEach((m) => console.log(`  - ${m}`));
  }
  console.log('\nDone. Running it again changes nothing.');
  await mongoose.disconnect();
})().catch(async (err) => { console.error('Migration failed:', err.message); try { await mongoose.disconnect(); } catch (_) { /* closed */ } process.exit(1); });
