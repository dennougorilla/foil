// Card scale above the phone motion sheet: keeps the whole card and nameplate clear even at peak motion scale.

/**
 * Scale factor for the card slot above the phone motion sheet, reserving extra clearance below the
 * resting slot (~12% of slot height, at least 24px) for animated peak expansion (Heartbeat, Bounce, etc.).
 */
export function cardFitScale(slotTop: number, slotHeight: number, sheetTop: number): number {
  if (slotHeight <= 0) return 1;
  const clearance = Math.max(24, slotHeight * 0.12);
  const k = (sheetTop - Math.max(0, slotTop) - clearance) / slotHeight;
  return Math.min(1, Math.max(0.5, k));
}
