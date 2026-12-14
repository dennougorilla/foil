// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SHATTER_GLSL } from '../src/gl/shatter.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Shatter is a Metal finish on shader 134, placed before Chameleon and Cosmo Holo', () => {
  const ed = EDITIONS.find((e) => e.id === 'shatter');
  assert.ok(ed, 'no Shatter edition');
  assert.equal(ed.shader, 134);
  assert.equal(EDITIONS.filter((e) => e.shader === 134).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('shatter'));
  const metal = packOf('shatter');
  assert.equal(metal?.id, 'metal');
  assert.deepEqual([...metal!.finishes], ['platinum', 'gold', 'relief', 'shatter', 'chameleon', 'cosmoholo']);
});

test('Shatter carries natural English and Japanese names and can be layer 2', () => {
  assert.equal(en.edition.shatter, 'Shatter');
  assert.equal(ja.edition.shatter, '砕け鏡');
  assert.ok(en.look.shatter.length > 10);
  assert.ok(ja.look.shatter.length > 8);
  assert.ok(layerable('shatter'));
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(SHATTER_GLSL, /\buTime\b/);
  assert.match(SHATTER_GLSL, /\buCardK\b/);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(SHATTER_GLSL);
  for (const u of own) assert.match(u, /^uShatter[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('shatter.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Metal pack draws it', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /SHATTER_GLSL/);
  assert.match(metal, /e == 134\) col = shatter\(/);
});
