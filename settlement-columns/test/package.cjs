'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const out = path.resolve(__dirname, '../dist/action');
const packages = fs.readdirSync(out).filter(name => name.endsWith('.zip'));
assert.equal(packages.length, 1, 'Expected one workflow ZIP');
const zip = path.join(out, packages[0]);
const windows = process.platform === 'win32';
const list = windows ? execFileSync('tar.exe', ['-tf', zip]) : execFileSync('unzip', ['-Z1', zip]);
const files = list.toString().split(/\r?\n/).filter(name => name && !name.endsWith('/'));
assert.deepEqual(files.sort(), [
  'build/adapter.js', 'build/columns.js', 'build/index.js', 'config.json', 'meta.json', 'package.json'
]);
for (const name of files) {
  const bytes = windows ? execFileSync('tar.exe', ['-xOf', zip, name]) : execFileSync('unzip', ['-p', zip, name]);
  assert.ok(bytes.equals(fs.readFileSync(path.join(out, 'private', name))), name);
}
const meta = require('../dist/action/private/meta.json');
assert.equal(meta.extensionType, 'workflow');
assert.equal(meta.endpoints.length, 1);
const [action] = meta.endpoints;
assert.equal(action.id, 'settlementColumns');
assert.deepEqual(action.uiSchema.formItems.map(item => item.key), ['bound', 'roster', 'mode']);
assert.deepEqual(action.uiSchema.resultType.properties.map(item => item.key),
  ['status', 'detail', 'units', 'writes', 'views']);
const config = require('../dist/action/private/config.json');
assert.deepEqual(config.credentials, action.uiSchema.authorizations);
assert.equal(config.credentials.length, 1);
const [auth] = config.credentials;
assert.equal(auth.id, 'settlementApp');
assert.equal(auth.required, true);
assert.deepEqual(auth.params, { usernamePlaceholder: 'App ID', passwordPlaceholder: 'App Secret' });
console.log('Packaged settlement action passed');
