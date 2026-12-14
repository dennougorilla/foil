// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SURGE_GLSL } from '../src/gl/surge.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Surge is a Metal finish on shader 142, placed before Chameleon and Cosmo Holo', () => {
  const ed = EDITIONS.find((e) => e.id === 'surge');
  assert.ok(ed, 'no Surge edition');
  assert.equal(ed.shader, 142);
  assert.equal(EDITIONS.filter((e) => e.shader === 142).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('surge'));
  const metal = packOf('surge');
  assert.equal(metal?.id, 'metal');
  assert.deepEqual(metal?.finishes, ['platinum', 'gold', 'relief', 'surge', 'chameleon', 'cosmoholo']);
});

test('its smooth waves and rainbow sweeps are dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'surge')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('surge'));
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(SURGE_GLSL, /\buTime\b/);
});

test('it reads card proportions from uCardK and the art window from uArt across shapes', () => {
  assert.match(SURGE_GLSL, /\buCardK\b/);
  assert.match(SURGE_GLSL, /\buArt\b/);
});

test('both English and Japanese texts name Surge and describe its look', () => {
  assert.equal(en.edition.surge, 'Surge');
  assert.equal(ja.edition.surge, 'サージ');
  assert.ok(en.look.surge.length > 10);
  assert.ok(ja.look.surge.length > 8);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(SURGE_GLSL);
  for (const u of own) assert.match(u, /^uSurge[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('surge.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Metal pack draws it without touching the core card shader', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /SURGE_GLSL/);
  assert.match(metal, /e == 142\) col = surge\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bsurge\b|\b142\b/);
});
