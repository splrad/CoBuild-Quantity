const assert = require('node:assert/strict');
const { FieldType } = require('@lark-base-open/faas-sdk');
const { receipt, default: kit } = require('../src/index.ts');
const field = kit.field;
assert.equal(field.resultType.type, FieldType.Text);
assert.equal(field.formItems.length, 1);
assert.equal(field.formItems[0].key, 'expression');
assert.equal(field.formItems[0].validator.required, true);
assert.equal(field.resultType.extra?.properties, undefined);

function effective(source, result) {
  const separator = result.indexOf('|');
  if (!source || !result.startsWith('Q') || separator < 2 ||
      result.slice(separator + 1) !== source) return null;
  return Number(result.slice(1, separator));
}

(async () => {
  const examples = [
    ['5*4.5[主体|1]',22.5],['-3×2',-6],['3-3',0],['0.1+0.2',0.3],
    ['0.000000125',1.25e-7],['-0.000000001',-1e-9],['(1+2)³',27],
    ['10/0',null],['5*(',null],['',null],['1[备注]2',null],['[注释]',null],
    ['=5X4x0.8[主体|1]×(1+3％)',16.48],['ROUND(1.15*0.1,2)',0.12],
    ['SUM(1,2,3)',6],['0.05/COS(90°)',null],['1/3*3-1',0],['3%%',null]
  ];
  for (const [source, expected] of examples) {
    const { code, data } = await field.execute({expression:[{type:'text',text:source}]}, {});
    assert.equal(code, 0);
    assert.equal(effective(source, data), expected);
    if (expected === null) assert.equal(data, '!');
  }
  const old = receipt('3*6[底板]');
  for (const source of [null,'','3*7','3*6','3*6[另一项]','3/0','6[底板]','(5']) {
    assert.equal(effective(source, old), null);
  }
  assert.equal(effective('3*6[底板]', old),18);
  assert.equal(effective('3x6[底板]', old),null);
  assert.equal(effective('3x6[底板]', receipt('3x6[底板]')),18);
  console.log('Checked adapter passed: '+examples.length+' expressions, 9 stale cases, restore and recalculate');
})().catch(error => {console.error(error);process.exitCode = 1;});
