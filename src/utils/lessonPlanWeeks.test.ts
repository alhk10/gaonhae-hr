import { describe, it, expect } from 'vitest';
import { termWeeks, weekOfDate } from './lessonPlanWeeks';

describe('lesson plan term weeks', () => {
  it('week 1 is the Monday week holding the term start', () => {
    const w = termWeeks('2027-01-02', '2027-03-25'); // Sat start
    expect(w[0]).toEqual({ week: 1, start: '2026-12-28', end: '2027-01-03' });
    expect(w[1].start).toBe('2027-01-04');
    expect(w[w.length - 1].start <= '2027-03-25').toBe(true);
  });
  it('finds the current week and clamps outside the term', () => {
    expect(weekOfDate('2027-01-02', '2027-03-25', '2027-01-05')).toBe(2);
    expect(weekOfDate('2027-01-02', '2027-03-25', '2026-11-01')).toBe(1);
    expect(weekOfDate('2027-01-02', '2027-03-25', '2027-06-01')).toBe(termWeeks('2027-01-02', '2027-03-25').length);
  });
});
