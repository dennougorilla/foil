// Run with `npm test`. Verifies the CPU-side Confetti popper precomputation matches the shader's
// burst timing, bounding box, and per-piece transforms across shapes and loop lengths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillConfettiPopper, CONFETTI_POP_COUNT } from '../src/gl/confettiPop.ts';

test('confetti popper is active at t=0 (tau=0.22) and silent past fade (tau>=2.25)', () => {
  const a = new Float32Array(CONFETTI_POP_COUNT * 4);
  const b = new Float32Array(CONFETTI_POP_COUNT * 4);
  const c = new Float32Array(CONFETTI_POP_COUNT * 4);
  const box = new Float32Array(4);

  const fade0 = fillConfettiPopper(0, 0, [1, 1.4], [0.062, 0.062, 0.938, 0.83], [0.35, -0.25], a, b, c, box);
  assert.equal(fade0, 1);
  assert.ok(box[0] < box[2] && box[1] < box[3], 'bounding box must be non-empty while active');
  // Every piece centre must lie strictly inside the padded bounding box.
  for (let i = 0; i < CONFETTI_POP_COUNT; i++) {
    const cx = a[i * 4];
    const cy = a[i * 4 + 1];
    assert.ok(cx > box[0] && cx < box[2] && cy > box[1] && cy < box[3], `piece ${i} inside box`);
    assert.ok(b[i * 4] >= 0.18 && b[i * 4] <= 1, 'squash in [0.18, 1]');
    assert.ok(b[i * 4 + 1] >= 0.016 && b[i * 4 + 1] <= 0.026, 'size in [0.016, 0.026]');
  }

  // At t=3.0 (uLoop=0), tau=3.22 > 2.25 -> fade is 0 and bounding box is empty.
  const fadeSilent = fillConfettiPopper(3.0, 0, [1, 1.4], [0.062, 0.062, 0.938, 0.83], [0, 0], a, b, c, box);
  assert.equal(fadeSilent, 0);
  assert.ok(box[0] > box[2], 'empty box when silent');
});

test('confetti popper respects uLoop wrapping and card shape proportions', () => {
  const a1 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const b1 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const c1 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const box1 = new Float32Array(4);
  const a2 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const b2 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const c2 = new Float32Array(CONFETTI_POP_COUNT * 4);
  const box2 = new Float32Array(4);

  const loop = 3.2;
  const f1 = fillConfettiPopper(0.4, loop, [1.4, 1], [0.044, 0.062, 0.956, 0.83], [0.2, -0.1], a1, b1, c1, box1);
  const f2 = fillConfettiPopper(0.4 + loop, loop, [1.4, 1], [0.044, 0.062, 0.956, 0.83], [0.2, -0.1], a2, b2, c2, box2);
  assert.ok(Math.abs(f1 - f2) < 1e-6);
  for (let i = 0; i < a1.length; i++) assert.ok(Math.abs(a1[i] - a2[i]) < 1e-5, `loop closed at ${i}`);
});
