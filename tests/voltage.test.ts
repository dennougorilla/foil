// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VOLTAGE_GLSL, VOLTAGE_SHADER } from '../src/gl/voltage.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('Voltage is a Light finish on shader 116, the card before the showpiece', () => {
  const ed = EDITIONS.find((e) => e.id === 'voltage');
  assert.ok(ed, 'no Voltage edition');
  assert.equal(ed.shader, 116);
  assert.equal(VOLTAGE_SHADER, 116);
  assert.equal(EDITIONS.filter((e) => e.shader === 116).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('voltage'));
  const light = packOf('voltage');
  assert.equal(light?.id, 'light');
  assert.equal(light?.finishes.at(-2), 'voltage');
  assert.equal(light?.finishes.at(-1), 'shallows');
});

test('Voltage can be layered as layer 2, keeps Speed active at rest, and has English and Japanese names', () => {
  assert.ok(layerable('voltage'));
  assert.equal(en.edition.voltage, 'Voltage');
  assert.equal(ja.edition.voltage, '帯電');
  assert.ok(en.look.voltage.length > 10);
  assert.ok(ja.look.voltage.length > 6);
  const panel = readFileSync(join(SRC, 'tune', 'panel.ts'), 'utf8');
  assert.match(panel, /ANIMATED\s*=\s*new Set<EditionId>\(\[[^\]]*'voltage'/);
  const main = readFileSync(join(SRC, 'main.ts'), 'utf8');
  assert.match(main, /classList\.toggle\('is-light',\s*\[[^\]]*'voltage'/);
});

test('every uTime read closes on uLoop via vtPeriod, and strikes aim toward the low side of the card', () => {
  // Strip comment lines before checking uTime usage.
  const code = VOLTAGE_GLSL.split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');
  const uses = [...code.matchAll(/\buTime\b[^\n;]*/g)].map((m) => m[0]);
  assert.ok(uses.length > 0, 'Voltage animates its frame arcs and strike cycle with uTime');
  for (const u of uses) {
    assert.match(u, /vtPeriod\(/, `uTime must divide by a loop-quantized vtPeriod(): ${u}`);
  }
  // Low side of the 3D-tilted card in UV space (x right, y down) is (t.x, -t.y).
  assert.match(code, /vec2\(\s*t\.x\s*,\s*-t\.y\s*\)/);
});

test('any uniform of its own carries its prefix, and the Light pack module (never the core shader) draws it', () => {
  const own = uniforms(VOLTAGE_GLSL);
  for (const u of own) assert.match(u, /^uVolt[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('voltage.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);

  const light = readFileSync(join(SRC, 'gl', 'finishes', 'light.ts'), 'utf8');
  assert.match(light, /VOLTAGE_GLSL/);
  assert.match(light, /e == 116\) col = voltage\(/);

  const core = readFileSync(join(SRC, 'gl', 'shaders.ts'), 'utf8');
  assert.doesNotMatch(core, /voltage|116/);
});
