self.addEventListener('activate', event => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
    if (event.request.mode !== 'navigate') return;
    event.respondWith(fetch(event.request).catch(() => new Response(
        '<!doctype html><html lang="es-HN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Beltrand Gym</title><h1>Beltrand Gym</h1><p>El servidor no está disponible. Revisa tu conexión y vuelve a cargar.</p><a href="/">Volver a intentar</a></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    )));
});

self.addEventListener('push', event => {
    const notice = event.data?.json();
    if (!notice) return;
    event.waitUntil(self.registration.showNotification(notice.title, {
        body: notice.body, tag: notice.tag, icon: '/src/assets/app-192.png'
    }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil(self.clients.openWindow('/mi-expediente'));
});
