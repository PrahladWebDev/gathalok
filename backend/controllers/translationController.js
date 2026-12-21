const mongoose = require('mongoose');
const Story = require('../models/Story');
const User = require('../models/User');
const StoryTranslation = require('../models/StoryTranslation');
const { Notification } = require('../models/index');
const { cleanStoryHtml } = require('../utils/storyHtml');
const { parseLang, isOutdated } = require('../utils/translation');

const isId = (v) => mongoose.isValidObjectId(v);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

const tellInvalid = (err, res) => {
  if (err.name !== 'ValidationError') return false;
  res.status(400).json({ success: false, message: Object.values(err.errors).map((e) => e.message).join('. ') });
  return true;
};

// Loads the story and checks that this person may translate it (its author, or an admin) into :lang.
// Sends the error itself and returns null when they may not.
const loadForTranslator = async (req, res) => {
  const lang = parseLang(req.params.lang);
  if (!isId(req.params.id)) { res.status(404).json({ success: false, message: 'Story not found.' }); return null; }
  const story = await Story.findById(req.params.id).select('title slug contributor originalLanguage contentVersion status');
  if (!story) { res.status(404).json({ success: false, message: 'Story not found.' }); return null; }
  const isOwner = story.contributor.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') { res.status(403).json({ success: false, message: 'Only the author of this story or an admin can translate it.' }); return null; }
  if (!lang) { res.status(400).json({ success: false, message: 'Language must be en or hi.' }); return null; }
  if (lang === (story.originalLanguage || 'en')) { res.status(400).json({ success: false, message: 'This story is already written in that language.' }); return null; }
  return { story, lang };
};

const view = (tr, story) => ({ ...tr, outdated: isOutdated(tr, story) });

const notifyAdmins = async (req, story, lang) => {
  const admins = await User.find({ role: 'admin', _id: { $ne: req.user._id } }, '_id');
  if (!admins.length) return;
  await Notification.insertMany(admins.map((a) => ({
    recipient: a._id,
    sender: req.user._id,
    type: 'translation_submitted',
    title: 'Translation waiting for review',
    message: `${req.user.name} submitted a ${lang === 'hi' ? 'Hindi' : 'English'} version of "${story.title}".`,
    link: '/admin/translations?status=in_review',
  })));
};

// ─── GET /stories/:id/translations/:lang  (author / admin) ─
exports.getTranslation = async (req, res) => {
  try {
    const ctx = await loadForTranslator(req, res); if (!ctx) return;
    const tr = await StoryTranslation.findOne({ storyId: ctx.story._id, lang: ctx.lang })
      .populate('reviewedBy', 'name username').lean();
    // No translation yet is a normal answer: the editor starts with an empty form.
    res.json({
      success: true,
      data: tr ? view(tr, ctx.story) : null,
      story: { _id: ctx.story._id, title: ctx.story.title, slug: ctx.story.slug, originalLanguage: ctx.story.originalLanguage || 'en', contentVersion: ctx.story.contentVersion || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch the translation.' });
  }
};

// ─── POST / PUT /stories/:id/translations/:lang ───────────
// Saves a draft. { submit: true } sends it for review instead.
// Only translation fields are written here. The story itself is never changed.
exports.saveTranslation = async (req, res) => {
  try {
    const ctx = await loadForTranslator(req, res); if (!ctx) return;
    const { story, lang } = ctx;
    const b = req.body || {};

    let tr = await StoryTranslation.findOne({ storyId: story._id, lang });
    if (tr && tr.status === 'in_review') {
      return res.status(400).json({ success: false, message: 'This translation is being reviewed. You can change it after the review.' });
    }

    const fields = {
      title: text(b.title, 150).trim(),
      shortDescription: text(b.shortDescription, 400),
      fullStory: text(b.fullStory, 400000),
      storyHtml: cleanStoryHtml(b.storyHtml),
      origin: text(b.origin, 5000),
      significance: text(b.significance, 5000),
      alternativeNames: (Array.isArray(b.alternativeNames) ? b.alternativeNames : []).map((n) => text(n, 100).trim()).filter(Boolean).slice(0, 30),
      imageCaptions: (Array.isArray(b.imageCaptions) ? b.imageCaptions : [])
        .map((c) => ({ index: parseInt(c?.index, 10), caption: text(c?.caption, 300).trim() }))
        .filter((c) => Number.isInteger(c.index) && c.index >= 0 && c.index < 100 && c.caption).slice(0, 100),
    };

    const submit = b.submit === true;
    if (submit) {
      const missing = [];
      if (!fields.title) missing.push('title');
      if (!fields.shortDescription.trim()) missing.push('short description');
      if (!fields.storyHtml && !fields.fullStory.trim()) missing.push('story text');
      if (missing.length) return res.status(400).json({ success: false, message: `Fill in the ${missing.join(', ')} before sending it for review.` });
    } else if (!tr && !Object.values(fields).some((v) => (Array.isArray(v) ? v.length : String(v).trim()))) {
      return res.status(400).json({ success: false, message: 'Write something first.' });
    }

    const isNew = !tr;
    if (!tr) tr = new StoryTranslation({ storyId: story._id, lang, translatedBy: req.user._id });
    tr.set(fields);
    // Whoever saved last is the translator of record. A saved change always needs a new review.
    tr.translatedBy = req.user._id;
    // An admin's own submission needs no second admin: it goes live at once, like an admin's tale does.
    const publishNow = submit && req.user.role === 'admin';
    tr.status = publishNow ? 'published' : submit ? 'in_review' : 'draft';
    tr.sourceVersion = story.contentVersion || 1;
    if (submit) tr.reviewNote = '';
    if (publishNow) { tr.publishedAt = new Date(); tr.reviewedBy = req.user._id; }
    await tr.save();

    if (submit && !publishNow) notifyAdmins(req, story, lang).catch(() => {});

    res.status(isNew ? 201 : 200).json({
      success: true,
      message: publishNow ? 'Published.' : submit ? 'Sent for review.' : 'Draft saved.',
      data: view(tr.toObject(), story),
    });
  } catch (err) {
    if (tellInvalid(err, res)) return;
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'This translation was just created somewhere else. Reload and try again.' });
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to save the translation.' });
  }
};

// ─── DELETE /stories/:id/translations/:lang  (drafts and rejected only) ─
exports.deleteTranslation = async (req, res) => {
  try {
    const ctx = await loadForTranslator(req, res); if (!ctx) return;
    const tr = await StoryTranslation.findOne({ storyId: ctx.story._id, lang: ctx.lang });
    if (!tr) return res.status(404).json({ success: false, message: 'No translation to delete.' });
    if (tr.status !== 'draft' && tr.status !== 'rejected') {
      return res.status(400).json({ success: false, message: 'Only a draft can be deleted.' });
    }
    await tr.deleteOne();
    res.json({ success: true, message: 'Draft deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete the draft.' });
  }
};

// ─── GET /stories/my-translations ─────────────────────────
// The status of the translations of this person's stories, so My Contributions can show a badge on each.
exports.getMyTranslations = async (req, res) => {
  try {
    const mine = await Story.find({ contributor: req.user._id }).select('_id contentVersion').lean();
    if (!mine.length) return res.json({ success: true, data: [] });
    const versions = new Map(mine.map((s) => [String(s._id), s.contentVersion || 1]));
    const list = await StoryTranslation.find({ storyId: { $in: mine.map((s) => s._id) } })
      .select('storyId lang status reviewNote sourceVersion publishedAt updatedAt').lean();
    res.json({
      success: true,
      data: list.map((t) => ({ ...t, outdated: (t.sourceVersion || 1) < versions.get(String(t.storyId)) })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch translations.' });
  }
};

// ─── Admin ────────────────────────────────────────────────
const ADMIN_STATUSES = ['draft', 'in_review', 'published', 'rejected'];

// GET /admin/translations?status=&outdated=true&lang=&page=&limit=
exports.adminList = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const match = {};
    if (ADMIN_STATUSES.includes(req.query.status)) match.status = req.query.status;
    const lang = parseLang(req.query.lang); if (lang) match.lang = lang;

    const pipeline = [
      { $match: match },
      { $lookup: { from: Story.collection.name, localField: 'storyId', foreignField: '_id', as: 'story' } },
      { $unwind: '$story' },
      { $addFields: { outdated: { $lt: [{ $ifNull: ['$sourceVersion', 1] }, { $ifNull: ['$story.contentVersion', 1] }] } } },
    ];
    if (req.query.outdated === 'true') pipeline.push({ $match: { outdated: true } });
    pipeline.push({ $sort: { updatedAt: -1 } });
    pipeline.push({
      $facet: {
        items: [
          { $skip: (page - 1) * limit }, { $limit: limit },
          { $project: { storyId: 1, lang: 1, title: 1, shortDescription: 1, status: 1, reviewNote: 1, translatedBy: 1, publishedAt: 1, sourceVersion: 1, updatedAt: 1, createdAt: 1, outdated: 1,
            'story._id': 1, 'story.title': 1, 'story.slug': 1, 'story.originalLanguage': 1, 'story.contentVersion': 1 } },
        ],
        total: [{ $count: 'n' }],
      },
    });

    const [out] = await StoryTranslation.aggregate(pipeline);
    const items = await User.populate(out.items, { path: 'translatedBy', select: 'name username avatar' });
    const total = out.total[0]?.n || 0;
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to fetch translations.' });
  }
};

// GET /admin/translations/count  → how many wait for review
exports.adminCount = async (req, res) => {
  try {
    res.json({ success: true, data: { waiting: await StoryTranslation.countDocuments({ status: 'in_review' }) } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to count translations.' });
  }
};

// GET /admin/translations/:id  → the translation and the original, side by side
exports.adminGet = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: 'Translation not found.' });
    const tr = await StoryTranslation.findById(req.params.id)
      .populate('translatedBy', 'name username avatar').populate('reviewedBy', 'name username').lean();
    if (!tr) return res.status(404).json({ success: false, message: 'Translation not found.' });
    const story = await Story.findById(tr.storyId).select('+storyHtml').lean();
    if (!story) return res.status(404).json({ success: false, message: 'The story of this translation no longer exists.' });
    res.json({ success: true, data: { ...tr, outdated: isOutdated(tr, story) }, story });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch the translation.' });
  }
};

// PATCH /admin/translations/:id/approve
exports.approve = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: 'Translation not found.' });
    const tr = await StoryTranslation.findById(req.params.id);
    if (!tr) return res.status(404).json({ success: false, message: 'Translation not found.' });
    if (tr.status !== 'in_review') return res.status(400).json({ success: false, message: 'Only a translation that is waiting for review can be approved.' });
    const story = await Story.findById(tr.storyId).select('title slug contentVersion');
    if (!story) return res.status(404).json({ success: false, message: 'The story of this translation no longer exists.' });

    tr.status = 'published';
    tr.publishedAt = new Date();
    tr.reviewedBy = req.user._id;
    tr.reviewNote = '';
    tr.sourceVersion = story.contentVersion || 1;
    await tr.save();

    await Notification.create({
      recipient: tr.translatedBy, sender: req.user._id, type: 'translation_approved',
      title: 'Translation approved',
      message: `Your ${tr.lang === 'hi' ? 'Hindi' : 'English'} version of "${story.title}" is now live.`,
      link: `/stories/${story.slug}?lang=${tr.lang}`,
    }).catch(() => {});
    res.json({ success: true, message: 'Translation published.', data: tr });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Approval failed.' });
  }
};

// PATCH /admin/translations/:id/reject  { reviewNote }
exports.reject = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: 'Translation not found.' });
    const note = text(req.body?.reviewNote ?? req.body?.note, 1000).trim();
    if (!note) return res.status(400).json({ success: false, message: 'Tell the translator what to fix.' });
    const tr = await StoryTranslation.findById(req.params.id);
    if (!tr) return res.status(404).json({ success: false, message: 'Translation not found.' });
    if (tr.status !== 'in_review') return res.status(400).json({ success: false, message: 'Only a translation that is waiting for review can be rejected.' });
    const story = await Story.findById(tr.storyId).select('title');

    tr.status = 'rejected';
    tr.reviewedBy = req.user._id;
    tr.reviewNote = note;
    await tr.save();

    await Notification.create({
      recipient: tr.translatedBy, sender: req.user._id, type: 'translation_rejected',
      title: 'Translation needs changes',
      message: `Your ${tr.lang === 'hi' ? 'Hindi' : 'English'} version of "${story?.title || 'a story'}" was not approved. ${note}`,
      link: `/contribute/translate/${tr.storyId}/${tr.lang}`,
    }).catch(() => {});
    res.json({ success: true, message: 'Translation rejected.', data: tr });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Rejection failed.' });
  }
};
