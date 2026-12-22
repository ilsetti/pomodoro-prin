// Notifiche di sistema. Nessuna cache: l'app si aggiorna sempre dal sito.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'POMODORO', { body: d.body || '', icon: 'assets/icon-512.png', badge: 'assets/favicon.png', tag: d.id, data: { link: d.link || '#/' }, lang: 'it' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = String(e.notification.data?.link || '#/'), hash = link.startsWith('#') ? link : '#/';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((x) => x.url.startsWith(self.registration.scope) && !x.url.includes('widget.html'));
    if (w) { w.postMessage({ go: hash }); return w.focus(); }
    return self.clients.openWindow(self.registration.scope + hash);
  })());
});
