import { computeNextGradingDefault, foundationStartLevel } from './nextGradingProduct';
import type { ChatProduct } from '@/services/publicChatService';

const prods = [
  { product_id: 'a', product_name: 'Stage 1 - 3' },
  { product_id: 'b', product_name: 'Stage 4 - 10' },
  { product_id: 'c', product_name: 'Stage 11-26' },
] as unknown as ChatProduct[];

const check = (belt: string, done: number[], expected: string) => {
  const got = computeNextGradingDefault(belt, done, prods).product?.product_id;
  if (got !== expected) throw new Error(`${belt} ${done}: expected ${expected}, got ${got}`);
};

check('1st Poom', [1], 'a');
check('1st Poom', [1, 2], 'a');
check('2nd Poom', [4], 'b');
check('3rd Dan', [11], 'c');
console.log('nextGradingProduct: all checks passed');

const eq = (got: unknown, want: unknown, label: string) => {
  if (got !== want) throw new Error(`${label}: expected ${want}, got ${got}`);
};
const bt = [
  { product_id: 'dan', product_name: 'Black Tip >> 1st Dan' },
  { product_id: 'poom', product_name: 'Black Tip >> 1st Poom' },
] as unknown as ChatProduct[];
eq(computeNextGradingDefault('Black Tip', [], bt, 11).product?.product_id, 'poom', 'Black Tip age 11');
eq(computeNextGradingDefault('Black Tip', [], bt, 16).product?.product_id, 'dan', 'Black Tip age 16');
eq(foundationStartLevel('Foundation 1', ['Foundation 1']), 'Foundation 2', 'paid 1>>2');
eq(foundationStartLevel('Foundation 2', ['Foundation 2']), 'Foundation 3', 'paid 2>>3');
eq(foundationStartLevel('Foundation 2', []), 'Foundation 2', 'nothing paid');
eq(foundationStartLevel('Yellow', ['Yellow']), 'Yellow', 'non-Foundation');
console.log('poom/dan + foundation checks passed');

// Saved Poom stage: Stage 2 done → Stage 3; Stage 3 done → belt test.
const poomProds = [
  { product_id: 'a', product_name: 'Stage 1 - 3' },
  { product_id: 't', product_name: '1st Poom >> 2nd Poom' },
] as unknown as ChatProduct[];
eq(computeNextGradingDefault('1st Poom', [1, 2], poomProds).nextStageNumber, 3, 'stage 2 done');
eq(computeNextGradingDefault('1st Poom', [1, 2, 3], poomProds).product?.product_id, 't', 'stage 3 done');
