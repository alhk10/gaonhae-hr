const completed = new Set(['callback_done', 'register_done', 'trial_done', 'payment_done', 'lesson_request_done']);
const beforeMatch = new Set(['identify', 'choice', 'help_find_account']);

/** A completed transaction's menu is a boundary, never a way back into submission. */
export function helloBack<S extends string>(stage: S, history: S[], recognised: boolean): { reset: boolean; stage: S; history: S[] } {
  if (stage === 'matched' || (recognised && completed.has(stage)) || stage === 'identify') {
    return { reset: true, stage, history: [] };
  }
  const boundary = history.lastIndexOf('matched' as S);
  const usable = recognised ? (boundary >= 0 ? history.slice(boundary) : history.filter(s => !beforeMatch.has(s))) : history;
  let index = usable.length - 1;
  while (index >= 0 && (usable[index] === stage || completed.has(usable[index]!))) index--;
  return { reset: false, stage: (index >= 0 ? usable[index] : recognised ? 'matched' : 'identify') as S, history: usable.slice(0, Math.max(0, index)) };
}

export function helloForward<S extends string>(stage: S, history: S[], next: S, recognised = true): S[] {
  if (next === 'matched' || next === 'identify' || completed.has(next)) return [];
  if (stage === next) return history;
  return [...(completed.has(stage) ? [] : history), (completed.has(stage) ? recognised ? 'matched' : 'identify' : stage) as S];
}

/** Cleanup must run after an outstanding adjustment, including when Back wins the race. */
export function finishHelloAdjustment(pending: Promise<void>, revert: () => Promise<void>): Promise<void> {
  return pending.then(revert);
}

/** A proof is only accepted for the amount the pay screen showed, compared in whole cents. */
export function helloPayAmountChanged(shown: number, owed: number): boolean {
  return !Number.isFinite(owed) || Math.round(shown * 100) !== Math.round(owed * 100);
}
