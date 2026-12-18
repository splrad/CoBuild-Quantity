const assert = require('node:assert/strict');
const { calculate,measure } = require('../src/quantity.ts');
const kit = require('../src/index.ts').default;
const good = [
  ['5*4*0.8[基础]+2*1*0.5[凸台]-0.5*0.5*0.8*4[孔洞]',16.2],
  ['=（5＋4）×2×0.8',14.4],['0[无增量]',0],['2[工序6] + 3【工序2】',5],
  ['-0.5*0.5*0.8*4',-.8],['3÷4',.75],['PI()*2^2',4*Math.PI],['π*0.6²*2',Math.PI*.72],
  ['10/COS(60°)',20],['sin(RADIANS(30))',.5],['SQRT(25)+ABS(-3)',8],['ROUND(1.005,2)',1.01],
  ['ROUND(-1.005,2)',-1.01],['(1+2)³',27],['POWER(3,2)',9],['2^3^2',512],['1+2*3-4/2',5],
  ['(8/4)/2',1],['5［有(括号)］+2[分项[说明]]',7],['0.1+0.2',.3],['=2*3\n+2',8],['1/(-2)',-.5],
  ['2^-1',.5],['(-2)^2',4],['.125*8',1],['12.5-12.5',0],['DEGREES(PI())',180]
];
const bad=['','[备注]','1[注]2','1 2','1/0','0^0','5**2','2[备注','错]','3+(4','1)','5+','tan(90°)','x+1',
  'SQRT(-1)','-2^2','a.b','ROUND(1,2,3)','1e400','1+2=3','PI(2)','1,000','(2)(3)','1.2.3',
  'process.exit()','Math.PI','1;2','2[1]3','1//1','4000^1001','('.repeat(70)+'3'+')'.repeat(70),'0'.repeat(4200)];
const { FieldType, FieldCode } = require('@lark-base-open/faas-sdk');

(async () => {
  const field = kit.field;
  assert.equal(field.resultType.type, FieldType.Number);
  assert.equal(field.resultType.extra?.properties, undefined);
  assert.equal(field.formItems[0].validator.required, false);

  async function check(expression, expected) {
    const actual = await field.execute({ expression }, {});
    assert.deepEqual(actual, { code: FieldCode.Success, data: expected });
    assert.equal(calculate(expression), expected);
  }
  for (const [s, v] of good) {
    const value = measure(s);
    assert.ok(Math.abs(value - v) < 1e-10, s);
    await check([{ type: 'text', text: s }], value);
  }
  for (const s of bad) await check(s, null);
  for (const input of [null, undefined, [], '  ', [{ type: 'text', text: '' }],
                       [{ type: 'url', text: '2' }], {}, false, 1]) {
    await check(input, null);
  }
  await check([{ type: 'text', text: '2*' }, { type: 'text', text: '9' }], 18);
  for (const [input, expected] of [
    ['3*6', 18], ['', null], ['1-1', 0], ['3+(', null],
    ['-3*4', -12], ['10/0', null], ['-0', 0], ['1.234567', 1.234567]
  ]) {
    await check(input, expected);
  }
  console.log('V2 passed: 27 valid, 32 invalid, 10 input variants, 8 transitions, numeric schema');
})().catch(error => { console.error(error); process.exitCode = 1; });
