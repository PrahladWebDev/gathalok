import api from './api';

const MAX_SIDE = 1800;
const LIMIT = 5 * 1024 * 1024;
const TYPES = /^image\/(jpeg|png|webp)$/;

/** Phone photos are often 5 to 10 MB. They are made smaller here first, so they upload fast and fit the limit. */
async function shrink(file) {
  if (TYPES.test(file.type) && file.size < 900 * 1024) return file;
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return file; }
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.86));
  if (!blob || (TYPES.test(file.type) && blob.size >= file.size)) return file;
  const ext = blob.type === 'image/webp' ? 'webp' : 'png';
  return new File([blob], `${(file.name || 'picture').replace(/\.\w+$/, '')}.${ext}`, { type: blob.type });
}

const reason = (err, fallback) => err.response?.data?.message || (err.response ? fallback : 'No connection. Check your internet and try again.');

/** Uploads one picture. Returns { url, publicId }. */
export async function uploadImage(file) {
  if (!/^image\//.test(file.type)) throw new Error('That file is not a picture.');
  const small = await shrink(file);
  if (!TYPES.test(small.type)) throw new Error('Use a JPG, PNG or WebP picture.');
  if (small.size > LIMIT) throw new Error('That picture is too big. The limit is 5 MB.');
  const fd = new FormData();
  fd.append('image', small, small.name || 'picture.png');
  try {
    const res = await api.post('/upload/story-image', fd, { timeout: 120000 });
    return res.data.data;
  } catch (err) { throw new Error(reason(err, 'The upload did not work. Try again.')); }
}

/** Copies a picture from another website into our own storage. */
export async function uploadImageFrom(url) {
  if (/^data:image\//i.test(url)) {
    const blob = await (await fetch(url)).blob();
    return uploadImage(new File([blob], 'pasted.png', { type: blob.type }));
  }
  try {
    const res = await api.post('/upload/story-image-url', { url }, { timeout: 60000 });
    return res.data.data;
  } catch (err) { throw new Error(reason(err, 'That website did not allow its picture to be copied.')); }
}
