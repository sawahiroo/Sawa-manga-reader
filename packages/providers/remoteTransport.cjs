const { isIP } = require('node:net');

const MAX_REDIRECTS = 3;
const REDIRECT_STATUS = new Set([301, 302, 307, 308]);

class RemoteLibraryError extends Error {
  constructor(code, message, { transient = false, status } = {}) {
    super(message);
    this.name = 'RemoteLibraryError';
    this.code = code;
    this.transient = transient;
    if (status !== undefined) this.status = status;
  }
}

function badAddress() {
  return new RemoteLibraryError('address', 'Adresse de bibliothèque distante invalide ou hors du serveur configuré.');
}

function parseHttpUrl(value, base) {
  if (typeof value !== 'string' || value.length > 4096 || /[\u0000-\u0020\u007f\\]/u.test(value)) throw badAddress();
  let url;
  try { url = new URL(value, base); } catch { throw badAddress(); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw badAddress();
  url.hash = '';
  return url;
}

function isLocalHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (isIP(host) === 6) return host === '::1' || /^(fc|fd|fe[89ab])/i.test(host);
  if (isIP(host) !== 4) return false;
  const [first, second] = host.split('.').map(Number);
  return [10, 127].includes(first) || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31);
}

function cleanPath(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { throw badAddress(); }
  if (/[\u0000-\u001f\u007f\\]|%(?:2f|5c|2e|25)/iu.test(decoded)
    || /(?:^|\/)\.{1,2}(?:\/|$)/u.test(decoded)
    || /%(?:2f|5c)/iu.test(pathname)) throw badAddress();
  return decoded;
}

function authenticationHeaders(credentials = {}) {
  if (credentials == null) return {};
  const { username, password, bearer, apiKey } = credentials;
  const hasBasic = Boolean(username || password);
  if ([hasBasic, Boolean(bearer), Boolean(apiKey)].filter(Boolean).length > 1) {
    throw new RemoteLibraryError('auth', 'Choisis un seul mode d’authentification pour ce serveur.');
  }
  for (const value of [username, password, bearer, apiKey]) {
    if (value !== undefined && (typeof value !== 'string' || value.length > 4096 || /[\u0000-\u001f\u007f]/u.test(value))) {
      throw new RemoteLibraryError('auth', 'Les paramètres d’authentification sont invalides.');
    }
  }
  if (hasBasic) {
    if (!username || username.includes(':')) throw new RemoteLibraryError('auth', 'Le nom d’utilisateur est invalide.');
    return { Authorization: `Basic ${Buffer.from(`${username}:${password || ''}`, 'utf8').toString('base64')}` };
  }
  if (bearer) return { Authorization: `Bearer ${bearer}` };
  if (apiKey) return { 'X-API-Key': apiKey };
  return {};
}

async function copySafeBody(response, limit) {
  const declared = Number(response.headers.get('content-length'));
  if (declared > limit) {
    await response.body?.cancel().catch(() => {});
    throw new RemoteLibraryError('limit', 'La réponse dépasse la taille admise par Sawa.');
  }
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel().catch(() => {});
        throw new RemoteLibraryError('limit', 'La réponse dépasse la taille admise par Sawa.');
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } finally { reader.releaseLock(); }
}

function createRemoteTransport({ url, credentials, webdav, fetchImpl, allowInsecureLocal, timeoutMs }) {
  const endpoint = parseHttpUrl(url);
  if (endpoint.protocol === 'http:' && (!allowInsecureLocal || !isLocalHost(endpoint.hostname))) {
    throw new RemoteLibraryError('address', 'Utilise HTTPS ou autorise explicitement le HTTP de ton réseau local.');
  }

  if (webdav && !endpoint.pathname.endsWith('/')) endpoint.pathname += '/';
  const endpointPath = cleanPath(endpoint.pathname);
  const opdsPrefix = endpointPath.match(/^(.*?)\/(?:api\/)?opds(?:\/|$)/iu)?.[1];
  const scope = webdav ? endpointPath : `${opdsPrefix ?? ''}/`;
  const auth = authenticationHeaders(credentials);

  function resolve(value, base = endpoint) {
    const next = parseHttpUrl(value, base);
    const nextPath = cleanPath(next.pathname);
    if (next.origin !== endpoint.origin || (nextPath !== scope.slice(0, -1) && !nextPath.startsWith(scope))) throw badAddress();
    return next;
  }

  function optionalUrl(value, base) {
    try { return value ? resolve(value, base) : null; } catch { return null; }
  }

  async function request(target, { method = 'GET', headers = {}, body, limit, signal }) {
    let current = resolve(target instanceof URL ? target.href : target);
    const deadline = AbortSignal.timeout(timeoutMs);
    const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    try {
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
        const response = await fetchImpl(current.href, { method, headers: { ...headers, ...auth }, body, redirect: 'manual', signal: requestSignal });
        if (REDIRECT_STATUS.has(response.status)) {
          await response.body?.cancel().catch(() => {});
          const location = response.headers.get('location');
          if (!location || redirects === MAX_REDIRECTS) throw badAddress();
          current = resolve(location, current);
          continue;
        }
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          const status = response.status;
          const message = status === 401 || status === 403 ? 'Accès refusé par le serveur.' : `Le serveur a répondu avec le code HTTP ${status}.`;
          throw new RemoteLibraryError('http', message, { status, transient: status === 408 || status === 429 || status >= 500 });
        }
        return { url: current, bytes: await copySafeBody(response, limit), headers: response.headers };
      }
    } catch (error) {
      if (error instanceof RemoteLibraryError) throw error;
      if (signal?.aborted) throw new RemoteLibraryError('canceled', 'La requête a été annulée.');
      throw new RemoteLibraryError('network', 'Impossible de joindre la bibliothèque distante.', { transient: true });
    }
  }

  return { endpoint, optionalUrl, request };
}

module.exports = { createRemoteTransport, RemoteLibraryError };
