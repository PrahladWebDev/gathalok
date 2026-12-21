const Story = require('../models/Story');
const { Rating, Bookmark, ReadingHistory, Notification, Report } = require('../models/index');
const User = require('../models/User');
const { checkAndAwardAchievements } = require('../utils/achievements');
const { cleanStoryHtml } = require('../utils/storyHtml');
const StoryTranslation = require('../models/StoryTranslation');
const { CONTENT_FIELDS, parseLang, mergeTranslation, isOutdated, localizeList, searchTranslatedIds } = require('../utils/translation');

const escapeRegex = (s) => String(s).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Drafts can be saved half finished. Everything is checked when the story is submitted.
const tellInvalid = (err, res) => {
  if (err.name !== 'ValidationError') return false;
  res.status(400).json({ success: false, message: Object.values(err.errors).map(e => e.message).join('. ') });
  return true;
};

// ─── Helper: reading streak (days in a row, India time) ───
const dayKey = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const bumpStreak = async (user) => {
  const today = dayKey();
  const s = user.readingStreak || {};
  if (s.lastDay === today) return;
  const yesterday = dayKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const current = s.lastDay === yesterday ? (s.current || 0) + 1 : 1;
  await User.updateOne({ _id: user._id }, {
    readingStreak: { current, best: Math.max(current, s.best || 0), lastDay: today },
  });
};

// Rough length of a tale, from its plain text: short < 3 min, medium 3–8, long > 8 (at ~200 words/min).
const LENGTH_CHARS = { short: [0, 3500], medium: [3500, 9500], long: [9500, Infinity] };

// ─── Helper: compute & update story rating ────────────────
const updateStoryRating = async (storyId) => {
  const ratings = await Rating.find({ story: storyId });
  if (!ratings.length) return;
  const avg = ratings.reduce((s, r) => s + r.value, 0) / ratings.length;
  await Story.findByIdAndUpdate(storyId, {
    averageRating: Math.round(avg * 10) / 10,
    totalRatings: ratings.length,
  });
};

// ─── GET /stories  ────────────────────────────────────────
exports.getStories = async (req, res) => {
  try {
    const {
      country, category, status = 'approved', search, featured, tag,
    } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const sort = /^-?(createdAt|updatedAt|views|averageRating|likesCount|totalComments|title)$/.test(req.query.sort) ? req.query.sort : '-createdAt';

    const query = {};

    // Public only sees approved unless admin/contributor checking own
    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin) {
      if (status === 'all' && req.user) {
        // contributor viewing all their own stories (any status)
        query.contributor = req.user._id;
      } else if (status === 'approved') {
        query.status = 'approved';
      } else if (req.user && status) {
        query.status = status;
        query.contributor = req.user._id;
      } else {
        query.status = 'approved';
      }
    } else if (status && status !== 'all') {
      query.status = status;
    }

    if (country)  query.country = String(country);
    if (category) query.category = String(category);
    if (featured) query.isFeatured = true;
    if (tag)      query.tags = String(tag).toLowerCase();
    const range = LENGTH_CHARS[req.query.length];
    if (range) {
      const len = { $strLenCP: { $ifNull: ['$fullStory', ''] } };
      query.$expr = range[1] === Infinity
        ? { $gte: [len, range[0]] }
        : { $and: [{ $gte: [len, range[0]] }, { $lt: [len, range[1]] }] };
    }

    const lang = parseLang(req.query.lang);
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { title: regex },
        { shortDescription: regex },
        { tags: regex },
        { alternativeNames: regex },
        { country: regex },
      ];
      // With ?lang, titles and descriptions of published translations are searched too.
      if (lang) {
        const ids = await searchTranslatedIds(lang, regex);
        if (ids.length) query.$or.push({ _id: { $in: ids } });
      }
    }

    const skip = (page - 1) * limit;
    const sortObj = sort.startsWith('-')
      ? { [sort.slice(1)]: -1 }
      : { [sort]: 1 };

    const [stories, total] = await Promise.all([
      Story.find(query)
        .populate('contributor', 'name username avatar')
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .lean(),
      Story.countDocuments(query),
    ]);
    await localizeList(stories, lang);

    res.json({
      success: true,
      data: stories,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch stories.' });
  }
};

// ─── GET /stories/:slug ───────────────────────────────────
exports.getStory = async (req, res) => {
  try {
    const { slug } = req.params;
    const story = await Story.findOne({ slug })
      .select('+storyHtml')
      .populate('contributor', 'name username avatar bio')
      .populate('reviewedBy', 'name username');

    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found.' });
    }

    // Only show non-approved to admin or owner
    if (story.status !== 'approved') {
      const isAdmin = req.user?.role === 'admin';
      const isOwner = req.user?._id.toString() === story.contributor._id.toString();
      if (!isAdmin && !isOwner) {
        return res.status(404).json({ success: false, message: 'Story not found.' });
      }
    }

    // Increment view count
    await Story.findByIdAndUpdate(story._id, { $inc: { views: 1 } });

    // Track reading history if logged in
    if (req.user) {
      // Atomic upsert — $setOnInsert only runs when a new doc is created
      const historyResult = await ReadingHistory.collection.updateOne(
        { user: req.user._id, story: story._id },
        {
          $set: { readAt: new Date() },
          $setOnInsert: { timeSpent: 0, completed: false },
        },
        { upsert: true }
      );

      // upsertedCount === 1 means first-ever read, guaranteed atomic
      if (historyResult.upsertedCount === 1) {
        await User.findByIdAndUpdate(req.user._id, { $inc: { storiesRead: 1 } });
        checkAndAwardAchievements(req.user._id).catch(() => {});
      }

      // Track country exploration
      if (!req.user.countriesExplored.includes(story.country)) {
        await User.findByIdAndUpdate(req.user._id, {
          $addToSet: { countriesExplored: story.country },
        });
      }
    }

    // What this reader already did with the tale, so the app needs no extra calls.
    let viewer = {};
    if (req.user) {
      bumpStreak(req.user).catch(() => {});
      const [mark, rating] = await Promise.all([
        Bookmark.findOne({ user: req.user._id, story: story._id }).select('collection').lean(),
        Rating.findOne({ user: req.user._id, story: story._id }).select('value').lean(),
      ]);
      viewer = {
        isLiked: story.likes.some((id) => id.toString() === req.user._id.toString()),
        isBookmarked: !!mark,
        bookmarkCollection: mark?.collection || null,
        userRating: rating?.value || 0,
      };
    }

    // Related stories
    const related = await Story.find({
      status: 'approved',
      _id: { $ne: story._id },
      $or: [{ country: story.country }, { category: story.category }],
    })
      .select('title slug coverImage country category averageRating views')
      .limit(4)
      .lean();

    // Without ?lang the answer is exactly what it always was (the phone app depends on it).
    const lang = parseLang(req.query.lang);
    let data = { ...story.toObject(), ...viewer, related };
    if (lang) {
      const original = story.originalLanguage || 'en';
      const published = await StoryTranslation.find({ storyId: story._id, status: 'published' }).lean();
      const wanted = lang !== original ? published.find((t) => t.lang === lang) : null;
      if (wanted) data = mergeTranslation(data, wanted);
      await localizeList(related, lang);
      data = {
        ...data,
        language: wanted ? lang : original,
        originalLanguage: original,
        availableLanguages: [original, ...published.map((t) => t.lang).filter((l) => l !== original)],
        translationOutdated: wanted ? isOutdated(wanted, story) : false,
        isFallback: lang !== original && !wanted,
      };
    }

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch story.' });
  }
};

// ─── GET /stories/id/:id (for editing by contributors) ───
exports.getStoryById = async (req, res) => {
  try {
    const story = await Story.findById(req.params.id)
      .select('+storyHtml')
      .populate('contributor', 'name username avatar bio')
      .populate('reviewedBy', 'name username');

    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found.' });
    }

    // Only owner or admin can fetch by ID (used for edit page)
    const isAdmin = req.user?.role === 'admin';
    const isOwner = req.user?._id.toString() === story.contributor._id.toString();
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ success: false, message: 'Not authorized.' });
    }

    res.json({ success: true, data: story });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch story.' });
  }
};

// ─── POST /stories ────────────────────────────────────────
exports.createStory = async (req, res) => {
  try {
    const {
      title, alternativeNames, country, category,
      shortDescription, fullStory, storyHtml, origin, significance,
      tags, references, coverImage, status,
    } = req.body;
    const originalLanguage = parseLang(req.body.originalLanguage) || 'en';

    const isDraft = status === 'draft';

    // references comes as string[] from frontend — coerce to [{title, url}] the model expects
    const normalizedReferences = Array.isArray(references)
      ? references
          .map(r => (typeof r === 'string' ? { title: r, url: '' } : r))
          .filter(r => r.title || r.url)
      : [];

    const storyData = {
      originalLanguage,
      title,
      alternativeNames: alternativeNames || [],
      country,
      category,
      shortDescription,
      fullStory,
      storyHtml: cleanStoryHtml(storyHtml),
      origin: origin || '',
      significance: significance || '',
      coverImage: coverImage || {},
      tags: tags || [],
      references: normalizedReferences,
      contributor: req.user._id,
      // Admin stories go live immediately, others go to pending review
      status: isDraft ? 'draft' : req.user.role === 'admin' ? 'approved' : 'pending',
    };

    if (isDraft && !String(title || '').trim()) {
      return res.status(400).json({ success: false, message: 'Give the draft a title first.' });
    }
    const story = new Story(storyData);
    await story.save({ validateBeforeSave: !isDraft });

    // If the story is published immediately (admin direct publish), credit the
    // contributor's storiesWritten count right away — reviewStory() only handles
    // the case where a pending story gets approved later.
    if (storyData.status === 'approved') {
      await User.findByIdAndUpdate(req.user._id, { $inc: { storiesWritten: 1 } });
      checkAndAwardAchievements(req.user._id).catch(() => {});
    }

    if (!isDraft) {
      // Notify admins
      const admins = await User.find({ role: 'admin' }, '_id');
      const notifications = admins.map(admin => ({
        recipient: admin._id,
        sender: req.user._id,
        type: 'story_approved', // reuse, or you could add 'story_submitted'
        title: 'New Story Submitted',
        message: `${req.user.name} submitted "${title}" for review.`,
        link: `/admin?tab=pending`,
      }));
      if (notifications.length) {
        const { Notification } = require('../models/index');
        await Notification.insertMany(notifications);
      }
    }

    res.status(201).json({ success: true, message: isDraft ? 'Draft saved.' : 'Story submitted for review.', data: story });
  } catch (err) {
    if (tellInvalid(err, res)) return;
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to create story.' });
  }
};

// ─── PUT /stories/:id ─────────────────────────────────────
exports.updateStory = async (req, res) => {
  try {
    // storyHtml is loaded too, so a change of the formatted text can be noticed.
    let story = await Story.findById(req.params.id).select('+storyHtml');
    if (!story) return res.status(404).json({ success: false, message: 'Story not found.' });

    const isOwner = story.contributor.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to edit this story.' });
    }

    // Owner can edit draft/rejected/changes_requested/approved stories (editing an
    // approved story re-queues it for review below); pending stories are locked
    // while an admin is actively reviewing them.
    if (isOwner && !isAdmin) {
      if (story.status === 'pending') {
        return res.status(400).json({ success: false, message: 'Cannot edit a story that is currently pending review.' });
      }
    }

    // Whitelist only editable fields — never allow slug, _id, stats, or timestamps through
    const {
      title, alternativeNames, country,
      category, shortDescription, fullStory, storyHtml,
      origin, significance, tags, coverImage, status,
    } = req.body;

    const updates = {};
    if (title !== undefined)            updates.title            = title;
    if (alternativeNames !== undefined) updates.alternativeNames = alternativeNames;
    if (country !== undefined)          updates.country          = country;
    if (category !== undefined)         updates.category         = category;
    if (shortDescription !== undefined) updates.shortDescription = shortDescription;
    if (fullStory !== undefined)        updates.fullStory        = fullStory;
    if (storyHtml !== undefined)        updates.storyHtml        = cleanStoryHtml(storyHtml);
    // An older app sends only the simple text. Its edit must win over the formatted copy.
    else if (fullStory !== undefined && fullStory !== story.fullStory) updates.storyHtml = '';
    if (origin !== undefined)           updates.origin           = origin;
    if (significance !== undefined)     updates.significance     = significance;
    if (tags !== undefined)             updates.tags             = tags;
    if (coverImage !== undefined)       updates.coverImage       = coverImage;

    // references comes as string[] from frontend — coerce to [{title, url}] the model expects
    if (req.body.references !== undefined) {
      const refs = req.body.references;
      if (Array.isArray(refs)) {
        updates.references = refs
          .map(r => typeof r === 'string' ? { title: r, url: '' } : r)
          .filter(r => r.title || r.url);
      } else {
        updates.references = [];
      }
    }

    // Allow contributor to re-submit (pending) or save draft
    if (status === 'pending' || status === 'draft') {
      updates.status = status;
    }
    // An admin publishes directly, without a review.
    if (isAdmin && (status === 'approved' || status === 'pending')) {
      updates.status = 'approved';
    }
    // A live story changed by its writer always goes back to review, even if no status was sent.
    if (!isAdmin && story.status === 'approved' && updates.status !== 'draft') {
      updates.status = 'pending';
    }
    const wasLive = story.status === 'approved';

    // Did the words of the story change? Then translations made before this are out of date.
    const contentChanged = CONTENT_FIELDS.some((f) => updates[f] !== undefined && String(updates[f] ?? '') !== String(story[f] ?? ''));

    story.set(updates);
    const isDraft = story.status === 'draft';
    if (isDraft && !String(story.title || '').trim()) {
      return res.status(400).json({ success: false, message: 'Give the draft a title first.' });
    }
    if (!isDraft) await story.validate();
    // The address of a story stays the same when its title changes, so shared links keep working.
    story = await Story.findByIdAndUpdate(
      req.params.id,
      contentChanged ? { ...updates, $inc: { contentVersion: 1 } } : updates,
      { new: true },
    ).populate('contributor', 'name username avatar');

    if (story.status === 'approved' && !wasLive && isAdmin && story.contributor) {
      await User.findByIdAndUpdate(story.contributor._id, { $inc: { storiesWritten: 1 } });
      checkAndAwardAchievements(story.contributor._id).catch(() => {});
    }

    // Notify all admins when contributor resubmits for review
    if (updates.status === 'pending') {
      const admins = await User.find({ role: 'admin' }, '_id');
      const notifications = admins.map(admin => ({
        recipient: admin._id,
        sender: req.user._id,
        type: 'story_resubmitted',
        title: 'Story Resubmitted for Review',
        message: `${req.user.name} resubmitted "${story.title}" for review.`,
        link: `/admin?tab=pending`,
      }));
      if (notifications.length) {
        await Notification.insertMany(notifications);
      }
    }

    res.json({ success: true, message: 'Story updated.', data: story });
  } catch (err) {
    if (tellInvalid(err, res)) return;
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to update story.' });
  }
};

// ─── DELETE /stories/:id ──────────────────────────────────
exports.deleteStory = async (req, res) => {
  try {
    const story = await Story.findById(req.params.id);
    if (!story) return res.status(404).json({ success: false, message: 'Story not found.' });

    const isOwner = story.contributor.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized.' });
    }

    await story.deleteOne();
    // Cascade deletes
    await Promise.all([
      Rating.deleteMany({ story: story._id }),
      Bookmark.deleteMany({ story: story._id }),
      ReadingHistory.deleteMany({ story: story._id }),
      StoryTranslation.deleteMany({ storyId: story._id }),
    ]);

    res.json({ success: true, message: 'Story deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete story.' });
  }
};

// ─── PATCH /stories/:id/review (admin) ───────────────────
exports.reviewStory = async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const validStatuses = ['approved', 'rejected', 'changes_requested'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const story = await Story.findByIdAndUpdate(
      req.params.id,
      { status, adminNote: adminNote || '', reviewedBy: req.user._id, reviewedAt: new Date() },
      { new: true }
    ).populate('contributor', 'name _id');

    if (!story) return res.status(404).json({ success: false, message: 'Story not found.' });

    // Update contributor's story count
    if (status === 'approved') {
      await User.findByIdAndUpdate(story.contributor._id, { $inc: { storiesWritten: 1 } });
      checkAndAwardAchievements(story.contributor._id).catch(() => {});
    }

    // Tell the contributor's followers about a newly published tale (once per tale).
    if (status === 'approved' && !story.followersNotified) {
      await Story.updateOne({ _id: story._id }, { followersNotified: true });
      const { Follow } = require('../models/index');
      const followers = await Follow.find({ following: story.contributor._id }).select('follower').lean();
      if (followers.length) {
        await Notification.insertMany(followers.map((f) => ({
          recipient: f.follower,
          sender: story.contributor._id,
          type: 'announcement',
          title: `New tale from ${story.contributor.name}`,
          message: `"${story.title}" is now on GathaLok.`,
          link: `/stories/${story.slug}`,
        })));
      }
    }

    // Notify contributor
    const messages = {
      approved: `🎉 Your story "${story.title}" has been approved and is now live!`,
      rejected: `Your story "${story.title}" was rejected. ${adminNote ? 'Reason: ' + adminNote : ''}`,
      changes_requested: `Changes requested for "${story.title}". ${adminNote || ''}`,
    };

    await Notification.create({
      recipient: story.contributor._id,
      sender: req.user._id,
      type: status === 'changes_requested' ? 'story_changes' : `story_${status}`,
      title: status === 'approved' ? 'Story Approved!' : status === 'rejected' ? 'Story Rejected' : 'Changes Requested',
      message: messages[status],
      link: `/stories/${story.slug}`,
    });

    res.json({ success: true, message: `Story ${status}.`, data: story });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Review failed.' });
  }
};

// ─── GET /stories/trending ────────────────────────────────
exports.getTrending = async (req, res) => {
  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const stories = await Story.find({ status: 'approved', updatedAt: { $gte: since } })
      .populate('contributor', 'name username avatar')
      .sort('-views -averageRating')
      .limit(8)
      .lean();
    await localizeList(stories, parseLang(req.query.lang));
    res.json({ success: true, data: stories });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch trending.' });
  }
};

// ─── GET /stories/daily ───────────────────────────────────
// One tale per day, the same for everyone; it changes at midnight India time.
exports.getDaily = async (req, res) => {
  try {
    const query = { status: 'approved' };
    const total = await Story.countDocuments(query);
    if (!total) return res.json({ success: true, data: null });
    const day = dayKey();
    // Simple stable hash of the date, so the order does not follow creation dates.
    let h = 0;
    for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const story = await Story.findOne(query)
      .sort('_id')
      .skip(h % total)
      .populate('contributor', 'name username avatar')
      .lean();
    if (story) await localizeList([story], parseLang(req.query.lang));
    res.json({ success: true, day, data: story });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch the tale of the day.' });
  }
};

// ─── GET /stories/featured ────────────────────────────────
exports.getFeatured = async (req, res) => {
  try {
    const stories = await Story.find({ status: 'approved', isFeatured: true })
      .populate('contributor', 'name username avatar')
      .sort('-views')
      .limit(5)
      .lean();
    await localizeList(stories, parseLang(req.query.lang));
    res.json({ success: true, data: stories });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch featured.' });
  }
};

// ─── POST /stories/report ─────────────────────────────────
exports.reportContent = async (req, res) => {
  try {
    const { targetId, targetType, reason, description } = req.body;
    if (!targetId || !targetType || !reason) {
      return res.status(400).json({ success: false, message: 'targetId, targetType, and reason are required.' });
    }
    const existing = await Report.findOne({ reporter: req.user._id, targetId, targetType });
    if (existing) {
      return res.status(409).json({ success: false, message: 'You have already reported this content.' });
    }
    await Report.create({ reporter: req.user._id, targetId, targetType, reason, description: description || '' });
    res.status(201).json({ success: true, message: 'Report submitted. Thank you!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to submit report.' });
  }
};
