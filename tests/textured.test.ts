// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TEXTURED_GLSL } from '../src/gl/textured.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Textured is a Metal finish on shader 124, before Chameleon and Cosmo Holo', () => {
  const ed = EDITIONS.find((e) => e.id === 'textured');
  assert.ok(ed, 'no Textured edition');
  assert.equal(ed.shader, 124);
  assert.equal(EDITIONS.filter((e) => e.shader === 124).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('textured'));
  const metal = packOf('textured');
  assert.equal(metal?.id, 'metal');
  assert.equal(metal.finishes.at(-3), 'textured');
  assert.equal(metal.finishes.at(-2), 'chameleon');
  assert.equal(metal.finishes.at(-1), 'cosmoholo');
});

test('its smooth ridge sheen is dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'textured')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('textured'));
});

test('it moves only with the tilt and the light, and takes card geometry from uCardK and uArt', () => {
  assert.doesNotMatch(TEXTURED_GLSL, /\buTime\b/);
  assert.match(TEXTURED_GLSL, /\buCardK\b/);
  assert.match(TEXTURED_GLSL, /\buArt\b/);
});

test('its English and Japanese names follow the glossary without game trademarks', () => {
  assert.equal(en.edition.textured, 'Textured');
  assert.equal(ja.edition.textured, '彫り箔');
  assert.ok(en.look.textured.length > 10);
  assert.ok(ja.look.textured.length > 10);
  for (const s of [en.edition.textured, ja.edition.textured, en.look.textured, ja.look.textured]) {
    assert.doesNotMatch(s, /pok[eé]mon|yu-gi-oh|magic|mtg|ポケカ|ポケモン|遊戯王/i);
  }
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(TEXTURED_GLSL);
  for (const u of own) assert.match(u, /^uTex[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('textured.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Metal pack draws it, and the core card shader stays untouched', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /TEXTURED_GLSL/);
  assert.match(metal, /e == 124\) col = textured\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\btextured\b|\b124\b/);
});
