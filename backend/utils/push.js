// Sends phone push notifications through Expo's push service.
// The app registers its Expo push token with POST /api/users/push-token;
// every Notification document saved for a user is also sent to their phones
// (see the hooks in models/index.js). No API key is needed for Expo push.
const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const isExpoToken = (t) => typeof t === 'string' && /^Expo(nent)?PushToken\[.+\]$/.test(t);

// Turns a web path such as /stories/slug into the app's own link.
const appLink = (link) => (link ? `gathalok://${String(link).replace(/^\/+/, '')}` : 'gathalok://');

async function sendToTokens(tokens, { title, body, data }) {
  const valid = [...new Set((tokens || []).filter(isExpoToken))];
  if (!valid.length) return [];
  const messages = valid.map((to) => ({ to, title, body, data, sound: 'default', channelId: 'default' }));
  const dead = [];
  // Expo accepts up to 100 messages per request.
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      const json = await res.json().catch(() => ({}));
      (json.data || []).forEach((ticket, j) => {
        if (ticket?.details?.error === 'DeviceNotRegistered') dead.push(batch[j].to);
      });
    } catch (err) {
      console.error('Push send failed:', err.message);
    }
  }
  return dead;
}

// Sends one push to every phone of each user, and forgets tokens Expo says are gone.
async function pushToUsers(userIds, payload) {
  const User = require('../models/User');
  const ids = [...new Set((userIds || []).map(String))];
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids }, pushTokens: { $exists: true, $ne: [] } }).select('+pushTokens').lean();
  const tokens = users.flatMap((u) => u.pushTokens || []);
  const dead = await sendToTokens(tokens, payload);
  if (dead.length) await User.updateMany({}, { $pull: { pushTokens: { $in: dead } } });
}

// Called for every saved Notification document.
function pushNotificationDocs(docs) {
  const list = (Array.isArray(docs) ? docs : [docs]).filter(Boolean);
  list.forEach((n) => {
    pushToUsers([n.recipient], {
      title: n.title,
      body: n.message,
      data: { url: appLink(n.link), notificationId: String(n._id), type: n.type },
    }).catch((err) => console.error('Push failed:', err.message));
  });
}

module.exports = { pushToUsers, pushNotificationDocs, appLink };
