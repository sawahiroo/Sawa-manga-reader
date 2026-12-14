const fs = require('node:fs/promises');
const path = require('node:path').posix;
const { XMLParser, XMLValidator } = require('fast-xml-parser');
const { readZipDirectory, readBoundedZipEntrySync } = require('./archive.cjs');

const XML_BYTES = 512 * 1024;
const IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_PIXELS = 16 * 1024 * 1024;
const documents = new Set(['application/xhtml+xml', 'image/svg+xml']);
const rasterTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif']);
const parserOptions = { ignoreAttributes: false, removeNSPrefix: true, processEntities: false, parseTagValue: false };
const packageParser = new XMLParser(parserOptions);
const pageParser = new XMLParser({ ...parserOptions, preserveOrder: true });

function failure(code) {
  return Object.assign(new Error(code), { code });
}

function list(value) {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

function xml(archive, name, parser) {
  const data = archive.read(name, XML_BYTES).toString('utf8').replace(/<!DOCTYPE html\s*>/i, '');
  if (/<!DOCTYPE|<!ENTITY/i.test(data) || XMLValidator.validate(data) !== true) throw failure('ARCHIVE_CORRUPT');
  return parser.parse(data);
}

function archivePath(base, href) {
  if (typeof href !== 'string' || /[?#]/.test(href)) return null;
  let decoded;
  try { decoded = decodeURIComponent(href); } catch { return null; }
  if (!decoded || /[:\\\x00-\x1f?#]/.test(decoded) || decoded.startsWith('/')) return null;
  const resolved = path.normalize(path.join(path.dirname(base || '_'), decoded));
  return resolved === '..' || resolved.startsWith('../') ? null : resolved;
}

function openBook(file) {
  const index = new Map();
  for (const entry of readZipDirectory(file)) {
    if (entry.fileName.endsWith('/')) continue;
    if (index.has(entry.fileName)) throw failure('ARCHIVE_CORRUPT');
    index.set(entry.fileName, entry);
  }
  if (index.has('META-INF/encryption.xml')) throw failure('ARCHIVE_UNSUPPORTED');
  const archive = {
    read(name, maxBytes) {
      const entry = index.get(name);
      if (!entry) throw failure('ARCHIVE_CORRUPT');
      return readBoundedZipEntrySync(file, entry, maxBytes);
    }
  };
  if (archive.read('mimetype', 64).toString() !== 'application/epub+zip') throw failure('ARCHIVE_CORRUPT');
  const container = xml(archive, 'META-INF/container.xml', packageParser);
  const root = list(container.container?.rootfiles?.rootfile)[0];
  const opf = archivePath('', root?.['@_full-path']);
  if (!opf) throw failure('ARCHIVE_CORRUPT');
  const book = xml(archive, opf, packageParser).package;
  if (!book) throw failure('ARCHIVE_CORRUPT');
  const manifest = new Map();
  const assets = new Map();
  for (const item of list(book.manifest?.item)) {
    const name = archivePath(opf, item['@_href']);
    const id = item['@_id'];
    const type = item['@_media-type'];
    if (!name || !id || !index.has(name)) continue;
    if (manifest.has(id) || assets.has(name)) throw failure('ARCHIVE_CORRUPT');
    const entry = { ...index.get(name), type };
    manifest.set(id, entry);
    assets.set(name, entry);
  }
  const layout = list(book.metadata?.meta).find(meta => meta?.['@_property'] === 'rendition:layout');
  const fixed = layout?.['#text'] === 'pre-paginated';
  const entries = [];
  for (const reference of list(book.spine?.itemref)) {
    if (reference['@_linear'] === 'no') continue;
    const properties = String(reference['@_properties'] || '').split(/\s+/);
    if (properties.includes('rendition:layout-reflowable')
        || (!fixed && !properties.includes('rendition:layout-pre-paginated'))) throw failure('ARCHIVE_EPUB_REFLOWABLE');
    const entry = manifest.get(reference['@_idref']);
    if (!entry) throw failure('ARCHIVE_CORRUPT');
    if (properties.includes('scripted') || !documents.has(entry.type)) throw failure('ARCHIVE_UNSUPPORTED');
    entries.push(entry);
  }
  if (!entries.length) throw failure('ARCHIVE_EMPTY');
  return { ...archive, assets, entries };
}

function children(node, name) {
  return Object.entries(node).find(([key]) => key === name)?.[1] || [];
}

function find(nodes, name) {
  return nodes.find(node => Object.hasOwn(node, name));
}

function attrs(node) {
  return Object.fromEntries(Object.entries(node?.[':@'] || {}).map(([name, value]) => [name.slice(2), value]));
}

function number(value, fallback) {
  const parsed = /^-?\d+(?:\.\d+)?(?:px)?$/.test(String(value ?? '')) ? Number.parseFloat(value) : NaN;
  return Number.isFinite(parsed) && Math.abs(parsed) <= 32768 ? parsed : fallback;
}

function escapeXml(raw) {
  const text = String(raw).replace(/&(amp|lt|gt|quot|apos);/g, (_match, name) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[name]);
  return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

function colour(value, fallback) {
  const color = String(value || '').trim();
  return /^(?:#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(color) ? color : fallback;
}

function declarations(text) {
  const style = {};
  for (const declaration of String(text || '').split(';')) {
    const [key, value] = declaration.split(':').map(part => part.trim());
    if (['left', 'top', 'width', 'height', 'display', 'background', 'background-color',
      'color', 'font-size', 'fill', 'stroke', 'stroke-width'].includes(key) && value) style[key] = value;
  }
  return style;
}

function localStyles(archive, name, nodes) {
  let css = '';
  for (const node of nodes) {
    if (node.style) css += node.style.map(child => child['#text'] || '').join('') + '\n';
    const { rel, href } = attrs(node);
    const resource = node.link && rel === 'stylesheet' ? archivePath(name, href) : null;
    if (resource && archive.assets.get(resource)?.type === 'text/css') css += archive.read(resource, XML_BYTES).toString() + '\n';
    if (Buffer.byteLength(css) > XML_BYTES) throw failure('ARCHIVE_LIMIT');
  }
  const rules = [];
  const plainCss = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector, content] of plainCss.matchAll(/([.#]?[\w-]+)\s*\{([^{}]*)\}/g)) {
    if (rules.length >= 512) throw failure('ARCHIVE_LIMIT');
    rules.push([selector, declarations(content)]);
  }
  return rules;
}

function styleOf(tag, properties, rules) {
  const selectors = new Set([tag, '#' + properties.id, ...String(properties.class || '').split(/\s+/).map(key => '.' + key)]);
  return Object.assign({}, ...rules.filter(([selector]) => selectors.has(selector)).map(([, style]) => style),
    declarations(properties.style));
}

function geometry(root, isSvg) {
  if (isSvg) {
    const [x, y, width, height] = String(attrs(root).viewBox || '').trim().split(/[ ,]+/).map(Number);
    return { x, y, width, height };
  }
  const head = find(children(root, 'html'), 'head');
  const meta = children(head || {}, 'head').find(node => node.meta && attrs(node).name === 'viewport');
  const values = {};
  for (const part of String(attrs(meta).content || '').split(',')) {
    const [name, value] = part.split('=').map(segment => segment.trim());
    values[name] = number(value, NaN);
  }
  return { x: 0, y: 0, width: values.width, height: values.height };
}

async function materializeEpubPage(file, name, scratch, signal) {
  const book = openBook(file);
  const page = book.entries.find(entry => entry.fileName === name);
  if (!page) throw failure('ARCHIVE_ENTRY_NOT_FOUND');
  const document = xml(book, name, pageParser);
  const isSvg = page.type === 'image/svg+xml';
  const tag = isSvg ? 'svg' : 'html';
  const root = find(document, tag);
  if (!root) throw failure('ARCHIVE_CORRUPT');
  const frame = geometry(root, isSvg);
  const { x, y, width, height } = frame;
  if (![x, y, width, height].every(Number.isFinite) || width < 1 || height < 1) throw failure('ARCHIVE_UNSUPPORTED');
  if (width > 8192 || height > 8192 || Math.ceil(width) * Math.ceil(height) > MAX_PIXELS) throw failure('ARCHIVE_LIMIT');
  const head = find(children(root, 'html'), 'head');
  const rules = localStyles(book, name, children(head || {}, 'head'));
  const layers = [];
  let assetBytes = 0;
  let assetPixels = 0;
  let encodedBytes = 0;
  let assetCount = 0;
  let visited = 0;
  const sharp = require('sharp');

  async function render(node, left, top, inheritedColor, depth) {
    signal.throwIfAborted();
    if (++visited > 1024 || depth > 24) throw failure('ARCHIVE_LIMIT');
    const kind = Object.keys(node)[0];
    if (!['body', 'div', 'main', 'section', 'span', 'p', 'svg', 'g', 'rect', 'text', 'img', 'image', '#text'].includes(kind)) return;
    const properties = attrs(node);
    const style = styleOf(kind, properties, rules);
    if (style.display === 'none') return;
    const posX = left + number(style.left ?? properties.x, 0);
    const posY = top + number(style.top ?? properties.y, 0);
    const layerWidth = number(style.width ?? properties.width, width);
    const layerHeight = number(style.height ?? properties.height, height);
    const ink = colour(style.color ?? style.fill ?? properties.fill, inheritedColor);
    const background = colour(style['background-color'] ?? style.background, '');
    if (kind === 'rect' || background) {
      layers.push(`<rect x="${posX}" y="${posY}" width="${layerWidth}" height="${layerHeight}" fill="${kind === 'rect' ? ink : background}"/>`);
    }
    if (kind === 'img' || kind === 'image') {
      const resource = archivePath(name, properties.src || properties.href);
      const type = book.assets.get(resource)?.type;
      if (!rasterTypes.has(type)) return;
      if (++assetCount > 64) throw failure('ARCHIVE_LIMIT');
      const bytes = book.read(resource, IMAGE_BYTES - assetBytes);
      assetBytes += bytes.length;
      const meta = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
      const expected = type === 'image/avif' ? 'heif' : type.slice(6);
      if (meta.format !== expected) throw failure('ARCHIVE_CORRUPT');
      assetPixels += meta.width * meta.height * (meta.pages || 1);
      if (!Number.isFinite(assetPixels) || assetPixels > 2 * MAX_PIXELS) throw failure('ARCHIVE_LIMIT');
      const png = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).png({ compressionLevel: 3 }).toBuffer();
      encodedBytes += png.length;
      if (encodedBytes > 24 * 1024 * 1024) throw failure('ARCHIVE_LIMIT');
      layers.push(`<image x="${posX}" y="${posY}" width="${layerWidth}" height="${layerHeight}" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`);
      return;
    }
    const text = kind === '#text' ? String(node[kind]).trim()
      : children(node, kind).filter(child => child['#text']).map(child => child['#text']).join(' ').trim();
    if (text) {
      const size = Math.max(1, Math.min(256, number(style['font-size'] ?? properties['font-size'], 16)));
      layers.push(`<text x="${posX}" y="${posY + (kind === 'text' ? 0 : size)}" fill="${ink}" font-family="sans-serif" font-size="${size}">${escapeXml(text)}</text>`);
    }
    for (const child of children(node, kind)) {
      if (!child['#text']) await render(child, posX, posY, ink, depth + 1);
    }
  }

  const scene = isSvg ? root : find(children(root, 'html'), 'body');
  if (!scene) throw failure('ARCHIVE_CORRUPT');
  await render(scene, 0, 0, 'black', 0);
  if (!layers.length) throw failure('ARCHIVE_EMPTY');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}">${layers.join('')}</svg>`;
  const image = await sharp(Buffer.from(svg), { limitInputPixels: MAX_PIXELS }).flatten({ background: 'white' }).png().toBuffer();
  signal.throwIfAborted();
  await fs.writeFile(scratch, image, { flag: 'wx', mode: 0o600 });
}

module.exports = { catalogEpub: file => openBook(file).entries, materializeEpubPage };
