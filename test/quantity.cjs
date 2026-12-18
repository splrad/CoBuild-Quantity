const assert = require('node:assert/strict');
const { calculate,measure } = require('../src/quantity.ts');
const { receipt } = require('../src/index.ts');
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

function check(expression, expected) {
  assert.equal(calculate(expression), expected);
  const encoded = receipt(expression);
  if (expected === null) {
    assert.equal(encoded, '!');
  } else {
    const separator = encoded.indexOf('|');
    assert.ok(separator > 1);
    assert.equal(encoded[0], 'Q');
    assert.equal(Number(encoded.slice(1,separator)), expected);
  }
}
for (const [s, v] of good) {
  const value = measure(s);
  assert.ok(Math.abs(value - v) < 1e-10, s);
  check([{ type: 'text', text: s }], value);
}
// Use exact equality here: an absolute tolerance hides residuals at zero.
const exact = [
  ['ROUND(0.7*0.05,2)',0.04], ['ROUND(1.15*0.1,2)',0.12],
  ['ROUND(-0.7*0.05,2)',-0.04], ['ROUND(1.005*100,0)',101],
  ['ROUND(0.7*0.05,2)*100',4], ['ROUND(0.7*0.05*100,2)',3.5],
  ['ROUND(0.0349999999999999,2)',0.03], ['ROUND(-125,-1)',-130],
  ['0.1+0.2-0.3',0], ['1-0.9-0.1',0], ['100000000000000+0.01-100000000000000',0.01],
  ['100000000000000+0.1^31-100000000000000',1e-31],
  ['100000000000000+0.1^33-100000000000000',1e-33],
  ['SUM(100000000000000,0.1^31,-100000000000000)',1e-31],
  ['1+0.1^47-1',1e-47], ['1-0.1^47-1',-1e-47],
  ['CEILING(1+0.1^45,1)',2], ['FLOOR(1-0.1^45,1)',0],
  ['MOD(1+0.1^45,1)',1e-45], ['SIN(π+0.1^45)',-1e-45],
  ['1/3*3-1',0], ['ROUNDDOWN(1/3*3,0)',1], ['ROUNDUP(SQRT(2)^2,0)',2],
  ['SQRT(2)^2-2',0], ['SUM(1/3,1/3,1/3)-1',0], ['INT(3*(1/3))',1],
  ['SUM(1/3,1/3,1/3,-1)',0], ['MOD(0.3,0.1)',0], ['MOD(1/3*3,1)',0],
  ['AVERAGE(999999999999999,999999999999999)',999999999999999],
  ['ROUNDUP(1.00000000000001,0)',2], ['ROUNDDOWN(0.999999999999999,0)',0],
  ['SIN(180°)',0], ['SIN(-π)',0], ['SIN(360°)',0], ['COS(90°)',0],
  ['COS(-270°)',0], ['COS(PI()/2)',0], ['TAN(RADIANS(540))',0],
  ['TAN(-45°)',-1], ['ROUND(COS(60°),0)',1], ['SIN(0.0000000000000001)',1e-16],
  ['0.0000000000000001/0.0000000000000001',1],
  ['3x6',18], ['5X4x0.8[主体x]',16], ['（３＋２）ｘ２',10], ['2 x -3',-6],
  ['2xMAX(1,3,2)',6], ['MAX(1,2)xEXP(0)',2], ['2xPI()',6.28318530717959],
  ['PIx2',6.28318530717959], ['2x(1+3%)',2.06], ['-5%',-0.05],
  ['100×(1+3％)',103], ['100+3%',100.03], ['(2+3)%x80',4],
  ['20%²',0.04], ['200/25%',800], ['ROUND(115x0.1%,2)',0.12],
  ['SUM(1,2,-3,4)',4], ['sum(0.1,0.2,-0.3)',0], ['AVERAGE(1.2,1.4)',1.3],
  ['MAX(1,MIN(2,4,3),-1)',2], ['MIN(-2)',-2], ['AVERAGE(1，2，3，4)',2.5],
  ['ROUNDUP(10/3,0)',4], ['ROUNDDOWN(10/3,0)',3], ['ROUNDUP(-1.21,1)',-1.3],
  ['ROUNDDOWN(-125,-1)',-120], ['INT(-1.2)',-2], ['TRUNC(-1.2)',-1],
  ['TRUNC(123.45,-1)',120], ['MOD(-7,3)',2], ['MOD(7,-3)',-2],
  ['CEILING(2.31,0.1)',2.4], ['FLOOR(2.39,0.1)',2.3], ['FLOOR(-1.1)',-2],
  ['CEILING(1,1/3)',1], ['FLOOR(2,2/3)',2], ['CEILING(-2,2/3)',-2], ['FLOOR(-1,1/3)',-1],
  ['CEILING(1.00000000000001,1/3)',1.33333333333333],
  ['FLOOR(1.99999999999999,2/3)',1.33333333333333],
  ['MOD(2,2/3)',0], ['MOD(-1,1/3)',0], ['MOD(2,-2/3)',0], ['MOD(1,0.1^50*3)',1e-50],
  ['DEGREES(ASIN(0.5))',30], ['DEGREES(ACOS(-1))',180], ['DEGREES(ATAN(1))',45],
  ['LOG(8,2)',3], ['LOG(1000)',3], ['LOG10(100)',2], ['LN(EXP(2))',2]
];
for (const [s, v] of exact) {
  assert.equal(measure(s), v, s);
  check(s, v);
}
assert.ok(measure('COS(89.9999999999999°)') > 0);
assert.ok(measure('COS(90.0000000000001°)') < 0);
for (let angle = -1080; angle <= 1080; angle += 15) {
  for (const op of ['SIN','COS','TAN']) {
    const expression = op+'('+angle+'°)';
    const result = calculate(expression);
    if (op === 'TAN' && Math.abs(angle % 180) === 90) {
      assert.equal(result, null, expression);
    } else if ((op === 'COS' ? angle - 90 : angle) % 180 === 0) {
      assert.equal(result, 0, expression);
    } else {
      const expected = Math[op.toLowerCase()](angle * Math.PI / 180);
      assert.ok(result !== null && Math.abs(result - expected) < 1e-12, expression);
    }
  }
}

// Check each grid point against an independent integer calculation. Do not use
// floating point multiplication or the calculator's own rounding as the oracle.
let grid = 0;
function verifyGrid(expression, expected) {
  assert.equal(measure(expression), expected, expression);
  grid++;
}
for (let n = 1; n <= 100; n++) {
  for (const sign of [1,-1]) {
    const a = (sign*n/10).toFixed(1);
    for (const [name,round] of [['ROUND',Math.round], ['ROUNDUP',Math.ceil], ['ROUNDDOWN',Math.floor]]) {
      verifyGrid(name+'('+a+'*0.05,2)', sign*round(n/2)/100 || 0);
      verifyGrid(name+'('+a+'*0.1,2)', sign*n/100);
      verifyGrid(name+'('+a+'/3,3)', sign*round(n*100/3)/1000);
    }
    verifyGrid('ROUND('+a+'*(1+3%),3)',sign*n*103/1000);
    verifyGrid('ROUND('+a+'*100+5,-1)',(sign*n+(sign>0 ? 1 : 0))*10);
  }
}
console.log('Passed: ' + grid + ' independent decimal rounding checks');
bad.push('0.05/COS(90°)','1/(0.1+0.2-0.3)','TAN(-270°)','TAN(PI()/2)',
  '2²³','2²^3','-2²','3xx4','3x','%5','5%%','2%3','5%°','MAX()','MAX(1,)',
  'SUM(,2)','AVERAGE()','MIN(1,,2)','ROUND(1)','ROUNDUP(2,13)','ROUNDDOWN(1,0.5)',
  'INT(1,2)','TRUNC(1,2,3)','MOD(1,0)','CEILING(2,0)','FLOOR(2,-1)','LN(0)',
  'LOG(-1)','LOG(8,1)','LOG(8,0)','LOG10(0)','ASIN(2)','ACOS(-1.1)','EXP(40)',
  '.', '999999999999999+0.9', '1/0.000000000000001');
for (const s of bad) {
  assert.equal(calculate(s), null, s);
  check(s, null);
}
for (const input of [null, undefined, [], '  ', [{ type: 'text', text: '' }],
                     [{ type: 'url', text: '2' }], {}, false, 1]) {
  check(input, null);
}
check([{ type: 'text', text: '2*' }, { type: 'text', text: '9' }], 18);
for (const [input, expected] of [
  ['3*6', 18], ['', null], ['1-1', 0], ['3+(', null],
  ['-3*4', -12], ['10/0', null], ['-0', 0], ['1.234567', 1.234567]
]) {
  check(input, expected);
}
console.log('Passed: ' + good.length + ' valid, ' + exact.length + ' exact, ' + bad.length + ' invalid, 10 input variants, 8 transitions');
