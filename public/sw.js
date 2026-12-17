/* TalkSpace service worker: shows push notifications and opens the room on click. */
self.addEventListener('push', (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { title: 'TalkSpace', body: event.data && event.data.text() };
    }
    event.waitUntil(
        self.registration.showNotification(data.title || 'TalkSpace', {
            body: data.body || '',
            icon: '/logo192.png',
            badge: '/logo192.png',
            tag: data.roomId || undefined,
            data: { url: data.url || '/rooms' },
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = (event.notification.data && event.notification.data.url) || '/rooms';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
            for (const client of list) {
                if ('focus' in client && client.url.startsWith(self.location.origin)) {
                    client.navigate(url);
                    return client.focus();
                }
            }
            return self.clients.openWindow(url);
        })
    );
});
