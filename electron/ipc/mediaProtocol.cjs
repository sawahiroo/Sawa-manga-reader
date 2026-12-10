const { pathToFileURL } = require('node:url');
const { openRemoteImage } = require('../services/remoteMedia.cjs');

function protectMediaResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(response.body, { status: response.status, headers });
}

function registerMediaProtocol(protocol, { policy, fetchMedia, thumbnail, openArchive, cacheArchive, userAgent }) {
  protocol.handle('manga', async (request) => {
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    try {
      const url = new URL(request.url);
      const argument = decodeURIComponent(url.pathname.slice(1));
      if (url.hostname === 'remote') return await openRemoteImage(argument, fetchMedia, userAgent);
      if (url.hostname === 'local') {
        const filePath = policy.resolve(argument);
        if (!filePath) return new Response(null, { status: 404 });
        const preview = await thumbnail(filePath, url);
        const response = preview || await fetchMedia(pathToFileURL(filePath).href);
        if (policy.resolve(argument) === filePath) return protectMediaResponse(response);
        await response.body?.cancel();
        return new Response(null, { status: 404 });
      }

      if (url.hostname === 'cbz') {
        const archive = policy.resolve(argument, 'archive');
        const entry = url.searchParams.get('entry');
        if (!archive || !entry) return new Response(null, { status: 404 });
        const preview = url.searchParams.get('thumbnail') === '1'
          ? await thumbnail(await cacheArchive(archive, entry), url)
          : null;
        const response = preview || await openArchive(archive, entry);
        if (policy.resolve(argument, 'archive') === archive) return protectMediaResponse(response);
        await response.body?.cancel();
        return new Response(null, { status: 404 });
      }
      return new Response(null, { status: 404 });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}

module.exports = { registerMediaProtocol };
