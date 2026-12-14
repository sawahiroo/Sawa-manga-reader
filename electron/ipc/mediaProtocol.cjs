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
    let archiveRequest;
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
        archiveRequest = { argument, archive };
        const isThumbnail = url.searchParams.get('thumbnail') === '1';
        const options = { priority: isThumbnail ? 'background' : 'read', signal: request.signal };
        const cachedPath = isThumbnail ? await cacheArchive(archive, entry, options) : null;
        options.signal?.throwIfAborted();
        const preview = cachedPath ? await thumbnail(cachedPath, url) : null;
        const response = preview || await openArchive(archive, entry, { ...options, cachedPath });
        if (policy.resolve(argument, 'archive') === archive) return protectMediaResponse(response);
        await response.body?.cancel();
        return new Response(null, { status: 404 });
      }
      return new Response(null, { status: 404 });
    } catch (error) {
      if (!archiveRequest || policy.resolve(archiveRequest.argument, 'archive') !== archiveRequest.archive) {
        return new Response(null, { status: 404 });
      }
      let status = 404;
      if (error?.code === 'ARCHIVE_LIMIT') status = 413;
      else if (error?.code === 'ARCHIVE_UNSUPPORTED') status = 415;
      else if (['ARCHIVE_BUSY', 'ARCHIVE_TIMEOUT', 'NATIVE_UNAVAILABLE'].includes(error?.code)) status = 503;
      return new Response(null, { status });
    }
  });
}

module.exports = { registerMediaProtocol };
