const TEMPLATE_TOKENS = ['serie', 'nom', 'numero', 'tome', 'langue', 'partie', 'titre'];
const INVALID_NAME = /[<>:"/\\|?*\p{Cc}]/u;
const RESERVED_NAME = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?:\.|$)/i;

function portableNameKey(name) {
  return name.normalize('NFC').replace(/[ .]+$/u, '').toUpperCase().normalize('NFC');
}

function parseNamingTemplate(template) {
  if (typeof template !== 'string' || !template.trim() || template.length > 240) return { error: 'INVALID_TEMPLATE' };
  const keys = [...template.matchAll(/\{([a-z]+)\}/g)].map((match) => match[1]);
  const literals = template.replace(/\{[a-z]+\}/g, '');
  if (/[{}]/.test(literals) || INVALID_NAME.test(literals) || keys.some((key) => !TEMPLATE_TOKENS.includes(key))) {
    return { error: 'INVALID_TEMPLATE' };
  }
  return { template, keys };
}

function renderNamingTemplate(parsed, values, extension = '') {
  const missing = parsed.keys.find((key) => !String(values[key] ?? '').trim());
  if (missing) return { error: 'MISSING_VALUE', detail: missing };
  const stem = parsed.template.replace(/\{([a-z]+)\}/g, (_, key) => String(values[key]).trim()).normalize('NFC');
  const name = `${stem}${extension}`;
  if (!stem.trim() || stem.startsWith(' ') || /[ .]$/.test(stem) || INVALID_NAME.test(name) || RESERVED_NAME.test(name)
    || ['.SAWA-CORBEILLE', '.SAWA-ORGANISATEUR'].includes(portableNameKey(name))) return { error: 'INVALID_NAME' };
  if (name.length > 255 || Buffer.byteLength(name, 'utf8') > 255) return { error: 'NAME_TOO_LONG' };
  return { name };
}

module.exports = { portableNameKey, parseNamingTemplate, renderNamingTemplate };
