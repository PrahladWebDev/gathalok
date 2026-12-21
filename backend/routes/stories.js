const express = require('express');
const router = express.Router();
const { protect, optionalAuth, isAdmin, isContributor } = require('../middleware/auth');
const ctrl = require('../controllers/storyController');
const { toggleLikeStory } = require('../controllers/interactionController');
const tctrl = require('../controllers/translationController');

router.get('/',              optionalAuth, ctrl.getStories);
router.get('/trending',      ctrl.getTrending);
router.get('/featured',      ctrl.getFeatured);
router.get('/daily',         ctrl.getDaily);
router.post('/report',       protect, ctrl.reportContent);
router.get('/id/:id',        protect, ctrl.getStoryById);
router.get('/my-translations', protect, tctrl.getMyTranslations);
// Translations (author or admin)
router.get('/:id/translations/:lang',    protect, tctrl.getTranslation);
router.post('/:id/translations/:lang',   protect, tctrl.saveTranslation);
router.put('/:id/translations/:lang',    protect, tctrl.saveTranslation);
router.delete('/:id/translations/:lang', protect, tctrl.deleteTranslation);
// Specific :id/action routes MUST come before /:slug and /:id wildcards
router.patch('/:id/review',  protect, isAdmin, ctrl.reviewStory);
router.patch('/:id/like',    protect, toggleLikeStory);
router.put('/:id',           protect, ctrl.updateStory);
router.delete('/:id',        protect, ctrl.deleteStory);
router.get('/:slug',         optionalAuth, ctrl.getStory);
router.post('/',             protect, isContributor, ctrl.createStory);

module.exports = router;
