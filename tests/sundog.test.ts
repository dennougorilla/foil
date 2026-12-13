// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SUNDOG_GLSL, SUNDOG_SHADER } from '../src/gl/sundog.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Sundog is a Light finish on shader 114, the card before the showpiece, making 37 finishes', () => {
  assert.equal(EDITIONS.length, 37);
  const ed = EDITIONS.find((e) => e.id === 'sundog');
  assert.ok(ed, 'no Sundog edition');
  assert.equal(ed.shader, 114);
  assert.equal(SUNDOG_SHADER, 114);
  assert.equal(EDITIONS.filter((e) => e.shader === 114).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('sundog'));
  const light = packOf('sundog');
  assert.equal(light?.id, 'light');
  assert.equal(light.finishes.at(-2), 'sundog');
  assert.equal(light.finishes.at(-1), 'shallows');
});

test('its smooth atmospheric glow is dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'sundog')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('sundog'));
});

test('it has natural names and one-line descriptions in English and Japanese', () => {
  assert.equal(en.edition.sundog, 'Sundog');
  assert.equal(ja.edition.sundog, '幻日');
  assert.ok(en.look.sundog.length > 10);
  assert.ok(ja.look.sundog.length > 6);
});

test('its clock wraps on uLoop for seamless exports, and it reads uCardK and uArt on any shape', () => {
  assert.match(SUNDOG_GLSL, /\buLoop\b/);
  assert.match(SUNDOG_GLSL, /\buCardK\b/);
  assert.match(SUNDOG_GLSL, /\buArt\b/);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(SUNDOG_GLSL);
  for (const u of own) assert.match(u, /^uSg[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('sundog.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Light pack draws it without touching the core card shader', () => {
  const light = readFileSync(join(SRC, 'gl', 'finishes', 'light.ts'), 'utf8');
  assert.match(light, /SUNDOG_GLSL/);
  assert.match(light, /e == 114\) col = sundog\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\b114\b|sundog/i);
});
