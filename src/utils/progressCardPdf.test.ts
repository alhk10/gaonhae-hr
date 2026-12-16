import assert from 'node:assert';
import { summaryName } from './progressCardPdf';

assert.equal(summaryName({ name: 'XINYI TAN', current_belt: 'White' }), 'XINYI TAN · White');
assert.equal(summaryName({ name: 'XINYI TAN', current_belt: null }), 'XINYI TAN · No belt');
assert.equal(summaryName({ name: 'XINYI TAN', current_belt: '  ' }), 'XINYI TAN · No belt');
assert.equal(summaryName({ name: 'XINYI TAN' }), 'XINYI TAN');
console.log('progressCardPdf tests passed');
