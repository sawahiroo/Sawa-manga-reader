import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function parseVersion(version) {
  return String(version || '')
    .split('.')
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10) || 0);
}

function isAtLeast(version, minimum) {
  const actualParts = parseVersion(version);
  const minimumParts = parseVersion(minimum);
  for (let index = 0; index < minimumParts.length; index += 1) {
    if (actualParts[index] !== minimumParts[index]) {
      return actualParts[index] > minimumParts[index];
    }
  }
  return true;
}

describe('production dependency security floors', () => {
  it.each([
    ['fast-xml-parser', '5.12.1'],
    ['sharp', '0.35.6']
  ])('keeps %s at or above the patched %s release', (name, minimum) => {
    const lock = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package-lock.json'), 'utf8'));
    const installed = lock.packages?.[`node_modules/${name}`]?.version;

    expect(installed).toBeTruthy();
    expect(isAtLeast(installed, minimum)).toBe(true);
  });
});
