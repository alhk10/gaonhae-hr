import assert from 'node:assert';
import { summaryName, summaryBelt } from './progressCardPdf';

assert.equal(summaryName({ name: 'XINYI TAN', current_belt: 'White' }), 'XINYI TAN');
assert.equal(summaryName({ name: 'XINYI TAN', current_belt: null }), 'XINYI TAN');
assert.equal(summaryBelt({ current_belt: 'White' }), 'White');
assert.equal(summaryBelt({ current_belt: null }), 'No belt');
assert.equal(summaryBelt({ current_belt: '  ' }), 'No belt');
assert.equal(summaryName({ name: 'XINYI TAN' }), 'XINYI TAN');
console.log('progressCardPdf tests passed');
