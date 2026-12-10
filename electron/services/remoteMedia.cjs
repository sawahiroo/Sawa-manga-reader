const { createHash } = require('node:crypto');

const MAX_ASSETS = 4096;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const registered = new Map();

function registerRemoteImage(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    const id = createHash('sha256').update(url.href).digest('hex');
    registered.delete(id);
    registered.set(id, url);
    if (registered.size > MAX_ASSETS) registered.delete(registered.keys().next().value);
    return `manga://remote/${id}`;
  } catch {
    return '';
  }
}

async function openRemoteImage(id, fetchImage, userAgent) {
  const url = registered.get(id);
  if (!url) return new Response(null, { status: 404 });
  const options = {
    credentials: 'omit',
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
    headers: {
      Accept: 'image/*',
      'User-Agent': userAgent,
      Referer: `${url.origin}/`
    }
  };
  let target = url;
  for (let count = 0; count <= 3; count += 1) {
    const response = await fetchImage(target.href, options);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) break;
      const redirect = new URL(location, target);
      if (redirect.origin !== url.origin || redirect.username || redirect.password) break;
      target = redirect;
      continue;
    }

    const type = response.headers.get('content-type') || '';
    if (!response.ok || !response.body || !type.toLowerCase().startsWith('image/')
        || Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES) {
      await response.body?.cancel();
      break;
    }

    let bytes = 0;
    const body = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_IMAGE_BYTES) controller.error(new Error('Image distante trop volumineuse.'));
        else controller.enqueue(chunk);
      }
    }));
    return new Response(body, {
      headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
    });
  }
  return new Response(null, { status: 502 });
}

module.exports = { registerRemoteImage, openRemoteImage };
