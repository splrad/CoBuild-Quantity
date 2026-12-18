// Verify two read-only Feishu exports. Never log project values or identifiers.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const cases = [
  ['20*3', 'Q60|20*3', 60],
  ['-0.5×0.5×0.8×4[扣孔]', 'Q-0.8|-0.5×0.5×0.8×4[扣孔]', -0.8],
  ['1-1', 'Q0|1-1', 0],
  ['3×6[基础|东]', 'Q18|3×6[基础|东]', 18],
  ['5*(', '!', null],
  ['6/0', '!', null]
];
const blank = v => v === null || v === '';
function read(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  return text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    let row;
    try { row = JSON.parse(line); } catch { throw Error('Invalid NDJSON'); }
    assert.ok(row && ['计算式', '工程量计算', '有效工程量'].every(k => Object.hasOwn(row, k)),
      'Export all three fields');
    return row;
  });
}
function matches(value, expected) {
  // CLI exports of mixed formula columns can encode numbers as strings.
  if (expected === null) return blank(value);
  return value === expected || (typeof value === 'string' &&
    /^-?\d+(?:\.\d+)?$/.test(value) && Number(value) === expected);
}
function verify(before, cleared) {
  for (const [index, [input, receipt, expected]] of cases.entries()) {
    const rows = before.filter(row => row.计算式 === input);
    assert.ok(rows.length && rows.every(row =>
      row.工程量计算 === receipt && matches(row.有效工程量, expected)), 'Check sample ' + (index + 1));
  }
  const candidates = before.filter(row => blank(row.计算式) && blank(row.工程量计算));
  assert.ok(candidates.length === 1 && blank(candidates[0].有效工程量), 'Need one initially empty row');
  const id = candidates[0].record_id;
  assert.ok(typeof id === 'string' && id.length, 'Export record IDs');
  const after = cleared.filter(row => row.record_id === id);
  assert.ok(after.length === 1 && blank(after[0].计算式), 'Clear the same sample row');
  assert.ok(after[0].工程量计算 === 'Q60|20*3', 'Stale receipt was not reproduced');
  assert.ok(blank(after[0].有效工程量), 'Stale quantity remained after clear');
}
if (require.main === module) {
  assert.ok(process.argv.length === 4, 'Usage: node test/verify-feishu.cjs initial.ndjson cleared.ndjson');
  verify(read(process.argv[2]), read(process.argv[3]));
  console.log('Feishu export checks passed: six samples, empty receipt and retained receipt after clear');
}
module.exports = { verify };
