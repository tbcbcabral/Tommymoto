// Service worker for reminder push notifications (web app only).
// Payload from supabase/functions/send-reminders: { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Tommymoto', {
      body: data.body || '',
      tag: data.tag,
      renotify: !!data.tag,
      icon: 'favicon.ico',
      data: { url: data.url || self.registration.scope },
    })
  );
});

// Tapping the notification focuses an open app tab, or opens one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => w.url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(url);
    })
  );
});
