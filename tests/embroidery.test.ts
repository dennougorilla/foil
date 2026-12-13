// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EMBROIDERY_GLSL } from '../src/gl/embroidery.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Embroidery is a Studio finish on shader 118, the card before the showpiece', () => {
  const ed = EDITIONS.find((e) => e.id === 'embroidery');
  assert.ok(ed, 'no Embroidery edition');
  assert.equal(ed.shader, 118);
  assert.equal(EDITIONS.filter((e) => e.shader === 118).length, 1);
  assert.equal(EDITIONS.length, 37);
  assert.ok(!OPEN_EDITIONS.includes('embroidery'));
  const studio = packOf('embroidery');
  assert.equal(studio?.id, 'studio');
  assert.equal(studio.finishes.at(-2), 'embroidery');
  assert.equal(studio.finishes.at(-1), 'shadowbox');
});

test('its silk sheen is dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'embroidery')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('embroidery'));
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(EMBROIDERY_GLSL, /\buTime\b/);
});

test('it reads uCardK and uArt so stitches and borders fit every card shape', () => {
  assert.match(EMBROIDERY_GLSL, /\buCardK\b/);
  assert.match(EMBROIDERY_GLSL, /\buArt\b/);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(EMBROIDERY_GLSL);
  for (const u of own) assert.match(u, /^uEmb[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('embroidery.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Studio pack draws it without touching the core card shader', () => {
  const studio = readFileSync(join(SRC, 'gl', 'finishes', 'studio.ts'), 'utf8');
  assert.match(studio, /EMBROIDERY_GLSL/);
  assert.match(studio, /e == 118\) col = embroidery\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bembroidery\b|\b118\b/);
});

test('English and Japanese texts name Embroidery and its look', () => {
  assert.equal(en.edition.embroidery, 'Embroidery');
  assert.equal(ja.edition.embroidery, '刺繍');
  assert.ok(en.look.embroidery.length > 10);
  assert.ok(ja.look.embroidery.length > 10);
});
