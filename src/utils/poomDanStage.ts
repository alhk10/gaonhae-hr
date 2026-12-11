/** Stage bands per Poom/Dan belt; mirrors SQL `_poom_dan_band`. */
export const POOM_DAN_STAGE_BANDS: Record<string, { from: number; to: number }> = {
  '1st poom': { from: 1, to: 3 }, '1st dan': { from: 1, to: 3 },
  '2nd poom': { from: 4, to: 10 }, '2nd dan': { from: 4, to: 10 },
  '3rd poom': { from: 11, to: 26 }, '3rd dan': { from: 11, to: 26 },
};
export const stageBandFor = (belt: string | null | undefined) =>
  POOM_DAN_STAGE_BANDS[(belt || '').trim().toLowerCase()] ?? null;

/** Highest stage completed inside the belt's band, or null. */
export const completedStageInBand = (belt: string | null | undefined, stages: number[]): number | null => {
  const b = stageBandFor(belt);
  if (!b) return null;
  const inBand = stages.filter((n) => n >= b.from && n <= b.to);
  return inBand.length ? Math.max(...inBand) : null;
};
