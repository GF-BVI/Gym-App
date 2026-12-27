/* Receives a picture or GPX file that another app shares with Gym App, and opens the app to read it. Nothing is uploaded. */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return;
  event.respondWith((async () => {
    try {
      const files = (await event.request.formData()).getAll('shot').filter((f) => f instanceof File).slice(0, 5);
      const cache = await caches.open('shared-file');
      for (const old of await cache.keys()) await cache.delete(old);
      await Promise.all(files.map((f, i) => cache.put(`./shared-${i}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream' } }))));
    } catch { /* the app then asks for the file */ }
    return Response.redirect('./#shot', 303);
  })());
});
