/**
 * Type-only bridge for call sites written before strict type-checking was switched on.
 * The value passes through unchanged, so behaviour is exactly as before; it only tells the
 * type-checker to accept the shape the surrounding code already relied on (for example a
 * database row whose nullable columns feed a type that declares them as always present).
 * When you next change one of these call sites, replace `loose(...)` with real narrowing.
 */
export const loose = <T = never,>(value: unknown): T => value as T;
