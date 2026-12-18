const assert = require('node:assert/strict');
const files = require('node:fs');
const meta = require('../dist/field/private/meta.json');
assert.equal(meta.extensionType, 'field_faas');
assert.equal(meta.fields.length, 1);
const spec = meta.fields[0];
assert.equal(spec.fieldType, 1);
assert.equal(spec.disableAutoUpdate, false);
const inputs = spec.uiSchema.fieldsConfigEditor.props.schema.items;
assert.equal(inputs.length, 1);
assert.equal(inputs[0].key, 'expression');
assert.deepEqual(inputs[0].props.supportType, [1]);
assert.equal(inputs[0].validator.required, true);
assert.equal(files.readdirSync('dist/field').filter(name => name.endsWith('.zip')).length, 1);
const field = require('../dist/field/private/build/index.js').default.field;
(async () => {
  for (const [text, expected] of [['3*6[底板]', 'Q18|3*6[底板]'], ['3-3','Q0|3-3'], ['1/0','!'], ['', '!']]) {
    assert.deepEqual(await field.execute({expression: [{type:'text',text}]}, {}), {code:0, data:expected});
  }
  console.log('Packaged field passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
