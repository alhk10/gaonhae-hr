const DAY_MS = 24 * 60 * 60 * 1000;

export type UncollectedOrderAgeLevel = 'normal' | 'over-week' | 'over-three-weeks';

export function uncollectedOrderAgeLevel(
  createdAt: string | null | undefined,
  nowMs: number,
): UncollectedOrderAgeLevel {
  if (!createdAt || !Number.isFinite(nowMs)) return 'normal';
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return 'normal';

  const elapsed = nowMs - createdMs;
  if (elapsed > 21 * DAY_MS) return 'over-three-weeks';
  if (elapsed > 7 * DAY_MS) return 'over-week';
  return 'normal';
}
