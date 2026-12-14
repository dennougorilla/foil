// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VINTAGE_GLSL } from '../src/gl/vintage.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Vintage is a Studio finish on shader 150, placed after Warmth and before Stained Glass', () => {
  const ed = EDITIONS.find((e) => e.id === 'vintage');
  assert.ok(ed, 'no Vintage edition');
  assert.equal(ed.shader, 150);
  assert.equal(EDITIONS.filter((e) => e.shader === 150).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('vintage'));
  const studio = packOf('vintage');
  assert.equal(studio?.id, 'studio');
  assert.deepEqual(studio?.finishes, ['halftone', 'warmth', 'vintage', 'stainedglass', 'lenticularflip', 'lenticular3d', 'shadowbox']);
});

test('its smooth sheen and aged gradients are dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'vintage')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('vintage'));
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(VINTAGE_GLSL, /\buTime\b/);
});

test('it reads card proportions from uCardK and the art window from uArt across shapes', () => {
  assert.match(VINTAGE_GLSL, /\buCardK\b/);
  assert.match(VINTAGE_GLSL, /\buArt\b/);
});

test('both English and Japanese texts name Vintage and describe its look', () => {
  assert.equal(en.edition.vintage, 'Vintage');
  assert.equal(ja.edition.vintage, '年代物');
  assert.ok(en.look.vintage.length > 10);
  assert.ok(ja.look.vintage.length > 8);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(VINTAGE_GLSL);
  for (const u of own) assert.match(u, /^uVintage[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('vintage.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Studio pack draws it without touching the core card shader', () => {
  const studio = readFileSync(join(SRC, 'gl', 'finishes', 'studio.ts'), 'utf8');
  assert.match(studio, /VINTAGE_GLSL/);
  assert.match(studio, /e == 150\) col = vintage\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bvintage\b|\b150\b/);
});