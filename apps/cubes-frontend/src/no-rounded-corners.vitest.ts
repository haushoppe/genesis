/**
 * @test-kind unit
 * Real:   every stylesheet, template and component file under src/, read from disk
 * Faked:  nothing
 * Proves: no rounded corner is declared under src/ (HQ FAMILY_UX.md): a border-radius is 0 or
 *         50% (the radio dot and a round logo), every Bootstrap $border-radius* variable is 0,
 *         $enable-rounded is never true, and no template uses a rounded* utility class other
 *         than rounded-0. Each hit is named by file and line.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(process.cwd(), 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(scss|css|html|ts)$/.test(name) && !name.endsWith('.vitest.ts') ? [path] : [];
  });
}

/** The values a corner may take: square, or the full circle of a radio dot or a round logo. */
const ALLOWED_RADIUS = /^(0|0px|50%)(\s*!important)?$/;

/** Every rounded corner declared under `dir`, as "file:line: what". */
export function roundedCorners(dir: string): string[] {
  const hits: string[] = [];
  for (const path of files(dir)) {
    const name = relative(dir, path);
    readFileSync(path, 'utf-8').split('\n').forEach((line, i) => {
      const at = `${name}:${i + 1}`;
      for (const m of line.matchAll(/(?<![$\w-])border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius\s*:\s*([^;}"'`]+)/g)) {
        if (!ALLOWED_RADIUS.test(m[1].trim())) hits.push(`${at}: border-radius ${m[1].trim()}`);
      }
      for (const m of line.matchAll(/\$border-radius[\w-]*\s*:\s*([^;]+)/g)) {
        if (m[1].trim() !== '0') hits.push(`${at}: ${m[0].trim()}`);
      }
      if (/\$enable-rounded\s*:\s*true/.test(line)) hits.push(`${at}: $enable-rounded: true`);
      for (const m of line.matchAll(/class="([^"]*)"/g)) {
        for (const token of m[1].split(/\s+/)) {
          if (/^rounded(-|$)/.test(token) && token !== 'rounded-0') hits.push(`${at}: class ${token}`);
        }
      }
    });
  }
  return hits;
}

describe('no rounded corners in src', () => {
  it('reads the stylesheets and templates, so an empty pass means something', () => {
    expect(files(SRC).filter((p) => p.endsWith('.scss') || p.endsWith('.html')).length).toBeGreaterThan(20);
  });

  it('declares no rounded corner', () => {
    expect(roundedCorners(SRC)).toEqual([]);
  });

  it('sets the Bootstrap radius variables to 0 once, globally', () => {
    const adjust = readFileSync(join(SRC, '_adjust-bootstrap.scss'), 'utf-8');
    for (const name of ['$border-radius', '$border-radius-sm', '$border-radius-lg', '$border-radius-xl', '$border-radius-xxl', '$border-radius-pill']) {
      expect(adjust).toMatch(new RegExp(`^\\${name}: 0;$`, 'm'));
    }
    expect(adjust).toMatch(/^\$enable-rounded: false;$/m);
  });
});
