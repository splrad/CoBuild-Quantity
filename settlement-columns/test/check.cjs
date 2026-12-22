'use strict';
const assert = require('node:assert/strict');
const { execute } = require('../src/adapter');
const { roster, source, plan } = require('../src/columns');
const root = 'x'.repeat(27);
const params = { bound: root, mode: '执行', roster: 'DW-000002｜乙；DW-000001｜甲' };
const fixed = [
  { name: '工程量', id: 'fldA' },
  { name: '累计已结', id: 'fldB', type: 'formula', expression: source }
];
const columns = ['工程量', '累计已结'];
function simulated() {
  const f = JSON.parse(JSON.stringify(fixed)),
    vv = [columns.slice(), columns.slice()];
  const log = [],
    writes = [];
  let serial = 3;
  async function mock(url, init, auth) {
    const res = (data) => ({ status: 200, json: async () => ({ code: 0, data }) });
    const u = new URL(url);
    log.push(u.pathname);
    if (u.hostname === 'accounts.feishu.cn') {
      assert.equal(auth, 'settlementApp');
      assert.equal(init.body, 'grant_type=client_credentials');
      assert.equal(init.redirect, 'error');
      assert(!init.headers.Authorization);
      return { status: 200, json: async () => ({ access_token: 'SIMULATED' }) };
    }
    assert.equal(u.hostname, 'open.feishu.cn');
    assert.equal(init.headers.Authorization, 'Bearer SIMULATED');
    assert(!auth);
    const prefix = '/open-apis/base/v3/bases/' + root + '/tables';
    assert(u.pathname.startsWith(prefix));
    const path = u.pathname.slice(prefix.length),
      body = init.body && JSON.parse(init.body);
    if (init.method !== 'GET') writes.push([path, init.method]);
    if (!path) {
      const all = [
        '单位信息表',
        '工程量计算明细表',
        ...Array.from({ length: 18 }, (_, i) => '其他表' + i),
        '分包结算明细'
      ];
      const first = Number(u.searchParams.get('offset') || 0),
        size = Number(u.searchParams.get('limit') || 20);
      return res({
        total: all.length,
        tables: all.map((name, i) => ({ id: 'tbl' + i, name })).slice(first, first + size)
      });
    }
    if (path === '/tbl1/fields') {
      if (!body) return res({ fields: JSON.parse(JSON.stringify(f)), total: f.length });
      f.push({ ...body, id: 'fld' + serial++ });
      vv.forEach((v) => v.push(body.name));
      return res({});
    }
    if (path.startsWith('/tbl1/fields/')) {
      const orig = f.find((x) => x.id === path.split('/').pop());
      vv.forEach((v) => {
        if (v.includes(orig.name)) v[v.indexOf(orig.name)] = body.name;
      });
      Object.assign(orig, body);
      return res({});
    }
    if (path === '/tbl1/views')
      return res({
        total: 2,
        views: ['日常算量', '分包结算对照'].map((name, i) => ({ id: 'vew' + i, name, type: 'grid' }))
      });
    const m = /^\/tbl1\/views\/vew([01])\/visible_fields$/.exec(path);
    assert(m);
    if (body) vv[m[1]] = body.visible_fields;
    return res(vv[m[1]].slice());
  }
  return { ctx: { baseToken: root, tableID: 'tbl0', fetch: mock }, f, vv, log, writes };
}
async function run(execute) {
  const { ctx, f, vv, writes, log } = simulated();
  const call = async (p = {}, c = {}) => (await execute({ ...params, ...p }, { ...ctx, ...c })).data;
  assert.equal((await call({ bound: 'wrong' })).status, '检查失败');
  assert.equal(log.length, 0);
  assert.equal((await call({}, { fetch: async () => ({ status: 401 }) })).status, '检查失败');
  assert.equal((await call({}, { tableID: 'tbl1' })).status, '检查失败');
  const short = await call({}, { fetch: (url, ...args) => ctx.fetch(url.split('?')[0], ...args) });
  assert.equal(short.status, '检查失败');
  assert.match(short.detail, /结果不完整/);
  assert.equal(writes.length, 0);
  assert.equal((await call({ roster: '' })).status, '名单为空');
  assert.equal(writes.length, 0);
  assert.equal((await call({ mode: '核对' })).writes, 4);
  assert.equal(writes.length, 0);
  assert.equal((await call()).status, '检查通过');
  assert.deepEqual(vv[0], columns);
  assert.deepEqual(vv[1], ['工程量', '甲·已结', '甲·含调整已结', '乙·已结', '乙·含调整已结', '累计已结']);
  assert.equal(f.length, 6);
  assert.equal(f[2].expression.includes('特殊调整'), true);
  assert.equal(f[3].expression.includes('调整冲回'), false);
  const first = f[2].id,
    post = writes.length;
  assert.equal((await call({ roster: params.roster + '｜检查2026-12-22 00:00:00' })).writes, 0);
  assert.equal(writes.length, post);
  vv[0].push(f[2].name);
  vv[1].splice(1, 1);
  f[2].expression = '0';
  const rename = { roster: params.roster.replace('甲', '新甲') };
  assert.equal((await call(rename)).status, '检查通过');
  assert.equal(f[2].id, first);
  assert.equal(f[2].name, '新甲·已结');
  assert.deepEqual(vv[0], columns);
  assert.equal(vv[1][1], f[2].name);
  assert.equal((await call({ roster: 'DW-000001｜乙；DW-000002｜乙' })).status, '检查失败');
  vv[1].splice(1, 0, '业务列');
  const n = writes.length;
  assert.equal((await call(rename)).status, '检查失败');
  assert.equal(writes.length, n);
  assert.throws(() => roster('DW-000001｜A；DW-000001｜B'));
  assert.throws(() => plan(params.roster, [...fixed, { name: '甲·已结', type: 'text' }]));
  assert.throws(() =>
    plan(params.roster, [
      ...fixed,
      { ...f[2], expression: f[2].expression.replace('DW-000001', 'DW-000002') }
    ])
  );
  assert.equal(roster('DW-000001｜甲；DW-000001｜甲').length, 1);
  const revoked = await call(
    {},
    {
      fetch: async (url, ...args) =>
        url.includes('/oauth/')
          ? ctx.fetch(url, ...args)
          : { status: 403, json: async () => ({ code: 99991672, msg: 'SIMULATED' }) }
    }
  );
  assert.equal(revoked.status, '检查失败');
  assert(!JSON.stringify(revoked).includes('SIMULATED'));
  console.log(
    '通过  复制保护、授权失败、表身份、只读、成对创建、无重复写入、原位更名修复、视图、冲突保护与脱敏'
  );
}
run(execute)
  .then(async () => {
    if (process.argv.includes('--bundle'))
      await run(require('../dist/action/private/build/index.js').actionList[0].execute);
  })
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
