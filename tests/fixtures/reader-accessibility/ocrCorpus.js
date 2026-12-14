import path from 'node:path';
import sharp from 'sharp';

const plain = ['Étoile du matin', 'Au bord du lac, Nina ouvre la fenêtre.', 'Un vélo rouge attend sous le chêne.'];
const columns = ['Je viens du jardin.', 'Le vent porte des graines.', 'Tu reviens demain ?', 'À midi, devant la gare.'];
const small = ['Écoute, le train arrive.', 'Ne lâche pas mon sac !'];
const rotated = ['Porte numéro six', 'Où sont les clés ?'];

function line(text, x, y, size, attributes = '') {
  return `<text x="${x}" y="${y}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${size}" ${attributes}>${text}</text>`;
}

const pages = [
  { sample: 'texte-net', expected: plain.join(' '),
    content: plain.map((text, index) => line(text, 80, 120 + 90 * index, 42)).join('') },
  { sample: 'bulles-ordre-rtl', expected: columns.join(' '),
    content: `<rect x="440" y="46" width="520" height="245" rx="50" fill="#fff" stroke="#333" stroke-width="4"/>
      <rect x="30" y="46" width="397" height="245" rx="50" fill="#fff" stroke="#333" stroke-width="4"/>
      ${line(columns[0], 468, 130, 32)}${line(columns[1], 468, 210, 32)}
      ${line(columns[2], 59, 130, 30)}${line(columns[3], 59, 210, 30)}` },
  { sample: 'petit-contraste-faible', expected: small.join(' '),
    content: `<rect x="120" y="100" width="430" height="140" rx="28" fill="#c4c4c4"/>
      ${line(small[0], 170, 160, 16, 'fill="#999"')}${line(small[1], 170, 185, 16, 'fill="#999"')}` },
  { sample: 'lettrage-rotatif', expected: rotated.join(' '),
    content: `<g transform="translate(570 36) rotate(90)">${line(rotated[0], 0, 40, 35)}${line(rotated[1], 0, 99, 35)}</g>` },
  { sample: 'sans-texte', expected: '',
    content: '<path d="M75 330 Q210 40 400 330 T800 330" fill="none" stroke="#333" stroke-width="19"/><circle cx="650" cy="170" r="44" fill="#151515"/>' }
];

export async function writeOcrCorpus(directory) {
  await Promise.all(pages.map(async ({ content }, index) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="520">
      <rect width="1000" height="520" fill="#fff"/>${content}</svg>`;
    const png = sharp(Buffer.from(svg));
    if (index === 2) png.blur(0.7);
    await png.png().toFile(path.join(directory, `00${index + 1}.png`));
  }));
  return pages.map(({ sample, expected }) => ({ sample, expected }));
}

export function scoreOcr(expected, actual) {
  const normalize = value => String(value || '').normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim();
  const reference = [...normalize(expected)];
  const transcript = [...normalize(actual)];
  let row = Array.from({ length: transcript.length + 1 }, (_, index) => index);
  for (const [index, character] of reference.entries()) {
    const updated = [index + 1];
    for (const [offset, candidate] of transcript.entries()) {
      updated.push(Math.min(updated[offset] + 1, row[offset + 1] + 1, row[offset] + Number(candidate !== character)));
    }
    row = updated;
  }
  const edits = row.at(-1);
  return { edits, characters: reference.length, cer: reference.length ? edits / reference.length : null, unexpectedCharacters: reference.length ? 0 : transcript.length };
}
