import http from 'node:http';
import { once } from 'node:events';
import { afterEach, describe, expect, it } from 'vitest';
import remoteLibrary from '../packages/providers/remoteLibrary.cjs';
import yazl from 'yazl';

const { createRemoteLibrary } = remoteLibrary;
const servers = [];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/aMJJGwAAAABJRU5ErkJggg==', 'base64');

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  })));
});

async function fixture(routes) {
  const requests = [];
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://fixture.local');
    requests.push({ method: request.method, url, headers: request.headers });
    const route = routes[url.pathname];
    if (route) route(request, response, url);
    else response.writeHead(404).end();
  });
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: `http://127.0.0.1:${server.address().port}`, requests };
}

function send(response, status, contentType, body) {
  response.writeHead(status, { 'Content-Type': contentType }).end(body);
}

function atom(response, elements) {
  send(response, 200, 'application/atom+xml;profile=opds-catalog', `<feed xmlns="http://www.w3.org/2005/Atom">${elements}</feed>`);
}

function entry(title, links) {
  return `<entry><id>urn:catalogue:${title}</id><title>${title}</title>${links}</entry>`;
}

async function comicArchive() {
  const zip = new yazl.ZipFile();
  zip.addBuffer(png, '1.png');
  zip.end();
  const chunks = [];
  for await (const chunk of zip.outputStream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

describe('connecteurs de bibliothèques distantes', () => {
  it('navigates the documented Komga OPDS 1.2 mount, follows its cursor and OpenSearch, and reads an offered acquisition', async () => {
    const comic = await comicArchive();
    const base = '/sawa/opds/v1.2';
    const acquisition = `<link href="/sawa/api/v1/books/1/file" type="application/vnd.comicbook+zip" rel="http://opds-spec.org/acquisition"/>`;
    const catalog = await fixture({
      [`${base}/catalog`]: (_request, response) => atom(response, [
        `<link href="${base}/search.xml" type="application/opensearchdescription+xml" rel="search"/>`,
        entry('Bibliothèque', `<link href="${base}/series" type="application/atom+xml;profile=opds-catalog" rel="subsection"/>`)
      ].join('')),
      [`${base}/series`]: (_request, response, url) => atom(response, url.searchParams.has('page')
        ? entry('Lune', acquisition.replace('/books/1/', '/books/2/'))
        : `<link href="?page=2" rel="next"/>${entry('Étoile &amp; amie', acquisition)}`),
      [`${base}/search.xml`]: (_request, response) => send(response, 200, 'application/opensearchdescription+xml',
        `<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/"><Url type="application/atom+xml;profile=opds-catalog" template="${base}/search?q={searchTerms}&amp;scope=series"/></OpenSearchDescription>`),
      [`${base}/search`]: (_request, response) => atom(response, entry('Résultat', acquisition)),
      '/sawa/api/v1/books/1/file': (_request, response) => send(response, 200, 'application/vnd.comicbook+zip', comic)
    });
    const connector = createRemoteLibrary({ kind: 'komga', url: `${catalog.origin}${base}/catalog`, credentials: {
      username: 'lecteur', password: 'contrat-fixture'
    } }, { allowInsecureLocal: true });
    const first = await connector.list();
    expect(first.items).toMatchObject([{ title: 'Bibliothèque', kind: 'collection', canRead: false }]);
    const listing = await connector.list({ collectionId: first.items[0].id });
    expect(listing.items).toMatchObject([{ title: 'Étoile & amie', canRead: true, canDownload: true, format: 'cbz' }]);
    expect((await connector.list({ cursor: listing.nextCursor })).items[0].title).toBe('Lune');
    const borrowed = await connector.read(listing.items[0].id);
    expect(borrowed).toMatchObject({ bytes: comic, filename: 'Étoile & amie.cbz' });
    const results = await connector.search('Étoile & amie');
    expect(results).toMatchObject({ items: [{ title: 'Résultat' }], searchScope: 'server' });
    const query = catalog.requests.find(request => request.url.pathname.endsWith('/search')).url.searchParams;
    expect(query.get('q')).toBe('Étoile & amie');
    expect(query.get('scope')).toBe('series');
    expect(catalog.requests.every(request => request.headers.authorization === `Basic ${Buffer.from('lecteur:contrat-fixture').toString('base64')}`)).toBe(true);
    await expect(connector.read(`${catalog.origin}/sawa/api/v1/books/1/file`)).rejects.toMatchObject({ code: 'selection' });
  });

  it('uses the personal Kavita OPDS URL without leaking the key and treats PSE-only editions as page-readable', async () => {
    const route = '/api/opds/auth-fixture-key';
    const catalog = await fixture({
      [route]: (_request, response) => atom(response, entry('Lecture en ligne',
        `<link href="${route}/page/{pageNumber}" type="image/png" rel="http://vaemendis.net/opds-pse/stream" xmlns:pse="http://vaemendis.net/opds-pse/ns" pse:count="2"/>`)),
      [`${route}/page/0`]: (_request, response) => send(response, 200, 'image/png', png),
      [`${route}/page/1`]: (_request, response) => send(response, 200, 'image/png', png)
    });
    const connector = createRemoteLibrary({ kind: 'kavita', url: catalog.origin + route }, { allowInsecureLocal: true });
    const { items } = await connector.list();
    expect(items).toMatchObject([{ title: 'Lecture en ligne', pageCount: 2, canRead: true, canDownload: false }]);
    expect(JSON.stringify(items)).not.toContain('auth-fixture-key');
    const { id } = items[0];
    expect(await connector.readPage(id, 1)).toMatchObject({ bytes: png, contentType: 'image/png' });
    await expect(connector.readPage(id, 2)).rejects.toMatchObject({ code: 'page' });
    await expect(connector.acquire(id)).rejects.toMatchObject({ code: 'acquisition' });
    expect(catalog.requests.map(request => request.url.pathname)).toEqual([route, `${route}/page/1`]);
  });

  it('accepts OPDS 2 groups and expands only the search term in a URI template', async () => {
    const links = [{ rel: 'search', href: '/search{?query,author}', type: 'application/opds+json', templated: true }];
    const book = { metadata: { title: 'Œuvre OPDS 2' }, links: [{ rel: ['download'], href: '/file.cbz', type: 'application/vnd.comicbook+zip' }] };
    const catalog = await fixture({
      '/catalog': (_request, response) => send(response, 200, 'application/opds+json', JSON.stringify({ links, groups: [{ publications: [book] }] })),
      '/search': (_request, response) => send(response, 200, 'application/opds+json', JSON.stringify({ publications: [book] }))
    });
    const connector = createRemoteLibrary({ kind: 'opds', url: `${catalog.origin}/catalog` }, { allowInsecureLocal: true });
    expect((await connector.search('Œuvre OPDS 2')).items).toMatchObject([{ title: 'Œuvre OPDS 2', canDownload: true }]);
    expect([...catalog.requests.at(-1).url.searchParams]).toEqual([['query', 'Œuvre OPDS 2']]);
  });

  it('confines WebDAV to Depth 1 under its configured root and keeps observed cache on a temporary outage', async () => {
    const comic = await comicArchive();
    let status = 207;
    let stalled = false;
    const row = (href, props, result = '200 OK') => `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 ${result}</d:status></d:propstat></d:response>`;
    const dav = (elements) => `<d:multistatus xmlns:d="DAV:">${elements.join('')}</d:multistatus>`;
    const directory = '<d:resourcetype><d:collection/></d:resourcetype>';
    const catalog = await fixture({
      '/dav/': (_request, response) => {
        if (stalled) return;
        send(response, status, 'application/xml', dav([
          row('/dav/', directory), row('/dav/S%C3%A9rie/', directory), row('/dav/S%C3%A9rie/fichier.cbz', '<d:resourcetype/>'),
          row('/autre/secret.cbz', '<d:resourcetype/>'), row('/dav/interdit.cbz', '<d:resourcetype/>', '403 Forbidden')
        ]));
      },
      '/dav/S%C3%A9rie/': (_request, response) => send(response, status, 'application/xml', dav([
        row('/dav/S%C3%A9rie/', directory), row('/dav/S%C3%A9rie/Chapitre%201.cbz', '<d:resourcetype/>')
      ])),
      '/dav/S%C3%A9rie/Chapitre%201.cbz': (_request, response) => status === 207
        ? send(response, 200, 'application/zip', comic) : response.writeHead(status).end()
    });
    const connector = createRemoteLibrary({ kind: 'webdav', url: `${catalog.origin}/dav`, credentials: { bearer: 'test-fixture' } }, {
      allowInsecureLocal: true, timeoutMs: 500
    });
    const root = await connector.list();
    expect(root.items).toMatchObject([{ kind: 'collection', title: 'Série' }]);
    expect(catalog.requests[0]).toMatchObject({ method: 'PROPFIND', headers: { depth: '1', authorization: 'Bearer test-fixture' } });
    const folder = await connector.list({ collectionId: root.items[0].id });
    expect(folder.items).toMatchObject([{ title: 'Chapitre 1.cbz', format: 'cbz' }]);
    const { id } = folder.items[0];
    expect(await connector.acquire(id)).toMatchObject({ bytes: comic, filename: 'Chapitre 1.cbz' });
    expect((await connector.search('chapitre')).searchScope).toBe('loaded');
    stalled = true;
    expect(await connector.list()).toMatchObject({ stale: true, items: root.items });
    stalled = false;
    expect(await connector.list()).toMatchObject({ stale: false, items: root.items });
    status = 503;
    expect(await connector.list()).toMatchObject({ stale: true, items: root.items });
    expect(await connector.read(id)).toMatchObject({ stale: true, bytes: comic });
    status = 401;
    await expect(connector.read(id)).rejects.toMatchObject({ code: 'http', status: 401 });
    await expect(connector.list()).rejects.toMatchObject({ code: 'http', status: 401 });
    status = 503;
    await expect(connector.list()).rejects.toMatchObject({ code: 'http', status: 503 });
    await expect(connector.read(id)).rejects.toMatchObject({ code: 'selection' });
  });

  it('does not forward credentials to a different origin and treats out-of-scope links as unavailable', async () => {
    const differentOrigin = await fixture({});
    const catalog = await fixture({
      '/mount/opds/catalog': (_request, response) => atom(response, [
        entry('Lien extérieur', `<link href="${differentOrigin.origin}/other" type="application/atom+xml" rel="subsection"/>`),
        entry('Hors bibliothèque', '<link href="/other" type="application/atom+xml" rel="subsection"/>'),
        entry('Navigation', '<link href="/mount/opds/redirect" type="application/atom+xml" rel="subsection"/>')
      ].join('')),
      '/mount/opds/redirect': (_request, response) => response.writeHead(302, { Location: `${differentOrigin.origin}/other` }).end()
    });
    const connector = createRemoteLibrary({ kind: 'opds', url: `${catalog.origin}/mount/opds/catalog`, credentials: { username: 'compte', password: 'fixture' } }, { allowInsecureLocal: true });
    const first = await connector.list();
    expect(first.items.map(item => item.title)).toEqual(['Navigation']);
    await expect(connector.list({ collectionId: first.items[0].id })).rejects.toMatchObject({ code: 'address' });
    expect(differentOrigin.requests).toEqual([]);
  });

  it('bounds documents, rejects document types, and refuses non-archives advertised as a download', async () => {
    const injected = (body, properties = {}) => createRemoteLibrary({ kind: 'opds', url: 'https://bibliotheque.example/catalog' }, {
      fetchImpl: async () => new Response(body, { headers: { 'Content-Type': 'application/atom+xml', ...properties } })
    });
    await expect(injected('<!DOCTYPE feed><feed/>').list()).rejects.toMatchObject({ code: 'document' });
    await expect(injected('<feed/>', { 'Content-Length': '2097153' }).list()).rejects.toMatchObject({ code: 'limit' });
    const catalog = await fixture({
      '/catalog': (_request, response) => atom(response, entry('Archive', '<link href="/file.cbz" type="application/zip" rel="http://opds-spec.org/acquisition"/>')),
      '/file.cbz': (_request, response) => send(response, 200, 'text/html', '<html>Page de connexion</html>')
    });
    const connector = createRemoteLibrary({ kind: 'opds', url: `${catalog.origin}/catalog` }, { allowInsecureLocal: true });
    const { items } = await connector.list();
    await expect(connector.acquire(items[0].id)).rejects.toMatchObject({ code: 'media' });
  });
});
