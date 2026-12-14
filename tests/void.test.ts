// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VOID_GLSL } from '../src/gl/void.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('Void is a Light finish on shader 138, the card before the showpiece', () => {
  const ed = EDITIONS.find((e) => e.id === 'void');
  assert.ok(ed, 'no Void edition');
  assert.equal(ed.shader, 138);
  assert.equal(EDITIONS.filter((e) => e.shader === 138).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('void'));
  const light = packOf('void');
  assert.equal(light?.id, 'light');
  assert.equal(light.finishes.at(-2), 'void');
  assert.equal(light.finishes.at(-1), 'shallows');
});

test('Void can be layer 2 and names itself cleanly in both languages', () => {
  assert.ok(layerable('void'));
  assert.equal(en.edition.void, 'Void');
  assert.equal(ja.edition.void, '虚空');
  assert.ok(en.look.void.length > 10);
  assert.ok(ja.look.void.length > 8);
});

test('Void reads uCardK and uArt for every shape and closes its loop on uLoop', () => {
  assert.match(VOID_GLSL, /\buCardK\b/);
  assert.match(VOID_GLSL, /\buArt\b/);
  assert.match(VOID_GLSL, /\buLoop\b/);
});

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(VOID_GLSL);
  for (const u of own) assert.match(u, /^uVoid[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('void.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Light pack draws Void and the core card shader stays untouched', () => {
  const light = readFileSync(join(SRC, 'gl', 'finishes', 'light.ts'), 'utf8');
  assert.match(light, /VOID_GLSL/);
  assert.match(light, /e == 138\) col = voidHole\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bvoidHole\b|\b138\b/);
});
