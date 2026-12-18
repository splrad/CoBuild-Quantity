const fs = require('node:fs');
const { calculate } = require('../src/quantity.ts');
const rows = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/,''));
const counts = {rows: rows.length, matched:0, missing:0, unsupported:0, different:0};
for(const [text, expected] of rows){
  const row=calculate(text);
  if (row.quantity===null)counts.unsupported++;
  else if (expected===null)counts.missing++;
  else if(Math.abs(row.quantity-expected)<=1e-8)counts.matched++;
  else counts.different++;
}
console.log(JSON.stringify(counts));
