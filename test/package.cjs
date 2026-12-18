const assert = require('node:assert/strict');
const files = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const output = path.resolve(__dirname, '../dist/field');
const packages = files.readdirSync(output).filter(name => name.endsWith('.zip'));
assert.equal(packages.length, 1, 'Expected one field package');
const zip = path.join(output, packages[0]);
const win = process.platform === 'win32';
const list = win ? execFileSync('tar.exe', ['-tf', zip]) : execFileSync('unzip', ['-Z1', zip]);
const entries = list.toString('utf8').split(/\r?\n/).filter(name => name && !name.endsWith('/'));
assert.deepEqual(entries.sort(), ['build/index.js', 'build/quantity.js', 'config.json', 'meta.json', 'package.json']);

// Verify the exact bytes in the ZIP before loading the matching local modules.
// Stream individual allowlisted entries, without extracting paths from the archive.
for (const name of entries) {
  const bytes = win ? execFileSync('tar.exe', ['-xOf', zip, name]) : execFileSync('unzip', ['-p', zip, name]);
  const original = files.readFileSync(path.join(output, 'private', name));
  assert.ok(original.equals(bytes), 'ZIP contents differ for ' + name);
}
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
const field = require('../dist/field/private/build/index.js').default.field;
(async () => {
  for (const [text, expected] of [['3*6[底板]', 'Q18|3*6[底板]'], ['3-3','Q0|3-3'], ['1/0','!'], ['', '!']]) {
    assert.deepEqual(await field.execute({expression: [{type:'text',text}]}, {}), {code:0, data:expected});
  }
  console.log('Packaged field passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
