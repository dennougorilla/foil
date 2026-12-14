// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CRACKLE_GLSL } from '../src/gl/crackle.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Crackle is a Metal finish on shader 146, placed before Chameleon and Cosmo Holo', () => {
  const ed = EDITIONS.find((e) => e.id === 'crackle');
  assert.ok(ed, 'no Crackle edition');
  assert.equal(ed.shader, 146);
  assert.equal(EDITIONS.filter((e) => e.shader === 146).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('crackle'));
  const metal = packOf('crackle');
  assert.equal(metal?.id, 'metal');
  assert.deepEqual(metal?.finishes, ['platinum', 'gold', 'relief', 'crackle', 'chameleon', 'cosmoholo']);
});

test('its soft satin gradients are dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'crackle')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('crackle'));
});

test('both English and Japanese texts name Crackle and describe its look', () => {
  assert.equal(en.edition.crackle, 'Crackle');
  assert.equal(ja.edition.crackle, 'ひび割り');
  assert.ok(en.look.crackle.length > 10);
  assert.ok(ja.look.crackle.length > 8);
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(CRACKLE_GLSL, /\buTime\b/);
});

test('it reads card proportions from uCardK and the art window from uArt across shapes', () => {
  assert.match(CRACKLE_GLSL, /\buCardK\b/);
  assert.match(CRACKLE_GLSL, /\buArt\b/);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(CRACKLE_GLSL);
  for (const u of own) assert.match(u, /^uCrackle[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('crackle.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Metal pack draws it without touching the core card shader', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /CRACKLE_GLSL/);
  assert.match(metal, /e == 146\) col = crackle\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bcrackle\b|\b146\b/);
});
