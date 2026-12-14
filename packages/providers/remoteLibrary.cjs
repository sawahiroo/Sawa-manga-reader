const { createHash } = require('node:crypto');
const path = require('node:path').posix;
const { XMLParser, XMLValidator } = require('fast-xml-parser');
const { createRemoteTransport, RemoteLibraryError } = require('./remoteTransport.cjs');

const KINDS = new Set(['opds', 'kavita', 'komga', 'webdav']);
const XML = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, maxNestedTags: 40 });
const CATALOGUE_BYTES = 2 * 1024 * 1024;
const ARCHIVE_BYTES = 64 * 1024 * 1024;
const PAGE_BYTES = 12 * 1024 * 1024;
const CACHE_BYTES = 24 * 1024 * 1024;
const MAX_INDEX = 4000;
const MAX_ENTRIES = 2000;
const MAX_CACHED_LISTS = 24;
const ACQUIRE = new Set(['http://opds-spec.org/acquisition', 'http://opds-spec.org/acquisition/open-access', 'download']);
const OPDS_PSE = 'http://vaemendis.net/opds-pse/stream';
const CATALOGUE_TYPES = 'application/opds+json, application/atom+xml;profile=opds-catalog, application/atom+xml';
const PROPFIND = '<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:prop><D:displayname/><D:resourcetype/><D:getcontenttype/><D:getcontentlength/></D:prop></D:propfind>';
const ARCHIVES = new Map([
  ['cbz', ['application/vnd.comicbook+zip', 'application/x-cbz']],
  ['zip', ['application/zip']],
  ['cbr', ['application/vnd.comicbook-rar', 'application/x-cbr']],
  ['rar', ['application/vnd.rar', 'application/x-rar-compressed']],
  ['cb7', ['application/x-cb7']],
  ['7z', ['application/x-7z-compressed']],
  ['pdf', ['application/pdf']],
  ['epub', ['application/epub+zip']]
]);
const MIME_FORMAT = new Map([...ARCHIVES].flatMap(([format, types]) => types.map(type => [type, format])));

function valueList(value) { return Array.isArray(value) ? value : value == null ? [] : [value]; }
function mediaType(value) { return String(value || '').split(';', 1)[0].trim().toLowerCase(); }
function titleText(value, fallback = '') {
  return String(typeof value === 'string' ? value : value?.['#text'] || fallback)
    .replace(/[\u0000-\u001f\u007f]+/gu, ' ').trim().slice(0, 300) || fallback;
}
function compareText(value) { return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr'); }
function idFor(scope, value) { return createHash('sha256').update(`${scope}\0${value}`).digest('base64url'); }
function xmlDocument(text) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(text) || XMLValidator.validate(text) !== true) {
    throw new RemoteLibraryError('document', 'Le serveur a renvoyé un document XML invalide.');
  }
  try { return XML.parse(text); }
  catch { throw new RemoteLibraryError('document', 'Le serveur a renvoyé un document XML invalide.'); }
}
function archiveFormat(contentType, url) {
  const extension = path.extname(url.pathname).toLowerCase().slice(1);
  return ARCHIVES.has(extension) ? extension : MIME_FORMAT.get(mediaType(contentType)) || null;
}
function supportedFeed(contentType) {
  return ['application/opds+json', 'application/atom+xml'].includes(mediaType(contentType))
    && !/;\s*type\s*=\s*"?entry\b/iu.test(contentType);
}
function relations(link) { return valueList(link?.rel).flatMap(value => typeof value === 'string' ? value.split(/\s+/u) : []); }
function related(links, relation) { return links.find(link => relations(link).includes(relation)); }
function atomLinks(input) {
  return valueList(input).map(link => ({ href: link?.['@_href'], rel: link?.['@_rel'], type: link?.['@_type'], count: link?.['@_count'] }));
}

function acquisition(links, base, optionalUrl) {
  for (const link of links) {
    if (!relations(link).some(rel => ACQUIRE.has(rel))) continue;
    const url = optionalUrl(link.href, base);
    if (!url) continue;
    const format = archiveFormat(link.type, url);
    if (format && !link.properties?.indirectAcquisition) return { url, format };
  }
  return null;
}

function pageStream(links, base, optionalUrl) {
  const link = related(links, OPDS_PSE);
  const href = typeof link?.href === 'string' ? link.href.replace(/%7bpageNumber%7d/giu, '{pageNumber}') : '';
  const count = Number(link?.count);
  if (!href.includes('{pageNumber}') || !Number.isSafeInteger(count) || count < 1 || count > 10_000) return null;
  const pageUrl = (page) => optionalUrl(href.replaceAll('{pageNumber}', String(page)), base);
  return pageUrl(0) ? { pageUrl, count } : null;
}

function collection(title, link, base, optionalUrl) {
  const url = supportedFeed(link?.type) && optionalUrl(link.href, base);
  return url ? { title, kind: 'collection', url } : null;
}

function publication(title, links, base, optionalUrl) {
  const file = acquisition(links, base, optionalUrl);
  const stream = pageStream(links, base, optionalUrl);
  if (!file && !stream) return null;
  return { title, kind: 'publication', file, stream };
}

function parseOpds(text, base, optionalUrl, type) {
  if (text.trimStart().startsWith('{') || mediaType(type) === 'application/opds+json') {
    let feed;
    try { feed = JSON.parse(text); } catch { throw new RemoteLibraryError('document', 'Le catalogue OPDS 2 est invalide.'); }
    if (!feed || typeof feed !== 'object' || !(feed.metadata || feed.publications || feed.navigation || feed.groups)) {
      throw new RemoteLibraryError('document', 'La réponse ne contient pas de catalogue OPDS.');
    }
    const links = valueList(feed.links);
    const entries = [];
    for (const group of [feed, ...valueList(feed.groups).slice(0, MAX_ENTRIES)]) {
      for (const item of valueList(group?.navigation)) {
        entries.push(collection(titleText(item?.title, 'Catalogue'), item, base, optionalUrl));
      }
      for (const item of valueList(group?.publications)) {
        entries.push(publication(titleText(item?.metadata?.title, 'Publication'), valueList(item?.links), base, optionalUrl));
      }
    }
    return { entries, next: related(links, 'next'), search: related(links, 'search') };
  }

  const feed = xmlDocument(text).feed;
  if (feed === undefined) throw new RemoteLibraryError('document', 'La réponse ne contient pas de catalogue OPDS.');
  const links = atomLinks(feed.link);
  const entries = valueList(feed.entry).map((entry) => {
    const title = titleText(entry?.title, 'Publication');
    const links = atomLinks(entry?.link);
    return publication(title, links, base, optionalUrl)
      ?? links.map(link => collection(title, link, base, optionalUrl)).find(Boolean);
  });
  return { entries, next: related(links, 'next'), search: related(links, 'search') };
}

function parseWebDav(text, base, optionalUrl) {
  const listing = xmlDocument(text).multistatus;
  if (listing === undefined) throw new RemoteLibraryError('document', 'La réponse WebDAV ne contient pas de liste de fichiers.');
  const root = decodeURIComponent(base.pathname).replace(/\/+$/u, '') + '/';
  const entries = valueList(listing.response).flatMap((response) => {
    const url = optionalUrl(response?.href, base);
    if (!url || url.search) return [];
    const relative = decodeURIComponent(url.pathname).slice(root.length).replace(/\/+$/u, '');
    if (!decodeURIComponent(url.pathname).startsWith(root) || !relative || relative.includes('/')) return [];
    const properties = valueList(response.propstat).reduce((valid, entry) => (
      /^HTTP\/\S+ 2\d\d\b/iu.test(entry?.status || '') ? { ...valid, ...entry.prop } : valid
    ), {});
    if (!Object.keys(properties).length) return [];
    const title = titleText(properties.displayname, relative);
    if (properties.resourcetype && Object.hasOwn(properties.resourcetype, 'collection')) {
      if (!url.pathname.endsWith('/')) url.pathname += '/';
      return [{ title, kind: 'collection', url }];
    }
    const format = archiveFormat(properties.getcontenttype, url);
    return format ? [{ title, kind: 'publication', file: { url, format, length: Number(properties.getcontentlength) } }] : [];
  });
  return { entries };
}

function expandSearch(template, query) {
  if (typeof template !== 'string') return null;
  const address = template
    .replace(/\{\?([^{}]+)\}/gu, (_match, variableList) => variableList.split(',').includes('query') ? `?query=${encodeURIComponent(query)}` : '')
    .replace(/\{(?:searchTerms|query)\??\}/gu, encodeURIComponent(query))
    .replace(/\{[a-z][\w:]*\?\}/giu, '');
  return address.includes('{') || address === template ? null : address;
}

function archiveMagic(bytes, format) {
  if (format === 'pdf') return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  if (format === 'rar' || format === 'cbr') return bytes.subarray(0, 6).equals(Buffer.from('526172211a07', 'hex'));
  if (format === '7z' || format === 'cb7') return bytes.subarray(0, 6).equals(Buffer.from('377abcaf271c', 'hex'));
  return ['504b0304', '504b0506'].includes(bytes.subarray(0, 4).toString('hex'));
}

function pageMime(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (/^GIF8[79]a$/u.test(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if (/^ftypavi[fs]$/u.test(bytes.subarray(4, 12).toString('ascii'))) return 'image/avif';
  throw new RemoteLibraryError('media', 'La page distante ne contient pas une image compatible.');
}

function archiveName(title, format) {
  const name = title.replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').replace(/^\.+|[. ]+$/gu, '').slice(0, 100) || 'Publication';
  const stem = name.toLowerCase().endsWith(`.${format}`) ? name.slice(0, -(format.length + 1)) : name;
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(stem) ? `_${stem}` : stem;
  return `${safe}.${format}`;
}

function createRemoteLibrary(configuration, {
  fetchImpl = globalThis.fetch, allowInsecureLocal = false, timeoutMs = 12_000
} = {}) {
  const { kind, url, credentials } = configuration || {};
  if (!KINDS.has(kind)) throw new RemoteLibraryError('provider', 'Type de bibliothèque distante inconnu.');
  const webdav = kind === 'webdav';
  const { endpoint, optionalUrl, request } = createRemoteTransport({ url, credentials, webdav, fetchImpl, allowInsecureLocal, timeoutMs });
  const index = new Map();
  const lists = new Map();
  const media = new Map();
  let cachedBytes = 0;
  let sourceSearch = null;

  function invalidateAuthentication(error) {
    if (error.status !== 401) return;
    index.clear();
    lists.clear();
    media.clear();
    cachedBytes = 0;
    sourceSearch = null;
  }

  function remember(map, key, value, capacity) {
    map.delete(key);
    map.set(key, value);
    if (map.size > capacity) map.delete(map.keys().next().value);
    return value;
  }

  function entryKey(entry) {
    if (entry.url) return entry.url.href;
    if (entry.file) return entry.file.url.href;
    return entry.stream.pageUrl(0).href;
  }

  function register(entry) {
    const id = idFor(kind, entryKey(entry));
    remember(index, id, entry, MAX_INDEX);
    return {
      id, title: entry.title, kind: entry.kind, format: entry.file?.format ?? null,
      pageCount: entry.stream?.count ?? null,
      canRead: Boolean(entry.file || entry.stream), canDownload: Boolean(entry.file)
    };
  }

  function requireEntry(id) {
    const entry = index.get(id);
    if (!entry) throw new RemoteLibraryError('selection', 'Cet élément ne fait pas partie du catalogue chargé.');
    return entry;
  }

  async function loadList(target, signal) {
    try {
      const response = await request(target, webdav ? {
        method: 'PROPFIND', headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }, body: PROPFIND, limit: CATALOGUE_BYTES, signal
      } : { headers: { Accept: CATALOGUE_TYPES }, limit: CATALOGUE_BYTES, signal });
      const text = response.bytes.toString('utf8');
      const feed = webdav ? parseWebDav(text, response.url, optionalUrl)
        : parseOpds(text, response.url, optionalUrl, response.headers.get('content-type'));
      if (feed.entries.length > MAX_ENTRIES) throw new RemoteLibraryError('limit', 'Le serveur doit répartir ce catalogue sur plusieurs pages.');
      const next = optionalUrl(feed.next?.href, response.url);
      if (feed.search?.href && (target.href === endpoint.href || !sourceSearch)) sourceSearch = { link: feed.search, base: response.url };
      const data = { entries: feed.entries.filter(Boolean), next };
      remember(lists, target.href, data, MAX_CACHED_LISTS);
      return data;
    } catch (error) {
      invalidateAuthentication(error);
      if (error.status === 403) lists.delete(target.href);
      const cached = error.transient && lists.get(target.href);
      if (cached) return { ...cached, stale: true };
      throw error;
    }
  }

  function publishList(data) {
    const nextCursor = data.next && idFor('cursor', data.next.href);
    if (nextCursor) remember(index, nextCursor, { kind: 'cursor', url: data.next }, MAX_INDEX);
    return { items: [...new Map(data.entries.map(entry => {
      const item = register(entry);
      return [item.id, item];
    })).values()], nextCursor, stale: Boolean(data.stale) };
  }

  async function list({ collectionId, cursor, signal } = {}) {
    let target = endpoint;
    if (cursor || collectionId) {
      const entry = requireEntry(cursor || collectionId);
      if (entry.kind !== (cursor ? 'cursor' : 'collection')) throw new RemoteLibraryError('selection', 'Ce lien ne désigne pas une collection.');
      target = entry.url;
    }
    return publishList(await loadList(target, signal));
  }

  async function search(query, { signal } = {}) {
    const text = typeof query === 'string' ? query.trim() : '';
    if (!text || text.length > 200) throw new RemoteLibraryError('search', 'La recherche doit contenir de 1 à 200 caractères.');
    if (!lists.size) await loadList(endpoint, signal);
    if (sourceSearch) {
      let { link: { href, type }, base } = sourceSearch;
      if (mediaType(type) === 'application/opensearchdescription+xml') {
        const descriptionUrl = optionalUrl(href, base);
        if (descriptionUrl) {
          try {
            const description = await request(descriptionUrl, { headers: { Accept: type }, limit: CATALOGUE_BYTES, signal });
            const parsed = xmlDocument(description.bytes.toString('utf8'));
            href = valueList(parsed.OpenSearchDescription?.Url).find(link => supportedFeed(link?.['@_type']))?.['@_template'];
            base = description.url;
          } catch (error) {
            invalidateAuthentication(error);
            if (!error.transient) throw error;
            href = null;
          }
        }
      }
      const target = optionalUrl(expandSearch(href, text), base);
      if (target) {
        try { return { ...publishList(await loadList(target, signal)), searchScope: 'server' }; }
        catch (error) { if (!error.transient) throw error; }
      }
    }
    const needle = compareText(text);
    const entries = [...lists.values()].flatMap(data => data.entries).filter(entry => compareText(entry.title).includes(needle));
    return { ...publishList({ entries }), searchScope: 'loaded' };
  }

  async function loadMedia(key, loader) {
    try {
      const data = await loader();
      if (data.bytes.length <= CACHE_BYTES) {
        cachedBytes -= media.get(key)?.bytes.length || 0;
        media.delete(key);
        media.set(key, data);
        cachedBytes += data.bytes.length;
        while (cachedBytes > CACHE_BYTES || media.size > 96) {
          const first = media.keys().next().value;
          cachedBytes -= media.get(first).bytes.length;
          media.delete(first);
        }
      }
      return data;
    } catch (error) {
      invalidateAuthentication(error);
      if (error.status === 403 && media.has(key)) {
        cachedBytes -= media.get(key).bytes.length;
        media.delete(key);
      }
      const cached = error.transient && media.get(key);
      if (cached) return { ...cached, stale: true };
      throw error;
    }
  }

  async function acquire(id, { signal } = {}) {
    const entry = requireEntry(id);
    if (!entry.file) throw new RemoteLibraryError('acquisition', 'Le serveur ne propose pas de téléchargement pour cet élément.');
    const { url, format, length } = entry.file;
    if (length > ARCHIVE_BYTES) throw new RemoteLibraryError('limit', 'Cette publication dépasse la taille admise par Sawa.');
    return loadMedia(`archive:${id}`, async () => {
      const { bytes } = await request(url, { limit: ARCHIVE_BYTES, signal });
      if (!archiveMagic(bytes, format)) throw new RemoteLibraryError('media', 'Le serveur n’a pas fourni le document annoncé.');
      return { bytes, filename: archiveName(entry.title, format), contentType: ARCHIVES.get(format)[0] };
    });
  }

  async function readPage(id, page, { signal } = {}) {
    const entry = requireEntry(id);
    if (!entry.stream || !Number.isSafeInteger(page) || page < 0 || page >= entry.stream.count) {
      throw new RemoteLibraryError('page', 'Cette page n’est pas disponible sur le serveur.');
    }
    const target = entry.stream.pageUrl(page);
    if (!target) throw new RemoteLibraryError('page', 'Cette page est hors du serveur configuré.');
    return loadMedia(`page:${id}:${page}`, async () => {
      const { bytes } = await request(target, { headers: { Accept: 'image/*' }, limit: PAGE_BYTES, signal });
      return { bytes, contentType: pageMime(bytes) };
    });
  }

  return {
    capabilities: Object.freeze({ catalogue: true, search: true, read: true, download: true, pageStreaming: !webdav, offlineCache: true }),
    list, search, read: acquire, readPage, acquire
  };
}

module.exports = { createRemoteLibrary, RemoteLibraryError };
