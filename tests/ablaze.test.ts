// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ABLAZE_GLSL, ABLAZE_SHADER, AblazeTracker } from '../src/gl/ablaze.ts';
import { EDITIONS, layerable } from '../src/editions.ts';
import { OPEN_EDITIONS, packOf } from '../src/packs.ts';
import en from '../src/i18n/en.ts';
import ja from '../src/i18n/ja.ts';

test('Ablaze is a Light finish on shader 122, placed right before the showpiece', () => {
  const ed = EDITIONS.find((e) => e.id === 'ablaze');
  assert.ok(ed, 'no Ablaze edition');
  assert.equal(ed.shader, ABLAZE_SHADER);
  assert.equal(ed.shader, 122);
  assert.equal(EDITIONS.filter((e) => e.shader === 122).length, 1);
  assert.ok(!OPEN_EDITIONS.includes('ablaze'));
  const light = packOf('ablaze');
  assert.equal(light?.id, 'light');
  assert.equal(light?.finishes.at(-2), 'ablaze');
  assert.equal(light?.finishes.at(-1), 'shallows');
  assert.ok(layerable('ablaze'));
});

test('names and descriptions exist in English and Japanese and avoid 炎上', () => {
  assert.equal(en.edition.ablaze, 'Ablaze');
  assert.ok(en.look.ablaze.length > 10);
  assert.equal(ja.edition.ablaze, '猛火');
  assert.ok(!ja.edition.ablaze.includes('炎上'));
  assert.ok(!ja.look.ablaze.includes('炎上'));
  assert.ok(ja.look.ablaze.length > 8);
});

test('its animation quantizes periods to uLoop for seamless exports and reads uCardK and uArt', () => {
  assert.match(ABLAZE_GLSL, /\buLoop\b/);
  assert.match(ABLAZE_GLSL, /\buCardK\b/);
  assert.match(ABLAZE_GLSL, /\buArt\b/);
  assert.match(ABLAZE_GLSL, /\buTilt\b|\bt\b/);
});

test('fast movement or hard flick stokes the fire, gentle idle sway stays calm, and it settles back down', () => {
  const tr = new AblazeTracker(true);
  // First sample initializes pose at rest.
  assert.equal(tr.sample(0, 0.5, 0.5, 0, 0, 0, 0, 0, false), 0);
  // Gentle idle sway does not stoke above the deadzone, so untouched stage matches exports.
  for (let i = 1; i <= 20; i++) {
    const t = i * 0.05;
    const s = tr.sample(t, 0.5, 0.5, Math.sin(t) * 0.03, Math.cos(t) * 0.04, 0, Math.sin(t) * 0.12, Math.cos(t) * 0.1, false);
    assert.equal(s, 0);
  }
  // Rapid toss / hard flick spikes stoke upward.
  let peak = 0;
  for (let i = 1; i <= 6; i++) {
    const t = 1 + i * 0.016;
    peak = Math.max(peak, tr.sample(t, 0.5 + i * 0.09, 0.5 - i * 0.06, i * 0.14, -i * 0.18, i * 0.08, i * 0.35, -i * 0.3, false));
  }
  assert.ok(peak > 0.45, `expected stoke peak > 0.45, got ${peak}`);
  // Once held still, stoke settles smoothly back down toward zero.
  let cur = peak;
  for (let i = 1; i <= 40; i++) {
    const next = tr.sample(1.1 + i * 0.08, 1.04, 0.14, 0.84, -1.08, 0.48, 0.4, -0.3, false);
    assert.ok(next <= cur + 1e-6);
    cur = next;
  }
  assert.ok(cur < 0.05, `expected stoke to settle < 0.05, got ${cur}`);

  // Under reduced motion (still = true) or non-live export renderer, stoke stays 0.
  assert.equal(tr.sample(5.0, 2.0, 2.0, 1.5, 1.5, 1.0, 1.0, 1.0, true), 0);
  const settled = new AblazeTracker(false);
  assert.equal(settled.sample(0, 0.5, 0.5, 0, 0, 0, 0, 0, false), 0);
  assert.equal(settled.sample(0.016, 1.5, 1.5, 1.0, 1.0, 0.5, 1.0, 1.0, false), 0);
});

const SRC = join(import.meta.dirname, '..', 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const uniforms = (src: string) => [...src.matchAll(/\buniform\s+\w+\s+(\w+)/g)].map((m) => m[1]);

test('any uniform of its own carries the uAblaze prefix and is declared nowhere else', () => {
  const own = uniforms(ABLAZE_GLSL);
  assert.ok(own.length >= 1);
  for (const u of own) assert.match(u, /^uAblaze[A-Z]/);
  const others = walk(SRC)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('ablaze.ts'))
    .flatMap((f) => uniforms(readFileSync(f, 'utf8')));
  for (const u of own) assert.ok(!others.includes(u), `${u} is declared elsewhere too`);
});

test('the Light pack draws it', () => {
  const light = readFileSync(join(SRC, 'gl', 'finishes', 'light.ts'), 'utf8');
  assert.match(light, /ABLAZE_GLSL/);
  assert.match(light, /e == 122\) col = ablaze\(/);
});
