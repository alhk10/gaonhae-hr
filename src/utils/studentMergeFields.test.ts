import { buildMergeOverrides, mergeCountSummary, mergeFieldOptions } from './studentMergeFields';
const eq = (n: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${n}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const recs = [
  { student_id: 'a', first_name: 'Dylan', last_name: 'LEE', date_of_birth: '2017-11-16', current_belt: 'Red Tip', branch_id: 'jurong-west', phone: null, email: null },
  { student_id: 'b', first_name: 'DYLLAN', last_name: 'Lee', date_of_birth: '2017-11-15', current_belt: 'Blue Tip', branch_id: 'balmoral', phone: null, email: 'X@Mail.com' },
];
const c = mergeFieldOptions(recs, 'a');
eq('misspelled first name is a choice', c.find((x) => x.key === 'first_name')?.options, ['DYLAN', 'DYLLAN']);
eq('same last name in another case is not a choice', c.some((x) => x.key === 'last_name'), false);
eq('birth dates that differ are a choice', c.find((x) => x.key === 'date_of_birth')?.options, ['2017-11-16', '2017-11-15']);
eq('a blank email is filled automatically, not chosen', c.some((x) => x.key === 'email'), false);
eq('keeping the kept record values sends nothing', buildMergeOverrides(c, { first_name: 'DYLAN', date_of_birth: '2017-11-16' }), {});
eq('only changed values are sent', buildMergeOverrides(c, { first_name: 'DYLAN', date_of_birth: '2017-11-15' }), { date_of_birth: '2017-11-15' });
eq('a value not on any record is refused', buildMergeOverrides(c, { first_name: 'SOMEONE' }), {});
const same = mergeFieldOptions([{ student_id: 'a', current_belt: 'Red Tip' }, { student_id: 'b', current_belt: 'Red Tip' }], 'a', 'Blue');
eq('latest passed grading is offered as a belt', same.find((x) => x.key === 'current_belt')?.options, ['Red Tip', 'Blue']);
eq('kept record first when the other is kept', mergeFieldOptions(recs, 'b')[0]!.options, ['DYLLAN', 'DYLAN']);
eq('counts read in plain words', mergeCountSummary({ invoices: 2, grading_results: 1, credits: 0, flags: [] }), ['2 invoices', '1 grading result']);
console.log('studentMergeFields tests passed');
