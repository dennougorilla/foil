// Run with `npm test` (Node's own test runner, which strips the types itself).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardFitScale } from '../src/tune/trayFit.ts';

test('cardFitScale reserves at least 12% of slot height or 24px clearance above the sheet', () => {
  // Tall card (400px): 12% = 48px (> 24px). Available = 500 - 50 - 48 = 402 -> clamped to 1.
  assert.equal(cardFitScale(50, 400, 500), 1);

  // Tighter sheet (sheetTop = 440): available = 440 - 50 - 48 = 342 -> 342 / 400 = 0.855.
  assert.equal(cardFitScale(50, 400, 440), 0.855);

  // Short card (150px, e.g. wide/business shape): 12% = 18px < 24px, so 24px floor applies.
  // Available = 200 - 50 - 24 = 126 -> 126 / 150 = 0.84.
  assert.equal(cardFitScale(50, 150, 200), 0.84);
});

test('cardFitScale clamps negative slotTop to 0 and keeps scale within [0.5, 1]', () => {
  // Negative slotTop must not inflate available space.
  assert.equal(cardFitScale(-80, 400, 360), cardFitScale(0, 400, 360));
  // Very cramped viewport floors at 0.5.
  assert.equal(cardFitScale(50, 400, 200), 0.5);
  // Zero/negative slot height safely returns 1.
  assert.equal(cardFitScale(50, 0, 300), 1);
});
