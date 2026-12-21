const mongoose = require('mongoose');

const LANGS = ['en', 'hi'];
const STATUSES = ['draft', 'in_review', 'published', 'rejected'];

// A hand-made translation of one story. The original Story document is never touched by it.
// An empty field here means "use the original's text" when a reader asks for this language.
//
// TODO(machine-translation): a later "Generate draft" button (Argos / LibreTranslate) can fill these
// same fields and save the result as status 'draft'. No schema change is needed: add a route
// POST /api/stories/:id/translations/:lang/generate that calls a provider and then saves like saveTranslation does.
const storyTranslationSchema = new mongoose.Schema({
  storyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Story', required: true, index: true },
  lang: { type: String, enum: LANGS, required: true },

  title:            { type: String, default: '', trim: true, maxlength: [150, 'Title cannot exceed 150 characters'] },
  shortDescription: { type: String, default: '', maxlength: [400, 'Short description cannot exceed 400 characters'] },
  fullStory:        { type: String, default: '' },
  storyHtml:        { type: String, default: '', maxlength: [400000, 'This story is too long'] },
  origin:           { type: String, default: '' },
  significance:     { type: String, default: '' },
  alternativeNames: [{ type: String, trim: true }],
  imageCaptions:    [{ _id: false, index: { type: Number, required: true, min: 0 }, caption: { type: String, default: '' } }],

  status: { type: String, enum: STATUSES, default: 'draft', index: true },
  translatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reviewedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewNote:   { type: String, default: '' },
  publishedAt:  { type: Date },

  // The story's contentVersion this translation was made from (set again when an admin approves it).
  sourceVersion: { type: Number, default: 1 },
}, { timestamps: true });

storyTranslationSchema.index({ storyId: 1, lang: 1 }, { unique: true });
storyTranslationSchema.index({ lang: 1, status: 1, title: 1 });

const StoryTranslation = mongoose.model('StoryTranslation', storyTranslationSchema);
module.exports = StoryTranslation;
module.exports.LANGS = LANGS;
module.exports.STATUSES = STATUSES;
