// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BISMUTH_GLSL, BISMUTH_SHADER } from '../src/gl/bismuth.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';

test('Bismuth is a Metal finish on shader 106, bringing FOIL to 37 finishes', () => {
  assert.equal(EDITIONS.length, 37);
  const ed = EDITIONS.find((e) => e.id === 'bismuth');
  assert.ok(ed, 'no Bismuth edition');
  assert.equal(BISMUTH_SHADER, 106);
  assert.equal(ed.shader, 106);
  assert.equal(EDITIONS.filter((e) => e.shader === 106).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('bismuth'));
  const metal = packOf('bismuth');
  assert.equal(metal?.id, 'metal');
  assert.deepEqual([...metal.finishes], ['platinum', 'gold', 'relief', 'bismuth', 'chameleon', 'cosmoholo']);
});

test('its metallic oxide sheen is dithered in a GIF, and it can be layer 2', () => {
  const ed = EDITIONS.find((e) => e.id === 'bismuth')!;
  assert.equal(ed.dither, true);
  assert.ok(layerable('bismuth'));
});

test('it moves only with the tilt and the light: no clock, so exports loop and reduced motion holds it', () => {
  assert.doesNotMatch(BISMUTH_GLSL, /\buTime\b/);
});

test('it reads uCardK and uArt so hopper crystals work on every card shape', () => {
  assert.match(BISMUTH_GLSL, /\buCardK\b/);
  assert.match(BISMUTH_GLSL, /\buArt\b/);
});

test('hoppers are dense clusters with many thin staircase steps, not a few large squares', () => {
  const cells = Number(BISMUTH_GLSL.match(/BI_CELLS\s*=\s*([0-9.]+)/)?.[1]);
  const steps = Number(BISMUTH_GLSL.match(/BI_STEPS\s*=\s*([0-9.]+)/)?.[1]);
  assert.ok(cells >= 6, `expected dense crystal domains, got ${cells}`);
  assert.ok(steps >= 9, `expected many thin hopper steps, got ${steps}`);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries its prefix, and no other shader declares it', () => {
  const own = uniforms(BISMUTH_GLSL);
  for (const u of own) assert.match(u, /^uBi[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('bismuth.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Metal pack draws it, and the core card shader does not carry it', () => {
  const metal = readFileSync(join(SRC, 'gl', 'finishes', 'metal.ts'), 'utf8');
  assert.match(metal, /BISMUTH_GLSL/);
  assert.match(metal, /e == 106\) col = bismuth\(/);
  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /\bbismuth\b|\b106\b/);
});
