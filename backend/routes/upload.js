const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { cloudinary, upload, uploadAvatar } = require('../config/cloudinary');

router.post('/story-image', protect, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded.' });
  res.json({ success: true, data: { url: req.file.path, publicId: req.file.filename } });
});

// Copies a picture that was pasted from another website, so the story does not depend on that site.
// Cloudinary fetches it. Our own server never opens an address that a user typed.
router.post('/story-image-url', protect, async (req, res) => {
  const url = typeof req.body.url === 'string' ? req.body.url.trim() : '';
  if (!/^https?:\/\/[^\s]{4,2000}$/i.test(url)) return res.status(400).json({ success: false, message: 'That is not a picture address.' });
  try {
    const r = await cloudinary.uploader.upload(url, {
      folder: 'gathalok/stories',
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'],
      transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
    });
    res.json({ success: true, data: { url: r.secure_url, publicId: r.public_id } });
  } catch (err) {
    res.status(422).json({ success: false, message: 'That website did not allow its picture to be copied.' });
  }
});

router.post('/avatar', protect, uploadAvatar.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded.' });
  res.json({ success: true, data: { url: req.file.path, publicId: req.file.filename } });
});

module.exports = router;
