import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('third-party notices and credits', () => {
  it('documents bundled dependencies and Kavita inspiration without claiming copied Kavita code', () => {
    const readme = fs.readFileSync(path.join(process.cwd(), 'README.md'), 'utf8');
    const notices = fs.readFileSync(path.join(process.cwd(), 'THIRD_PARTY_NOTICES.md'), 'utf8');
    const combined = `${readme}\n${notices}`;

    for (const name of [
      'Electron',
      'React',
      'Vite',
      'SQLite',
      'better-sqlite3',
      'PDF.js',
      'TanStack Virtual',
      'dnd-kit',
      'lucide-react',
      'chokidar',
      'fast-xml-parser',
      'Kavita'
    ]) {
      expect(combined).toContain(name);
    }

    expect(combined).toContain('inspiration');
    expect(notices).toContain('Sawa does not copy Kavita source code');
  });

  it('ships upstream notices in both application packaging configurations', () => {
    const app = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    const customBackend = fs.readFileSync('installer/build/nsis-backend.yml', 'utf8').replaceAll('\r\n', '\n');
    for (const [from, to] of [
      ['THIRD_PARTY_NOTICES.md', 'licenses/THIRD_PARTY_NOTICES.md'],
      ['src/assets/fonts/Geist-LICENSE.txt', 'licenses/Geist-OFL.txt'],
      ['licenses/Suwayomi-MPL-2.0.txt', 'licenses/Suwayomi-MPL-2.0.txt']
    ]) {
      expect(app.build.extraResources).toContainEqual({ from, to });
      expect(customBackend).toContain(`- from: "${from}"\n    to: "${to}"`);
      expect(fs.existsSync(from)).toBe(true);
    }
  });
});
