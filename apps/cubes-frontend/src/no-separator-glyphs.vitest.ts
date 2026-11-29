/**
 * @test-kind unit
 * Real:   every file under src/, read from disk
 * Faked:  nothing
 * Proves: no file under src/ carries the middle dot (U+00B7) or the em-dash (U+2014), in copy,
 *         labels, tooltips or comments (HQ FORM-CONCEPT.md, "No separator glyphs"). Each hit is
 *         named by file and line.
 *
 * The bullet inside a rune name (U+2022, UNCOMMON•GOODS) is part of the name and is not
 * checked here. This file names the two glyphs only as escapes, so it does not trip itself.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(process.cwd(), 'src');
/** U+00B7 (middle dot) and U+2014 (em-dash), built from their code points so this file holds neither. */
const BANNED = new RegExp(`[${String.fromCodePoint(0xb7)}${String.fromCodePoint(0x2014)}]`);

/** Text files under `dir`; images, fonts and other binaries are left out by extension. */
function textFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return textFiles(path);
    return /\.(ts|html|scss|css|json|md|txt|mjs|js)$/.test(name) ? [path] : [];
  });
}

/** Every line under `dir` holding a banned glyph, as "file:line: text". */
export function separatorHits(dir: string): string[] {
  return textFiles(dir).flatMap((path) =>
    readFileSync(path, 'utf-8').split('\n').flatMap((line, i) =>
      BANNED.test(line) ? [`${relative(dir, path)}:${i + 1}: ${line.trim().slice(0, 100)}`] : []));
}

describe('no separator glyphs in src', () => {
  it('finds files to read, so an empty pass means something', () => {
    expect(textFiles(SRC).length).toBeGreaterThan(50);
  });

  it('carries no middle dot and no em-dash', () => {
    expect(separatorHits(SRC)).toEqual([]);
  });
});
