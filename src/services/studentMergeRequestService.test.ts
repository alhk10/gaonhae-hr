import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { mergeAlreadyRequested } from './studentMergeRequestService';

describe('a sent merge request stays marked as awaiting approval', () => {
  const requests = [{ keep_id: 'a', drop_ids: ['b'] }];
  it('recognises the same records in any order', () => expect(mergeAlreadyRequested(['b', 'a', 'c'], requests)).toBe(true));
  it('leaves groups with only one of those records open for review', () => expect(mergeAlreadyRequested(['a', 'c'], requests)).toBe(false));
});
