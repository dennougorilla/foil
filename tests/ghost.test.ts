// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { GHOST_GLSL } from '../src/gl/ghost.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Ghost is a Metal finish on shader 124, after Relief and before Chameleon and Cosmo Holo', () => {
  const ed = EDITIONS.find((e) => e.id === 'ghost');
  assert.ok(ed, 'no Ghost edition');
  assert.equal(ed.shader, 124);
  assert.equal(EDITIONS.filter((e) => e.shader === 124).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('ghost'));
  const metal = packOf('ghost');
  assert.equal(metal?.id, 'metal');
  assert.ok(metal.finishes.indexOf('ghost') > metal.finishes.indexOf('relief'));
  assert.ok(metal.finishes.indexOf('ghost') < metal.finishes.indexOf('cosmoholo'));
});

test('its frosted relief and hologram gradients are dithered in GIFs, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'ghost')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('ghost'));
});

test('both languages name and describe Ghost without any game trademark', () => {
  assert.equal(en.edition.ghost, 'Ghost');
  assert.equal(ja.edition.ghost, 'ゴースト');
  assert.ok(en.look.ghost.length > 10);
  assert.ok(ja.look.ghost.length > 8);
  for (const text of [en.edition.ghost, ja.edition.ghost, en.look.ghost, ja.look.ghost, GHOST_GLSL]) {
    assert.doesNotMatch(text, /yu-?gi-?oh|遊戯王|konami|コナミ|pok[eé]mon|ポケモン|magic:\s*the\s*gathering/i);
  }
});

test('it moves only with tilt and light (no uTime), adapts to any card shape (uCardK, uArt), and spares frame/text', () => {
  assert.doesNotMatch(GHOST_GLSL, /\buTime\b/);
  assert.match(GHOST_GLSL, /\buCardK\b/);
  assert.match(GHOST_GLSL, /\buArt\b/);
  assert.match(GHOST_GLSL, /\buTextMap\b/);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and the core card shader is untouched', () => {
  const own = uniforms(GHOST_GLSL);
  for (const u of own) assert.match(u, /^uGhost[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('ghost.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);

  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bghost\b|\b124\b/i);
});

test('the Metal pack module dispatches Ghost and feeds it the relief map', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /GHOST_GLSL/);
  assert.match(metal, /e == 124\) col = ghost\(/);
  assert.match(metal, /GHOST/);
});
